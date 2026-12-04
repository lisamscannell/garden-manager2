// Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dryIn, duration, hubLabel, listNames, mv, tempF, timeAgo, wifi } from './format.js'

test('timeAgo', () => {
  const now = 1_800_000_000
  assert.equal(timeAgo(now - 30, now), 'just now')
  assert.equal(timeAgo(now - 12 * 60, now), '12 min ago')
  assert.equal(timeAgo(now - 3 * 3600, now), '3 h ago')
  assert.equal(timeAgo(now - 86400 * 4, now), '4 days ago')
})

test('dryIn', () => {
  assert.equal(dryIn(null), null)
  assert.equal(dryIn(0), 'dry now')
  assert.equal(dryIn(0.75), 'dry in 18 h')
  assert.equal(dryIn(1), 'dry in 1 day')
  assert.equal(dryIn(2.46), 'dry in 2.5 days')
  assert.equal(dryIn(6.4), 'dry in 6 days')
})

test('listNames', () => {
  assert.equal(listNames(['Fern']), 'Fern')
  assert.equal(listNames(['Fern', 'Ivy']), 'Fern and Ivy')
  assert.equal(listNames(['A', 'B', 'C']), 'A, B and C')
  assert.equal(listNames(['A', 'B', 'C', 'D', 'E']), 'A, B and 3 others')
})

test('tempF, mv, wifi, duration', () => {
  assert.equal(tempF(21), '70°F')
  assert.equal(tempF(null), null)
  assert.equal(mv(1853.4), '1,853 mV')
  assert.equal(wifi(-58), 'strong (-58 dBm)')
  assert.equal(wifi(-75), 'weak (-75 dBm)')
  assert.equal(duration(5400), '2 h')
  assert.equal(duration(86400 * 3), '3 days')
})

test('hubLabel uses the room name once a hub is named', () => {
  assert.equal(hubLabel('Landing', 'hub-1'), 'the Landing hub')
  assert.equal(hubLabel('hub-1', 'hub-1'), 'ESPlants hub hub-1')
  assert.equal(hubLabel(null, 'hub-1'), 'ESPlants hub hub-1')
})
