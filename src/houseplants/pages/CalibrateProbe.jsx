import { useCallback, useEffect, useState } from 'react'
import Sparkline from '../charts/Sparkline'
import { calibrateSensor, getLive, startLive } from '../lib/api'
import { hubLabel, mv } from '../lib/format'
import usePolling from '../lib/usePolling'

// Guided two-point calibration for one probe. Opening it puts the hub in live
// mode (a reading every ~2 s) so the Record buttons save what the probe reads
// right now, not a reading from before it went into the water. Leaving stops
// live mode again. Rendered in place of HubSetup (page-as-form pattern).

const LIVE_MINUTES = 10
const STEADY_MV = 40 // last 5 samples within this range = settled

// For the trace only: zoom to the recent readings (at least 200 mV tall, so
// noise shows as a small wiggle, not a storm) with wetter (lower mV) drawn higher
function traceScale(values) {
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = Math.max(hi - lo, 200)
  const mid = (lo + hi) / 2
  return v => 50 + ((mid - v) / span) * 100
}

function CalibrateProbe({ hub, sensor, plantName, onDone }) {
  const [samples, setSamples] = useState([])
  const [now, setNow] = useState(0)
  const [cal, setCal] = useState({ dryMv: sensor.dryMv, wetMv: sensor.wetMv })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(null) // 'dry' | 'wet' while saving

  // Start live mode on open, stop it on leave so the hub goes back to normal
  useEffect(() => {
    startLive(hub.id, LIVE_MINUTES).catch(e => setError(e.message))
    return () => {
      startLive(hub.id, 0).catch(() => {})
    }
  }, [hub.id])

  const load = useCallback(() => {
    getLive(hub.id)
      .then(data => {
        setNow(Math.floor(Date.now() / 1000))
        setSamples(
          data.samples
            .map(s => ({ ts: s.ts, mv: s.moisture.find(m => m.ch === sensor.channel)?.mv }))
            .filter(s => s.mv != null),
        )
      })
      .catch(e => setError(e.message))
  }, [hub.id, sensor.channel])
  usePolling(load, 2000)

  const latest = samples.at(-1)
  const streaming = latest && now - latest.ts <= 15
  const lastFive = samples.slice(-5).map(s => s.mv)
  const steady = streaming && lastFive.length === 5 && Math.max(...lastFive) - Math.min(...lastFive) <= STEADY_MV
  const recent = samples.slice(-30)
  const traceY = recent.length ? traceScale(recent.map(s => s.mv)) : null

  async function record(point) {
    setBusy(point)
    setError(null)
    try {
      const saved = await calibrateSensor(sensor.id, point)
      setCal({ dryMv: saved.dryMv, wetMv: saved.wetMv })
    } catch (e) {
      setError(e.message)
    }
    setBusy(null)
  }

  const calibrated = cal.dryMv != null && cal.wetMv != null && cal.dryMv > cal.wetMv
  const pctNow =
    calibrated && latest
      ? Math.round(Math.min(100, Math.max(0, ((cal.dryMv - latest.mv) / (cal.dryMv - cal.wetMv)) * 100)))
      : null

  const recordButton = point => (
    <button
      className="save-btn save-btn-sm"
      onClick={() => record(point)}
      disabled={!steady || busy != null}
    >
      {busy === point ? 'Recording...' : `Record ${point}`}
    </button>
  )

  return (
    <div className="seed-form-page hp-calibrate">
      <div className="seed-form-header">
        <div>
          <h1 className="page-title">Calibrate channel {sensor.channel}</h1>
          <p className="hp-subline">
            {plantName ? `${plantName}'s probe on ${hubLabel(hub.name, hub.id)}` : hubLabel(hub.name, hub.id)}
          </p>
        </div>
        <button className="ghost-btn" onClick={onDone}>← Back to hubs</button>
      </div>

      <section className="hp-live" aria-live="polite">
        {streaming ? (
          <>
            <div className="hp-live-top">
              <span className="hp-live-value">{mv(latest.mv)}</span>
              <span className={steady ? 'hp-live-state steady' : 'hp-live-state'}>
                {steady ? 'Steady' : 'Settling...'}
              </span>
            </div>
            {recent.length > 1 && (
              <Sparkline
                points={recent.map(s => ({ ts: s.ts, pct: traceY(s.mv) }))}
                from={recent[0].ts}
                to={now}
              />
            )}
            <p className="hp-live-note">
              Live from the probe, every 2 seconds. Lower means wetter.
              {pctNow != null && ` Reads ${pctNow}% with the current calibration.`}
            </p>
          </>
        ) : (
          <p className="hp-live-waiting">
            {samples.length
              ? 'The live readings stopped. Check the ESPlants hub is still on WiFi.'
              : 'Asking the ESPlants hub to stream live readings. This can take up to a minute.'}
          </p>
        )}
      </section>

      {error && <p className="hp-calibrate-error" role="alert">{error}</p>}

      <ol className="hp-steps">
        <li className={cal.dryMv != null ? 'hp-step done' : 'hp-step'}>
          <h2 className="hp-step-title">Dry, in open air</h2>
          <p>Wipe the probe dry and hold it in the air, away from your hand. Wait for Steady.</p>
          <div className="hp-step-action">
            {recordButton('dry')}
            {cal.dryMv != null && <span className="hp-step-value">Recorded {mv(cal.dryMv)}</span>}
          </div>
        </li>
        <li className={cal.wetMv != null ? 'hp-step done' : 'hp-step'}>
          <h2 className="hp-step-title">Wet, in a cup of water</h2>
          <p>Stand it in water up to the line on the probe, no deeper. Wait for Steady.</p>
          <div className="hp-step-action">
            {recordButton('wet')}
            {cal.wetMv != null && <span className="hp-step-value">Recorded {mv(cal.wetMv)}</span>}
          </div>
        </li>
        <li className={calibrated ? 'hp-step done' : 'hp-step'}>
          <h2 className="hp-step-title">Back in the pot</h2>
          <p>
            {calibrated
              ? `Calibrated: ${mv(cal.dryMv)} is bone dry and ${mv(cal.wetMv)} is soaking wet. Push the probe back into the soil up to its line.`
              : 'Once both readings are recorded, the probe is ready to go back in the soil.'}
          </p>
          {calibrated && (
            <div className="hp-step-action">
              <button className="save-btn save-btn-sm" onClick={onDone}>Done</button>
            </div>
          )}
        </li>
      </ol>
    </div>
  )
}

export default CalibrateProbe
