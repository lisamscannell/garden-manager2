// Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describe, topIssue } from './careCheck.js'

const now = 1_800_000_000

test('every verdict the server can give has a sentence', () => {
  const cases = [
    { key: 'watering', reason: 'needsNow', thresholdPct: 35 },
    { key: 'watering', reason: 'noCycle' },
    { key: 'watering', reason: 'late', hoursBelow: 20, thresholdPct: 35, lowestPct: 28 },
    { key: 'watering', reason: 'early', lowestPct: 70, thresholdPct: 35 },
    { key: 'watering', reason: 'onTime', lowestPct: 33 },
    { key: 'soaking', reason: 'noCycle', soakToPct: 85 },
    { key: 'soaking', reason: 'shallow', peakPct: 68, soakToPct: 85 },
    { key: 'soaking', reason: 'good', peakPct: 92, soakToPct: 85 },
    { key: 'light', reason: 'dark', value: 0.214, low: 4, high: 10 },
    { key: 'light', reason: 'bright', value: 24, low: 4, high: 10 },
    { key: 'light', reason: 'ok', value: 6, low: 4, high: 10 },
    { key: 'light', reason: 'noData' },
    { key: 'air', reason: 'dry', value: 34.2, low: 55, high: 75 },
    { key: 'air', reason: 'humid', value: 85, low: 55, high: 75 },
    { key: 'air', reason: 'ok', value: 60, low: 55, high: 75 },
    { key: 'air', reason: 'noData' },
    { key: 'temperature', reason: 'cold', lowC: 12, minC: 18.3 },
    { key: 'temperature', reason: 'hot', highC: 33, maxC: 29.4 },
    { key: 'temperature', reason: 'ok', lowC: 19, highC: 23 },
    { key: 'temperature', reason: 'noData' },
    { key: 'feeding', reason: 'resting', everyWeeks: 4 },
    { key: 'feeding', reason: 'neverLogged', everyWeeks: 4 },
    { key: 'feeding', reason: 'due', lastFedTs: now - 40 * 86400, everyWeeks: 4 },
    { key: 'feeding', reason: 'fed', lastFedTs: now - 7 * 86400, dueTs: now + 21 * 86400, everyWeeks: 4 },
  ]
  for (const c of cases) assert.ok(describe(c, now).length > 10, `${c.key}:${c.reason}`)
  assert.equal(describe(cases[8], now).startsWith('Too dark: 0.21 mol a day against 4 to 10'), true)
  assert.equal(describe(cases[12], now), 'Air too dry: 34% humidity, likes 55 to 75%. A humidifier or a pebble tray helps.')
  assert.equal(describe(cases[16], now), 'Got down to 54°F, below its 65°F minimum. Keep it away from cold windows at night.')
  assert.equal(describe(cases[23], now), 'Fed 7 days ago. Next due in 21 days.')
})

test('topIssue picks the most harmful problem and skips needs-water', () => {
  assert.equal(topIssue([
    { key: 'watering', status: 'attention', reason: 'needsNow' },
    { key: 'light', status: 'attention', reason: 'dark' },
    { key: 'temperature', status: 'attention', reason: 'cold' },
  ]), 'Getting too cold')
  assert.equal(topIssue([{ key: 'watering', status: 'attention', reason: 'needsNow' }]), null)
  assert.equal(topIssue([{ key: 'light', status: 'ok', reason: 'ok' }]), null)
})
