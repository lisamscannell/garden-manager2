// Pure chart math, shared by every chart. No React, so it's unit tested
// (scale.test.js). Times are Unix seconds.

// Maps a value from a domain [d0, d1] onto pixels [r0, r1]
export function linear([d0, d1], [r0, r1]) {
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0)
  return v => r0 + (v - d0) * k
}

// Round, evenly spaced tick values covering [min, max], about `count` of them
// (steps of 1, 2 or 5 times a power of ten: 0, 20, 40... not 0, 17, 34...)
export function niceTicks(min, max, count = 5) {
  if (max <= min) return [min]
  const raw = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  // the round step closest to the ideal one, so we get about `count` ticks
  const step = [1, 2, 5, 10]
    .map(m => m * mag)
    .reduce((best, s) => (Math.abs(s - raw) < Math.abs(best - raw) ? s : best))
  const ticks = []
  for (let v = Math.ceil(min / step) * step; v <= max + step / 1e6; v += step) {
    ticks.push(Math.round(v / step) * step)
  }
  return ticks
}

// A [min, max] range padded out to round tick values, so a temperature line
// from 66.2 to 71.8 gets an axis from 66 to 72 instead of touching the edges
export function niceDomain(values, count = 4) {
  const finite = values.filter(Number.isFinite)
  if (!finite.length) return [0, 1]
  let lo = Math.min(...finite)
  let hi = Math.max(...finite)
  if (hi - lo < 1) {
    lo -= 0.5
    hi += 0.5
  }
  const ticks = niceTicks(lo, hi, count)
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1
  return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step]
}

const DAY = 86400

// Tick times at local midnights, spaced so labels don't crowd: one per day
// when there's room, otherwise every 2, 3, 4, 7, 14 or 28 days.
export function dayTicks(from, to, maxTicks = 8) {
  const spanDays = (to - from) / DAY
  const every = [1, 2, 3, 4, 7, 14, 28].find(n => spanDays / n <= maxTicks) ?? 28
  const d = new Date(from * 1000)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + 1)
  const ticks = []
  let i = 0
  while (d.getTime() / 1000 <= to) {
    if (i % every === 0) ticks.push(d.getTime() / 1000)
    d.setDate(d.getDate() + 1)
    i++
  }
  return ticks
}

// Whole-day ticks for a "time since watering" axis (from = 0): 0 d, 1 d, 2 d...
// thinned the same way as dayTicks.
export function durationTicks(from, to, maxTicks = 8) {
  const spanDays = (to - from) / DAY
  const every = [1, 2, 3, 4, 7, 14, 28].find(n => spanDays / n <= maxTicks) ?? 28
  const ticks = []
  for (let d = Math.ceil(from / DAY); d * DAY <= to; d += every) ticks.push(d * DAY)
  return ticks
}

// Index of the point whose ts is closest to `ts` (points sorted by ts), or -1
export function nearestIndex(points, ts) {
  if (!points.length) return -1
  let lo = 0
  let hi = points.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (points[mid].ts < ts) lo = mid
    else hi = mid
  }
  return Math.abs(points[lo].ts - ts) <= Math.abs(points[hi].ts - ts) ? lo : hi
}

// SVG path for a line, starting a new segment after a gap longer than maxGap
// seconds so outages show as breaks instead of straight lines across them.
export function linePath(points, x, y, maxGap) {
  let d = ''
  points.forEach((p, i) => {
    if (p.v == null) return
    const prev = points[i - 1]
    const move = i === 0 || prev.v == null || p.ts - prev.ts > maxGap
    d += `${move ? 'M' : 'L'}${x(p.ts).toFixed(1)} ${y(p.v).toFixed(1)}`
  })
  return d
}

// Same as linePath but closed down to `baseY`, for filled areas (light)
export function areaPath(points, x, y, baseY, maxGap) {
  const segments = []
  let current = []
  points.forEach((p, i) => {
    const prev = points[i - 1]
    if (p.v == null || (prev && p.ts - prev.ts > maxGap)) {
      if (current.length) segments.push(current)
      current = []
    }
    if (p.v != null) current.push(p)
  })
  if (current.length) segments.push(current)
  return segments
    .map(seg => {
      const top = seg.map((p, i) => `${i ? 'L' : 'M'}${x(p.ts).toFixed(1)} ${y(p.v).toFixed(1)}`).join('')
      return `${top}L${x(seg.at(-1).ts).toFixed(1)} ${baseY}L${x(seg[0].ts).toFixed(1)} ${baseY}Z`
    })
    .join('')
}
