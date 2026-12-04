// Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { areaPath, dayTicks, durationTicks, linePath, linear, nearestIndex, niceDomain, niceTicks } from './scale.js'

test('linear maps and inverts direction', () => {
  const y = linear([0, 100], [200, 0])
  assert.equal(y(0), 200)
  assert.equal(y(100), 0)
  assert.equal(y(25), 150)
})

test('niceTicks picks round steps', () => {
  assert.deepEqual(niceTicks(0, 100, 5), [0, 20, 40, 60, 80, 100])
  assert.deepEqual(niceTicks(66.2, 71.8, 4), [67, 68, 69, 70, 71])
})

test('niceDomain pads to round values', () => {
  assert.deepEqual(niceDomain([66.2, 71.8]), [66, 72])
  assert.deepEqual(niceDomain([]), [0, 1])
})

test('dayTicks lands on local midnights and thins out for long spans', () => {
  const from = new Date(2026, 11, 1, 15).getTime() / 1000
  const week = dayTicks(from, from + 7 * 86400)
  assert.equal(week.length, 7)
  assert.ok(week.every(t => new Date(t * 1000).getHours() === 0))
  assert.ok(dayTicks(from, from + 90 * 86400).length <= 8)
})

test('nearestIndex finds the closest point', () => {
  const pts = [{ ts: 0 }, { ts: 10 }, { ts: 20 }]
  assert.equal(nearestIndex(pts, 4), 0)
  assert.equal(nearestIndex(pts, 16), 2)
  assert.equal(nearestIndex([], 5), -1)
})

test('linePath and areaPath break at gaps', () => {
  const x = v => v
  const y = v => v
  const pts = [{ ts: 0, v: 1 }, { ts: 1, v: 2 }, { ts: 100, v: 3 }]
  assert.equal(linePath(pts, x, y, 10), 'M0.0 1.0L1.0 2.0M100.0 3.0')
  assert.equal(areaPath(pts, x, y, 50, 10).split('Z').length - 1, 2)
})

test('durationTicks counts whole days from watering', () => {
  assert.deepEqual(durationTicks(0, 3.5 * 86400), [0, 86400, 172800, 259200])
  assert.ok(durationTicks(0, 40 * 86400, 6).length <= 7)
})
