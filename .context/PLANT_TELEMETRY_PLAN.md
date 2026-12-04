# Houseplant Telemetry: Plan

A Christmas surprise for Lisa: an ESP32 sensor hub that monitors her houseplants, plus a new Houseplants section in Garden Manager that shows the data. Build the software now against simulated data. Swap in the real sensors when the parts arrive.

Suggested place in the repo: `.context/PLANT_TELEMETRY_PLAN.md`. The repo's CLAUDE.md requires reading CURRENT_STATUS, CONVENTIONS and ARCHITECTURE first and updating `.context/` at the end of each session, so follow that.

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
| GPIO34 | Mux SIG | Must be ADC1, since ADC2 is unusable with WiFi on. 100 nF from SIG to GND |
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

**What's there now:** React 19 + Vite SPA, Express 5 API (`server/index.js`), better-sqlite3 (`server/db.js`, schema made with `CREATE TABLE IF NOT EXISTS` plus try/catch `ALTER TABLE` migrations). In production it runs on a DigitalOcean droplet: nginx serves `dist/` and proxies `/api` to Express on port 3001 under PM2. There is no auth on the API today.

**Conventions to follow** (`.context/CONVENTIONS.md`):
- Plain JS, plain CSS using the existing variables (`--soil`, `--moss`, `--sage`, `--sprout`, `--cream`, `--sky`, `--accent`), and `useState` per page only.
- Plain `fetch()`, the page-as-form pattern, mobile-first.
- camelCase DB columns, ISO dates, IDs like `prefix-{timestamp}-{random}`.
- Lisa maintains this code after Christmas, so keep it readable and leave comments that explain why.

### Data model (add to `server/db.js`)
```sql
plants (id, name, species, location, notes, dryThresholdPct DEFAULT 30,
        status DEFAULT 'Active', dateAdded)

hubs (id, name, location, firmware, lastSeen)

sensors (id,              -- e.g. 'hub-1-ch03'
         hubId, channel, plantId NULL,   -- NULL = not assigned yet
         dryMv, wetMv,    -- calibration; NULL until calibrated
         active DEFAULT 1)

moisture_readings (sensorId, ts, mv)          -- index (sensorId, ts)
env_readings (hubId, ts, lux, tempC, rh)      -- index (hubId, ts)
watering_events (id, plantId, ts, source)     -- source: 'detected' | 'manual'
```
The device sends raw millivolts and the server applies calibration. That way recalibrating a probe never requires reflashing, and the old data can be reinterpreted.

Volume: 16 probes every 15 minutes is about 1,500 rows a day, roughly 560k a year. That's fine for SQLite with the indexes. Retention or downsampling can wait.

### API
**`POST /api/telemetry`** is the only route the device uses.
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
- Upsert the hub (lastSeen, firmware). Auto-create a `sensors` row for any hub/channel it hasn't seen before, left unassigned. Insert all rows in one transaction, then run watering detection on the affected sensors.

Read/manage routes:
- `GET/POST/PUT/DELETE /api/plants`
- `GET /api/plants/:id/readings?days=14`: calibrated %, watering events, and env data for that plant's hub.
- `GET /api/hubs`, plus hub sensors with their latest reading.
- `PUT /api/sensors/:id`: assign a plant, set calibration.
- `POST /api/sensors/:id/calibrate` with `{ point: 'dry' | 'wet' }`: stores the latest reading as that point.
- `POST /api/plants/:id/watered`: manual watering log.

### Analytics (computed server-side when requested; keep it simple)
- **Moisture %** = clamp((dryMv − mv) / (dryMv − wetMv) × 100, 0, 100), smoothed with a 3-sample median.
- **Watering detection:** % rises by 15 points or more within 2 samples. Record a `detected` event, ignoring repeats within 2 h.
- **Drying rate:** linear fit of % over time since the last watering, skipping the first 2 h (drainage). Result is %/day.
- **Days until dry** = (current % − dryThresholdPct) / rate.
- **DLI:** PPFD ≈ lux × 0.0185 (a sunlight approximation), and DLI = Σ PPFD·Δt / 1,000,000 mol/m²/day. Label it as an estimate.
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
  include/config.h        # HUB_ID, server URL, interval, SIMULATE, TIME_SCALE
  include/secrets.h       # WiFi + HUB_KEY — gitignored; commit secrets.example.h
  src/main.cpp
  src/sensors.h           # interface
  src/sensors_sim.cpp     # simulation model (section 2)
  src/sensors_real.cpp    # mux + I2C reads (section 1)
  src/uploader.cpp        # NTP, RAM ring buffer (~24 h), batched POST, retry with backoff
  src/display.cpp         # SSD1306 pages, GPIO33 wake, 30 s timeout
```
Use HTTPS to the production server with `WiFiClientSecure`. Pin the Let's Encrypt root (ISRG Root X1) instead of `setInsecure()` in the final build.

---

## 5. Deployment gotchas
- **Deploy only ships two server files.** `ship.bat` zips only `server/db.js` and `server/index.js`, and `server-install.sh` copies only those. Either keep the new server code in those two files, or add any new server files to both scripts. Otherwise production will crash on a missing import.
- **`HUB_KEY` has to be set on the server.** PM2 starts the app with `pm2 start npm -- start`, so set it there: `HUB_KEY=... pm2 restart garden-manager --update-env`, then `pm2 save`.
- **Deploying uses Dad's credentials.** The scripts use Mike's SSH key and login on `rentontrack.org`, so deploying the surprise means bringing him in on it.
- **Confirm the production hostname and that HTTPS is active** (nginx `server_name`) before hard-coding the device URL.
- **Keep it secret with a private copy, not a GitHub fork.** A fork of a public repo can't be private and shows in her fork list. Clone it and push to a new private repo. After Christmas, hand the changes back to her repo.
- **`firmware/` is never deployed,** since the scripts only ship `dist/` and the server files.

---

## 6. Order of work
1. Schema + `POST /api/telemetry` + `scripts/simulate-hub.js` with backfill. Check that rows land in the tables.
2. Plants CRUD page + hub setup page (assign + calibrate).
3. Analytics + plant list cards + plant detail charts, all on backfilled data.
4. ESP32 firmware with `SIMULATE=1`, posting to the dev server over the LAN.
5. OLED pages + wake button (Wokwi first if useful).
6. Hardware arrives: bench-test probes and mux (step through all 16 channels with a known voltage), build the board, switch to `SIMULATE=0`, calibrate each probe.
7. Deploy (with Dad), install the hub, assign probes to her plants.
8. Update `.context/` docs (ARCHITECTURE, CURRENT_STATUS, DECISIONS, MASTER_PLAN) so Lisa can pick it up.
