import { useState } from 'react'
import Sparkline from '../charts/Sparkline'
import { calibrateSensor } from '../lib/api'
import { hubLabel, mv } from '../lib/format'
import { channelView } from '../lib/live'
import useLiveProbe from '../lib/useLiveProbe'

// Guided two-point calibration for one probe. Opening it puts the hub in live
// mode (a reading every ~2 s) so the Record buttons save what the probe reads
// right now, not a reading from before it went into the water. Leaving stops
// live mode again (useLiveProbe). Rendered in place of HubSetup (page-as-form).

function CalibrateProbe({ hub, sensor, plantName, onDone }) {
  const { samples, now, error: liveError } = useLiveProbe(hub.id)
  const [cal, setCal] = useState({ dryMv: sensor.dryMv, wetMv: sensor.wetMv })
  const [recordError, setRecordError] = useState(null)
  const [busy, setBusy] = useState(null) // 'dry' | 'wet' while saving
  const error = recordError ?? liveError
  const setError = setRecordError

  const view = channelView(samples, sensor.channel, now)
  const { latest, streaming, steady } = view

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
        <button className="ghost-btn" onClick={onDone}>← Back</button>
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
            {view.trace.length > 1 && <Sparkline points={view.trace} from={view.traceFrom} to={now} />}
            <p className="hp-live-note">
              Live from the probe, every 2 seconds. Lower means wetter.
              {pctNow != null && ` Reads ${pctNow}% with the current calibration.`}
            </p>
          </>
        ) : (
          <p className="hp-live-waiting">
            {view.count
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
