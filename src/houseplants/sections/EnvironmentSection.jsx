import CalendarHeatmap from '../charts/CalendarHeatmap'
import XYChart from '../charts/XYChart'
import { cToF, hubLabel } from '../lib/format'

// Light and air for this plant, from the hub its probe is on, one value per
// local day: a calendar of daily light (DLI) against the profile's target,
// daily VPD against its target band, and plain facts about temperature and
// humidity. Days with under 20 h of readings are "partial": shown, but left
// out of averages so an outage doesn't skew them.

const PARTIAL_UNDER_H = 20
const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
const r1 = v => Math.round(v * 10) / 10
const r2 = v => Math.round(v * 100) / 100

const fullDate = date => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}
const range = (lo, hi) => (lo != null && hi != null ? `${lo} to ${hi}` : lo != null ? `at least ${lo}` : `up to ${hi}`)

// How a value sits against a target range, in words
function versus(value, lo, hi) {
  if (lo != null && value < lo) return value < lo / 2 ? 'far below' : 'below'
  if (hi != null && value > hi) return value > hi * 1.5 ? 'far above' : 'above'
  return 'within'
}

function EnvironmentSection({ environment, profileName, place }) {
  const { days, targets, hubId } = environment
  const full = days.filter(d => d.coverageH >= PARTIAL_UNDER_H)

  if (!hubId) {
    return (
      <section className="hp-section">
        <h2 className="hp-section-title">Environment</h2>
        <p className="hp-field-hint">Light and air come from the plant's ESPlants hub. Assign its probe on the Hubs page.</p>
      </section>
    )
  }

  // ── Light ──
  const dliAvg = avg(full.map(d => d.dli).filter(v => v != null))
  const hasLightTarget = targets.dliMin != null || targets.dliMax != null
  let lightSummary = full.length ? `Averaging ${r2(dliAvg)} mol/m² of light a day (est.)` : 'Not enough full days of readings yet.'
  if (full.length && hasLightTarget) {
    const where = versus(dliAvg, targets.dliMin, targets.dliMax)
    lightSummary += where === 'within'
      ? `, within the ${profileName} target of ${range(targets.dliMin, targets.dliMax)}.`
      : `, ${where} the ${profileName} target of ${range(targets.dliMin, targets.dliMax)}.`
    if (where.includes('below')) lightSummary += ' A brighter window or a grow light would help.'
    if (where.includes('above')) lightSummary += ' Watch for scorched or faded leaves.'
  } else if (full.length) lightSummary += '.'

  const describeDay = d => {
    const base = `${fullDate(d.date)}: ${d.dli ?? 0} mol/m² (est.), ${d.lightHours} h of light`
    if (d.coverageH < PARTIAL_UNDER_H) return `${base}. Only ${d.coverageH} h of readings that day.`
    if (!hasLightTarget) return `${base}.`
    const where = versus(d.dli, targets.dliMin, targets.dliMax)
    return `${base}, ${where === 'within' ? 'within' : where.replace('far ', '')} target.`
  }

  // ── Air ──
  const vpdPoints = days
    .filter(d => d.vpdAvg != null)
    .map(d => {
      const [y, m, day] = d.date.split('-').map(Number)
      return { ts: new Date(y, m - 1, day, 12).getTime() / 1000, v: d.vpdAvg }
    })
  // The profile sets humidity; the VPD target band is derived from it on the
  // server at this room's average temperature (ESP-015)
  const rhAvg = avg(full.map(d => d.rhAvg).filter(v => v != null))
  const hasRhTarget = targets.rhMin != null || targets.rhMax != null
  const band = targets.vpd
  let airSummary = rhAvg != null ? `Humidity averaged ${Math.round(rhAvg)}%` : ''
  if (rhAvg != null && hasRhTarget) {
    const where = versus(rhAvg, targets.rhMin, targets.rhMax)
    const target = `${range(targets.rhMin, targets.rhMax)}%`
    airSummary += where === 'within'
      ? `, within the ${profileName} target of ${target}.`
      : `, ${where.includes('below') ? 'drier' : 'more humid'} than the ${profileName} target of ${target}.`
    if (where.includes('below')) airSummary += ' A humidifier or a pebble tray would help.'
    if (where.includes('above')) airSummary += ' Good airflow helps prevent mold.'
  } else if (rhAvg != null) airSummary += '.'

  const tMin = avg(full.map(d => d.tempMin).filter(v => v != null))
  const tMax = avg(full.map(d => d.tempMax).filter(v => v != null))
  const rhMin = avg(full.map(d => d.rhMin).filter(v => v != null))
  const rhMax = avg(full.map(d => d.rhMax).filter(v => v != null))
  const lightHours = avg(full.map(d => d.lightHours))
  const vpdMax = Math.max(2, ...vpdPoints.map(p => p.v)) * 1.1
  const from = vpdPoints.length ? vpdPoints[0].ts - 43200 : 0
  const to = vpdPoints.length ? vpdPoints.at(-1).ts + 43200 : 1

  return (
    <section className="hp-section">
      <div className="hp-section-head">
        <h2 className="hp-section-title">Environment</h2>
        <span className="hp-overlay-note">From {hubLabel(place, hubId)}, last {days.length} days</span>
      </div>

      <h3 className="hp-subsection-title">Daily light</h3>
      <CalendarHeatmap
        days={days.map(d => ({ ...d, value: d.dli, partial: d.coverageH < PARTIAL_UNDER_H }))}
        low={targets.dliMin}
        high={targets.dliMax}
        describe={describeDay}
        summary={lightSummary}
      />

      {full.length > 0 && (
        <dl className="hp-cycle-stats hp-env-facts">
          <div><dt>Light per day</dt><dd>{r1(lightHours)} h above 100 lux</dd></div>
          {tMin != null && <div><dt>Daily temperature</dt><dd>{Math.round(cToF(tMin))} to {Math.round(cToF(tMax))}°F</dd></div>}
          {tMin != null && <div><dt>Typical swing</dt><dd>{Math.round(((tMax - tMin) * 9) / 5)}°F a day</dd></div>}
          {rhMin != null && <div><dt>Humidity</dt><dd>{Math.round(rhMin)} to {Math.round(rhMax)}%</dd></div>}
        </dl>
      )}

      {vpdPoints.length > 1 && (
        <>
          <h3 className="hp-subsection-title">Humidity and VPD</h3>
          <p className="hp-cal-readout">{airSummary}</p>
          <XYChart
            from={from}
            to={to}
            left={{ domain: [0, vpdMax], format: v => `${Number(v.toFixed(2))}` }}
            layers={[
              ...(band
                ? [{ id: 'target', kind: 'band', axis: 'left', low: band.low ?? 0, high: band.high ?? vpdMax, tone: 'target' }]
                : []),
              { id: 'vpd', kind: 'line', axis: 'left', points: vpdPoints, tone: 'air', label: 'VPD', format: v => `${v} kPa` },
            ]}
            maxGap={1.5 * 86400}
            height={170}
            ariaLabel="Daily average VPD against the profile's target"
          />
          <p className="hp-field-hint hp-table-note">
            VPD is how strongly the air pulls water from the leaves, in kPa (est., from air temperature).
            Higher means drier air and faster drying.
            {band && ` The green band is the ${profileName} humidity target of ${range(targets.rhMin, targets.rhMax)}% at this room's average ${Math.round(cToF(band.atTempC))}°F.`}
          </p>
        </>
      )}
    </section>
  )
}

export default EnvironmentSection
