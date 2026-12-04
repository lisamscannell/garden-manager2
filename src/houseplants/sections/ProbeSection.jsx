import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import XYChart from '../charts/XYChart'
import { hubLabel, mv, pct, timeAgo } from '../lib/format'

// The deepest nerd layer, collapsed by default: the soil probe itself. Its raw
// millivolts for the last day against its dry and wet calibration points, how
// noisy it is, when it was calibrated, and shortcuts to watch it live or
// recalibrate it. Higher millivolts mean drier soil.

const DAY = 86400

// What the noise number means, in words. A healthy capacitive probe is ~5-20 mV.
function noiseVerdict(noise) {
  if (noise == null) return null
  if (noise <= 20) return 'normal'
  if (noise <= 50) return 'a little noisy'
  return 'noisy: check the probe is pushed in firmly and its wire is secure'
}

function ProbeSection({ plant, probe, now }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  if (!plant.sensorId) {
    return (
      <section className="hp-section">
        <h2 className="hp-section-title">Probe</h2>
        <p className="hp-field-hint">No soil probe assigned yet. Assign one on the Hubs page.</p>
      </section>
    )
  }

  const s = probe?.sensor
  const calibrated = s?.dryMv != null && s?.wetMv != null
  const points = (probe?.readings ?? []).map(r => ({ ts: r.ts, v: r.mv }))
  const values = [...points.map(p => p.v), s?.dryMv, s?.wetMv].filter(v => v != null)
  const domain = values.length ? [Math.max(0, Math.min(...values) - 150), Math.max(...values) + 150] : [0, 3300]

  return (
    <section className="hp-section">
      <div className="hp-section-head">
        <h2 className="hp-section-title">Probe</h2>
        <button className="ghost-btn" aria-expanded={open} aria-controls="probe-details" onClick={() => setOpen(o => !o)}>
          {open ? 'Hide details' : 'Show details'}
        </button>
      </div>
      <p className="hp-field-hint">
        Channel {s?.channel ?? Number(plant.sensorId.split('-ch')[1])} on {hubLabel(plant.location, plant.hubId)}
        {probe?.lastMv != null && `, reading ${mv(probe.lastMv)} ${timeAgo(probe.lastTs, now)}`}.
      </p>

      {open && probe && (
        <div id="probe-details">
          <dl className="hp-profile-facts hp-probe-facts">
            <div><dt>Reading now</dt><dd>{mv(probe.lastMv) ?? 'none'}{probe.pct != null && `, ${pct(probe.pct)} moisture`}</dd></div>
            <div>
              <dt>Calibration</dt>
              <dd>{calibrated ? `dry ${mv(s.dryMv)}, wet ${mv(s.wetMv)}` : 'not calibrated yet'}</dd>
            </div>
            {calibrated && (
              <div>
                <dt>Calibrated</dt>
                <dd>
                  {s.calibratedAt ? timeAgo(s.calibratedAt, now) : 'before this was tracked'}
                  {s.calibratedAt && now - s.calibratedAt > 180 * DAY && ', worth redoing every 6 months or so'}
                </dd>
              </div>
            )}
            {probe.noiseMv != null && (
              <div><dt>Reading noise</dt><dd>{probe.noiseMv} mV, {noiseVerdict(probe.noiseMv)}</dd></div>
            )}
          </dl>

          {points.length > 1 && (
            <>
              <h3 className="hp-subsection-title">Raw readings, last 24 hours</h3>
              <XYChart
                from={now - DAY}
                to={now}
                left={{ domain, format: v => `${Math.round(v)}` }}
                layers={[
                  ...(calibrated
                    ? [
                        { id: 'dry', kind: 'hline', axis: 'left', value: s.dryMv, tone: 'limit', label: `dry ${Math.round(s.dryMv)}` },
                        { id: 'wet', kind: 'hline', axis: 'left', value: s.wetMv, tone: 'soak', label: `wet ${Math.round(s.wetMv)}` },
                      ]
                    : []),
                  { id: 'raw', kind: 'line', axis: 'left', points, tone: 'wet', label: 'Raw', format: v => mv(v) },
                ]}
                height={170}
                ariaLabel="Raw probe millivolts over the last 24 hours"
              />
              <p className="hp-field-hint hp-table-note">
                Millivolts straight from the probe, before calibration. Higher means drier.
              </p>
            </>
          )}

          <div className="hp-profile-actions">
            <button
              className="save-btn save-btn-sm"
              onClick={() => navigate(`/plants/hubs/${plant.hubId}/live?ch=${s.channel}`)}
            >
              Watch it live
            </button>
            <button
              className="ghost-btn"
              onClick={() => navigate('/plants/hubs', { state: { calibrateId: plant.sensorId, returnTo: `/plants/${plant.id}` } })}
            >
              {calibrated ? 'Recalibrate' : 'Calibrate'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

export default ProbeSection
