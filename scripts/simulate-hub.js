// Fake plant hub: posts realistic readings to /api/telemetry exactly the way the
// ESP32 will, so the Houseplants pages can be built before the hardware arrives.
//
//   npm run sim -- --backfill 30d --setup   a month of history in a few seconds,
//                                          plus demo plants assigned and calibrated
//   npm run sim -- --live                   replays the last day fast (1 day per
//                                          5 min), then keeps going in real time
//   npm run sim -- --backfill 30d --live --setup
//
// Needs the dev server running (npm run dev) and HUB_KEY in .env (see .env.example).
// Other options: --url, --hub, --channels, --replay 1d, --scale 288, --seed, --peak-lux
//
// The model (per probe): moisture decays roughly exponentially at its own rate
// and jumps to 90-95% when "watered", which happens when it drops below that
// plant's threshold, sometimes early, late or missed. It is sent as raw
// millivolts using a per-probe dry/wet pair, so the server's calibration math
// does real work. Light, temperature and humidity follow a daily cycle. Noise,
// ~1% missing probe readings and occasional hub outages exercise the error paths.

import { parseArgs } from 'node:util'

const { values: opt } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:3001' },
    hub: { type: 'string', default: 'hub-1' },
    channels: { type: 'string', default: '10' },
    backfill: { type: 'string' },
    live: { type: 'boolean', default: false },
    replay: { type: 'string', default: '1d' },
    scale: { type: 'string', default: '288' }, // simulated seconds per real second: 288 = 1 day per 5 min
    setup: { type: 'boolean', default: false },
    seed: { type: 'string', default: '1' },
    'peak-lux': { type: 'string', default: '900' },
  },
})

const KEY = process.env.HUB_KEY
if (!KEY) {
  console.error('HUB_KEY is not set. Copy .env.example to .env, or run: HUB_KEY=... node scripts/simulate-hub.js')
  process.exit(1)
}
if (!opt.backfill && !opt.live) {
  console.error('Nothing to do: pass --backfill 30d and/or --live')
  process.exit(1)
}

const HOUR = 3600
const DAY = 86400
const INTERVAL = 15 * 60 // the firmware reads every 15 minutes
const nowTs = () => Math.floor(Date.now() / 1000)
const sleep = ms => new Promise(r => setTimeout(r, ms))
const duration = s => {
  const m = /^(\d+)([dh])$/.exec(s ?? '')
  if (!m) throw new Error(`Bad duration "${s}" (use e.g. 30d or 12h)`)
  return Number(m[1]) * (m[2] === 'd' ? DAY : HOUR)
}

// Seeded random numbers, so the same --seed gives the same plants every run
let seed = Number(opt.seed) >>> 0
function random() {
  seed = (seed + 0x6d2b79f5) >>> 0
  let t = seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const rand = (lo, hi) => lo + random() * (hi - lo)

const DEMO_PLANTS = [
  // name, species, care profile (one of the starter profiles). Their location
  // is the hub's name (ESP-016), which --setup sets to DEMO_ROOM.
  ['Monstera', 'Monstera deliciosa', 'Tropical foliage'],
  ['Pothos', 'Epipremnum aureum', 'Tropical foliage'],
  ['Snake Plant', 'Dracaena trifasciata', 'Drought tolerant'],
  ['Fiddle Leaf Fig', 'Ficus lyrata', 'Bright-light tree'],
  ['Peace Lily', 'Spathiphyllum', 'Humidity lover'],
  ['ZZ Plant', 'Zamioculcas zamiifolia', 'Drought tolerant'],
  ['Calathea', 'Goeppertia orbifolia', 'Humidity lover'],
  ['Spider Plant', 'Chlorophytum comosum', 'Tropical foliage'],
]

const probes = Array.from({ length: Number(opt.channels) }, (_, ch) => {
  const threshold = rand(25, 40)
  return {
    ch,
    dryMv: Math.round(2600 + rand(-150, 150)),
    wetMv: Math.round(1200 + rand(-150, 150)),
    k: rand(0.08, 0.35), // drying constant per day (bigger = thirstier)
    threshold,
    target: threshold + rand(-8, 12), // when she actually notices it this cycle
    pct: rand(40, 90),
    waterAt: null,
  }
})

const hourOf = ts => {
  const d = new Date(ts * 1000)
  return d.getHours() + d.getMinutes() / 60
}

function stepProbe(p, ts) {
  // Exponential drying toward ~3% (a pot never reads perfectly bone dry)
  p.pct = 3 + (p.pct - 3) * Math.exp((-p.k * INTERVAL) / DAY)
  if (p.waterAt == null && p.pct < p.target) {
    // Usually watered within 18 h; ~10% of the time it gets missed for a few days
    p.waterAt = ts + (random() < 0.1 ? rand(36, 72) : rand(0, 18)) * HOUR
  }
  const h = hourOf(ts)
  if (p.waterAt != null && ts >= p.waterAt && h >= 8 && h <= 21) {
    p.pct = rand(90, 95)
    p.waterAt = null
    p.target = p.threshold + rand(-8, 12)
  }
}

const cloudByDay = new Map()
function envReading(ts) {
  const h = hourOf(ts)
  const day = Math.floor(ts / DAY)
  if (!cloudByDay.has(day)) cloudByDay.set(day, rand(0.35, 1))
  // Winter daylight ~7:30-17:00, peaking early afternoon, with passing clouds
  let lux = rand(0, 3)
  if (h > 7.5 && h < 17) {
    const passingCloud = random() < 0.1 ? rand(0.3, 0.7) : 1
    lux = Number(opt['peak-lux']) * Math.sin((Math.PI * (h - 7.5)) / 9.5) * cloudByDay.get(day) * passingCloud
  }
  const daily = Math.cos((2 * Math.PI * (h - 15)) / 24) // +1 at 3 pm, -1 at 3 am
  return {
    lux: Math.round(lux * 10) / 10,
    tempC: Math.round((21 + 2 * daily + rand(-0.3, 0.3)) * 10) / 10,
    rh: Math.round((42.5 - 7.5 * daily + rand(-1, 1)) * 10) / 10, // humidity moves opposite to temperature
  }
}

const probeMv = p => Math.round(p.wetMv + (p.dryMv - p.wetMv) * (1 - p.pct / 100) + rand(-15, 15))

let offlineUntil = 0
// Advances the model one interval. Returns the reading and whether the hub is offline.
function tick(ts) {
  probes.forEach(p => stepProbe(p, ts))
  if (ts >= offlineUntil && random() < 0.003) offlineUntil = ts + rand(1, 6) * HOUR // ~1 outage every 3-4 days
  const moisture = probes
    .filter(() => random() >= 0.01) // ~1% of probe readings go missing
    .map(p => ({ ch: p.ch, mv: probeMv(p) }))
  return { reading: { ts, ...envReading(ts), moisture }, offline: ts < offlineUntil }
}

// extra: optional body fields, e.g. { system: {...} } or { live: true }
async function post(readings, extra = {}) {
  const res = await fetch(`${opt.url}/api/telemetry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Hub-Key': KEY },
    body: JSON.stringify({ hubId: opt.hub, firmware: 'sim-0.1.0', readings, ...extra }),
  })
  if (!res.ok) throw new Error(`POST /api/telemetry ${res.status}: ${await res.text()}`)
  return res.json()
}

async function api(method, path, body) {
  const res = await fetch(`${opt.url}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${method} ${path} ${res.status}: ${await res.text()}`)
  return res.json()
}

// Creates the demo plants (once) and assigns + calibrates their probes with the
// simulator's true dry/wet values. The last two channels are left unassigned
// so the Hub Setup page has something to set up.
const demoCount = Math.min(DEMO_PLANTS.length, probes.length - 2)
let profiles = []

// With --setup, simulated plants are watered around their care profile's
// watering point, so a drought-tolerant plant really does get very dry first.
// Runs before any readings are generated.
async function applyProfileThresholds() {
  profiles = await api('GET', '/api/profiles')
  for (const p of probes.slice(0, demoCount)) {
    const profile = profiles.find(c => c.name === DEMO_PLANTS[p.ch][2])
    if (!profile) continue // renamed or deleted: keep the random threshold
    p.threshold = profile.dryThresholdPct
    p.target = p.threshold + rand(-8, 12)
  }
}

const DEMO_ROOM = 'Living room'

async function setup() {
  // Name the hub after its room, unless someone already has
  const hub = (await api('GET', '/api/hubs')).find(h => h.id === opt.hub)
  if (hub && hub.name === hub.id) await api('PUT', `/api/hubs/${opt.hub}`, { name: DEMO_ROOM })
  const existing = await api('GET', '/api/plants')
  for (const p of probes.slice(0, demoCount)) {
    const [name, species, profileName] = DEMO_PLANTS[p.ch]
    const profileId = (profiles.find(c => c.name === profileName) ?? profiles[0]).id
    const plant =
      existing.find(e => e.name === name) ??
      (await api('POST', '/api/plants', { name, species, profileId }))
    const sensorId = `${opt.hub}-ch${String(p.ch).padStart(2, '0')}`
    await api('PUT', `/api/sensors/${sensorId}`, { plantId: plant.id, dryMv: p.dryMv, wetMv: p.wetMv })
  }
  console.log(`Setup: ${demoCount} plants assigned and calibrated; ${probes.length - demoCount} channels left unassigned`)
}

const replay = duration(opt.replay)
const align = ts => Math.floor(ts / INTERVAL) * INTERVAL
let simTs

if (opt.setup) await applyProfileThresholds()

if (opt.backfill) {
  // With --live, stop short of now so the live replay has a stretch to cover
  const end = opt.live ? nowTs() - replay : nowTs()
  let batch = []
  let posted = 0
  let dropped = 0
  for (simTs = align(end - duration(opt.backfill)); simTs <= end; simTs += INTERVAL) {
    const { reading, offline } = tick(simTs)
    if (offline) dropped++ // backfill treats outages as power cuts: the readings never happened
    else batch.push(reading)
    if (batch.length === 96) {
      posted += (await post(batch)).inserted
      batch = []
    }
  }
  if (batch.length) posted += (await post(batch)).inserted
  console.log(`Backfill: ${posted} rows inserted, ${dropped} readings lost to simulated outages`)
  if (opt.setup) await setup()
}

// Live probe mode, as the firmware will do it: sample every 2 s and send with
// live: true until the server's liveUntil passes (or it sends 0 to stop).
async function liveBurst(until) {
  console.log('Live probe mode on')
  while (until > nowTs()) {
    const moisture = probes.map(p => ({ ch: p.ch, mv: probeMv(p) }))
    try {
      ;({ liveUntil: until } = await post([{ ts: nowTs(), moisture }], { live: true }))
    } catch (e) {
      console.log(`live sample failed: ${e.message}`)
    }
    await sleep(2000)
  }
  console.log('Live probe mode off')
}

// Between readings the firmware checks in every minute (an empty upload) so it
// hears about live mode quickly. Skipped while the simulated hub is offline.
async function waitWithCheckins(ms) {
  const end = Date.now() + ms
  for (;;) {
    await sleep(Math.min(60_000, end - Date.now()))
    if (Date.now() >= end) return
    if (simTs < offlineUntil) continue
    try {
      const { liveUntil } = await post([])
      if (liveUntil) await liveBurst(liveUntil)
    } catch {
      /* server unreachable: try again next minute */
    }
  }
}

const startedAt = nowTs()
const systemInfo = bufferedCount => ({
  rssi: Math.round(rand(-75, -55)),
  uptimeS: nowTs() - startedAt,
  freeHeap: Math.round(rand(180000, 200000)),
  buffered: bufferedCount,
  resetReason: 'POWERON',
})

if (opt.live) {
  if (simTs == null) simTs = align(nowTs() - replay)
  const scale = Number(opt.scale)
  let buffer = [] // like the firmware's RAM ring buffer: holds readings while offline
  let needsSetup = opt.setup && !opt.backfill
  console.log(`Live: ${opt.hub}, 1 reading per ${(INTERVAL / scale).toFixed(1)} s until caught up with real time. Ctrl+C to stop.`)
  for (;;) {
    simTs += INTERVAL
    // Simulated time never runs ahead of the real clock (the server rejects future timestamps)
    await waitWithCheckins(Math.max((INTERVAL * 1000) / scale, (simTs - nowTs()) * 1000))
    const { reading, offline } = tick(simTs)
    buffer = [...buffer, reading].slice(-96) // ~24 h, oldest dropped first
    const stamp = new Date(simTs * 1000).toLocaleString()
    if (offline) {
      console.log(`${stamp}  offline, ${buffer.length} buffered`)
      continue
    }
    try {
      const { inserted, liveUntil } = await post(buffer, { system: systemInfo(buffer.length) })
      const pcts = probes.slice(0, 4).map(p => `${p.pct.toFixed(0)}%`).join(' ')
      console.log(`${stamp}  sent ${buffer.length} (${inserted} rows)  lux ${reading.lux}  ch0-3 ${pcts}`)
      buffer = []
      if (needsSetup) {
        await setup()
        needsSetup = false
      }
      if (liveUntil) await liveBurst(liveUntil)
    } catch (e) {
      console.log(`${stamp}  upload failed, keeping ${buffer.length} buffered: ${e.message}`)
    }
  }
}
