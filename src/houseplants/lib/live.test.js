// Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { channelView, channelsIn } from './live.js'

const sample = (ts, readings) => ({ ts, moisture: Object.entries(readings).map(([ch, mv]) => ({ ch: Number(ch), mv })) })

test('channelView: steady once 5 recent samples agree', () => {
  const now = 1000
  const samples = [990, 992, 994, 996, 998].map((ts, i) => sample(ts, { 0: 1800 + i * 5, 1: 2400 + (i % 2) * 120 }))
  const ch0 = channelView(samples, 0, now)
  assert.equal(ch0.latest.mv, 1820)
  assert.equal(ch0.streaming, true)
  assert.equal(ch0.steady, true)
  assert.equal(ch0.trace.length, 5)
  assert.equal(channelView(samples, 1, now).steady, false) // jumping 120 mV: still settling
})

test('channelView: stopped stream and missing channel', () => {
  const samples = [sample(900, { 0: 1800 })]
  assert.equal(channelView(samples, 0, 1000).streaming, false)
  assert.equal(channelView(samples, 5, 1000).latest, null)
})

test('channelsIn lists every channel once, in order', () => {
  assert.deepEqual(channelsIn([sample(1, { 3: 1, 0: 2 }), sample(2, { 0: 3, 9: 4 })]), [0, 3, 9])
})
