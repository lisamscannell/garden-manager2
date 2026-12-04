import Database from 'better-sqlite3'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const db = new Database(join(__dirname, 'garden.db'))

db.exec(`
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

db.exec(`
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

db.exec(`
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

db.exec(`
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
db.exec(`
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
  try {
    db.exec(`ALTER TABLE care_profiles ADD COLUMN ${col}`)
  } catch (_) { /* column already exists */ }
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
if (!db.prepare('SELECT 1 FROM care_profiles').get()) {
  const seed = db.prepare(`
    INSERT INTO care_profiles (id, name, description, dryThresholdPct, soakToPct, dliMin, dliMax,
      rhMin, rhMax, tempMinC, tempMaxC, feedEveryWeeks)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  for (const row of STARTERS) seed.run(...row)
} else {
  // Dev databases from before ESP-014: give the starters their new settings
  const fill = db.prepare(`
    UPDATE care_profiles SET soakToPct = ?, tempMinC = ?, tempMaxC = ?, feedEveryWeeks = ?
    WHERE id = ? AND soakToPct IS NULL AND tempMinC IS NULL AND feedEveryWeeks IS NULL
  `)
  for (const r of STARTERS) fill.run(r[4], r[9], r[10], r[11], r[0])
  // ESP-015: humidity replaced the VPD range. Give the starters theirs, then
  // drop the old columns (dev data only; this never shipped).
  const fillRh = db.prepare('UPDATE care_profiles SET rhMin = ?, rhMax = ? WHERE id = ? AND rhMin IS NULL AND rhMax IS NULL')
  for (const r of STARTERS) fillRh.run(r[7], r[8], r[0])
  const profileCols = db.prepare('PRAGMA table_info(care_profiles)').all().map(c => c.name)
  for (const col of ['vpdMin', 'vpdMax']) {
    if (profileCols.includes(col)) db.exec(`ALTER TABLE care_profiles DROP COLUMN ${col}`)
  }
}

db.exec(`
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
try {
  db.exec('ALTER TABLE plants ADD COLUMN profileId TEXT REFERENCES care_profiles(id)')
} catch (_) { /* column already exists */ }
const plantCols = db.prepare('PRAGMA table_info(plants)').all().map(c => c.name)
if (plantCols.includes('careProfile')) {
  db.exec(`
    UPDATE plants SET profileId = COALESCE(
      (SELECT id FROM care_profiles WHERE name = plants.careProfile),
      (SELECT id FROM care_profiles ORDER BY name LIMIT 1))
    WHERE profileId IS NULL
  `)
}
// ESP-016 also dropped the per-plant location: a plant's location is its hub's name
for (const col of ['dryThresholdPct', 'careProfile', 'dliMin', 'dliMax', 'vpdMin', 'vpdMax', 'location']) {
  if (plantCols.includes(col)) db.exec(`ALTER TABLE plants DROP COLUMN ${col}`)
}

// A hub's name is the room it's in ("Landing"), and it doubles as the
// location of every plant whose probe is on it (ESP-016). Until it's named,
// name is just the hub's ID.
db.exec(`
  CREATE TABLE IF NOT EXISTS hubs (
    id       TEXT PRIMARY KEY,
    name     TEXT,
    firmware TEXT,
    lastSeen INTEGER
  )
`)
if (db.prepare('PRAGMA table_info(hubs)').all().some(c => c.name === 'location')) {
  db.exec('ALTER TABLE hubs DROP COLUMN location')
}

// One row per hub channel. Created automatically the first time a hub reports
// that channel; plantId stays NULL until someone assigns it on the Hub Setup page.
// dryMv/wetMv are the calibration points: the device only ever sends raw
// millivolts, so recalibrating a probe never needs a firmware change.
db.exec(`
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
try {
  db.exec('ALTER TABLE sensors ADD COLUMN calibratedAt INTEGER')
} catch (_) { /* column already exists */ }

// The primary keys double as the (sensorId, ts) / (hubId, ts) indexes, and they
// make uploads safe to repeat: if the hub re-sends a batch because it never got
// the reply, INSERT OR IGNORE skips rows it already has.
db.exec(`
  CREATE TABLE IF NOT EXISTS moisture_readings (
    sensorId TEXT NOT NULL,
    ts       INTEGER NOT NULL,
    mv       REAL NOT NULL,
    PRIMARY KEY (sensorId, ts)
  ) WITHOUT ROWID
`)

db.exec(`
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
db.exec(`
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
db.exec(`
  CREATE TABLE IF NOT EXISTS care_events (
    id      TEXT PRIMARY KEY,
    plantId TEXT NOT NULL REFERENCES plants(id),
    ts      INTEGER NOT NULL,
    type    TEXT NOT NULL,
    source  TEXT NOT NULL,
    note    TEXT
  )
`)
db.exec('CREATE INDEX IF NOT EXISTS idx_care_plant_ts ON care_events (plantId, ts)')

// care_events replaced watering_events before ESPlants shipped; carry over any
// dev data from the older table.
if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'watering_events'").get()) {
  db.exec(`
    INSERT OR IGNORE INTO care_events (id, plantId, ts, type, source)
      SELECT id, plantId, ts, 'watered', source FROM watering_events;
    DROP TABLE watering_events;
  `)
}

// Add plannedSowDate to existing databases that predate this column
try {
  db.exec('ALTER TABLE sowing_events ADD COLUMN plannedSowDate TEXT')
} catch (_) { /* column already exists */ }

// Add skipYear to existing databases that predate this column
try {
  db.exec('ALTER TABLE seeds ADD COLUMN skipYear INTEGER')
} catch (_) { /* column already exists */ }

export default db
