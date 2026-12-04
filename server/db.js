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

db.exec(`
  CREATE TABLE IF NOT EXISTS plants (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    species         TEXT,
    location        TEXT,
    notes           TEXT,
    dryThresholdPct REAL NOT NULL DEFAULT 30,
    status          TEXT NOT NULL DEFAULT 'Active',
    dateAdded       TEXT
  )
`)

db.exec(`
  CREATE TABLE IF NOT EXISTS hubs (
    id       TEXT PRIMARY KEY,
    name     TEXT,
    location TEXT,
    firmware TEXT,
    lastSeen INTEGER
  )
`)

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
    UNIQUE (hubId, channel)
  )
`)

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

db.exec(`
  CREATE TABLE IF NOT EXISTS watering_events (
    id      TEXT PRIMARY KEY,
    plantId TEXT NOT NULL REFERENCES plants(id),
    ts      INTEGER NOT NULL,
    source  TEXT NOT NULL
  )
`)
db.exec('CREATE INDEX IF NOT EXISTS idx_watering_plant_ts ON watering_events (plantId, ts)')

// Add plannedSowDate to existing databases that predate this column
try {
  db.exec('ALTER TABLE sowing_events ADD COLUMN plannedSowDate TEXT')
} catch (_) { /* column already exists */ }

// Add skipYear to existing databases that predate this column
try {
  db.exec('ALTER TABLE seeds ADD COLUMN skipYear INTEGER')
} catch (_) { /* column already exists */ }

export default db
