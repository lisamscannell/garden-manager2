// Creates any missing tables and columns. Safe to run again: it only adds what
// isn't there. `npm run dev` and `npm start` run it first; for the hosted
// database, run `npm run migrate` with its address and token set.
import db, { statement } from './db.js'

const columnsOf = async table => (await db.all(`PRAGMA table_info(${table})`)).map(c => c.name)
// column is its name and type, e.g. 'skipYear INTEGER'
async function addColumn(table, column) {
  if (!(await columnsOf(table)).includes(column.split(' ')[0])) {
    await db.run(`ALTER TABLE ${table} ADD COLUMN ${column}`)
  }
}

await db.run(`
  CREATE TABLE IF NOT EXISTS seeds (
    id                        TEXT PRIMARY KEY,
    plantType                 TEXT NOT NULL,
    category                  TEXT NOT NULL,
    seasons                   TEXT NOT NULL DEFAULT '[]',
    variety                   TEXT NOT NULL,
    status                    TEXT NOT NULL DEFAULT 'In Stock',
    dateAdded                 TEXT,
    vendor                    TEXT NOT NULL,
    itemNumber                TEXT,
    link                      TEXT,
    maturityDays              TEXT,
    harvestType               TEXT,
    springSowLeadWeeks        TEXT,
    springTransplantLeadWeeks TEXT,
    fallSowLeadWeeks          TEXT,
    preferredSowingType       TEXT,
    successionWeeks           TEXT,
    anticipatedHeight         TEXT,
    recommendedSpacing        TEXT,
    hrsSun                    TEXT,
    notes                     TEXT
  )
`)

await db.run(`
  CREATE TABLE IF NOT EXISTS sowing_events (
    id              TEXT PRIMARY KEY,
    seedId          TEXT NOT NULL REFERENCES seeds(id),
    plannedSowDate  TEXT,
    actualSowDate   TEXT,
    emergenceDate   TEXT,
    transplantDate  TEXT,
    sowingMethod    TEXT NOT NULL,
    sowingContainer TEXT,
    sowingStatus    TEXT NOT NULL DEFAULT 'Active',
    notes           TEXT
  )
`)

await db.run(`
  CREATE TABLE IF NOT EXISTS tasks (
    id            TEXT PRIMARY KEY,
    sowingEventId TEXT NOT NULL REFERENCES sowing_events(id),
    category      TEXT NOT NULL,
    description   TEXT,
    notes         TEXT,
    dueDate       TEXT NOT NULL,
    status        TEXT NOT NULL DEFAULT 'Pending'
  )
`)

await db.run(`
  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )
`)

// ── Houseplant telemetry ──────────────────────────────────────────────────────
// An ESP32 "hub" reads up to 16 soil probes plus one light and one temp/humidity
// sensor. Timestamps (ts, lastSeen) are Unix seconds because that is what the
// device sends; the UI turns them into local dates.

// Care profiles are a plant's care plan: when to water and how deeply, the
// light, air and temperature it likes, and how often to feed it. Plants point
// at a profile, so editing a profile changes every plant that uses it
// (ESP-011), and the Care check compares each plant against it (ESP-014).
// A NULL setting means "don't check this".
await db.run(`
  CREATE TABLE IF NOT EXISTS care_profiles (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL UNIQUE,
    description     TEXT,
    dryThresholdPct REAL NOT NULL DEFAULT 30,
    soakToPct       REAL,
    dliMin          REAL,
    dliMax          REAL,
    rhMin           REAL,
    rhMax           REAL,
    tempMinC        REAL,
    tempMaxC        REAL,
    feedEveryWeeks  REAL
  )
`)
for (const col of ['soakToPct REAL', 'rhMin REAL', 'rhMax REAL', 'tempMinC REAL', 'tempMaxC REAL', 'feedEveryWeeks REAL']) {
  await addColumn('care_profiles', col)
}

// Starter profiles. The numbers are general houseplant guidance:
//   dryThresholdPct  ask for water at or below this calibrated %
//   soakToPct        a thorough watering should bring it up to about this %
//   DLI              mol/m²/day (low light ~2-5, bright ~10-20)
//   rhMin/rhMax      relative humidity %, as care guides give it. VPD is derived
//                    from this at the room's temperature, not stored (ESP-015)
//   tempMinC/MaxC    comfortable range (stored in °C, shown in °F)
//   feedEveryWeeks   fertilize this often in the growing season
const STARTERS = [
  ['profile-tropical', 'Tropical foliage', 'Monstera, pothos, philodendron', 35, 85, 4, 10, 40, 60, 18.3, 29.4, 4],
  ['profile-humid', 'Humidity lover', 'Calathea, ferns, peace lily', 45, 90, 2, 6, 55, 75, 18.3, 26.7, 6],
  ['profile-drought', 'Drought tolerant', 'Snake plant, ZZ plant', 15, 80, 3, 12, 30, 50, 15.6, 29.4, 8],
  ['profile-bright', 'Bright-light tree', 'Fiddle leaf fig, rubber plant', 30, 85, 10, 20, 40, 60, 18.3, 29.4, 4],
  ['profile-succulent', 'Succulent or cactus', 'Echeveria, jade, cacti', 10, 80, 12, 30, 20, 40, 10.0, 32.2, 8],
]
// Added only when the table is empty, so deleting or renaming one sticks
if (!(await db.get('SELECT 1 FROM care_profiles'))) {
  const seed = `
    INSERT INTO care_profiles (id, name, description, dryThresholdPct, soakToPct, dliMin, dliMax,
      rhMin, rhMax, tempMinC, tempMaxC, feedEveryWeeks)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  await db.batch(STARTERS.map(row => statement(seed, ...row)))
} else {
  // Dev databases from before ESP-014: give the starters their new settings
  const fill = `
    UPDATE care_profiles SET soakToPct = ?, tempMinC = ?, tempMaxC = ?, feedEveryWeeks = ?
    WHERE id = ? AND soakToPct IS NULL AND tempMinC IS NULL AND feedEveryWeeks IS NULL
  `
  for (const r of STARTERS) await db.run(fill, r[4], r[9], r[10], r[11], r[0])
  // ESP-015: humidity replaced the VPD range. Give the starters theirs, then
  // drop the old columns (dev data only; this never shipped).
  const fillRh = 'UPDATE care_profiles SET rhMin = ?, rhMax = ? WHERE id = ? AND rhMin IS NULL AND rhMax IS NULL'
  for (const r of STARTERS) await db.run(fillRh, r[7], r[8], r[0])
  const profileCols = await columnsOf('care_profiles')
  for (const col of ['vpdMin', 'vpdMax']) {
    if (profileCols.includes(col)) await db.run(`ALTER TABLE care_profiles DROP COLUMN ${col}`)
  }
}

await db.run(`
  CREATE TABLE IF NOT EXISTS plants (
    id        TEXT PRIMARY KEY,
    name      TEXT NOT NULL,
    species   TEXT,
    notes     TEXT,
    status    TEXT NOT NULL DEFAULT 'Active',
    dateAdded TEXT,
    profileId TEXT REFERENCES care_profiles(id)
  )
`)

// Dev databases from before ESP-011 kept targets on each plant. Point those
// plants at the profile they were copied from (or the first one), then drop
// the old per-plant columns. Never shipped, so this only touches dev data.
await addColumn('plants', 'profileId TEXT REFERENCES care_profiles(id)')
const plantCols = await columnsOf('plants')
if (plantCols.includes('careProfile')) {
  await db.run(`
    UPDATE plants SET profileId = COALESCE(
      (SELECT id FROM care_profiles WHERE name = plants.careProfile),
      (SELECT id FROM care_profiles ORDER BY name LIMIT 1))
    WHERE profileId IS NULL
  `)
}
// ESP-016 also dropped the per-plant location: a plant's location is its hub's name
for (const col of ['dryThresholdPct', 'careProfile', 'dliMin', 'dliMax', 'vpdMin', 'vpdMax', 'location']) {
  if (plantCols.includes(col)) await db.run(`ALTER TABLE plants DROP COLUMN ${col}`)
}

// A hub's name is the room it's in ("Landing"), and it doubles as the
// location of every plant whose probe is on it (ESP-016). Until it's named,
// name is just the hub's ID.
await db.run(`
  CREATE TABLE IF NOT EXISTS hubs (
    id       TEXT PRIMARY KEY,
    name     TEXT,
    firmware TEXT,
    lastSeen INTEGER
  )
`)
if ((await columnsOf('hubs')).includes('location')) {
  await db.run('ALTER TABLE hubs DROP COLUMN location')
}

// liveUntil: live probe mode is on until then (Unix seconds, 0 = off).
// screenStale: 1 = something the hub's screen shows has changed, so send its
// plant list with the next check-in instead of waiting for the next reading.
await addColumn('hubs', 'liveUntil INTEGER NOT NULL DEFAULT 0')
await addColumn('hubs', 'screenStale INTEGER NOT NULL DEFAULT 1')

// Live probe mode's samples, kept apart from moisture_readings so dunking a
// probe in water never looks like a watering. moisture is the hub's own JSON,
// [{ ch, mv }]. Starting or stopping live mode clears that hub's rows.
await db.run(`
  CREATE TABLE IF NOT EXISTS live_samples (
    hubId    TEXT NOT NULL,
    ts       INTEGER NOT NULL,
    moisture TEXT NOT NULL,
    PRIMARY KEY (hubId, ts)
  ) WITHOUT ROWID
`)

// One row per hub channel. Created automatically the first time a hub reports
// that channel; plantId stays NULL until someone assigns it on the Hub Setup page.
// dryMv/wetMv are the calibration points: the device only ever sends raw
// millivolts, so recalibrating a probe never needs a firmware change.
await db.run(`
  CREATE TABLE IF NOT EXISTS sensors (
    id      TEXT PRIMARY KEY,
    hubId   TEXT NOT NULL REFERENCES hubs(id),
    channel INTEGER NOT NULL,
    plantId TEXT REFERENCES plants(id),
    dryMv   REAL,
    wetMv   REAL,
    active  INTEGER NOT NULL DEFAULT 1,
    calibratedAt INTEGER,
    UNIQUE (hubId, channel)
  )
`)
// When the dry/wet points last changed (Unix seconds), so the Probe section
// can say "calibrated 3 weeks ago"
await addColumn('sensors', 'calibratedAt INTEGER')

// The primary keys double as the (sensorId, ts) / (hubId, ts) indexes, and they
// make uploads safe to repeat: if the hub re-sends a batch because it never got
// the reply, INSERT OR IGNORE skips rows it already has.
await db.run(`
  CREATE TABLE IF NOT EXISTS moisture_readings (
    sensorId TEXT NOT NULL,
    ts       INTEGER NOT NULL,
    mv       REAL NOT NULL,
    PRIMARY KEY (sensorId, ts)
  ) WITHOUT ROWID
`)

await db.run(`
  CREATE TABLE IF NOT EXISTS env_readings (
    hubId TEXT NOT NULL,
    ts    INTEGER NOT NULL,
    lux   REAL,
    tempC REAL,
    rh    REAL,
    PRIMARY KEY (hubId, ts)
  ) WITHOUT ROWID
`)

// Hub health, one row per upload that carried readings (the hub also checks in
// every minute with no readings; those only update hubs.lastSeen). Optional:
// every column can be NULL if the firmware doesn't send it.
await db.run(`
  CREATE TABLE IF NOT EXISTS hub_status (
    hubId       TEXT NOT NULL,
    ts          INTEGER NOT NULL,
    rssi        INTEGER,
    uptimeS     INTEGER,
    freeHeap    INTEGER,
    buffered    INTEGER,
    resetReason TEXT,
    PRIMARY KEY (hubId, ts)
  ) WITHOUT ROWID
`)

// Everything that happens to a plant: watered, repotted, fertilized, moved,
// pruned, or a free-text note. Shown as markers on the charts. source is
// 'detected' (found in the moisture data) or 'manual' (logged in the app).
await db.run(`
  CREATE TABLE IF NOT EXISTS care_events (
    id      TEXT PRIMARY KEY,
    plantId TEXT NOT NULL REFERENCES plants(id),
    ts      INTEGER NOT NULL,
    type    TEXT NOT NULL,
    source  TEXT NOT NULL,
    note    TEXT
  )
`)
await db.run('CREATE INDEX IF NOT EXISTS idx_care_plant_ts ON care_events (plantId, ts)')

// care_events replaced watering_events before ESPlants shipped; carry over any
// dev data from the older table.
if (await db.get("SELECT 1 FROM sqlite_master WHERE name = 'watering_events'")) {
  await db.batch([
    statement(`INSERT OR IGNORE INTO care_events (id, plantId, ts, type, source)
      SELECT id, plantId, ts, 'watered', source FROM watering_events`),
    statement('DROP TABLE watering_events'),
  ])
}

// Add plannedSowDate to existing databases that predate this column
await addColumn('sowing_events', 'plannedSowDate TEXT')

// Add skipYear to existing databases that predate this column
await addColumn('seeds', 'skipYear INTEGER')
