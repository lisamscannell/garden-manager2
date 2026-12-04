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

// Vapor pressure deficit in kPa: how much "drying power" the air has. Plants
// lose water faster at higher VPD. Uses the Tetens formula for saturation
// vapor pressure. This is air VPD; true leaf VPD needs leaf temperature.
export function vpdKpa(tempC, rh) {
  if (tempC == null || rh == null) return null
  const saturation = 0.6108 * Math.exp((17.27 * tempC) / (tempC + 237.3))
  return Math.round(saturation * (1 - rh / 100) * 1000) / 1000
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

// ── Watering cycles ("shots") ─────────────────────────────────────────────────
// A cycle runs from one watering to the next; the last one is the current
// cycle and has no end yet. Each gets the stats shown on the Cycles section.

const round1 = v => (v == null ? null : Math.round(v * 10) / 10)
const MAX_STEP = 30 * 60 // longer gaps between readings count as outages, not time

// Half-life of moisture in days: how long the pot takes to lose half its
// water. Fits pct = a·e^(−kt) (a straight line through ln(pct)) from 2 h after
// watering, when drainage is done. An estimate: real pots only roughly
// follow an exponential, so label it "est." in the UI.
export function halfLifeDays(points, startTs) {
  const pts = points.filter(p => p.ts >= startTs + 2 * HOUR && p.pct > 1)
  if (pts.length < 8 || pts.at(-1).ts - pts[0].ts < 6 * HOUR) return null
  const t = pts.map(p => (p.ts - pts[0].ts) / DAY)
  const y = pts.map(p => Math.log(p.pct))
  const mt = t.reduce((a, b) => a + b, 0) / t.length
  const my = y.reduce((a, b) => a + b, 0) / y.length
  let num = 0
  let den = 0
  t.forEach((ti, i) => {
    num += (ti - mt) * (y[i] - my)
    den += (ti - mt) ** 2
  })
  const k = -num / den
  return k > 0 ? Math.round((Math.LN2 / k) * 10) / 10 : null
}

// Stats for one cycle. points: [{ ts, pct }] from this cycle only;
// env: [{ ts, lux, vpdKpa }] from the same span.
export function cycleStats(points, env, startTs, thresholdPct) {
  const early = points.filter(p => p.ts <= startTs + 3 * HOUR)
  const peak = Math.max(...(early.length ? early : points.slice(0, 1)).map(p => p.pct))
  // Reading closest to 2 h after watering: what's left once excess water has drained
  const after2h = points.reduce((best, p) =>
    Math.abs(p.ts - startTs - 2 * HOUR) < Math.abs(best.ts - startTs - 2 * HOUR) ? p : best)

  let secondsBelow = 0
  let lightMol = 0
  points.forEach((p, i) => {
    const next = points[i + 1]
    if (next && p.pct <= thresholdPct) secondsBelow += Math.min(next.ts - p.ts, MAX_STEP)
  })
  env.forEach((r, i) => {
    const next = env[i + 1]
    if (next && r.lux != null) lightMol += (r.lux * PPFD_PER_LUX * Math.min(next.ts - r.ts, MAX_STEP)) / 1e6
  })
  const vpds = env.map(r => r.vpdKpa).filter(v => v != null)
  const lengthDays = (points.at(-1).ts - startTs) / DAY

  return {
    lengthDays: round1(lengthDays),
    peakPct: round1(peak),
    drainOffPct: round1(Math.max(0, peak - after2h.pct)),
    dryingRate: dryingRate(points, startTs),
    halfLifeDays: halfLifeDays(points, startTs),
    lowestPct: round1(Math.min(...points.map(p => p.pct))),
    hoursBelow: round1(secondsBelow / HOUR),
    avgDli: lengthDays >= 0.5 ? Math.round((lightMol / lengthDays) * 100) / 100 : null,
    avgVpd: vpds.length ? Math.round((vpds.reduce((a, b) => a + b, 0) / vpds.length) * 100) / 100 : null,
  }
}

// Splits a moisture series at each watering into cycles, oldest first. Each
// cycle's points are re-based to seconds since watering (`ts` = 0 at
// watering) and averaged per hour, so cycles can be drawn on top of each
// other. Finished cycles with too few readings (e.g. during an outage) are
// skipped; the current cycle always counts, even minutes after watering, and
// its stats fill in as readings arrive.
export function buildCycles(series, wateringTs, env, thresholdPct) {
  const starts = [...wateringTs].sort((a, b) => a - b)
  const cycles = []
  starts.forEach((start, i) => {
    const end = starts[i + 1] ?? null
    const within = r => r.ts >= start && (end == null || r.ts < end)
    const points = series.filter(within)
    // Just watered, no reading yet: the current cycle exists, with no stats yet
    if (end == null && !points.length) {
      cycles.push({ startTs: start, endTs: null, current: true, points: [] })
      return
    }
    if (points.length < (end == null ? 1 : 4)) return
    cycles.push({
      startTs: start,
      endTs: end,
      current: end == null,
      ...cycleStats(points, env.filter(within), start, thresholdPct),
      points: downsample(points, HOUR).map(p => ({ ts: Math.max(0, p.ts - start), pct: p.pct })),
    })
  })
  return cycles
}

// ── Daily environment ─────────────────────────────────────────────────────────
// One summary per local day of a hub's light and air, for the Environment
// section. rows: [{ ts, lux, tempC, rh }] sorted by ts. Each reading counts
// until the next one, capped at 30 min, so outages don't count as time.
// coverageH says how much of the day had readings: days well under 24 h
// (outages, today, the first day) are partial and shouldn't drive averages.
export function dailyEnvironment(rows) {
  const days = new Map()
  rows.forEach((r, i) => {
    const next = rows[i + 1]
    const seconds = next ? Math.min(next.ts - r.ts, MAX_STEP) : 15 * 60
    const key = localDay(r.ts)
    if (!days.has(key)) {
      days.set(key, { date: key, seconds: 0, light: 0, litSeconds: 0, temps: [], rhs: [], vpds: [] })
    }
    const d = days.get(key)
    d.seconds += seconds
    if (r.lux != null) {
      d.light += (r.lux * PPFD_PER_LUX * seconds) / 1e6
      if (r.lux >= 100) d.litSeconds += seconds // "daylight" for a houseplant
    }
    if (r.tempC != null) d.temps.push(r.tempC)
    if (r.rh != null) d.rhs.push(r.rh)
    const vpd = vpdKpa(r.tempC, r.rh)
    if (vpd != null) d.vpds.push(vpd)
  })
  const min = a => (a.length ? Math.min(...a) : null)
  const max = a => (a.length ? Math.max(...a) : null)
  const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
  const r2 = v => (v == null ? null : Math.round(v * 100) / 100)
  return [...days.values()].map(d => ({
    date: d.date,
    coverageH: round1(d.seconds / HOUR),
    dli: r2(d.light),
    lightHours: round1(d.litSeconds / HOUR),
    tempMin: round1(min(d.temps)),
    tempMax: round1(max(d.temps)),
    rhMin: round1(min(d.rhs)),
    rhMax: round1(max(d.rhs)),
    rhAvg: round1(avg(d.rhs)),
    tempAvg: round1(avg(d.temps)),
    vpdAvg: r2(avg(d.vpds)),
    vpdMin: r2(min(d.vpds)),
    vpdMax: r2(max(d.vpds)),
  }))
}

// ── Care check ────────────────────────────────────────────────────────────────
// Compares a plant with its care profile and says, for each part of the care
// plan, whether things look right ('ok'), need attention ('attention') or
// can't be judged yet ('unknown'). Returns facts (numbers + a reason code),
// not sentences: the app words them, so units like °F stay out of the server.
// A check whose profile setting is blank is left out.
//
// input: {
//   profile:   { dryThresholdPct, soakToPct, dliMin, dliMax, rhMin, rhMax, tempMinC, tempMaxC, feedEveryWeeks }
//   status:    the plant's watering status ('Needs water', 'OK', ...)
//   lastCycle: the most recent finished cycle (cycleStats fields) or null
//   soakCycle: the cycle to judge the last watering by (current once it has a peak) or null
//   envDays:   recent full days from dailyEnvironment (coverage already checked)
//   lastFedTs: last 'fertilized' care event, or null
//   nowTs, month (1-12, local)
// }

const LATE_HOURS = 12 // more than this below the watering point = watered late
const EARLY_MARGIN = 25 // still this many points above it when watered = watered early
const SHALLOW_MARGIN = 5 // peak more than this under soak-to = didn't soak through
// shortcut: feeding season is March-September, fixed for Michigan; make it a setting if needed elsewhere.
const GROWING_MONTHS = [3, 4, 5, 6, 7, 8, 9]

const mean = values => {
  const v = values.filter(x => x != null)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

// Where a value sits against a [low, high] range (either end may be blank)
const sideOf = (value, low, high) =>
  low != null && value < low ? 'below' : high != null && value > high ? 'above' : 'within'

export function careCheck({ profile: p, status, lastCycle, soakCycle, envDays, lastFedTs, nowTs, month }) {
  const checks = []
  const add = (key, verdict, reason, facts = {}) => checks.push({ key, status: verdict, reason, ...facts })

  // Watering: did the last cycle get watered at about the right point?
  if (status === 'Needs water') add('watering', 'attention', 'needsNow', { thresholdPct: p.dryThresholdPct })
  else if (!lastCycle) add('watering', 'unknown', 'noCycle')
  else {
    const facts = { lowestPct: lastCycle.lowestPct, hoursBelow: lastCycle.hoursBelow, thresholdPct: p.dryThresholdPct }
    if (lastCycle.hoursBelow > LATE_HOURS) add('watering', 'attention', 'late', facts)
    else if (lastCycle.lowestPct > p.dryThresholdPct + EARLY_MARGIN) add('watering', 'attention', 'early', facts)
    else add('watering', 'ok', 'onTime', facts)
  }

  // Soaking: did the last watering bring it up to the soak level?
  if (p.soakToPct != null) {
    if (!soakCycle?.peakPct) add('soaking', 'unknown', 'noCycle', { soakToPct: p.soakToPct })
    else {
      const facts = { peakPct: soakCycle.peakPct, soakToPct: p.soakToPct }
      add('soaking', soakCycle.peakPct < p.soakToPct - SHALLOW_MARGIN ? 'attention' : 'ok',
        soakCycle.peakPct < p.soakToPct - SHALLOW_MARGIN ? 'shallow' : 'good', facts)
    }
  }

  // Light, air, temperature: recent full days against the profile's ranges
  const range = (key, avg, low, high, words) => {
    if (low == null && high == null) return
    if (avg == null) return add(key, 'unknown', 'noData', { low, high })
    const side = sideOf(avg, low, high)
    add(key, side === 'within' ? 'ok' : 'attention', words[side], { value: Math.round(avg * 100) / 100, low, high })
  }
  range('light', mean(envDays.map(d => d.dli)), p.dliMin, p.dliMax, { below: 'dark', above: 'bright', within: 'ok' })
  range('air', mean(envDays.map(d => d.rhAvg)), p.rhMin, p.rhMax, { below: 'dry', above: 'humid', within: 'ok' })

  if (p.tempMinC != null || p.tempMaxC != null) {
    const lows = envDays.map(d => d.tempMin).filter(v => v != null)
    const highs = envDays.map(d => d.tempMax).filter(v => v != null)
    if (!lows.length) add('temperature', 'unknown', 'noData', { minC: p.tempMinC, maxC: p.tempMaxC })
    else {
      const facts = { lowC: Math.min(...lows), highC: Math.max(...highs), minC: p.tempMinC, maxC: p.tempMaxC }
      if (p.tempMinC != null && facts.lowC < p.tempMinC) add('temperature', 'attention', 'cold', facts)
      else if (p.tempMaxC != null && facts.highC > p.tempMaxC) add('temperature', 'attention', 'hot', facts)
      else add('temperature', 'ok', 'ok', facts)
    }
  }

  // Feeding: due if the last feeding is older than the interval, in season
  if (p.feedEveryWeeks != null) {
    const facts = { everyWeeks: p.feedEveryWeeks, lastFedTs }
    if (!GROWING_MONTHS.includes(month)) add('feeding', 'ok', 'resting', facts)
    else if (!lastFedTs) add('feeding', 'unknown', 'neverLogged', facts)
    else {
      const dueTs = lastFedTs + p.feedEveryWeeks * 7 * DAY
      add('feeding', nowTs >= dueTs ? 'attention' : 'ok', nowTs >= dueTs ? 'due' : 'fed', { ...facts, dueTs })
    }
  }
  return checks
}

// The VPD range that matches a humidity range at a given temperature (ESP-015).
// Profiles store humidity, the way care guides give it; the Environment chart
// shows VPD, so it gets this derived band. Higher humidity = lower VPD.
export function vpdBandFromRh(rhMin, rhMax, tempC) {
  if (tempC == null || (rhMin == null && rhMax == null)) return null
  return {
    low: rhMax != null ? vpdKpa(tempC, rhMax) : null,
    high: rhMin != null ? vpdKpa(tempC, rhMin) : null,
    atTempC: tempC,
  }
}

// How jittery a probe's raw readings are, in mV (roughly the standard
// deviation of its noise). Uses reading-to-reading changes: between two
// 15-minute readings the soil barely dries, so a change is mostly noise, and
// the spread of changes is the noise times √2. Jumps over 200 mV (a watering)
// are left out. A healthy capacitive probe is around 5-20 mV; much more
// suggests a loose wire, a probe not pushed in firmly, or a failing probe.
export function readingNoise(mvs) {
  if (mvs.length < 5) return null
  const diffs = mvs.slice(1).map((v, i) => v - mvs[i]).filter(d => Math.abs(d) <= 200)
  if (diffs.length < 4) return null
  const meanSquare = diffs.reduce((a, d) => a + d * d, 0) / diffs.length
  return Math.round(Math.sqrt(meanSquare / 2) * 10) / 10
}
