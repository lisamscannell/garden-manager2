// Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DAY, HOUR, buildCycles, careCheck, dailyEnvironment, readingNoise, vpdBandFromRh, dailyLightIntegral, dryingRate, findWaterings, median3, moisturePct, summarize, vpdKpa,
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

test('vpdKpa: 25 °C at 50% RH ≈ 1.58 kPa', () => {
  assert.equal(vpdKpa(25, 50), 1.584)
  assert.equal(vpdKpa(25, 100), 0)
  assert.equal(vpdKpa(null, 50), null)
})

test('dailyLightIntegral: 1000 lux for 10 h ≈ 0.67 mol/m²/day', () => {
  const noonUtc = Date.UTC(2026, 11, 3, 15) / 1000 // 10:00 in Michigan
  const rows = Array.from({ length: 40 }, (_, i) => ({ ts: noonUtc + i * STEP, lux: 1000 }))
  const [day] = dailyLightIntegral(rows)
  assert.equal(day.date, '2026-12-03')
  assert.equal(day.dli, 0.67) // 1000 × 0.0185 × 36000 s / 1e6
})

test('buildCycles splits at waterings and measures each cycle', () => {
  const t0 = 1_760_000_000
  const DAYS = 3
  // Two waterings 3 days apart: 92% then decaying ~20%/day toward the threshold
  const cycle = start => Array.from({ length: DAYS * 96 }, (_, i) => ({
    ts: start + i * STEP,
    pct: 92 * Math.exp((-0.25 * i * STEP) / DAY),
  }))
  const series = [...cycle(t0), ...cycle(t0 + DAYS * DAY)]
  const env = series.map(p => ({ ts: p.ts, lux: 1000, vpdKpa: 1 }))
  const cycles = buildCycles(series, [t0, t0 + DAYS * DAY], env, 50)

  assert.equal(cycles.length, 2)
  assert.equal(cycles[0].current, false)
  assert.equal(cycles[1].current, true)
  assert.equal(cycles[0].peakPct, 92)
  assert.equal(cycles[0].halfLifeDays, 2.8) // ln 2 / 0.25
  assert.ok(cycles[0].hoursBelow > 0) // dips under 50% late in the cycle
  assert.equal(cycles[0].avgVpd, 1)
  assert.equal(cycles[0].points[0].ts, 0) // re-based to time since watering
  assert.ok(cycles[0].points.length <= DAYS * 24 + 1) // hourly
})

test('buildCycles keeps a just-watered current cycle with no readings yet', () => {
  const t0 = 1_760_000_000
  const series = Array.from({ length: 200 }, (_, i) => ({ ts: t0 + i * STEP, pct: 90 - i * 0.2 }))
  const justNow = series.at(-1).ts + 60
  const cycles = buildCycles(series, [t0, justNow], [], 30)
  assert.equal(cycles.length, 2)
  assert.deepEqual(cycles[1], { startTs: justNow, endTs: null, current: true, points: [] })
})

test('dailyEnvironment summarizes each local day', () => {
  const start = Date.UTC(2026, 11, 3, 5) / 1000 // midnight in Michigan
  const rows = Array.from({ length: 96 }, (_, i) => {
    const hour = i / 4
    return { ts: start + i * STEP, lux: hour >= 8 && hour < 18 ? 1000 : 0, tempC: hour < 12 ? 19 : 23, rh: 50 }
  })
  const [day] = dailyEnvironment(rows)
  assert.equal(day.date, '2026-12-03')
  assert.equal(day.coverageH, 24)
  assert.equal(day.lightHours, 10)
  assert.equal(day.dli, 0.67) // 1000 lux × 0.0185 × 10 h
  assert.equal(day.tempMin, 19)
  assert.equal(day.tempMax, 23)
  assert.equal(day.rhMin, 50)
  assert.ok(day.vpdMax > day.vpdMin)
})

test('careCheck judges each part of the care plan', () => {
  const profile = {
    dryThresholdPct: 35, soakToPct: 85, dliMin: 4, dliMax: 10, rhMin: 40, rhMax: 60,
    tempMinC: 18, tempMaxC: 29, feedEveryWeeks: 4,
  }
  const day = { dli: 0.2, rhAvg: 34, tempMin: 17, tempMax: 23 }
  const now = 1_780_000_000
  const checks = careCheck({
    profile,
    status: 'OK',
    lastCycle: { lowestPct: 33, hoursBelow: 2, peakPct: 90 },
    soakCycle: { peakPct: 68 },
    envDays: [day, day],
    lastFedTs: now - 5 * 7 * DAY,
    nowTs: now,
    month: 5,
  })
  const by = Object.fromEntries(checks.map(c => [c.key, c]))
  assert.equal(by.watering.reason, 'onTime')
  assert.equal(by.soaking.reason, 'shallow')
  assert.equal(by.light.reason, 'dark')
  assert.equal(by.air.reason, 'dry')
  assert.equal(by.temperature.reason, 'cold')
  assert.equal(by.feeding.reason, 'due')

  // Out of season, feeding rests; late watering and blank settings
  const winter = careCheck({
    profile: { dryThresholdPct: 35, feedEveryWeeks: 4 },
    status: 'OK',
    lastCycle: { lowestPct: 20, hoursBelow: 30 },
    soakCycle: null,
    envDays: [],
    lastFedTs: null,
    nowTs: now,
    month: 12,
  })
  assert.deepEqual(winter.map(c => `${c.key}:${c.reason}`), ['watering:late', 'feeding:resting'])
})

test('vpdBandFromRh turns a humidity range into a VPD range', () => {
  const band = vpdBandFromRh(50, 70, 21)
  assert.ok(band.low < band.high) // wetter air (70%) = lower VPD
  assert.equal(band.low, vpdKpa(21, 70))
  assert.equal(vpdBandFromRh(50, 70, null), null)
})

test('readingNoise measures jitter, not the drying trend or waterings', () => {
  const steady = Array.from({ length: 50 }, (_, i) => 2000 + i * 2) // slow drift
  const jittery = steady.map((v, i) => v + (i % 2 ? 15 : -15)) // ±15 mV
  const watered = [...jittery.slice(0, 25), ...jittery.slice(25).map(v => v - 800)]
  assert.ok(readingNoise(steady) < 2)
  assert.ok(Math.abs(readingNoise(jittery) - 21) < 1) // alternating ±15: steps of 30, /√2
  assert.ok(Math.abs(readingNoise(watered) - readingNoise(jittery)) < 1) // the 800 mV jump is ignored
  assert.equal(readingNoise([1, 2, 3]), null)
})
