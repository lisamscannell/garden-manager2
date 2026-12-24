# Houseplant Telemetry: Plan

The original plan for a Christmas surprise for Lisa: an ESP32 sensor hub that monitors her houseplants, plus a new Houseplants section in Garden Manager that shows the data. Build the software now against simulated data. Swap in the real sensors when the parts arrive.

Lives in `docs/esplants/` with the other ESPlants docs (see `README.md` there for status). `.context/` has a summary.

---

## 1. The device

One ESP32 hub per cluster of plants, not one microcontroller per plant. Each hub reads up to 16 soil probes through a multiplexer, plus one light sensor and one temp/humidity sensor for the whole cluster.

**What gets measured and why**
- Soil moisture, one probe per pot. This is the main signal. The useful output is the drying curve (when the pot was watered, how fast it dries, when it will need water again), not a single moisture %.
- Light, one sensor per hub. Summed into a daily light integral (DLI), which tells her whether a spot really gets enough light.
- Air temperature and humidity, one sensor per hub.
- Skip: soil EC/fertility and pH. The cheap sensors are noisy and nobody acts on the data.

**Hardware**
- ESP32 DevKit (classic, 38-pin), powered by a 5 V ≥1 A USB charger.
- CD74HC4067 16-channel analog mux breakout (chip marked HP4067).
- Capacitive soil probes, v1.2 clones. They need the TLC555 chip to run at 3.3 V. Each probe is bench-tested before use, and the cut PCB edges and electronics are sealed with conformal coat plus adhesive-lined heat shrink.
- Light sensor: VEML7700 (0x10) or BH1750 (0x23).
- Temp/RH sensor: SHT31 (0x44) or BME280 (0x76).
- 0.96" SSD1306 I2C OLED (0x3C) and a wake button.

**Pinout**
| ESP32 | Connects to | Notes |
|---|---|---|
| 3V3 | Mux VCC, all probe VCC, sensor VIN, OLED VCC | 100 µF electrolytic from 3V3 to GND |
| GND | Mux GND, Mux EN, all probe GND, sensors, OLED, button | EN tied low = mux always on |
| GPIO34 | Mux SIG | Must be ADC1, since ADC2 is unusable with WiFi on. 100 nF from SIG to GND is optional: left out, since readings were steady without it (ESP-022). Never a bigger electrolytic, which smears the channels together |
| GPIO25/26/27/14 | Mux S0/S1/S2/S3 | Avoids GPIO16/17, which WROVER modules use internally |
| GPIO21 / GPIO22 | I2C SDA / SCL | Shared by light sensor, temp/RH sensor and OLED |
| GPIO33 | Wake button to GND | INPUT_PULLUP |
| Probe n AOUT | Mux C(n−1) | Only the signal wire goes through the mux |

**Reading the probes:** `analogReadMilliVolts()` with 11 dB attenuation. Select the channel, wait about 300 ms to settle, take 10 samples and use the median. Higher mV = drier soil. Each probe gets a two-point calibration (dry air, cup of water).

**Display:** a list of plants with moisture bars, paging through them with the thirsty ones first, plus a status line showing WiFi and last upload. The screen turns off after about 30 s and the button wakes it, to prevent OLED burn-in.

The build sheet artifact (wiring diagram, shopping list, bench checks) is the hardware reference.

---

## 2. Faking data until the hardware arrives

Everything above the sensor read can be built and tested now. Only calibration, real noise and drift, mux timing and enclosure fit need the real parts.

**Rule: the sensor layer is swappable.** Firmware code calls `readMoisture(ch)`, `readLight()` and `readTempRH()`. A `SIMULATE` build flag picks the simulated source now and the real mux/I2C source later. Nothing else changes.

**Two simulators, sharing the same model:**
1. **Node script, `scripts/simulate-hub.js`.** Posts to the dev server. It has a `--backfill 30d` mode that generates a month of history in a few seconds (as batched readings with past timestamps) and a `--live` mode with time compression (e.g. 1 simulated day per 5 minutes). This drives all of the app UI work.
2. **ESP32 firmware with the simulated source.** Real WiFi, real NTP time, real HTTP posts to the dev server on the LAN (PC IP, port 3001), real OLED and button logic. This proves the device side end to end.

**The simulation model has to be realistic enough to exercise the analytics:**
- Each simulated plant has its own drying rate. Moisture % decays roughly exponentially and jumps to about 90–95% when it gets "watered", which happens when it falls below that plant's threshold (with some randomness: early, late, or a missed watering).
- Moisture % is converted to millivolts using a per-probe dry/wet pair (around 2600 mV dry and 1200 mV wet, each probe offset by ±150 mV). That way the server-side calibration code gets real work.
- Light follows a daytime curve (about 7:30–17:00 in winter, peak 200–2000 lux depending on the plant spot) with random cloudy dips. Temperature cycles daily around 19–23 °C, and humidity runs 35–50%, moving opposite to temperature.
- ±15 mV noise, about 1% of probe readings missing, and occasional hub-offline gaps so the "no data" and buffering paths get tested.

**Optional:** Wokwi (the online ESP32 simulator) for building the OLED pages and button behavior. Don't count on it having a 4067 mux part. A jumper wire from an ESP32 touch pin into a pot of soil gives one real, noisy moisture-like reading through `touchRead()`.

---

## 3. The Garden Manager addition

**What's there now:** React 19 + Vite SPA, Express 5 API (`server/index.js`), @libsql/client (`server/db.js`), and a schema in `server/migrate.js` (safe to run again: it only adds missing tables and columns). In production it runs on Vercel with a Turso database (`DEPLOY.md`). There is no auth on the API today.

**Conventions to follow** (`.context/CONVENTIONS.md`):
- Plain JS, plain CSS using the existing variables (`--soil`, `--moss`, `--sage`, `--sprout`, `--cream`, `--sky`, `--accent`), and `useState` per page only.
- Plain `fetch()`, the page-as-form pattern, mobile-first.
- camelCase DB columns, ISO dates, IDs like `prefix-{timestamp}-{random}`.
- Lisa maintains this code after Christmas, so keep it readable and leave comments that explain why.

### Data model (in `server/migrate.js`)
```sql
care_profiles (id, name UNIQUE, description, dryThresholdPct, soakToPct,
               dliMin, dliMax, rhMin, rhMax, tempMinC, tempMaxC,
               feedEveryWeeks)                          -- shared care plan; NULL = don't check (ESP-011, ESP-014)

plants (id, name, species, notes, status DEFAULT 'Active', dateAdded,
        profileId)                                     -- location = its probe's hub name (ESP-016)                                     -- watering point + targets come from the profile

hubs (id, name, firmware, lastSeen)                -- name = the room, e.g. 'Landing' (ESP-016)

sensors (id,              -- e.g. 'hub-1-ch03'
         hubId, channel, plantId NULL,   -- NULL = not assigned yet
         dryMv, wetMv,    -- calibration; NULL until calibrated
         active DEFAULT 1)

moisture_readings (sensorId, ts, mv)          -- index (sensorId, ts)
env_readings (hubId, ts, lux, tempC, rh)      -- index (hubId, ts)
care_events (id, plantId, ts, type, source, note)
                                              -- type: watered | repotted | fertilized | moved | pruned | note
                                              -- source: 'detected' | 'manual'
hub_status (hubId, ts, rssi, uptimeS, freeHeap, buffered, resetReason)
                                              -- one row per upload that carried readings
hub_firmware (hubId, version, md5, size, publishedAt, failed, data)
                                              -- the newest published build for each hub (ESP-026)
```
The device sends raw millivolts and the server applies calibration. That way recalibrating a probe never requires reflashing, and the old data can be reinterpreted.

Volume: 16 probes every 15 minutes is about 1,500 rows a day, roughly 560k a year. That's fine for SQLite with the indexes. Retention or downsampling can wait.

### API
**`POST /api/telemetry`** is the route the device uses for everything but downloading an update.
- Header `X-Hub-Key` must match `process.env.HUB_KEY`; otherwise the request gets a 401.
- Do not put the key in the `settings` table. `GET /api/settings` returns that table to anyone.
- Body (batched, so the hub can upload a backlog after an outage and the simulator can backfill):
```json
{
  "hubId": "hub-1",
  "firmware": "0.1.0",
  "readings": [
    { "ts": 1764800000, "lux": 812.5, "tempC": 21.4, "rh": 46.2,
      "moisture": [ { "ch": 0, "mv": 2140 }, { "ch": 1, "mv": 1675 } ] }
  ]
}
```
- `ts` is Unix seconds (the ESP32 gets the time over NTP). Missing channels are simply omitted.
- Optional `"system": { "rssi": -63, "uptimeS": 86400, "freeHeap": 190000, "buffered": 0, "resetReason": "POWERON" }`, stored in `hub_status` when the upload has readings.
- **Check-in:** between 15-minute readings the hub posts `"readings": []` once a minute. That updates `lastSeen` and lets it hear about live mode quickly.
- **Response:** `{ ok, now, inserted, skipped, liveUntil, name, plants, update }`. `liveUntil` is a Unix time, or 0. `now` is the server's clock, which the hub uses if internet time doesn't answer at startup. `name` and `plants` (`[{ name, pct, status, days }]`, thirstiest first) are for the hub's screen (ESP-019); `plants` is left out of a check-in when nothing changed (ESP-023). `update` (`{ version, md5, size }`) is only there when a newer firmware build is waiting (ESP-026).
- Optional `"failedUpdate": "<md5>"`: a build the hub gave up on. The server stops offering it, and the Hubs page says it didn't work.
- **Live probe mode:** while `liveUntil` is in the future, the hub samples every ~2 s and posts single readings with `"live": true` (moisture only is fine). The server keeps these in `live_samples` for the Live Probe page, apart from the history, so dunking a probe doesn't look like a watering. Each live response carries the current `liveUntil`; 0 means stop.
- Upsert the hub (lastSeen, firmware). Auto-create a `sensors` row for any hub/channel it hasn't seen before, left unassigned. Insert all rows in one transaction, then run watering detection on the affected sensors.

**Firmware updates (ESP-026)**, both behind `X-Hub-Key`, because a build contains that key:
- `PUT /api/firmware/:hubId/:version`: publish a build (the raw `.bin`), replacing the one before. Refuses (409) a version that isn't higher than what the hub runs. Used by `npm run firmware:publish`.
- `GET /api/firmware/:hubId`: the file, for the hub.

Read/manage routes:
- `GET/POST/PUT/DELETE /api/plants` (plants need a `profileId`)
- `GET/POST/PUT/DELETE /api/profiles`: care profiles; GET lists the plants using each; DELETE refuses (409) while any plant uses it
- `GET /api/plants/:id/readings?days=14`: calibrated %, watering events, and env data for that plant's hub.
- `GET /api/hubs`, plus hub sensors with their latest reading.
- `PUT /api/sensors/:id`: assign a plant, set calibration.
- `POST /api/sensors/:id/calibrate` with `{ point: 'dry' | 'wet' }`: stores the probe's current LIVE reading as that point, and refuses swapped or too-close dry/wet pairs (ESP-012).
- `PUT /api/hubs/:id` with `{ name }`: name a hub after its room; it becomes the location of its plants.
- `DELETE /api/hubs/:id`: remove a hub with its probes, readings and health history; its plants stay, unassigned. A hub still plugged in reappears at its next check-in, as new.
- `POST /api/plants/:id/events` with `{ type, ts?, note? }`: care log ("I watered it" is `{ type: 'watered' }`). `DELETE /api/events/:id` removes one, e.g. a false detection.
- `GET /api/plants/:id/export.csv?days=30`: raw readings for spreadsheets.
- `GET /api/plants/:id/environment?days=90`: the plant's hub summarized per local day (DLI, hours above 100 lux, temp/RH min-max, VPD avg/min/max, hours of readings) plus the profile's targets.
- `GET /api/plants/:id/events`: the whole care log, newest first.
- `GET /api/plants/:id/cycles?count=8`: watering cycles with stats (length, peak, drain-off, rate, half-life, lowest, hours below the line, avg DLI and VPD) and points re-based to time since watering (ESP-013).
- `GET /api/hubs/:id/status?days=7`: hub health history.
- `GET /api/sensors/:id/probe?hours=24`: one probe's raw readings, latest reading, calibration (with `calibratedAt`) and reading noise (ESP-017).
- `POST /api/hubs/:id/live` with `{ minutes }` (0 stops) and `GET /api/hubs/:id/live`: live probe mode.

### Analytics (computed server-side when requested; keep it simple)
- **Moisture %** = clamp((dryMv − mv) / (dryMv − wetMv) × 100, 0, 100), smoothed with a 3-sample median.
- **Watering detection:** % rises by 15 points or more within 2 samples. Record a `detected` event, ignoring repeats within 2 h.
- **Drying rate:** linear fit of % over time since the last watering, skipping the first 2 h (drainage). Result is %/day.
- **Days until dry** = (current % − dryThresholdPct) / rate.
- **DLI:** PPFD ≈ lux × 0.0185 (a sunlight approximation), and DLI = Σ PPFD·Δt / 1,000,000 mol/m²/day. Label it as an estimate.
- **VPD:** saturation pressure (Tetens) × (1 − RH/100), in kPa. Air VPD, not leaf VPD.
- **Status:** Needs water (at or below threshold), Water soon (dry within 1.5 days), OK, or No data (no reading for 2 h or more).

### UI
- New nav item and route: **Houseplants** at `/plants`.
- **Plant list:** one card per plant with name, location, status chip, current moisture bar, 7-day sparkline, last watered, and days until dry. Thirsty plants sort first.
- **Plant detail:** 14/30-day moisture chart with watering markers and the threshold line, drying rate, daily DLI bars, temp/RH, an "I watered it" button, and an edit form (page-as-form pattern).
- **Hub setup page:** hubs with last-seen time and every channel with its latest raw mV. Assign each channel to a plant, and use Record dry / Record wet buttons for calibration.
- Charts are small hand-rolled inline SVG components, not a chart library, to match the app's minimal-dependency style. Record this in `DECISIONS.md`.

---

## 4. Firmware layout (PlatformIO, Arduino framework, in `firmware/`)
```
firmware/
  platformio.ini
  include/config.h        # HUB_ID, intervals, SIMULATE, screen and WiFi setup settings
  include/secrets.h       # HUB_KEY + server address, gitignored; copy secrets.example.h
  src/main.cpp
  src/sensors.h           # interface
  src/sensors_sim.cpp     # simulation model (section 2)
  src/sensors_real.cpp    # mux + I2C reads (section 1)
  src/uploader.cpp        # NTP, RAM ring buffer (~24 h), batched POST, retry with backoff
  src/ota.cpp             # updates over WiFi: install, trial, going back
  src/display.cpp         # SSD1306 pages, GPIO33 wake, 30 s timeout
```
Use HTTPS to the production server with `WiFiClientSecure`, checked against the Let's Encrypt roots (ISRG Root X1 and X2, Root YR and YE, in `include/certs.h`) instead of `setInsecure()`. Done: see ESP-021.

---

## 5. Deployment
The site runs on Vercel and updates with every push to `main`; see `DEPLOY.md`.
- **Production address: `https://garden.mikechuck.com`** (confirmed Dec 2026; Let's Encrypt certificate from YR2 under Root YR, cross-signed by ISRG Root X1). The hub's `SERVER_URL` for production is that address; it then talks HTTPS and checks the certificate against `firmware/include/certs.h` (ESP-021).
- **A push never deploys `firmware/`.** It gets onto the hub over USB, or over WiFi with `npm run firmware:publish` (`DEPLOY.md`).

---

## 6. Order of work
1. Schema + `POST /api/telemetry` + `scripts/simulate-hub.js` with backfill. Check that rows land in the tables.
2. Plants CRUD page + hub setup page (assign + calibrate).
3. Analytics + plant list cards + plant detail charts, all on backfilled data.
4. ESP32 firmware with `SIMULATE=1`, posting to the dev server over the LAN.
5. OLED pages + wake button (Wokwi first if useful).
6. Hardware arrives: bench-test probes and mux (step through all 16 channels with a known voltage), build the board, switch to `SIMULATE=0`, calibrate each probe.
7. Deploy, install the hub, assign probes to her plants.
8. Update `.context/` docs (ARCHITECTURE, CURRENT_STATUS, DECISIONS, MASTER_PLAN) so Lisa can pick it up. (Done 2026-12-23)
