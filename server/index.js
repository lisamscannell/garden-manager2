import { createHash, timingSafeEqual } from "crypto";
import express from "express";
import { dirname } from "path";
import { fileURLToPath } from "url";
import {
  DAY,
  HOUR,
  buildCycles,
  careCheck,
  dailyEnvironment,
  dailyLightIntegral,
  vpdKpa,
  downsample,
  findWaterings,
  moisturePct,
  readingNoise,
  localDay,
  summarize,
  toPctSeries,
  vpdBandFromRh,
} from "./analytics.js";
import db, { statement } from "./db.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

const app = express();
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
app.get("/api/seeds", async (req, res) => {
  const rows = await db.all("SELECT * FROM seeds ORDER BY plantType, variety");
  res.json(rows.map(fromRow));
});

// POST a new seed
app.post("/api/seeds", async (req, res) => {
  const seed = req.body;
  await db.run(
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
    toRow(seed),
  );
  res.json(fromRow(await db.get("SELECT * FROM seeds WHERE id = ?", seed.id)));
});

// PUT (update) an existing seed
app.put("/api/seeds/:id", async (req, res) => {
  const seed = { ...req.body, id: req.params.id };
  await db.run(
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
    toRow(seed),
  );
  res.json(fromRow(await db.get("SELECT * FROM seeds WHERE id = ?", seed.id)));
});

// DELETE a seed
app.delete("/api/seeds/:id", async (req, res) => {
  await db.run("DELETE FROM seeds WHERE id = ?", req.params.id);
  res.json({ ok: true });
});

// ── Sowing Events ─────────────────────────────────────────────────────────────

// Generate event ID: YYMMDD-{seed rowid}-{count within year for this seed}
async function generateEventId(seedId, actualSowDate, plannedSowDate) {
  const d = actualSowDate || plannedSowDate || new Date().toISOString().split("T")[0];
  const datePart = d.slice(2, 4) + d.slice(5, 7) + d.slice(8, 10);
  const seedRowId = (await db.get("SELECT rowid FROM seeds WHERE id = ?", seedId))?.rowid ?? seedId;
  const year = d.slice(0, 4);
  const { n } = await db.get(
    `SELECT COUNT(*) as n FROM sowing_events WHERE seedId = ?
     AND COALESCE(actualSowDate, plannedSowDate) BETWEEN ? AND ?`,
    seedId,
    `${year}-01-01`,
    `${year}-12-31`,
  );
  return `${datePart}-${seedRowId}-${n + 1}`;
}

// GET all sowing events (joined with seed variety for display)
app.get("/api/sowing-events", async (req, res) => {
  const rows = await db.all(`
    SELECT se.*, s.variety, s.plantType, s.maturityDays, s.category
    FROM sowing_events se
    JOIN seeds s ON se.seedId = s.id
    ORDER BY se.actualSowDate DESC
  `);
  res.json(rows);
});

// GET sowing events for a specific seed
app.get("/api/sowing-events/seed/:seedId", async (req, res) => {
  const rows = await db.all(
    `SELECT se.*, s.maturityDays, s.category FROM sowing_events se
       JOIN seeds s ON se.seedId = s.id
       WHERE se.seedId = ? ORDER BY se.actualSowDate DESC`,
    req.params.seedId,
  );
  res.json(rows);
});

// POST a new sowing event
app.post("/api/sowing-events", async (req, res) => {
  const evt = req.body;
  const id = await generateEventId(evt.seedId, evt.actualSowDate, evt.plannedSowDate);
  await db.run(
    `
    INSERT INTO sowing_events
      (id, seedId, plannedSowDate, actualSowDate, emergenceDate, transplantDate,
       sowingMethod, sowingContainer, sowingStatus, notes)
    VALUES
      (@id, @seedId, @plannedSowDate, @actualSowDate, @emergenceDate, @transplantDate,
       @sowingMethod, @sowingContainer, @sowingStatus, @notes)
  `,
    { ...evt, id },
  );
  res.json(await db.get("SELECT * FROM sowing_events WHERE id = ?", id));
});

// PUT (update) a sowing event — id never changes after creation
app.put("/api/sowing-events/:id", async (req, res) => {
  const evt = { ...req.body, id: req.params.id };
  await db.run(
    `
    UPDATE sowing_events SET
      plannedSowDate = @plannedSowDate, actualSowDate = @actualSowDate,
      emergenceDate = @emergenceDate, transplantDate = @transplantDate,
      sowingMethod = @sowingMethod, sowingContainer = @sowingContainer,
      sowingStatus = @sowingStatus, notes = @notes
    WHERE id = @id
  `,
    evt,
  );
  res.json(await db.get("SELECT * FROM sowing_events WHERE id = ?", evt.id));
});

// ── Settings ───────────────────────────────────────────────────────────────────

// GET all settings as a flat object { key: value, ... }
app.get("/api/settings", async (req, res) => {
  const rows = await db.all("SELECT key, value FROM settings");
  const obj = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  res.json(obj);
});

// PUT one or more settings — body is { key: value, ... }
app.put("/api/settings", async (req, res) => {
  const upsert =
    "INSERT INTO settings (key, value) VALUES (@key, @value) ON CONFLICT(key) DO UPDATE SET value = @value";
  await db.batch(Object.entries(req.body).map(([key, value]) => statement(upsert, { key, value })));
  res.json({ ok: true });
});

// ── Tasks ──────────────────────────────────────────────────────────────────────

// GET all pending tasks, joined with seed info for display
app.get("/api/tasks", async (req, res) => {
  const rows = await db.all(`
    SELECT t.*, s.variety, s.plantType
    FROM tasks t
    JOIN sowing_events se ON t.sowingEventId = se.id
    JOIN seeds s ON se.seedId = s.id
    WHERE t.status = 'Pending'
    ORDER BY t.dueDate ASC
  `);
  res.json(rows);
});

// GET tasks for a specific sowing event
app.get("/api/tasks/sowing/:sowingEventId", async (req, res) => {
  const rows = await db.all(
    "SELECT * FROM tasks WHERE sowingEventId = ? ORDER BY dueDate ASC",
    req.params.sowingEventId,
  );
  res.json(rows);
});

// POST a new task
app.post("/api/tasks", async (req, res) => {
  const task = req.body;
  const id = `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  await db.run(
    `
    INSERT INTO tasks (id, sowingEventId, category, description, notes, dueDate, status)
    VALUES (@id, @sowingEventId, @category, @description, @notes, @dueDate, @status)
  `,
    { ...task, id, status: task.status ?? "Pending" },
  );
  res.json(await db.get("SELECT * FROM tasks WHERE id = ?", id));
});

// PUT (update) a task
app.put("/api/tasks/:id", async (req, res) => {
  const task = { ...req.body, id: req.params.id };
  await db.run(
    `
    UPDATE tasks SET
      category = @category, description = @description,
      notes = @notes, dueDate = @dueDate, status = @status
    WHERE id = @id
  `,
    task,
  );
  res.json(await db.get("SELECT * FROM tasks WHERE id = ?", task.id));
});

// ── Houseplant telemetry ───────────────────────────────────────────────────────
// The ESP32 hub posts raw readings to /api/telemetry. Everything else here is
// for the Houseplants pages. The math lives in analytics.js.

const nowTs = () => Math.floor(Date.now() / 1000);
const newId = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const sensorIdFor = (hubId, ch) => `${hubId}-ch${String(ch).padStart(2, "0")}`;
const isCalibrated = (s) => s.dryMv != null && s.wetMv != null && s.dryMv !== s.wetMv;
const inRange = (v, lo, hi) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

// Calibrated, smoothed moisture % for one sensor from fromTs onward.
async function loadSeries(sensor, fromTs) {
  const rows = await db.all(
    "SELECT ts, mv FROM moisture_readings WHERE sensorId = ? AND ts >= ? ORDER BY ts",
    sensor.id,
    fromTs,
  );
  return toPctSeries(rows, sensor);
}

// Statements that record the waterings found in this sensor's readings since
// fromTs. redo: ignore the ones detected before, because they're being replaced.
async function wateringInserts(sensor, fromTs, redo = false) {
  if (!sensor.plantId || !isCalibrated(sensor)) return [];
  // Start a little earlier so a jump right at the start of a batch can be
  // compared with the readings before it.
  const series = await loadSeries(sensor, fromTs - 3 * HOUR);
  const events = await db.all(
    "SELECT ts, source FROM care_events WHERE plantId = ? AND type = 'watered' AND ts >= ?",
    sensor.plantId,
    fromTs - 6 * HOUR,
  );
  const known = events.filter((e) => !redo || e.source !== "detected").map((e) => e.ts);
  // NOT EXISTS: if the hub sends the same upload twice at once, both could find
  // the same watering, and it should still be recorded once.
  return findWaterings(series, known).map((ts) =>
    statement(
      `INSERT INTO care_events (id, plantId, ts, type, source)
       SELECT @id, @plantId, @ts, 'watered', 'detected'
       WHERE NOT EXISTS (SELECT 1 FROM care_events WHERE plantId = @plantId AND type = 'watered' AND ts = @ts)`,
      { id: newId("water"), plantId: sensor.plantId, ts },
    ),
  );
}

// After a probe is reassigned or recalibrated its % values change, so throw
// away the waterings it detected before and look through its whole history again.
async function redetectWatering(sensor) {
  if (!sensor.plantId) return [];
  return [
    statement("DELETE FROM care_events WHERE plantId = ? AND type = 'watered' AND source = 'detected'", sensor.plantId),
    ...(await wateringInserts(sensor, 0, true)),
  ];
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

// For the routes only the hub (or someone publishing its firmware) may use
function requireHubKey(req, res, next) {
  if (!process.env.HUB_KEY) {
    return res.status(503).json({ error: "HUB_KEY is not set on the server" });
  }
  if (!hubKeyMatches(req.get("X-Hub-Key"))) {
    return res.status(401).json({ error: "Bad or missing X-Hub-Key" });
  }
  next();
}
const isHubId = (v) => typeof v === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(v);

const upsertHub = (id, firmware, lastSeen) =>
  statement(
    `INSERT INTO hubs (id, name, firmware, lastSeen) VALUES (@id, @id, @firmware, @lastSeen)
     ON CONFLICT(id) DO UPDATE SET firmware = excluded.firmware, lastSeen = excluded.lastSeen`,
    { id, firmware, lastSeen },
  );

// The hub's screen gets its plant list with each 15-minute upload. Working it
// out reads 30 days of history, too much to repeat at every one-minute check-in.
// So when something the screen shows changes, this has the next check-in send it.
const markScreensStale = () => db.run("UPDATE hubs SET screenStale = 1");

// Optional hub health block: { rssi, uptimeS, freeHeap, buffered, resetReason }.
// Anything missing or out of range is stored as NULL.
function hubStatusFromBody(hubId, ts, sys) {
  const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
  return {
    hubId,
    ts,
    rssi: int(sys?.rssi, -120, 0),
    uptimeS: int(sys?.uptimeS, 0, 2 ** 31),
    freeHeap: int(sys?.freeHeap, 0, 2 ** 31),
    buffered: int(sys?.buffered, 0, 100000),
    resetReason: typeof sys?.resetReason === "string" ? sys.resetReason.slice(0, 32) : null,
  };
}

// Live probe mode: the app asks a hub to sample every couple of seconds for a
// few minutes (dip a probe in water and watch it move). The samples go in their
// own table: in the history, dunking a probe would show up as a watering. They
// can't be kept in memory, because on Vercel the hub and the app may be talking
// to different copies of this server.
const liveUntil = (hub) => (hub?.liveUntil > nowTs() ? hub.liveUntil : 0);
const getHub = (id) => db.get("SELECT * FROM hubs WHERE id = ?", id);
// The last 300 samples since fromTs, oldest first
async function liveSamples(hubId, fromTs = 0) {
  const rows = await db.all(
    "SELECT ts, moisture FROM live_samples WHERE hubId = ? AND ts >= ? ORDER BY ts DESC LIMIT 300",
    hubId,
    fromTs,
  );
  return rows.reverse().map((r) => ({ ts: r.ts, moisture: JSON.parse(r.moisture) }));
}

// Saves one upload. Bad individual values are skipped rather than failing the
// whole batch: otherwise one bad reading would block the hub's backlog forever.
// Each table's rows go in as one JSON list, so a day's backlog is still a
// handful of statements. Returns { inserted, skipped, sendScreen, earliest:
// { sensorId: first ts in batch } }.
async function ingestTelemetry(hubId, firmware, readings, system, now) {
  let skipped = 0;
  const env = [];
  const moisture = [];
  const channels = new Map(); // sensorId -> channel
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
    if (lux != null || tempC != null || rh != null) env.push([hubId, r.ts, lux, tempC, rh]);
    for (const m of Array.isArray(r.moisture) ? r.moisture : []) {
      if (!Number.isInteger(m?.ch) || m.ch < 0 || m.ch > 15 || !inRange(m.mv, 0, 4000)) {
        skipped++;
        continue;
      }
      const sensorId = sensorIdFor(hubId, m.ch);
      channels.set(sensorId, m.ch);
      moisture.push([sensorId, r.ts, m.mv]);
      earliest[sensorId] = Math.min(earliest[sensorId] ?? Infinity, r.ts);
    }
  }

  const statements = [
    upsertHub(hubId, firmware, now),
    // Changes a row only if the screen was out of date. Cleared before the list
    // is worked out, so a change made meanwhile still gets sent next time.
    statement("UPDATE hubs SET screenStale = 0 WHERE id = ? AND screenStale = 1", hubId),
  ];
  // ->> takes a value out of the JSON
  if (env.length) {
    statements.push(
      statement(
        `INSERT OR IGNORE INTO env_readings (hubId, ts, lux, tempC, rh)
         SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4 FROM json_each(?)`,
        JSON.stringify(env),
      ),
    );
  }
  if (moisture.length) {
    statements.push(
      statement(
        `INSERT OR IGNORE INTO moisture_readings (sensorId, ts, mv)
         SELECT value ->> 0, value ->> 1, value ->> 2 FROM json_each(?)`,
        JSON.stringify(moisture),
      ),
    );
  }
  const readingInserts = statements.length;
  for (const [id, ch] of channels) {
    statements.push(statement("INSERT OR IGNORE INTO sensors (id, hubId, channel) VALUES (?, ?, ?)", id, hubId, ch));
  }
  if (readings.length) {
    statements.push(
      statement(
        `INSERT OR IGNORE INTO hub_status (hubId, ts, rssi, uptimeS, freeHeap, buffered, resetReason)
         VALUES (@hubId, @ts, @rssi, @uptimeS, @freeHeap, @buffered, @resetReason)`,
        hubStatusFromBody(hubId, now, system),
      ),
    );
  }
  const results = await db.batch(statements);
  return {
    inserted: results.slice(2, readingInserts).reduce((n, r) => n + r.rowsAffected, 0),
    skipped,
    sendScreen: readings.length > 0 || results[1].rowsAffected > 0,
    earliest,
  };
}

// POST telemetry from a hub. See
// docs/esplants/PLAN.md for the body format.
app.post("/api/telemetry", requireHubKey, async (req, res) => {
  const { hubId, firmware, readings, system, failedUpdate } = req.body ?? {};
  if (!isHubId(hubId)) {
    return res.status(400).json({ error: "hubId must be 1-32 letters, digits, - or _" });
  }
  // A day of 15-minute readings is 96; express.json's 100 kB body limit is the real cap.
  if (!Array.isArray(readings) || readings.length > 1000) {
    return res.status(400).json({ error: "readings must be an array of at most 1000" });
  }
  const fw = typeof firmware === "string" ? firmware.slice(0, 32) : null;
  const now = nowTs();

  // Live samples: kept for the Live Probe page, never added to the history.
  if (req.body.live === true) {
    const samples = readings
      .filter((r) => Number.isInteger(r?.ts) && Array.isArray(r.moisture))
      .map((r) =>
        statement(
          "INSERT OR REPLACE INTO live_samples (hubId, ts, moisture) VALUES (?, ?, ?)",
          hubId,
          r.ts,
          JSON.stringify(r.moisture.filter((m) => Number.isInteger(m?.ch) && inRange(m.mv, 0, 4000))),
        ),
      );
    await db.batch([upsertHub(hubId, fw, now), ...samples]);
    return res.json({ ok: true, liveUntil: liveUntil(await getHub(hubId)) });
  }

  // An empty readings array is a check-in: it updates lastSeen and lets the
  // hub find out about live mode within a minute instead of 15.
  const { inserted, skipped, sendScreen, earliest } = await ingestTelemetry(hubId, fw, readings, system, now);

  const found = await Promise.all(
    Object.entries(earliest).map(async ([sensorId, fromTs]) =>
      wateringInserts(await db.get("SELECT * FROM sensors WHERE id = ?", sensorId), fromTs),
    ),
  );
  if (found.flat().length) await db.batch(found.flat());

  // The hub went back to its old firmware because this build didn't work
  if (typeof failedUpdate === "string") {
    await db.run("UPDATE hub_firmware SET failed = 1 WHERE hubId = ? AND md5 = ? AND failed = 0", hubId, failedUpdate);
  }
  const hub = await getHub(hubId);
  const update = await waitingUpdate(hub);
  res.json({
    ok: true,
    now, // the hub sets its clock from this if internet time (NTP) doesn't answer
    inserted,
    skipped,
    liveUntil: liveUntil(hub),
    name: hub.name,
    // For the hub's screen. Left out when nothing changed: the hub then keeps
    // showing the list it has.
    ...(sendScreen && { plants: await hubScreen(hubId, now) }),
    ...(update && !update.failed && { update: { version: update.version, md5: update.md5, size: update.size } }),
  });
});

// ── Hub firmware updates (ESP-026) ────────────────────────────────────────────
// `npm run firmware:publish` uploads a build here, the hub hears about it in the
// reply to its next check-in, downloads it and installs it.

// "0.10.0" is newer than "0.9.0": numeric compares the parts as numbers
const isNewer = (a, b) => a.localeCompare(b, "en", { numeric: true }) > 0;

// The published build if it's newer than what the hub runs, else null. Never an
// older one: a hub flashed over USB with something newer must keep it. Runs at
// every check-in, so it must not read the file itself.
async function waitingUpdate(hub) {
  const build = await db.get(
    "SELECT version, md5, size, publishedAt, failed FROM hub_firmware WHERE hubId = ?",
    hub.id,
  );
  return build && hub.firmware && isNewer(build.version, hub.firmware) ? build : null;
}

// PUT a build as the raw .bin file, replacing the one before. The key is checked
// before the body is read. 1,966,080 bytes is the hub's program slot
// (min_spiffs.csv); Vercel's own limit is 4.5 MB.
app.put(
  "/api/firmware/:hubId/:version",
  requireHubKey,
  express.raw({ type: "application/octet-stream", limit: 1966080 }),
  async (req, res) => {
    const { hubId, version } = req.params;
    if (!isHubId(hubId) || !/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version)) {
      return res.status(400).json({ error: "Needs a hub ID and a version like 1.2.3" });
    }
    // Every ESP32 program file starts with the byte E9
    if (!Buffer.isBuffer(req.body) || req.body[0] !== 0xe9) {
      return res.status(400).json({ error: "That isn't an ESP32 firmware file" });
    }
    const hub = await getHub(hubId);
    if (hub?.firmware && !isNewer(version, hub.firmware)) {
      return res.status(409).json({ error: `${hubId} already runs ${hub.firmware}; publish a higher version` });
    }
    const md5 = createHash("md5").update(req.body).digest("hex");
    await db.run(
      `INSERT OR REPLACE INTO hub_firmware (hubId, version, md5, size, publishedAt, data)
       VALUES (@hubId, @version, @md5, @size, @publishedAt, @data)`,
      { hubId, version, md5, size: req.body.length, publishedAt: nowTs(), data: req.body },
    );
    res.json({ ok: true, version, md5, size: req.body.length });
  },
);

// GET the build, for the hub. no-store: the file contains the hub key, so no
// cache along the way may keep a copy.
app.get("/api/firmware/:hubId", requireHubKey, async (req, res) => {
  const build = await db.get("SELECT data FROM hub_firmware WHERE hubId = ?", req.params.hubId);
  if (!build) return res.status(404).json({ error: "No firmware published for this hub" });
  res.set("Cache-Control", "private, no-store").type("application/octet-stream").send(Buffer.from(build.data));
});

// Plant + its sensor + the numbers for its card. Uses 30 days of history so a
// slow-drying plant still has its last watering in view for the drying rate.
async function plantWithSummary(plant, now) {
  const sensor = await db.get("SELECT * FROM sensors WHERE plantId = ?", plant.id);
  const series = sensor ? await loadSeries(sensor, now - 30 * DAY) : [];
  const lastWateredTs = (
    await db.get("SELECT MAX(ts) AS ts FROM care_events WHERE plantId = ? AND type = 'watered'", plant.id)
  ).ts;
  const summary = summarize(series, lastWateredTs, plant.dryThresholdPct, now);
  // Note: summary.status is the watering status (Needs water, OK...), which
  // replaces the plants.status column (Active) in what the API sends.
  return {
    ...plant,
    sensorId: sensor?.id ?? null,
    hubId: sensor?.hubId ?? null,
    calibrated: sensor ? isCalibrated(sensor) : false,
    lastWateredTs,
    ...summary,
    careCheck: await careCheckFor(plant, sensor, series, summary.status, now),
    series,
  };
}

// The Care check (ESP-014): this plant against its profile, from its last
// 30 days of moisture, its hub's last 7 full days, and its care log.
async function careCheckFor(plant, sensor, series, status, now) {
  if (!sensor || !isCalibrated(sensor)) return [];
  const waterings = (
    await db.all(
      "SELECT ts FROM care_events WHERE plantId = ? AND type = 'watered' AND ts >= ? ORDER BY ts",
      plant.id,
      now - 30 * DAY,
    )
  ).map((r) => r.ts);
  const cycles = buildCycles(series, waterings, [], plant.dryThresholdPct);
  const lastCycle = cycles.filter((c) => !c.current).at(-1) ?? null;
  // Judge the latest watering once its peak is in (3 h after), else the one before
  const current = cycles.find((c) => c.current);
  const soakCycle = current?.points.length && now - current.startTs >= 3 * HOUR ? current : lastCycle;
  const envDays = dailyEnvironment(
    await db.all(
      "SELECT ts, lux, tempC, rh FROM env_readings WHERE hubId = ? AND ts >= ? ORDER BY ts",
      sensor.hubId,
      now - 8 * DAY,
    ),
  )
    .filter((d) => d.coverageH >= 20) // full days only, so an outage doesn't skew it
    .slice(-7);
  const lastFedTs = (
    await db.get("SELECT MAX(ts) AS ts FROM care_events WHERE plantId = ? AND type = 'fertilized'", plant.id)
  ).ts;
  return careCheck({
    profile: plant,
    status,
    lastCycle,
    soakCycle,
    envDays,
    lastFedTs,
    nowTs: now,
    month: Number(localDay(now).slice(5, 7)),
  });
}

// A plant row plus its care profile's settings. Every plant route reads plants
// through this, so the watering point and targets always come from the profile.
// location is the name of the hub the plant's probe is on (ESP-016), or null
// while that hub is still unnamed (its name is then just its ID).
const PLANT_SELECT = `
  SELECT p.*,
         (SELECT NULLIF(h.name, h.id) FROM sensors s JOIN hubs h ON h.id = s.hubId WHERE s.plantId = p.id) AS location,
         c.name AS profileName, COALESCE(c.dryThresholdPct, 30) AS dryThresholdPct,
         c.soakToPct, c.dliMin, c.dliMax, c.rhMin, c.rhMax, c.tempMinC, c.tempMaxC, c.feedEveryWeeks
  FROM plants p LEFT JOIN care_profiles c ON c.id = p.profileId`;
const getPlant = (id) => db.get(`${PLANT_SELECT} WHERE p.id = ?`, id);

// Thirstiest first: Needs water, Water soon, OK, No data; then fewest days left.
const STATUS_ORDER = { "Needs water": 0, "Water soon": 1, OK: 2, "No data": 3 };
const byThirst = (a, b) =>
  STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || (a.daysUntilDry ?? Infinity) - (b.daysUntilDry ?? Infinity);

// What a hub's screen shows: the plants on its probes, thirstiest first. The
// hub only knows channels and millivolts, so the server sends names and %.
async function hubScreen(hubId, now) {
  const plants = await db.all(`${PLANT_SELECT} WHERE p.id IN (SELECT plantId FROM sensors WHERE hubId = ?)`, hubId);
  const summaries = await Promise.all(plants.map((p) => plantWithSummary(p, now)));
  return summaries.sort(byThirst).map((p) => ({
    name: p.name,
    pct: p.currentPct == null ? null : Math.round(p.currentPct),
    status: p.status,
    days: p.daysUntilDry,
  }));
}

// GET all plants with their current status and a 7-day sparkline
app.get("/api/plants", async (req, res) => {
  const now = nowTs();
  const rows = await db.all(`${PLANT_SELECT} ORDER BY p.name`);
  const plants = await Promise.all(
    rows.map(async (p) => {
      const { series, ...rest } = await plantWithSummary(p, now);
      return {
        ...rest,
        spark: downsample(
          series.filter((s) => s.ts >= now - 7 * DAY),
          2 * HOUR,
        ),
      };
    }),
  );
  plants.sort(byThirst);
  res.json(plants);
});

const PLANT_FIELDS = ["name", "species", "notes", "status", "profileId"];
function plantFromBody(body) {
  const p = Object.fromEntries(PLANT_FIELDS.map((f) => [f, body[f] ?? null]));
  p.name = typeof p.name === "string" ? p.name.trim() : "";
  // The API's "status" is the computed watering status (see plantWithSummary),
  // so a client may echo it back; only an explicit Active/Archived is stored.
  p.status = ["Active", "Archived"].includes(p.status) ? p.status : null;
  return p;
}
// Returns an error message, or null if the plant can be saved
async function plantProblem(plant) {
  if (!plant.name) return "name is required";
  if (!(await db.get("SELECT 1 FROM care_profiles WHERE id = ?", plant.profileId))) {
    return "Pick a care profile";
  }
  return null;
}

// POST a new plant
app.post("/api/plants", async (req, res) => {
  const plant = plantFromBody(req.body ?? {});
  const problem = await plantProblem(plant);
  if (problem) return res.status(400).json({ error: problem });
  const id = newId("plant");
  await db.run(
    `INSERT INTO plants (id, name, species, notes, status, dateAdded, profileId)
     VALUES (@id, @name, @species, @notes, COALESCE(@status, 'Active'), @dateAdded, @profileId)`,
    { ...plant, id, dateAdded: new Date().toISOString().split("T")[0] },
  );
  res.json(await getPlant(id));
});

// PUT (update) a plant
app.put("/api/plants/:id", async (req, res) => {
  const plant = plantFromBody(req.body ?? {});
  const problem = await plantProblem(plant);
  if (problem) return res.status(400).json({ error: problem });
  await db.run(
    `UPDATE plants SET name = @name, species = @species, notes = @notes,
       status = COALESCE(@status, status), profileId = @profileId
     WHERE id = @id`,
    { ...plant, id: req.params.id },
  );
  await markScreensStale();
  res.json(await getPlant(req.params.id));
});

// DELETE a plant. Its probe goes back to "unassigned"; the probe's raw
// readings are kept because they belong to the sensor, not the plant.
app.delete("/api/plants/:id", async (req, res) => {
  const id = req.params.id;
  await db.batch([
    statement("UPDATE sensors SET plantId = NULL WHERE plantId = ?", id),
    statement("DELETE FROM care_events WHERE plantId = ?", id),
    statement("DELETE FROM plants WHERE id = ?", id),
    statement("UPDATE hubs SET screenStale = 1"),
  ]);
  res.json({ ok: true });
});

// ── Care profiles ──────────────────────────────────────────────────────────────
// A profile is a named watering point plus target ranges. Plants point at one,
// so changing a profile changes every plant using it (decision ESP-011).

function profileFromBody(body) {
  // Everything but the watering point is optional: blank means "don't check this"
  const opt = (v, min, max) => (v != null && v !== "" && inRange(Number(v), min, max) ? Number(v) : null);
  return {
    name: typeof body.name === "string" ? body.name.trim() : "",
    description: typeof body.description === "string" && body.description.trim() ? body.description.trim() : null,
    dryThresholdPct: inRange(Number(body.dryThresholdPct), 0, 100) ? Number(body.dryThresholdPct) : null,
    soakToPct: opt(body.soakToPct, 0, 100),
    dliMin: opt(body.dliMin, 0, 60),
    dliMax: opt(body.dliMax, 0, 60),
    rhMin: opt(body.rhMin, 0, 100),
    rhMax: opt(body.rhMax, 0, 100),
    tempMinC: opt(body.tempMinC, -10, 50),
    tempMaxC: opt(body.tempMaxC, -10, 50),
    feedEveryWeeks: opt(body.feedEveryWeeks, 1, 52),
  };
}
function profileProblem(p) {
  if (!p.name) return "name is required";
  if (p.dryThresholdPct == null) return "dryThresholdPct must be 0-100";
  if (p.soakToPct != null && p.soakToPct <= p.dryThresholdPct) return "soakToPct must be above dryThresholdPct";
  for (const [lo, hi] of [
    ["dliMin", "dliMax"],
    ["rhMin", "rhMax"],
    ["tempMinC", "tempMaxC"],
  ]) {
    if (p[lo] != null && p[hi] != null && p[lo] > p[hi]) return `${lo} is above ${hi}`;
  }
  return null;
}
// Saves a profile, turning SQLite's unique-name error into a readable one
async function saveProfile(res, sql, values) {
  try {
    await db.run(sql, values);
  } catch (e) {
    if (e.message.includes("UNIQUE constraint failed")) {
      res.status(400).json({ error: `A profile called "${values.name}" already exists` });
      return false;
    }
    throw e;
  }
  return true;
}

// GET all profiles, each with the plants that use it
app.get("/api/profiles", async (req, res) => {
  const plants = await db.all("SELECT id, name, profileId FROM plants ORDER BY name");
  const profiles = (await db.all("SELECT * FROM care_profiles ORDER BY name")).map((c) => ({
    ...c,
    plants: plants.filter((p) => p.profileId === c.id).map(({ id, name }) => ({ id, name })),
  }));
  res.json(profiles);
});

// POST a new profile
app.post("/api/profiles", async (req, res) => {
  const profile = { ...profileFromBody(req.body ?? {}), id: newId("profile") };
  const problem = profileProblem(profile);
  if (problem) return res.status(400).json({ error: problem });
  const sql = `INSERT INTO care_profiles (id, name, description, dryThresholdPct, soakToPct, dliMin, dliMax,
      rhMin, rhMax, tempMinC, tempMaxC, feedEveryWeeks)
    VALUES (@id, @name, @description, @dryThresholdPct, @soakToPct, @dliMin, @dliMax,
      @rhMin, @rhMax, @tempMinC, @tempMaxC, @feedEveryWeeks)`;
  if (!(await saveProfile(res, sql, profile))) return;
  res.json(await db.get("SELECT * FROM care_profiles WHERE id = ?", profile.id));
});

// PUT (update) a profile. Every plant using it picks up the change.
app.put("/api/profiles/:id", async (req, res) => {
  if (!(await db.get("SELECT 1 FROM care_profiles WHERE id = ?", req.params.id))) {
    return res.status(404).json({ error: "Profile not found" });
  }
  const profile = { ...profileFromBody(req.body ?? {}), id: req.params.id };
  const problem = profileProblem(profile);
  if (problem) return res.status(400).json({ error: problem });
  const sql = `UPDATE care_profiles SET name = @name, description = @description,
      dryThresholdPct = @dryThresholdPct, soakToPct = @soakToPct, dliMin = @dliMin, dliMax = @dliMax,
      rhMin = @rhMin, rhMax = @rhMax, tempMinC = @tempMinC, tempMaxC = @tempMaxC, feedEveryWeeks = @feedEveryWeeks
    WHERE id = @id`;
  if (!(await saveProfile(res, sql, profile))) return;
  await markScreensStale();
  res.json(await db.get("SELECT * FROM care_profiles WHERE id = ?", profile.id));
});

// DELETE a profile, but only if no plant uses it (a plant must always have one)
app.delete("/api/profiles/:id", async (req, res) => {
  const users = await db.all("SELECT name FROM plants WHERE profileId = ? ORDER BY name", req.params.id);
  if (users.length) {
    return res.status(409).json({
      error: `Used by ${users.map((u) => u.name).join(", ")}. Move ${users.length === 1 ? "it" : "them"} to another profile first.`,
    });
  }
  await db.run("DELETE FROM care_profiles WHERE id = ?", req.params.id);
  res.json({ ok: true });
});

// GET one plant's history for the detail page: moisture %, care events, and its
// hub's light/temperature/humidity/VPD. ?days= (default 14, max 90)
// shortcut: a probe's readings show under whichever plant it is assigned to now, including readings from before it was moved; add assignment history if probes get moved between plants.
app.get("/api/plants/:id/readings", async (req, res) => {
  const plant = await getPlant(req.params.id);
  if (!plant) return res.status(404).json({ error: "Plant not found" });
  const now = nowTs();
  const days = Math.min(90, Math.max(1, parseInt(req.query.days) || 14));
  const fromTs = now - days * DAY;
  const summary = await plantWithSummary(plant, now);
  delete summary.series; // the moisture below covers the requested window instead
  const sensor = await db.get("SELECT * FROM sensors WHERE plantId = ?", plant.id);
  const env = sensor
    ? (
        await db.all(
          "SELECT ts, lux, tempC, rh FROM env_readings WHERE hubId = ? AND ts >= ? ORDER BY ts",
          sensor.hubId,
          fromTs,
        )
      ).map((r) => ({ ...r, vpdKpa: vpdKpa(r.tempC, r.rh) }))
    : [];
  res.json({
    plant: summary,
    moisture: sensor ? await loadSeries(sensor, fromTs) : [],
    events: await db.all(
      "SELECT id, ts, type, source, note FROM care_events WHERE plantId = ? AND ts >= ? ORDER BY ts",
      plant.id,
      fromTs,
    ),
    env,
    dli: dailyLightIntegral(env),
  });
});

const CARE_TYPES = ["watered", "repotted", "fertilized", "moved", "pruned", "note"];

// GET a plant's watering cycles for the Cycles section: each cycle from one
// watering to the next, with its stats and its points re-based to time since
// watering. ?count= (default 8, max 20) most recent cycles, current one last.
// Looks back 90 days, which covers several cycles even for slow plants.
app.get("/api/plants/:id/cycles", async (req, res) => {
  const plant = await getPlant(req.params.id);
  if (!plant) return res.status(404).json({ error: "Plant not found" });
  const sensor = await db.get("SELECT * FROM sensors WHERE plantId = ?", plant.id);
  const count = Math.min(20, Math.max(1, parseInt(req.query.count) || 8));
  if (!sensor || !isCalibrated(sensor)) {
    return res.json({ thresholdPct: plant.dryThresholdPct, cycles: [] });
  }
  const fromTs = nowTs() - 90 * DAY;
  const waterings = (
    await db.all(
      "SELECT ts FROM care_events WHERE plantId = ? AND type = 'watered' AND ts >= ? ORDER BY ts",
      plant.id,
      fromTs,
    )
  ).map((r) => r.ts);
  const env = (
    await db.all(
      "SELECT ts, lux, tempC, rh FROM env_readings WHERE hubId = ? AND ts >= ? ORDER BY ts",
      sensor.hubId,
      fromTs,
    )
  ).map((r) => ({ ts: r.ts, lux: r.lux, vpdKpa: vpdKpa(r.tempC, r.rh) }));
  const cycles = buildCycles(await loadSeries(sensor, fromTs), waterings, env, plant.dryThresholdPct);
  res.json({ thresholdPct: plant.dryThresholdPct, cycles: cycles.slice(-count) });
});

// GET a plant's light and air, one summary per local day, from the hub its
// probe is on, plus the profile's targets for comparison. The VPD target is
// derived from the profile's humidity range at this room's average
// temperature over full days (ESP-015). ?days= (default 90, max 365)
app.get("/api/plants/:id/environment", async (req, res) => {
  const plant = await getPlant(req.params.id);
  if (!plant) return res.status(404).json({ error: "Plant not found" });
  const sensor = await db.get("SELECT * FROM sensors WHERE plantId = ?", plant.id);
  const days = Math.min(365, Math.max(1, parseInt(req.query.days) || 90));
  const rows = sensor
    ? await db.all(
        "SELECT ts, lux, tempC, rh FROM env_readings WHERE hubId = ? AND ts >= ? ORDER BY ts",
        sensor.hubId,
        nowTs() - days * DAY,
      )
    : [];
  const daily = dailyEnvironment(rows);
  const temps = daily.filter((d) => d.coverageH >= 20 && d.tempAvg != null).map((d) => d.tempAvg);
  const avgTempC = temps.length ? temps.reduce((a, b) => a + b, 0) / temps.length : null;
  res.json({
    hubId: sensor?.hubId ?? null,
    targets: {
      dliMin: plant.dliMin,
      dliMax: plant.dliMax,
      rhMin: plant.rhMin,
      rhMax: plant.rhMax,
      vpd: vpdBandFromRh(plant.rhMin, plant.rhMax, avgTempC),
    },
    days: daily,
  });
});

// GET a plant's whole care log, newest first
app.get("/api/plants/:id/events", async (req, res) => {
  res.json(
    await db.all(
      "SELECT id, ts, type, source, note FROM care_events WHERE plantId = ? ORDER BY ts DESC",
      req.params.id,
    ),
  );
});

// POST a care event from the app: { type, ts?, note? }. ts defaults to now.
// "I watered it" is { type: 'watered' }.
app.post("/api/plants/:id/events", async (req, res) => {
  if (!(await db.get("SELECT 1 FROM plants WHERE id = ?", req.params.id))) {
    return res.status(404).json({ error: "Plant not found" });
  }
  const { type, ts, note } = req.body ?? {};
  if (!CARE_TYPES.includes(type)) {
    return res.status(400).json({ error: `type must be one of ${CARE_TYPES.join(", ")}` });
  }
  const when = Number.isInteger(ts) ? ts : nowTs();
  const evt = {
    id: newId("care"),
    plantId: req.params.id,
    ts: when,
    type,
    source: "manual",
    note: typeof note === "string" ? note : null,
  };
  // A second "I watered it" within 10 minutes is the same watering (double
  // taps, or two people logging it): keep and return the one already recorded.
  const recent = `SELECT * FROM care_events
    WHERE plantId = @plantId AND type = 'watered' AND source = 'manual' AND ABS(ts - @ts) < 600`;
  const { rowsAffected } = await db.run(
    `INSERT INTO care_events (id, plantId, ts, type, source, note)
     SELECT @id, @plantId, @ts, @type, @source, @note
     WHERE @type != 'watered' OR NOT EXISTS (${recent})`,
    evt,
  );
  if (!rowsAffected) return res.json(await db.get(recent, evt));
  await markScreensStale();
  res.json(evt);
});

// DELETE a care event (e.g. a watering that was detected by mistake)
app.delete("/api/events/:id", async (req, res) => {
  await db.run("DELETE FROM care_events WHERE id = ?", req.params.id);
  await markScreensStale();
  res.json({ ok: true });
});

// GET a plant's raw readings as a CSV file for spreadsheets. ?days= (default 30, max 365)
// Moisture % here is unsmoothed, straight from each raw reading.
app.get("/api/plants/:id/export.csv", async (req, res) => {
  const plant = await db.get("SELECT * FROM plants WHERE id = ?", req.params.id);
  if (!plant) return res.status(404).json({ error: "Plant not found" });
  const sensor = await db.get("SELECT * FROM sensors WHERE plantId = ?", plant.id);
  const days = Math.min(365, Math.max(1, parseInt(req.query.days) || 30));
  // Moisture and environment readings from one upload share a timestamp, so join on it
  const rows = sensor
    ? await db.all(
        `SELECT m.ts, m.mv, e.lux, e.tempC, e.rh FROM moisture_readings m
           LEFT JOIN env_readings e ON e.hubId = ? AND e.ts = m.ts
           WHERE m.sensorId = ? AND m.ts >= ? ORDER BY m.ts`,
        sensor.hubId,
        sensor.id,
        nowTs() - days * DAY,
      )
    : [];
  const lines = ["time,rawMv,moisturePct,lux,tempC,rh,vpdKpa"];
  for (const r of rows) {
    const pct = moisturePct(r.mv, sensor.dryMv, sensor.wetMv);
    lines.push(
      [
        new Date(r.ts * 1000).toISOString(),
        r.mv,
        pct == null ? "" : pct.toFixed(1),
        r.lux ?? "",
        r.tempC ?? "",
        r.rh ?? "",
        vpdKpa(r.tempC, r.rh) ?? "",
      ].join(","),
    );
  }
  const filename = plant.name.replace(/[^A-Za-z0-9-]+/g, "-") + ".csv";
  res
    .type("text/csv")
    .attachment(filename)
    .send(lines.join("\n") + "\n");
});

// GET all hubs, each with its channels and the latest raw reading per channel
// (for the Hub Setup page, where probes get assigned and calibrated)
app.get("/api/hubs", async (req, res) => {
  const rows = await db.all("SELECT * FROM hubs ORDER BY id");
  const hubs = await Promise.all(
    rows.map(async (hub) => {
      const [update, latestEnv, status, sensors] = await Promise.all([
        waitingUpdate(hub),
        db.get("SELECT ts, lux, tempC, rh FROM env_readings WHERE hubId = ? ORDER BY ts DESC LIMIT 1", hub.id),
        db.get("SELECT * FROM hub_status WHERE hubId = ? ORDER BY ts DESC LIMIT 1", hub.id),
        db.all(
          `SELECT s.*, p.name AS plantName FROM sensors s
           LEFT JOIN plants p ON s.plantId = p.id
           WHERE s.hubId = ? ORDER BY s.channel`,
          hub.id,
        ),
      ]);
      return {
        ...hub,
        update, // newer firmware that isn't installed: { version, failed, ... } or null
        latestEnv: latestEnv ?? null,
        status: status ?? null,
        liveUntil: liveUntil(hub),
        sensors: await Promise.all(
          sensors.map(async (s) => {
            const last = await db.get(
              "SELECT ts, mv FROM moisture_readings WHERE sensorId = ? ORDER BY ts DESC LIMIT 1",
              s.id,
            );
            return {
              ...s,
              lastTs: last?.ts ?? null,
              lastMv: last?.mv ?? null,
              pct: last ? moisturePct(last.mv, s.dryMv, s.wetMv) : null,
            };
          }),
        ),
      };
    }),
  );
  res.json(hubs);
});

// GET a hub's health history (WiFi signal, uptime, memory...) for charts. ?days= (default 7, max 90)
app.get("/api/hubs/:id/status", async (req, res) => {
  const days = Math.min(90, Math.max(1, parseInt(req.query.days) || 7));
  res.json(
    await db.all(
      "SELECT * FROM hub_status WHERE hubId = ? AND ts >= ? ORDER BY ts",
      req.params.id,
      nowTs() - days * DAY,
    ),
  );
});

// POST { minutes } starts live probe mode on a hub (0 stops it). The hub
// notices at its next check-in, within about a minute.
app.post("/api/hubs/:id/live", async (req, res) => {
  const hub = await getHub(req.params.id);
  if (!hub) return res.status(404).json({ error: "Hub not found" });
  const minutes = Math.min(30, Math.max(0, Number(req.body?.minutes) || 0));
  const until = minutes ? nowTs() + Math.round(minutes * 60) : 0;
  // Extending a running session keeps its samples (so traces don't reset);
  // starting a new one clears them so the page doesn't show a stale session
  const keep = minutes && liveUntil(hub);
  await db.batch([
    statement("UPDATE hubs SET liveUntil = ? WHERE id = ?", until, hub.id),
    ...(keep ? [] : [statement("DELETE FROM live_samples WHERE hubId = ?", hub.id)]),
  ]);
  res.json({ liveUntil: until });
});

// GET the live samples, with moisture % where the probe is calibrated
app.get("/api/hubs/:id/live", async (req, res) => {
  const [hub, rows, live] = await Promise.all([
    getHub(req.params.id),
    db.all("SELECT * FROM sensors WHERE hubId = ?", req.params.id),
    liveSamples(req.params.id),
  ]);
  const sensors = Object.fromEntries(rows.map((s) => [s.channel, s]));
  const samples = live.map((sample) => ({
    ts: sample.ts,
    moisture: sample.moisture.map((m) => ({
      ...m,
      pct: sensors[m.ch] ? moisturePct(m.mv, sensors[m.ch].dryMv, sensors[m.ch].wetMv) : null,
    })),
  }));
  res.json({ liveUntil: liveUntil(hub), samples });
});

// PUT a sensor: assign it to a plant (or null to unassign), set calibration by
// hand, or turn it off. Only the fields sent are changed.
app.put("/api/sensors/:id", async (req, res) => {
  const sensor = await db.get("SELECT * FROM sensors WHERE id = ?", req.params.id);
  if (!sensor) return res.status(404).json({ error: "Sensor not found" });
  const body = req.body ?? {};
  const next = { ...sensor };
  if ("plantId" in body) {
    if (body.plantId != null && !(await db.get("SELECT 1 FROM plants WHERE id = ?", body.plantId))) {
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

  const changed = next.plantId !== sensor.plantId || next.dryMv !== sensor.dryMv || next.wetMv !== sensor.wetMv;
  await db.batch([
    // One probe per plant, so the plant's chart has a single source.
    ...(next.plantId
      ? [statement("UPDATE sensors SET plantId = NULL WHERE plantId = ? AND id != ?", next.plantId, next.id)]
      : []),
    statement(
      `UPDATE sensors SET plantId = @plantId, dryMv = @dryMv, wetMv = @wetMv, active = @active,
         calibratedAt = CASE WHEN @dryMv IS NOT dryMv OR @wetMv IS NOT wetMv THEN @now ELSE calibratedAt END
       WHERE id = @id`,
      { ...next, now: nowTs() },
    ),
    ...(changed ? await redetectWatering(next) : []),
    statement("UPDATE hubs SET screenStale = 1"),
  ]);
  res.json(await db.get("SELECT * FROM sensors WHERE id = ?", next.id));
});

// POST { point: 'dry' | 'wet' } records the probe's current reading as that
// calibration point: held in open air for "dry", stood in water for "wet".
// It uses LIVE samples (the hub streaming every ~2 s), never the stored
// 15-minute readings: those could be from before the probe was moved into
// the water, which would silently save a wrong calibration.
const MIN_DRY_WET_GAP_MV = 200; // a working probe differs by ~1,000+ mV
app.post("/api/sensors/:id/calibrate", async (req, res) => {
  const sensor = await db.get("SELECT * FROM sensors WHERE id = ?", req.params.id);
  if (!sensor) return res.status(404).json({ error: "Sensor not found" });
  const point = req.body?.point;
  if (point !== "dry" && point !== "wet") {
    return res.status(400).json({ error: "point must be 'dry' or 'wet'" });
  }

  // Median of this channel's last 5 live samples from the past 15 s, so one
  // noisy sample doesn't become the calibration
  const now = nowTs();
  const mvs = (await liveSamples(sensor.hubId, now - 15))
    .flatMap((s) => s.moisture.filter((m) => m.ch === sensor.channel).map((m) => m.mv))
    .slice(-5)
    .sort((a, b) => a - b);
  if (mvs.length < 3) {
    return res
      .status(409)
      .json({ error: "No live readings from this probe. Start live mode and wait for it to stream." });
  }
  const next = { ...sensor, [point === "dry" ? "dryMv" : "wetMv"]: mvs[Math.floor(mvs.length / 2)] };

  // Catch mix-ups before they become a bad calibration
  if (next.dryMv != null && next.wetMv != null) {
    if (next.wetMv > next.dryMv) {
      return res.status(409).json({
        error: `The wet reading (${next.wetMv} mV) is higher than the dry one (${next.dryMv} mV). Probes read lower in water; were the steps swapped?`,
      });
    }
    if (next.dryMv - next.wetMv < MIN_DRY_WET_GAP_MV) {
      return res.status(409).json({
        error: `Dry and wet are only ${next.dryMv - next.wetMv} mV apart. Check the probe was in water up to its line, or it may be faulty.`,
      });
    }
  }

  await db.batch([
    statement("UPDATE sensors SET dryMv = @dryMv, wetMv = @wetMv, calibratedAt = @now WHERE id = @id", {
      ...next,
      now: nowTs(),
    }),
    ...(await redetectWatering(next)),
    statement("UPDATE hubs SET screenStale = 1"),
  ]);
  res.json(await db.get("SELECT * FROM sensors WHERE id = ?", sensor.id));
});

// GET one probe's raw story for the Probe section: its last `hours` of raw
// millivolts (default 24, max 168), latest reading, calibration and noise.
app.get("/api/sensors/:id/probe", async (req, res) => {
  const sensor = await db.get("SELECT * FROM sensors WHERE id = ?", req.params.id);
  if (!sensor) return res.status(404).json({ error: "Sensor not found" });
  const hours = Math.min(168, Math.max(1, parseInt(req.query.hours) || 24));
  const readings = await db.all(
    "SELECT ts, mv FROM moisture_readings WHERE sensorId = ? AND ts >= ? ORDER BY ts",
    sensor.id,
    nowTs() - hours * HOUR,
  );
  const hub = await db.get("SELECT * FROM hubs WHERE id = ?", sensor.hubId);
  const last = readings.at(-1) ?? null;
  res.json({
    sensor,
    hubName: hub?.name ?? sensor.hubId,
    readings,
    lastMv: last?.mv ?? null,
    lastTs: last?.ts ?? null,
    pct: last ? moisturePct(last.mv, sensor.dryMv, sensor.wetMv) : null,
    noiseMv: readingNoise(readings.map((r) => r.mv)),
  });
});

// PUT { name } names a hub after its room, e.g. "Landing". Every plant on the
// hub shows this as its location (ESP-016). A blank name resets it to the ID.
app.put("/api/hubs/:id", async (req, res) => {
  if (!(await db.get("SELECT 1 FROM hubs WHERE id = ?", req.params.id))) {
    return res.status(404).json({ error: "Hub not found" });
  }
  const text = (v) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 60) : null);
  await db.run("UPDATE hubs SET name = COALESCE(?, id) WHERE id = ?", text(req.body?.name), req.params.id);
  await markScreensStale();
  res.json(await db.get("SELECT * FROM hubs WHERE id = ?", req.params.id));
});

// DELETE a hub and everything it recorded: its probes, their readings, its
// light/air readings and health history. Plants on it stay, unassigned, with
// their care logs. A hub that is still plugged in comes back at its next
// check-in as a new, unnamed hub with no history.
app.delete("/api/hubs/:id", async (req, res) => {
  const id = req.params.id;
  if (!(await db.get("SELECT 1 FROM hubs WHERE id = ?", id))) {
    return res.status(404).json({ error: "Hub not found" });
  }
  await db.batch([
    statement("DELETE FROM moisture_readings WHERE sensorId IN (SELECT id FROM sensors WHERE hubId = ?)", id),
    statement("DELETE FROM sensors WHERE hubId = ?", id),
    statement("DELETE FROM env_readings WHERE hubId = ?", id),
    statement("DELETE FROM hub_status WHERE hubId = ?", id),
    statement("DELETE FROM live_samples WHERE hubId = ?", id),
    statement("DELETE FROM hub_firmware WHERE hubId = ?", id),
    statement("DELETE FROM hubs WHERE id = ?", id),
  ]);
  res.json({ ok: true });
});

// Something else serves the frontend: Vite in development, Vercel in
// production. Express only handles /api routes.

const PORT = process.env.PORT || 3001;
// Vercel passes requests to the exported app itself, so it needs no port
if (!process.env.VERCEL) app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));

export default app;
