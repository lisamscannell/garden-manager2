import { useState } from 'react'
import XYChart from '../charts/XYChart'
import { timeAgo } from '../lib/format'

// The Gaggiuino "shot" view: every watering starts a cycle, and cycles are
// drawn on top of each other from the moment of watering. The current cycle
// is bold, one past cycle is highlighted for comparison (tap a row in the
// table to pick it, like a reference shot), the rest are faint ghosts, and a
// dashed line forecasts when the current cycle reaches the watering line.

const DAY = 86400
const MAX_SPAN = 14 * DAY

const date = ts => new Date(ts * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const dash = '–'
const num = (v, unit = '') => (v == null ? dash : `${v}${unit}`)
const toPoints = cycle => cycle.points.map(p => ({ ts: p.ts, v: p.pct }))

// One plain sentence comparing this cycle's drying speed with recent ones.
// It compares half-lives, not %/day: pots dry fast when wet and slower as they
// dry, so a cycle 2 days in always has a higher %/day than whole past cycles.
// A half-life is the same at any point in the cycle, so it's a fair comparison.
function comparison(current, past, now) {
  if (!current) return null
  if (!current.points.length) {
    return `Watered ${timeAgo(current.startTs, now)}. The new cycle starts drawing with the next reading.`
  }
  if (!current.halfLifeDays) {
    return `New cycle, watered ${timeAgo(current.startTs, now)}. The comparison appears once there are about 8 hours of readings.`
  }
  const lives = past.slice(-5).map(c => c.halfLifeDays).filter(Boolean)
  if (!lives.length) return `Losing half its water every ${current.halfLifeDays} days (est.).`
  const avg = lives.reduce((a, b) => a + b, 0) / lives.length
  const faster = Math.round(((avg - current.halfLifeDays) / avg) * 100) // shorter half-life = faster
  const pastText = lives.length === 1 ? 'the last cycle' : `your last ${lives.length} cycles`
  if (Math.abs(faster) < 10) {
    return `Drying at its usual pace: half its water every ${current.halfLifeDays} days, like ${pastText} (est.).`
  }
  return `Drying ${Math.abs(faster)}% ${faster > 0 ? 'faster' : 'slower'} than ${pastText}: half its water every ${current.halfLifeDays} days, against ${Math.round(avg * 10) / 10} (est.).`
}

function CycleSection({ cycles, thresholdPct, now }) {
  const current = cycles.find(c => c.current) ?? null
  const past = cycles.filter(c => !c.current)
  const [compareTs, setCompareTs] = useState(null)
  const compare = past.find(c => c.startTs === compareTs) ?? past.at(-1) ?? null

  if (!cycles.length) {
    return (
      <section className="hp-section">
        <h2 className="hp-section-title">Cycles</h2>
        <p className="hp-field-hint">
          A cycle starts each time the plant is watered. They show up here once a calibrated probe has seen a watering.
        </p>
      </section>
    )
  }

  // Forecast: from the latest reading down to the watering line at the current rate
  let forecast = null
  if (current?.dryingRate && current.points.length) {
    const last = current.points.at(-1)
    if (last.pct > thresholdPct) {
      forecast = [last, { ts: last.ts + ((last.pct - thresholdPct) / current.dryingRate) * DAY, pct: thresholdPct }]
    }
  }

  const shown = [...past, current].filter(Boolean)
  const span = Math.min(
    MAX_SPAN,
    Math.max(DAY, ...shown.map(c => c.points.at(-1)?.ts ?? 0), forecast?.[1].ts ?? 0),
  )

  const layers = [
    { id: 'threshold', kind: 'hline', axis: 'left', value: thresholdPct, tone: 'limit' },
    ...past
      .filter(c => c !== compare)
      .map(c => ({ id: `ghost-${c.startTs}`, kind: 'line', axis: 'left', points: toPoints(c), tone: 'ghost', readout: false })),
  ]
  if (compare) {
    layers.push({
      id: 'compare', kind: 'line', axis: 'left', points: toPoints(compare), tone: 'compare',
      label: `Watered ${date(compare.startTs)}`, format: v => `${Math.round(v)}%`,
    })
  }
  if (forecast) {
    layers.push({ id: 'forecast', kind: 'line', axis: 'left', points: forecast.map(p => ({ ts: p.ts, v: p.pct })), tone: 'forecast', readout: false })
  }
  if (current) {
    layers.push({
      id: 'current', kind: 'line', axis: 'left', points: toPoints(current), tone: 'wet',
      label: 'This cycle', format: v => `${Math.round(v)}%`,
    })
  }

  return (
    <section className="hp-section">
      <div className="hp-section-head">
        <h2 className="hp-section-title">Cycles</h2>
      </div>
      <p className="hp-cycle-summary">{comparison(current, past, now)}</p>

      <XYChart
        from={0}
        to={span}
        xMode="sinceWatering"
        left={{ domain: [0, 100], format: v => `${v}%` }}
        layers={layers}
        height={230}
        ariaLabel="Moisture in each watering cycle, from the moment of watering"
      />

      {current?.points.length > 0 && (
        <dl className="hp-cycle-stats">
          <div><dt>Watered</dt><dd>{timeAgo(current.startTs, now)}</dd></div>
          <div><dt>Peak</dt><dd>{num(current.peakPct, '%')}</dd></div>
          <div><dt>Drained in 2 h</dt><dd>{num(current.drainOffPct, ' pts')}</dd></div>
          <div><dt>Drying rate</dt><dd>{num(current.dryingRate, '%/day')}</dd></div>
          <div><dt>Half-life (est.)</dt><dd>{num(current.halfLifeDays, ' days')}</dd></div>
          <div><dt>Lowest so far</dt><dd>{num(current.lowestPct, '%')}</dd></div>
        </dl>
      )}

      {past.length > 0 && (
        <>
          <h3 className="hp-cycle-table-title">Past cycles</h3>
          <p className="hp-field-hint">Tap a date to compare it with this cycle.</p>
          <div className="hp-table-scroll">
            <table className="hp-table">
              <thead>
                <tr>
                  <th scope="col">Watered</th>
                  <th scope="col">Length</th>
                  <th scope="col">Peak</th>
                  <th scope="col">Drained</th>
                  <th scope="col">Rate</th>
                  <th scope="col">Half-life</th>
                  <th scope="col">Lowest</th>
                  <th scope="col">Below line</th>
                  <th scope="col">Light</th>
                  <th scope="col">VPD</th>
                </tr>
              </thead>
              <tbody>
                {[...past].reverse().map(c => (
                  <tr key={c.startTs} className={c === compare ? 'selected' : undefined}>
                    <th scope="row">
                      <button aria-pressed={c === compare} onClick={() => setCompareTs(c.startTs)}>
                        {date(c.startTs)}
                      </button>
                    </th>
                    <td>{num(c.lengthDays, ' d')}</td>
                    <td>{num(c.peakPct, '%')}</td>
                    <td>{num(c.drainOffPct, ' pts')}</td>
                    <td>{num(c.dryingRate, '%/d')}</td>
                    <td>{num(c.halfLifeDays, ' d')}</td>
                    <td>{num(c.lowestPct, '%')}</td>
                    <td>{c.hoursBelow ? `${c.hoursBelow} h` : 'none'}</td>
                    <td>{num(c.avgDli, ' mol')}</td>
                    <td>{num(c.avgVpd, ' kPa')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hp-field-hint hp-table-note">
            Rate is the average over the whole cycle, so longer cycles show lower rates; half-life is the fairer comparison.
            Light is average daily light (est.); VPD is how drying the air was.
          </p>
        </>
      )}
    </section>
  )
}

export default CycleSection
