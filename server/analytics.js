// Houseplant telemetry math. Pure functions only (no database, no Express), so
// they can be tested on their own: `npm test` runs server/analytics.test.js.
//
// Timestamps are Unix seconds. A "series" is an array of { ts, pct } sorted by ts.

export const HOUR = 3600
export const DAY = 86400

// Capacitive probes read HIGHER millivolts when the soil is DRIER, so the
// dry point is the larger number. Returns null until both points are recorded.
export function moisturePct(mv, dryMv, wetMv) {
  if (dryMv == null || wetMv == null || dryMv === wetMv) return null
  const pct = ((dryMv - mv) / (dryMv - wetMv)) * 100
  return Math.min(100, Math.max(0, pct))
}

// Median of each value and its two neighbours. Removes one-off noisy readings
// but keeps a real watering jump sharp (an average would smear it out).
export function median3(values) {
  return values.map((v, i) => {
    if (i === 0 || i === values.length - 1) return v
    return [values[i - 1], v, values[i + 1]].sort((a, b) => a - b)[1]
  })
}

// rows: [{ ts, mv }] sorted by ts. Returns [] if the probe isn't calibrated yet.
export function toPctSeries(rows, sensor) {
  if (sensor.dryMv == null || sensor.wetMv == null || sensor.dryMv === sensor.wetMv) return []
  const smooth = median3(rows.map(r => moisturePct(r.mv, sensor.dryMv, sensor.wetMv)))
  return rows.map((r, i) => ({ ts: r.ts, pct: Math.round(smooth[i] * 10) / 10 }))
}

// A watering shows up as moisture jumping 15+ points within 2 samples.
// knownTs: waterings already recorded (detected or manual); anything within
// 2 h of one of those is the same watering, not a new one.
export function findWaterings(series, knownTs = []) {
  const found = []
  const isKnown = ts => knownTs.concat(found).some(t => Math.abs(t - ts) < 2 * HOUR)
  for (let i = 1; i < series.length; i++) {
    const before = Math.min(series[i - 1].pct, i >= 2 ? series[i - 2].pct : Infinity)
    if (series[i].pct - before >= 15 && !isKnown(series[i].ts)) found.push(series[i].ts)
  }
  return found
}

// How fast the pot is drying, in % per day (a positive number), from a
// straight-line fit since the last watering. The first 2 h are skipped because
// excess water is still draining out. null = not enough data yet.
export function dryingRate(series, lastWateredTs) {
  const start = (lastWateredTs ?? -Infinity) + 2 * HOUR
  const pts = series.filter(p => p.ts >= start)
  if (pts.length < 8 || pts.at(-1).ts - pts[0].ts < 6 * HOUR) return null

  // Least-squares slope. Times are shifted to start at 0 to keep the numbers small.
  const t0 = pts[0].ts
  const n = pts.length
  const meanT = pts.reduce((s, p) => s + (p.ts - t0), 0) / n
  const meanP = pts.reduce((s, p) => s + p.pct, 0) / n
  let num = 0
  let den = 0
  for (const p of pts) {
    num += (p.ts - t0 - meanT) * (p.pct - meanP)
    den += (p.ts - t0 - meanT) ** 2
  }
  const pctPerDay = (num / den) * DAY
  return pctPerDay < 0 ? Math.round(-pctPerDay * 10) / 10 : null
}

// Everything the plant card needs, from the moisture series.
export function summarize(series, lastWateredTs, thresholdPct, nowTs) {
  const last = series.at(-1)
  const currentPct = last?.pct ?? null
  const rate = dryingRate(series, lastWateredTs)

  let daysUntilDry = null
  if (currentPct != null && currentPct <= thresholdPct) daysUntilDry = 0
  else if (currentPct != null && rate) daysUntilDry = Math.round(((currentPct - thresholdPct) / rate) * 10) / 10

  let status
  if (!last || nowTs - last.ts >= 2 * HOUR) status = 'No data'
  else if (currentPct <= thresholdPct) status = 'Needs water'
  else if (daysUntilDry != null && daysUntilDry <= 1.5) status = 'Water soon'
  else status = 'OK'

  return { currentPct, lastReadingTs: last?.ts ?? null, dryingRate: rate, daysUntilDry, status }
}

// Averages a series into fixed time buckets (e.g. 2 h) so a 7-day sparkline
// doesn't have to draw 700 points.
export function downsample(series, bucketSec) {
  const buckets = new Map()
  for (const p of series) {
    const key = Math.floor(p.ts / bucketSec) * bucketSec
    const b = buckets.get(key) ?? { sum: 0, n: 0 }
    b.sum += p.pct
    b.n++
    buckets.set(key, b)
  }
  return [...buckets].map(([ts, b]) => ({ ts, pct: Math.round((b.sum / b.n) * 10) / 10 }))
}

// Lux → PPFD (µmol/m²/s) using the usual conversion for sunlight. It is only an
// estimate: grow lights and window glass change the ratio, so label DLI as such.
const PPFD_PER_LUX = 0.0185

// shortcut: days are split at midnight Michigan time, hard-coded; move to a setting if the app is used elsewhere.
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Detroit' })
export const localDay = ts => dayFormat.format(new Date(ts * 1000)) // "YYYY-MM-DD"

// Daily light integral in mol/m²/day. rows: [{ ts, lux }] sorted by ts.
// Each reading counts until the next one, capped at 30 min so a hub that was
// offline for hours doesn't get credited with hours of light.
export function dailyLightIntegral(rows) {
  const byDay = new Map()
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    if (r.lux == null) continue
    const nextTs = rows[i + 1]?.ts ?? r.ts + 15 * 60
    const seconds = Math.min(nextTs - r.ts, 30 * 60)
    const day = localDay(r.ts)
    byDay.set(day, (byDay.get(day) ?? 0) + (r.lux * PPFD_PER_LUX * seconds) / 1e6)
  }
  return [...byDay].map(([date, dli]) => ({ date, dli: Math.round(dli * 100) / 100 }))
}
