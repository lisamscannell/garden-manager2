// Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DAY, HOUR, dailyLightIntegral, dryingRate, findWaterings, median3, moisturePct, summarize,
} from './analytics.js'

const STEP = 15 * 60
// A pot drying at `ratePerDay` %/day from `startPct`, one reading every 15 min
const drying = (t0, startPct, ratePerDay, n) =>
  Array.from({ length: n }, (_, i) => ({ ts: t0 + i * STEP, pct: startPct - (ratePerDay * i * STEP) / DAY }))

test('moisturePct maps dry→0, wet→100 and clamps', () => {
  assert.equal(moisturePct(2600, 2600, 1200), 0)
  assert.equal(moisturePct(1200, 2600, 1200), 100)
  assert.equal(moisturePct(1900, 2600, 1200), 50)
  assert.equal(moisturePct(3000, 2600, 1200), 0)
  assert.equal(moisturePct(1900, null, 1200), null)
})

test('median3 removes a single spike', () => {
  assert.deepEqual(median3([40, 40, 90, 40, 40]), [40, 40, 40, 40, 40])
})

test('findWaterings finds a jump once and respects known events', () => {
  const t0 = 1_760_000_000
  const series = [...drying(t0, 40, 10, 20), ...drying(t0 + 20 * STEP, 92, 10, 20)]
  const found = findWaterings(series)
  assert.deepEqual(found, [t0 + 20 * STEP])
  assert.deepEqual(findWaterings(series, [t0 + 20 * STEP - HOUR]), [])
})

test('dryingRate recovers the slope and skips 2 h of drainage', () => {
  const t0 = 1_760_000_000
  // Drainage: drops 10 points in the first 2 h, then a steady 8 %/day
  const series = [
    ...drying(t0, 95, 120, 8),
    ...drying(t0 + 8 * STEP, 85, 8, 200),
  ]
  assert.equal(dryingRate(series, t0), 8)
  assert.equal(dryingRate(series.slice(0, 5), t0), null)
})

test('summarize gives status and days until dry', () => {
  const t0 = 1_760_000_000
  const series = drying(t0, 60, 10, 97) // one day: 60 → 50
  const now = series.at(-1).ts + 60
  const s = summarize(series, t0 - 3 * HOUR, 30, now)
  assert.equal(s.status, 'OK')
  assert.equal(s.dryingRate, 10)
  assert.equal(s.daysUntilDry, 2)
  assert.equal(summarize(series, t0, 55, now).status, 'Needs water')
  assert.equal(summarize(series, t0, 36, now).status, 'Water soon')
  assert.equal(summarize(series, t0, 30, now + 3 * HOUR).status, 'No data')
})

test('dailyLightIntegral: 1000 lux for 10 h ≈ 0.67 mol/m²/day', () => {
  const noonUtc = Date.UTC(2026, 11, 3, 15) / 1000 // 10:00 in Michigan
  const rows = Array.from({ length: 40 }, (_, i) => ({ ts: noonUtc + i * STEP, lux: 1000 }))
  const [day] = dailyLightIntegral(rows)
  assert.equal(day.date, '2026-12-03')
  assert.equal(day.dli, 0.67) // 1000 × 0.0185 × 36000 s / 1e6
})
