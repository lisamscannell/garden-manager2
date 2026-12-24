// Runs the real server on a throwaway database and talks to it like the hub
// and the app do.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const PORT = 3987
const dir = mkdtempSync(join(tmpdir(), 'garden-test-'))
const env = {
  ...process.env,
  PORT,
  HUB_KEY: 'test-key',
  TURSO_DATABASE_URL: 'file:' + join(dir, 'test.db').replaceAll('\\', '/'),
  TURSO_AUTH_TOKEN: '',
}
const file = name => fileURLToPath(new URL(name, import.meta.url))
const now = () => Math.floor(Date.now() / 1000)
let server

async function api(method, path, body) {
  const res = await fetch(`http://localhost:${PORT}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Hub-Key': 'test-key' },
    body: body && JSON.stringify(body),
  })
  return { status: res.status, body: res.ok ? await res.json() : null }
}
const upload = (readings, extra) => api('POST', '/telemetry', { hubId: 'hub-t', firmware: 't', readings, ...extra })
const reading = (ts, mv) => ({ ts, lux: 100, tempC: 21, rh: 45, moisture: [{ ch: 0, mv }] })

before(async () => {
  // Twice: running it again must be harmless
  for (let i = 0; i < 2; i++) assert.equal(spawnSync(process.execPath, [file('migrate.js')], { env }).status, 0)
  server = spawn(process.execPath, [file('index.js')], { env })
  await new Promise((ready, fail) => {
    server.stdout.once('data', ready)
    server.once('exit', () => fail(new Error('server did not start')))
  })
})
after(async () => {
  const gone = new Promise(r => server.once('exit', r))
  server.kill()
  await gone
  rmSync(dir, { recursive: true, force: true })
})

test('a save with a missing field is refused, not saved as blank', async () => {
  const seed = Object.fromEntries(
    `plantType category variety status dateAdded vendor itemNumber link maturityDays harvestType springSowLeadWeeks
     springTransplantLeadWeeks fallSowLeadWeeks preferredSowingType successionWeeks anticipatedHeight
     recommendedSpacing hrsSun notes skipYear`.split(/\s+/).map(f => [f, 'x']),
  )
  await api('POST', '/seeds', { ...seed, id: 'seed-1', seasons: ['Spring'], skipYear: null })
  const { notes: _notes, ...withoutNotes } = seed
  assert.equal((await api('PUT', '/seeds/seed-1', withoutNotes)).status, 500)
  assert.equal((await api('GET', '/seeds')).body[0].notes, 'x')
})

test('check-ins only carry the plant list after a change', async () => {
  const t = now() - 3600
  const first = (await upload([reading(t, 2000)])).body
  assert.equal(first.inserted, 2) // one moisture row, one light/air row
  assert.deepEqual(first.plants, [])
  assert.equal((await upload([reading(t, 2000)])).body.inserted, 0) // sent again: nothing new
  assert.equal((await upload([])).body.plants, undefined)

  const plant = (await api('POST', '/plants', { name: 'Fern', profileId: 'profile-humid' })).body
  await api('PUT', '/sensors/hub-t-ch00', { plantId: plant.id, dryMv: 2600, wetMv: 1200 })
  assert.equal((await upload([])).body.plants[0].name, 'Fern')
  assert.equal((await upload([])).body.plants, undefined)
  await api('PUT', '/hubs/hub-t', { name: 'Landing' })
  const renamed = (await upload([])).body
  assert.equal(renamed.name, 'Landing')
  assert.equal(renamed.plants.length, 1)
})

test('live samples calibrate a probe and never reach the history', async () => {
  const history = async () => (await api('GET', '/sensors/hub-t-ch00/probe')).body.readings.length
  const before = await history()
  assert.equal((await upload([])).body.liveUntil, 0)
  await api('POST', '/hubs/hub-t/live', { minutes: 5 })
  assert.ok((await upload([])).body.liveUntil > now())
  for (let i = 4; i >= 0; i--) await upload([{ ts: now() - i, moisture: [{ ch: 0, mv: 1300 + i }] }], { live: true })
  assert.ok((await api('GET', '/hubs/hub-t/live')).body.samples.length >= 4)
  assert.equal(Math.round((await api('POST', '/sensors/hub-t-ch00/calibrate', { point: 'wet' })).body.wetMv / 10), 130)
  assert.equal(await history(), before)
  await api('POST', '/hubs/hub-t/live', { minutes: 0 })
  assert.deepEqual((await api('GET', '/hubs/hub-t/live')).body, { liveUntil: 0, samples: [] })
})

test('firmware is published, offered and downloaded only with the hub key', async () => {
  const build = Buffer.alloc(1_200_000, 7)
  build[0] = 0xe9
  const firmware = (method, path, key, body) =>
    fetch(`http://localhost:${PORT}/api/firmware/${path}`, {
      method,
      headers: { 'Content-Type': 'application/octet-stream', ...(key && { 'X-Hub-Key': key }) },
      body,
    })
  const publish = (version, body = build) => firmware('PUT', `hub-ota/${version}`, 'test-key', body)
  const checkIn = async (version, extra) =>
    (await api('POST', '/telemetry', { hubId: 'hub-ota', firmware: version, readings: [], ...extra })).body.update

  assert.equal(await checkIn('0.9.0'), undefined)
  for (const key of [undefined, 'wrong-key']) {
    assert.equal((await firmware('PUT', 'hub-ota/0.10.0', key, build)).status, 401)
    assert.equal((await firmware('GET', 'hub-ota', key)).status, 401)
  }
  assert.equal((await firmware('GET', 'hub-ota', 'test-key')).status, 404) // the refused ones weren't saved
  assert.equal((await publish('0.10.0', Buffer.from('<html>'))).status, 400)
  assert.equal((await publish('latest')).status, 400)
  assert.equal((await publish('0.9.0')).status, 409)
  assert.equal((await publish('0.10.0')).status, 200)

  const md5 = createHash('md5').update(build).digest('hex')
  assert.deepEqual(await checkIn('0.9.0'), { version: '0.10.0', md5, size: build.length })
  const download = await firmware('GET', 'hub-ota', 'test-key')
  assert.match(download.headers.get('Cache-Control'), /no-store/)
  assert.ok(Buffer.from(await download.arrayBuffer()).equals(build))

  const shown = async () => (await api('GET', '/hubs')).body.find(h => h.id === 'hub-ota').update
  assert.equal((await shown()).failed, 0)
  assert.equal(await checkIn('0.9.0', { failedUpdate: md5 }), undefined) // it went back: not offered again
  assert.equal((await shown()).failed, 1)
  assert.equal((await publish('0.10.1')).status, 200) // a new build clears that
  assert.equal((await checkIn('0.9.0')).version, '0.10.1')
  assert.equal(await checkIn('0.10.1'), undefined) // installed
  assert.equal(await checkIn('0.11.0'), undefined) // flashed over USB: never offered an older one
  assert.equal(await shown(), null)
})

test('two copies of one upload record a watering once', async () => {
  const t = now() - 1800
  const batch = [reading(t, 2300), reading(t + 300, 2300), reading(t + 600, 1300), reading(t + 900, 1300)]
  await Promise.all([upload(batch), upload(batch)])
  const [plant] = (await api('GET', '/plants')).body
  const events = (await api('GET', `/plants/${plant.id}/events`)).body
  assert.equal(events.filter(e => e.source === 'detected').length, 1)
})

test('a double tap on "I watered it" is one watering', async () => {
  const [plant] = (await api('GET', '/plants')).body
  const tap = () => api('POST', `/plants/${plant.id}/events`, { type: 'watered' })
  const [a, b] = await Promise.all([tap(), tap()])
  assert.equal(a.body.id, b.body.id)
})
