import cors from "cors";
import { timingSafeEqual } from "crypto";
import express from "express";
import { dirname } from "path";
import { fileURLToPath } from "url";
import {
  DAY,
  HOUR,
  dailyLightIntegral,
  downsample,
  findWaterings,
  moisturePct,
  summarize,
  toPctSeries,
} from "./analytics.js";
import db from "./db.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(cors());
app.use(express.json());

// seasons is stored as a JSON string in SQLite; convert in/out
function toRow(seed) {
  return { ...seed, seasons: JSON.stringify(seed.seasons ?? []) };
}
function fromRow(row) {
  if (!row) return null;
  return { ...row, seasons: JSON.parse(row.seasons ?? "[]") };
}

// GET all seeds
app.get("/api/seeds", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM seeds ORDER BY plantType, variety")
    .all();
  res.json(rows.map(fromRow));
});

// POST a new seed
app.post("/api/seeds", (req, res) => {
  const seed = req.body;
  db.prepare(
    `
    INSERT INTO seeds (
      id, plantType, category, seasons, variety, status, dateAdded, vendor,
      itemNumber, link, maturityDays, harvestType, springSowLeadWeeks,
      springTransplantLeadWeeks, fallSowLeadWeeks, preferredSowingType,
      successionWeeks, anticipatedHeight, recommendedSpacing, hrsSun, notes, skipYear
    ) VALUES (
      @id, @plantType, @category, @seasons, @variety, @status, @dateAdded, @vendor,
      @itemNumber, @link, @maturityDays, @harvestType, @springSowLeadWeeks,
      @springTransplantLeadWeeks, @fallSowLeadWeeks, @preferredSowingType,
      @successionWeeks, @anticipatedHeight, @recommendedSpacing, @hrsSun, @notes, @skipYear
    )
  `,
  ).run(toRow(seed));
  res.json(
    fromRow(db.prepare("SELECT * FROM seeds WHERE id = ?").get(seed.id)),
  );
});

// PUT (update) an existing seed
app.put("/api/seeds/:id", (req, res) => {
  const seed = { ...req.body, id: req.params.id };
  db.prepare(
    `
    UPDATE seeds SET
      plantType = @plantType, category = @category, seasons = @seasons,
      variety = @variety, status = @status, dateAdded = @dateAdded, vendor = @vendor,
      itemNumber = @itemNumber, link = @link, maturityDays = @maturityDays,
      harvestType = @harvestType, springSowLeadWeeks = @springSowLeadWeeks,
      springTransplantLeadWeeks = @springTransplantLeadWeeks,
      fallSowLeadWeeks = @fallSowLeadWeeks, preferredSowingType = @preferredSowingType,
      successionWeeks = @successionWeeks, anticipatedHeight = @anticipatedHeight,
      recommendedSpacing = @recommendedSpacing, hrsSun = @hrsSun, notes = @notes,
      skipYear = @skipYear
    WHERE id = @id
  `,
  ).run(toRow(seed));
  res.json(
    fromRow(db.prepare("SELECT * FROM seeds WHERE id = ?").get(seed.id)),
  );
});

// DELETE a seed
app.delete("/api/seeds/:id", (req, res) => {
  db.prepare("DELETE FROM seeds WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});

// ── Sowing Events ─────────────────────────────────────────────────────────────

// Generate event ID: YYMMDD-{seed rowid}-{count within year for this seed}
function generateEventId(seedId, actualSowDate, plannedSowDate) {
  const d =
    actualSowDate || plannedSowDate || new Date().toISOString().split("T")[0];
  const datePart = d.slice(2, 4) + d.slice(5, 7) + d.slice(8, 10);
  const seedRowId =
    db.prepare("SELECT rowid FROM seeds WHERE id = ?").get(seedId)?.rowid ??
    seedId;
  const year = d.slice(0, 4);
  const { n } = db
    .prepare(
      `SELECT COUNT(*) as n FROM sowing_events WHERE seedId = ?
     AND COALESCE(actualSowDate, plannedSowDate) BETWEEN ? AND ?`,
    )
    .get(seedId, `${year}-01-01`, `${year}-12-31`);
  return `${datePart}-${seedRowId}-${n + 1}`;
}

// GET all sowing events (joined with seed variety for display)
app.get("/api/sowing-events", (req, res) => {
  const rows = db
    .prepare(
      `
    SELECT se.*, s.variety, s.plantType, s.maturityDays, s.category
    FROM sowing_events se
    JOIN seeds s ON se.seedId = s.id
    ORDER BY se.actualSowDate DESC
  `,
    )
    .all();
  res.json(rows);
});

// GET sowing events for a specific seed
app.get("/api/sowing-events/seed/:seedId", (req, res) => {
  const rows = db
    .prepare(
      `SELECT se.*, s.maturityDays, s.category FROM sowing_events se
       JOIN seeds s ON se.seedId = s.id
       WHERE se.seedId = ? ORDER BY se.actualSowDate DESC`,
    )
    .all(req.params.seedId);
  res.json(rows);
});

// POST a new sowing event
app.post("/api/sowing-events", (req, res) => {
  const evt = req.body;
  const id = generateEventId(evt.seedId, evt.actualSowDate, evt.plannedSowDate);
  db.prepare(
    `
    INSERT INTO sowing_events
      (id, seedId, plannedSowDate, actualSowDate, emergenceDate, transplantDate,
       sowingMethod, sowingContainer, sowingStatus, notes)
    VALUES
      (@id, @seedId, @plannedSowDate, @actualSowDate, @emergenceDate, @transplantDate,
       @sowingMethod, @sowingContainer, @sowingStatus, @notes)
  `,
  ).run({ ...evt, id });
  res.json(db.prepare("SELECT * FROM sowing_events WHERE id = ?").get(id));
});

// PUT (update) a sowing event — id never changes after creation
app.put("/api/sowing-events/:id", (req, res) => {
  const evt = { ...req.body, id: req.params.id };
  db.prepare(
    `
    UPDATE sowing_events SET
      plannedSowDate = @plannedSowDate, actualSowDate = @actualSowDate,
      emergenceDate = @emergenceDate, transplantDate = @transplantDate,
      sowingMethod = @sowingMethod, sowingContainer = @sowingContainer,
      sowingStatus = @sowingStatus, notes = @notes
    WHERE id = @id
  `,
  ).run(evt);
  res.json(db.prepare("SELECT * FROM sowing_events WHERE id = ?").get(evt.id));
});

// ── Settings ───────────────────────────────────────────────────────────────────

// GET all settings as a flat object { key: value, ... }
app.get("/api/settings", (req, res) => {
  const rows = db.prepare("SELECT key, value FROM settings").all();
  const obj = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  res.json(obj);
});

// PUT one or more settings — body is { key: value, ... }
app.put("/api/settings", (req, res) => {
  const upsert = db.prepare(
    "INSERT INTO settings (key, value) VALUES (@key, @value) ON CONFLICT(key) DO UPDATE SET value = @value",
  );
  const saveAll = db.transaction((entries) => {
    for (const [key, value] of entries) upsert.run({ key, value });
  });
  saveAll(Object.entries(req.body));
  res.json({ ok: true });
});

// ── Tasks ──────────────────────────────────────────────────────────────────────

// GET all pending tasks, joined with seed info for display
app.get("/api/tasks", (req, res) => {
  const rows = db
    .prepare(
      `
    SELECT t.*, s.variety, s.plantType
    FROM tasks t
    JOIN sowing_events se ON t.sowingEventId = se.id
    JOIN seeds s ON se.seedId = s.id
    WHERE t.status = 'Pending'
    ORDER BY t.dueDate ASC
  `,
    )
    .all();
  res.json(rows);
});

// GET tasks for a specific sowing event
app.get("/api/tasks/sowing/:sowingEventId", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM tasks WHERE sowingEventId = ? ORDER BY dueDate ASC")
    .all(req.params.sowingEventId);
  res.json(rows);
});

// POST a new task
app.post("/api/tasks", (req, res) => {
  const task = req.body;
  const id = `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  db.prepare(
    `
    INSERT INTO tasks (id, sowingEventId, category, description, notes, dueDate, status)
    VALUES (@id, @sowingEventId, @category, @description, @notes, @dueDate, @status)
  `,
  ).run({ ...task, id, status: task.status ?? "Pending" });
  res.json(db.prepare("SELECT * FROM tasks WHERE id = ?").get(id));
});

// PUT (update) a task
app.put("/api/tasks/:id", (req, res) => {
  const task = { ...req.body, id: req.params.id };
  db.prepare(
    `
    UPDATE tasks SET
      category = @category, description = @description,
      notes = @notes, dueDate = @dueDate, status = @status
    WHERE id = @id
  `,
  ).run(task);
  res.json(db.prepare("SELECT * FROM tasks WHERE id = ?").get(task.id));
});

// ── Houseplant telemetry ───────────────────────────────────────────────────────
// The ESP32 hub posts raw readings to /api/telemetry. Everything else here is
// for the Houseplants pages. The math lives in analytics.js.

const nowTs = () => Math.floor(Date.now() / 1000);
const newId = (prefix) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const sensorIdFor = (hubId, ch) => `${hubId}-ch${String(ch).padStart(2, "0")}`;
const isCalibrated = (s) => s.dryMv != null && s.wetMv != null && s.dryMv !== s.wetMv;
const inRange = (v, lo, hi) =>
  typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

// Calibrated, smoothed moisture % for one sensor from fromTs onward.
function loadSeries(sensor, fromTs) {
  const rows = db
    .prepare("SELECT ts, mv FROM moisture_readings WHERE sensorId = ? AND ts >= ? ORDER BY ts")
    .all(sensor.id, fromTs);
  return toPctSeries(rows, sensor);
}

// Looks for new waterings in this sensor's readings since fromTs and records them.
function detectWatering(sensor, fromTs) {
  if (!sensor.plantId || !isCalibrated(sensor)) return;
  // Start a little earlier so a jump right at the start of a batch can be
  // compared with the readings before it.
  const series = loadSeries(sensor, fromTs - 3 * HOUR);
  const known = db
    .prepare("SELECT ts FROM watering_events WHERE plantId = ? AND ts >= ?")
    .all(sensor.plantId, fromTs - 6 * HOUR)
    .map((r) => r.ts);
  const insert = db.prepare(
    "INSERT INTO watering_events (id, plantId, ts, source) VALUES (?, ?, ?, 'detected')",
  );
  for (const ts of findWaterings(series, known)) insert.run(newId("water"), sensor.plantId, ts);
}

// After a probe is reassigned or recalibrated its % values change, so throw
// away the waterings it detected before and look through its whole history again.
function redetectWatering(sensor) {
  if (!sensor.plantId) return;
  db.prepare("DELETE FROM watering_events WHERE plantId = ? AND source = 'detected'").run(
    sensor.plantId,
  );
  detectWatering(sensor, 0);
}

// The hub proves who it is with a shared secret in the X-Hub-Key header.
// It lives in an environment variable, NOT the settings table, because
// GET /api/settings hands that whole table to anyone who asks.
function hubKeyMatches(given) {
  const expected = process.env.HUB_KEY;
  if (!expected || typeof given !== "string") return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  // timingSafeEqual: comparison time doesn't leak how many characters matched
  return a.length === b.length && timingSafeEqual(a, b);
}

const upsertHub = db.prepare(`
  INSERT INTO hubs (id, name, firmware, lastSeen) VALUES (@id, @id, @firmware, @lastSeen)
  ON CONFLICT(id) DO UPDATE SET firmware = excluded.firmware, lastSeen = excluded.lastSeen
`);
const insertSensor = db.prepare(
  "INSERT OR IGNORE INTO sensors (id, hubId, channel) VALUES (?, ?, ?)",
);
const insertMoisture = db.prepare(
  "INSERT OR IGNORE INTO moisture_readings (sensorId, ts, mv) VALUES (?, ?, ?)",
);
const insertEnv = db.prepare(
  "INSERT OR IGNORE INTO env_readings (hubId, ts, lux, tempC, rh) VALUES (?, ?, ?, ?, ?)",
);

// Saves one upload. Bad individual values are skipped rather than failing the
// whole batch: otherwise one bad reading would block the hub's backlog forever.
// Returns { inserted, skipped, earliest: { sensorId: first ts in batch } }.
const ingestTelemetry = db.transaction((hubId, firmware, readings, now) => {
  upsertHub.run({ id: hubId, firmware, lastSeen: now });
  let inserted = 0;
  let skipped = 0;
  const earliest = {};
  for (const r of readings) {
    // 1.6e9 = Sept 2020: anything earlier means the hub has no NTP time yet
    if (!Number.isInteger(r?.ts) || r.ts < 1.6e9 || r.ts > now + 300) {
      skipped++;
      continue;
    }
    const lux = inRange(r.lux, 0, 200000) ? r.lux : null;
    const tempC = inRange(r.tempC, -40, 85) ? r.tempC : null;
    const rh = inRange(r.rh, 0, 100) ? r.rh : null;
    if (lux != null || tempC != null || rh != null) {
      inserted += insertEnv.run(hubId, r.ts, lux, tempC, rh).changes;
    }
    for (const m of Array.isArray(r.moisture) ? r.moisture : []) {
      if (!Number.isInteger(m?.ch) || m.ch < 0 || m.ch > 15 || !inRange(m.mv, 0, 4000)) {
        skipped++;
        continue;
      }
      const sensorId = sensorIdFor(hubId, m.ch);
      insertSensor.run(sensorId, hubId, m.ch);
      inserted += insertMoisture.run(sensorId, r.ts, m.mv).changes;
      earliest[sensorId] = Math.min(earliest[sensorId] ?? Infinity, r.ts);
    }
  }
  return { inserted, skipped, earliest };
});

// POST telemetry from a hub (the only route the device uses). See
// .context/PLANT_TELEMETRY_PLAN.md for the body format.
app.post("/api/telemetry", (req, res) => {
  if (!process.env.HUB_KEY) {
    return res.status(503).json({ error: "HUB_KEY is not set on the server" });
  }
  if (!hubKeyMatches(req.get("X-Hub-Key"))) {
    return res.status(401).json({ error: "Bad or missing X-Hub-Key" });
  }
  const { hubId, firmware, readings } = req.body ?? {};
  if (typeof hubId !== "string" || !/^[A-Za-z0-9_-]{1,32}$/.test(hubId)) {
    return res.status(400).json({ error: "hubId must be 1-32 letters, digits, - or _" });
  }
  // A day of 15-minute readings is 96; express.json's 100 kB body limit is the real cap.
  if (!Array.isArray(readings) || readings.length > 1000) {
    return res.status(400).json({ error: "readings must be an array of at most 1000" });
  }
  const fw = typeof firmware === "string" ? firmware.slice(0, 32) : null;
  const { inserted, skipped, earliest } = ingestTelemetry(hubId, fw, readings, nowTs());

  const getSensor = db.prepare("SELECT * FROM sensors WHERE id = ?");
  for (const [sensorId, fromTs] of Object.entries(earliest)) {
    detectWatering(getSensor.get(sensorId), fromTs);
  }
  res.json({ ok: true, inserted, skipped });
});

// Plant + its sensor + the numbers for its card. Uses 30 days of history so a
// slow-drying plant still has its last watering in view for the drying rate.
function plantWithSummary(plant, now) {
  const sensor = db.prepare("SELECT * FROM sensors WHERE plantId = ?").get(plant.id);
  const series = sensor ? loadSeries(sensor, now - 30 * DAY) : [];
  const lastWateredTs = db
    .prepare("SELECT MAX(ts) AS ts FROM watering_events WHERE plantId = ?")
    .get(plant.id).ts;
  return {
    ...plant,
    sensorId: sensor?.id ?? null,
    hubId: sensor?.hubId ?? null,
    calibrated: sensor ? isCalibrated(sensor) : false,
    lastWateredTs,
    ...summarize(series, lastWateredTs, plant.dryThresholdPct, now),
    series,
  };
}

// Thirstiest first: Needs water, Water soon, OK, No data; then fewest days left.
const STATUS_ORDER = { "Needs water": 0, "Water soon": 1, OK: 2, "No data": 3 };

// GET all plants with their current status and a 7-day sparkline
app.get("/api/plants", (req, res) => {
  const now = nowTs();
  const plants = db
    .prepare("SELECT * FROM plants ORDER BY name")
    .all()
    .map((p) => {
      const { series, ...rest } = plantWithSummary(p, now);
      return { ...rest, spark: downsample(series.filter((s) => s.ts >= now - 7 * DAY), 2 * HOUR) };
    });
  plants.sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      (a.daysUntilDry ?? Infinity) - (b.daysUntilDry ?? Infinity),
  );
  res.json(plants);
});

const PLANT_FIELDS = ["name", "species", "location", "notes", "dryThresholdPct", "status"];
function plantFromBody(body) {
  const p = Object.fromEntries(PLANT_FIELDS.map((f) => [f, body[f] ?? null]));
  p.dryThresholdPct = inRange(Number(p.dryThresholdPct), 0, 100) ? Number(p.dryThresholdPct) : 30;
  p.status = p.status || "Active";
  return p;
}

// POST a new plant
app.post("/api/plants", (req, res) => {
  const plant = plantFromBody(req.body ?? {});
  if (!plant.name) return res.status(400).json({ error: "name is required" });
  const id = newId("plant");
  db.prepare(
    `INSERT INTO plants (id, name, species, location, notes, dryThresholdPct, status, dateAdded)
     VALUES (@id, @name, @species, @location, @notes, @dryThresholdPct, @status, @dateAdded)`,
  ).run({ ...plant, id, dateAdded: new Date().toISOString().split("T")[0] });
  res.json(db.prepare("SELECT * FROM plants WHERE id = ?").get(id));
});

// PUT (update) a plant
app.put("/api/plants/:id", (req, res) => {
  const plant = plantFromBody(req.body ?? {});
  if (!plant.name) return res.status(400).json({ error: "name is required" });
  db.prepare(
    `UPDATE plants SET name = @name, species = @species, location = @location, notes = @notes,
       dryThresholdPct = @dryThresholdPct, status = @status
     WHERE id = @id`,
  ).run({ ...plant, id: req.params.id });
  res.json(db.prepare("SELECT * FROM plants WHERE id = ?").get(req.params.id));
});

// DELETE a plant. Its probe goes back to "unassigned"; the probe's raw
// readings are kept because they belong to the sensor, not the plant.
app.delete("/api/plants/:id", (req, res) => {
  db.transaction((id) => {
    db.prepare("UPDATE sensors SET plantId = NULL WHERE plantId = ?").run(id);
    db.prepare("DELETE FROM watering_events WHERE plantId = ?").run(id);
    db.prepare("DELETE FROM plants WHERE id = ?").run(id);
  })(req.params.id);
  res.json({ ok: true });
});

// GET one plant's history for the detail page: moisture %, waterings, and its
// hub's light/temperature/humidity. ?days= (default 14, max 90)
// shortcut: a probe's readings show under whichever plant it is assigned to now, including readings from before it was moved; add assignment history if probes get moved between plants.
app.get("/api/plants/:id/readings", (req, res) => {
  const plant = db.prepare("SELECT * FROM plants WHERE id = ?").get(req.params.id);
  if (!plant) return res.status(404).json({ error: "Plant not found" });
  const now = nowTs();
  const days = Math.min(90, Math.max(1, parseInt(req.query.days) || 14));
  const fromTs = now - days * DAY;
  const summary = plantWithSummary(plant, now);
  delete summary.series; // the moisture below covers the requested window instead
  const sensor = db.prepare("SELECT * FROM sensors WHERE plantId = ?").get(plant.id);
  const env = sensor
    ? db
        .prepare("SELECT ts, lux, tempC, rh FROM env_readings WHERE hubId = ? AND ts >= ? ORDER BY ts")
        .all(sensor.hubId, fromTs)
    : [];
  res.json({
    plant: summary,
    moisture: sensor ? loadSeries(sensor, fromTs) : [],
    waterings: db
      .prepare("SELECT id, ts, source FROM watering_events WHERE plantId = ? AND ts >= ? ORDER BY ts")
      .all(plant.id, fromTs),
    env,
    dli: dailyLightIntegral(env),
  });
});

// POST "I watered it" from the app. Body { ts } is optional (defaults to now).
app.post("/api/plants/:id/watered", (req, res) => {
  if (!db.prepare("SELECT 1 FROM plants WHERE id = ?").get(req.params.id)) {
    return res.status(404).json({ error: "Plant not found" });
  }
  const ts = Number.isInteger(req.body?.ts) ? req.body.ts : nowTs();
  const id = newId("water");
  db.prepare("INSERT INTO watering_events (id, plantId, ts, source) VALUES (?, ?, ?, 'manual')").run(
    id,
    req.params.id,
    ts,
  );
  res.json({ id, plantId: req.params.id, ts, source: "manual" });
});

// GET all hubs, each with its channels and the latest raw reading per channel
// (for the Hub Setup page, where probes get assigned and calibrated)
app.get("/api/hubs", (req, res) => {
  const latestMoisture = db.prepare(
    "SELECT ts, mv FROM moisture_readings WHERE sensorId = ? ORDER BY ts DESC LIMIT 1",
  );
  const latestEnv = db.prepare(
    "SELECT ts, lux, tempC, rh FROM env_readings WHERE hubId = ? ORDER BY ts DESC LIMIT 1",
  );
  const sensorsFor = db.prepare(
    `SELECT s.*, p.name AS plantName FROM sensors s
     LEFT JOIN plants p ON s.plantId = p.id
     WHERE s.hubId = ? ORDER BY s.channel`,
  );
  const hubs = db
    .prepare("SELECT * FROM hubs ORDER BY id")
    .all()
    .map((hub) => ({
      ...hub,
      latestEnv: latestEnv.get(hub.id) ?? null,
      sensors: sensorsFor.all(hub.id).map((s) => {
        const last = latestMoisture.get(s.id);
        return {
          ...s,
          lastTs: last?.ts ?? null,
          lastMv: last?.mv ?? null,
          pct: last ? moisturePct(last.mv, s.dryMv, s.wetMv) : null,
        };
      }),
    }));
  res.json(hubs);
});

// PUT a sensor: assign it to a plant (or null to unassign), set calibration by
// hand, or turn it off. Only the fields sent are changed.
app.put("/api/sensors/:id", (req, res) => {
  const sensor = db.prepare("SELECT * FROM sensors WHERE id = ?").get(req.params.id);
  if (!sensor) return res.status(404).json({ error: "Sensor not found" });
  const body = req.body ?? {};
  const next = { ...sensor };
  if ("plantId" in body) {
    if (body.plantId != null && !db.prepare("SELECT 1 FROM plants WHERE id = ?").get(body.plantId)) {
      return res.status(400).json({ error: "No such plant" });
    }
    next.plantId = body.plantId ?? null;
  }
  for (const f of ["dryMv", "wetMv"]) {
    if (f in body) {
      if (body[f] != null && !inRange(body[f], 0, 4000)) {
        return res.status(400).json({ error: `${f} must be 0-4000 mV` });
      }
      next[f] = body[f] ?? null;
    }
  }
  if ("active" in body) next.active = body.active ? 1 : 0;

  db.transaction(() => {
    // One probe per plant, so the plant's chart has a single source.
    if (next.plantId) {
      db.prepare("UPDATE sensors SET plantId = NULL WHERE plantId = ? AND id != ?").run(next.plantId, next.id);
    }
    db.prepare(
      "UPDATE sensors SET plantId = @plantId, dryMv = @dryMv, wetMv = @wetMv, active = @active WHERE id = @id",
    ).run(next);
    if (next.plantId !== sensor.plantId || next.dryMv !== sensor.dryMv || next.wetMv !== sensor.wetMv) {
      redetectWatering(next);
    }
  })();
  res.json(db.prepare("SELECT * FROM sensors WHERE id = ?").get(next.id));
});

// POST { point: 'dry' | 'wet' } records the probe's current reading as that
// calibration point: hold it in open air for "dry", in a cup of water for "wet".
app.post("/api/sensors/:id/calibrate", (req, res) => {
  const sensor = db.prepare("SELECT * FROM sensors WHERE id = ?").get(req.params.id);
  if (!sensor) return res.status(404).json({ error: "Sensor not found" });
  const point = req.body?.point;
  if (point !== "dry" && point !== "wet") {
    return res.status(400).json({ error: "point must be 'dry' or 'wet'" });
  }
  // Median of the last 3 readings, so one noisy sample doesn't become the calibration
  const recent = db
    .prepare("SELECT ts, mv FROM moisture_readings WHERE sensorId = ? ORDER BY ts DESC LIMIT 3")
    .all(sensor.id);
  if (!recent.length || nowTs() - recent[0].ts > 30 * 60) {
    return res.status(409).json({ error: "No reading in the last 30 minutes. Is the hub online?" });
  }
  const mvs = recent.map((r) => r.mv).sort((a, b) => a - b);
  const next = { ...sensor, [point === "dry" ? "dryMv" : "wetMv"]: mvs[Math.floor(mvs.length / 2)] };
  db.transaction(() => {
    db.prepare("UPDATE sensors SET dryMv = @dryMv, wetMv = @wetMv WHERE id = @id").run(next);
    redetectWatering(next);
  })();
  res.json(db.prepare("SELECT * FROM sensors WHERE id = ?").get(sensor.id));
});

// Nginx serves the frontend in production — Express only handles /api routes

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
