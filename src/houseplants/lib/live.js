// Live probe mode helpers (ESP-005): the hub streams a reading every ~2 s, and
// these turn the raw samples into what the Calibrate and Live Probe pages show.
// Pure functions, so they're unit tested (live.test.js).

export const STEADY_MV = 40 // last 5 samples within this range = the reading has settled
const STALE_AFTER = 15 // seconds without a sample = the stream has stopped
const TRACE_POINTS = 30 // about the last minute

// For traces: zoom to the recent readings, at least 200 mV tall so normal noise
// is a small wiggle rather than a storm, with wetter (lower mV) drawn higher.
function traceScale(values) {
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = Math.max(hi - lo, 200)
  const mid = (lo + hi) / 2
  return v => 50 + ((mid - v) / span) * 100
}

// One channel's view of the live samples ([{ ts, moisture: [{ ch, mv }] }]).
// now is Unix seconds. trace is ready for <Sparkline> (from..to = traceFrom..now).
export function channelView(samples, ch, now) {
  const own = samples
    .map(s => {
      const m = s.moisture.find(x => x.ch === ch)
      return { ts: s.ts, mv: m?.mv, pct: m?.pct ?? null } // pct: from the server, when calibrated
    })
    .filter(s => s.mv != null)
  const latest = own.at(-1) ?? null
  const streaming = Boolean(latest) && now - latest.ts <= STALE_AFTER
  const lastFive = own.slice(-5).map(s => s.mv)
  const steady = streaming && lastFive.length === 5 && Math.max(...lastFive) - Math.min(...lastFive) <= STEADY_MV
  const recent = own.slice(-TRACE_POINTS)
  const y = recent.length ? traceScale(recent.map(s => s.mv)) : null
  return {
    count: own.length,
    latest,
    streaming,
    steady,
    trace: recent.map(s => ({ ts: s.ts, pct: y(s.mv) })),
    traceFrom: recent[0]?.ts ?? now,
  }
}

// Every channel that appears in the samples, in order
export const channelsIn = samples => [...new Set(samples.flatMap(s => s.moisture.map(m => m.ch)))].sort((a, b) => a - b)
