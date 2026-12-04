import { useState } from 'react'
import XYChart from '../charts/XYChart'
import { niceDomain } from '../charts/scale'
import { cToF, hubLabel } from '../lib/format'

// Moisture over time with the plant's watering line and care events, plus
// optional overlays from its hub's sensors (Gaggiuino-style multiplot):
// humidity shares the left % axis, temperature gets the right axis in °F, and
// light is a soft background area on its own scale. Light and air come from
// the hub the plant's probe is on, so plants on different hubs see their own room.

const RANGES = [7, 14, 30, 90]
const OVERLAYS = [
  ['light', 'Light'],
  ['humidity', 'Humidity'],
  ['temp', 'Temperature'],
]
// Temperature axis spans at least 20 °F, so an ordinary day/night swing of a
// few degrees reads as a gentle wave instead of filling the whole chart
// The profile's range is included so its band is always on screen.
function tempDomain(points, range = []) {
  const [lo, hi] = niceDomain([...points.map(p => p.v), ...range.filter(v => v != null)])
  const pad = Math.max(0, 20 - (hi - lo)) / 2
  return niceDomain([lo - pad, hi + pad])
}

const EVENT_NAMES = {
  watered: 'Watered', repotted: 'Repotted', fertilized: 'Fertilized',
  moved: 'Moved', pruned: 'Pruned', note: 'Note',
}

function HistorySection({ data, days, onDaysChange, now }) {
  // Light starts on: its daily humps make the time axis easy to read
  const [shown, setShown] = useState({ light: true, humidity: false, temp: false })
  const toggle = key => setShown(s => ({ ...s, [key]: !s[key] }))
  const { plant, moisture, env, events } = data
  const from = now - days * 86400

  const series = (field, convert = v => v) =>
    env.filter(r => r[field] != null).map(r => ({ ts: r.ts, v: convert(r[field]) }))
  const light = series('lux')
  const humidity = series('rh')
  const temp = series('tempC', cToF)

  const layers = []
  if (shown.light && light.length) {
    layers.push({
      id: 'light', kind: 'area', axis: 'own', domain: [0, Math.max(...light.map(p => p.v)) * 1.15 || 1],
      points: light, tone: 'sun', label: 'Light', format: v => `${Math.round(v)} lux`,
    })
  }
  // The profile's ranges, so one glance shows whether everything is within
  // profile: each range is a pair of thin dashed lines in its series' color,
  // stretches outside a range get a soft highlight, and the readout flags
  // values outside it. (Shaded bands were tried first: humidity's and
  // temperature's overlapped into unreadable mud.) Light has no range here:
  // the profile's light target is a daily total (see Environment), not lux.
  const hasRh = plant.rhMin != null || plant.rhMax != null
  const tempRange = [plant.tempMinC, plant.tempMaxC].map(c => (c == null ? null : Math.round(cToF(c))))
  const hasTemp = tempRange.some(v => v != null)
  const between = (lo, hi, unit) => (lo != null && hi != null ? `${lo} to ${hi}${unit}` : lo != null ? `${lo}${unit}` : `${hi}${unit}`)

  const edges = (id, axis, values, tone) =>
    values.forEach((v, i) => v != null && layers.push({ id: `${id}-${i}`, kind: 'hline', axis, value: v, tone }))
  if (shown.humidity && hasRh) edges('rh', 'left', [plant.rhMin, plant.rhMax], 'air-edge')
  if (shown.temp && hasTemp && temp.length) edges('temp', 'right', tempRange, 'warm-edge')
  layers.push({
    id: 'threshold', kind: 'hline', axis: 'left', value: plant.dryThresholdPct, tone: 'limit',
    label: `water at ${plant.dryThresholdPct}%`,
  })
  if (plant.soakToPct != null) {
    layers.push({ id: 'soak', kind: 'hline', axis: 'left', value: plant.soakToPct, tone: 'soak', label: `soak to ${plant.soakToPct}%` })
  }
  layers.push({
    id: 'moisture', kind: 'line', axis: 'left', points: moisture.map(p => ({ ts: p.ts, v: p.pct })),
    tone: 'wet', label: 'Moisture', format: v => `${Math.round(v)}%`,
    target: { low: plant.dryThresholdPct, high: null, text: `the ${plant.dryThresholdPct}% watering point` },
  })
  if (shown.humidity) {
    layers.push({
      id: 'humidity', kind: 'line', axis: 'left', points: humidity, tone: 'air', label: 'Humidity', format: v => `${Math.round(v)}%`,
      target: hasRh ? { low: plant.rhMin, high: plant.rhMax, text: between(plant.rhMin, plant.rhMax, '%') } : null,
    })
  }
  if (shown.temp) {
    layers.push({
      id: 'temp', kind: 'line', axis: 'right', points: temp, tone: 'warm', label: 'Temp', format: v => `${Math.round(v)}°F`,
      target: hasTemp ? { low: tempRange[0], high: tempRange[1], text: between(tempRange[0], tempRange[1], '°F') } : null,
    })
  }

  const markers = events.map(e => ({
    id: e.id,
    ts: e.ts,
    kind: e.type,
    label: `${EVENT_NAMES[e.type] ?? e.type}${e.source === 'detected' ? ' (detected)' : ''}${e.note ? `: ${e.note}` : ''}`,
  }))

  return (
    <section className="hp-section">
      <div className="hp-section-head">
        <h2 className="hp-section-title">History</h2>
        <div className="hp-segmented" role="group" aria-label="Time range">
          {RANGES.map(d => (
            <button key={d} aria-pressed={days === d} onClick={() => onDaysChange(d)}>{d} days</button>
          ))}
        </div>
      </div>

      {!plant.calibrated && (
        <p className="hp-field-hint">
          {plant.sensorId ? 'The probe isn\'t calibrated yet, so there\'s no moisture line. Calibrate it on the Hubs page.' : 'No probe assigned yet, so there\'s no moisture line. Assign one on the Hubs page.'}
        </p>
      )}

      <XYChart
        from={from}
        to={now}
        left={{ domain: [0, 100], format: v => `${v}%` }}
        right={shown.temp && temp.length ? { domain: tempDomain(temp, tempRange), format: v => `${v}°` } : null}
        layers={layers}
        markers={markers}
        height={250}
        ariaLabel={`${plant.name} moisture over the last ${days} days`}
      />

      <div className="hp-overlays" role="group" aria-label="Show on the chart">
        {OVERLAYS.map(([key, label]) => (
          <button key={key} className={`hp-chip hp-chip-${key}`} aria-pressed={shown[key]} onClick={() => toggle(key)}>
            {label}
          </button>
        ))}
        <span className="hp-overlay-note">
          {plant.hubId ? `Light and air from ${hubLabel(plant.location, plant.hubId)}` : ''}
        </span>
      </div>
    </section>
  )
}

export default HistorySection
