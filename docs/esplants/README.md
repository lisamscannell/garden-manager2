# ESPlants

Houseplant telemetry for Garden Manager: an ESP32 hub with soil probes, a light
sensor and a temp/humidity sensor, plus Houseplants pages in the app. Built as a
Christmas surprise for Lisa. `.context/` has the summary; the details stay here,
because they cover hardware and firmware as well as the app.

| File | What's in it |
|---|---|
| `PLAN.md` | The full plan: hardware, simulation, schema, API, firmware layout, deployment |
| `IDEAS.md` | Gaggiuino-style UI ideas (cycle graphs, VPD, diagnostics, live mode...) |
| `DECISIONS.md` | ESPlants decision records (ESP-001...) |
| `UI_ARCHITECTURE.md` | How the Houseplants UI is organized |
| `ENCLOSURE.md` | Hub case design brief for Fusion (layout, interfaces, parameters) |

## Status

**Last updated**: 2026-12-23

Done:
- Server: schema, `POST /api/telemetry` (with `HUB_KEY`), plants / hubs / sensors / readings routes, calibration, watering detection, analytics with unit tests
- Simulator: `scripts/simulate-hub.js` with backfill, live replay, demo setup, check-ins, live probe mode
- "Design now" groundwork for the UI ideas:
  - care log (`care_events`) replacing the watering log
  - per-plant target bands (DLI, VPD) and care profile name
  - hub health (`system` block, `hub_status` table, `/api/hubs/:id/status`)
  - live probe mode (`/api/hubs/:id/live`, `live: true` uploads)
  - VPD in readings, CSV export

- UI slices 1-2 (`src/houseplants/`): skeleton, `/plants` route and nav link, plant list with the soil column, sparklines and status groups. Checked in Chrome DevTools at 375 px and 1280 px, healthy and hub-offline states.
- UI slice 3: PlantForm (add, edit, delete): about the plant and a care-profile picker. Cards open the edit form until PlantDetail exists; then cards go to the detail page and Edit moves there. Plants without a working probe are grouped under "Needs setup".
- Care profiles (ESP-011): shared, linked profiles in the `care_profiles` table, seeded with five starters. `/plants/profiles` lists them with the plants using each; the profile form holds the watering-point slider and light/VPD targets, and warns which plants an edit will change. Houseplants sub-nav (Plants, Profiles). The simulator's `--setup` gives demo plants profiles and waters them around their profile's watering point.
- Server fix: saving a plant no longer writes the computed watering status ("Needs water") into the `plants.status` column.
- UI slice 4: Hubs page (`/plants/hubs`, third sub-nav tab). Each ESPlants hub with online status, last heard from, WiFi, uptime, firmware, air readings (°F), rename; each probe channel with its reading, a plant picker (moving a plant between channels is shown in the option), and calibration. Calibration is a guided three-step flow on live readings (ESP-012).
- UI slice 5: chart engine (`charts/scale.js` with tests, `charts/XYChart.jsx`, `lib/useWidth.js`) and the plant detail page (`/plants/:id`): soil column + big moisture number header, "I watered it", Edit (page-as-form, delete returns to the list), and the History section: 7/14/30/90-day moisture with the watering line, care-event markers, and toggleable light / humidity / temperature overlays from the plant's own hub. Plant cards now open the detail page.
- UI slice 6: Cycles (ESP-013). Server `buildCycles` + `GET /api/plants/:id/cycles`; the Cycles section on the plant page draws every cycle from the moment of watering (current bold, a chosen comparison cycle in sage, older ones as ghosts, a dashed forecast to the watering line), a one-line half-life comparison, the current cycle's stats, and a past-cycles table where tapping a date picks the comparison. "I watered it" now has Undo, and repeat taps within 10 minutes merge.
- UI slice 7: Environment and Care log sections on the plant page. Environment: a GitHub-style daily light calendar (hue = below / in / above the profile's DLI target, below-target days shaded by brightness, partial days dashed), plain facts (hours of light, daily temperature range and swing, humidity range), and daily VPD against the profile's target band, each with a one-line verdict and advice. Care log: full history, filter (Everything / Care / Waterings), add with backdating and a note, delete. Server `dailyEnvironment` + two endpoints; XYChart gained a `band` layer.
- Care plans (ESP-014): profiles gained soak-to, temperature range and feeding interval; every plant gets a Care check (watering, soaking, light, air, temperature, feeding) shown at the top of its page with advice, and its top issue shows on its plant card. The profile form is organized by the plan and says what each setting does.
- Humidity instead of VPD in profiles (ESP-015); Environment's VPD target is derived from it. The History chart shows the profile's ranges (labelled watering and soak lines, dashed humidity/temperature ranges, orange highlight where a line leaves its range, readout flags).
- Profile section on the plant page (after the Care check): the same facts as the profile card (shared `components/ProfileFacts.jsx`), which plants share it, "Change profile" (switches in place) and "Edit this profile" (opens it on the Profiles page via route state and returns to the plant).
- Plant location comes from its hub (ESP-016): hubs are named after their room ("Landing"), and plants show that name instead of having their own location field.
- Probe section and Live Probe page (ESP-017): raw mV, calibration date, reading noise and a 24 h raw chart on each plant; every probe on a hub streaming as gauge tiles at `/plants/hubs/:hubId/live`; shared `useLiveProbe` hook and `lib/live.js` (also used by calibration).
- Branding: the ESPlants icon (`brand/`, `components/EsplantsMark.jsx`) in the main nav ("ESPlants") and the first-run empty state; copy calls the device "your ESPlants hub".
- Touched Lisa's code in three places: route + nav link in `App.jsx`, and a phone rule in `App.css` so five nav links wrap onto their own row.
- Firmware with `SIMULATE=1` (`firmware/`, PlatformIO): WiFi and hub key from a gitignored `secrets.h`, NTP time, readings on the quarter hour into a 24 h RAM buffer, batched uploads with the `system` block, minute check-ins, live mode every 2 s. Tested on a bare ESP32 DevKit against the dev server: `hub-2` appears with 8 simulated probes, and live mode started from the API streamed samples within a minute.
- Hub WiFi setup (ESP-018): with no saved WiFi the hub opens an `ESPlants-<hubId>` setup network (WiFiManager); the Hubs page walks through it. Tested from a phone on the dev board; the wake-button path (GPIO33) is untested until the button is wired.
- Remove a hub: "Remove hub" next to Save when renaming a hub (`DELETE /api/hubs/:id`). Deletes its probes, readings and health history; its plants stay, unassigned. Handy for testing setup from scratch: a hub that's still plugged in comes back within a minute as new.

- Hub screen (ESP-019): a home page (light, humidity, temperature), a hub page (ID, firmware, IP, WiFi) and the plant pages (moisture bars, thirstiest first, four to a page). Press wakes it on home and steps through pages; holding switches between info and plants. It turns off after 30 s. Startup and WiFi setup show full-screen messages (setup shows the network to join). With no display attached, frames go to serial and `firmware/tools/oled-viewer.html` draws them in Chrome. Tested with the viewer and the real button on the dev board; since checked on a real OLED.
- Startup on weak WiFi (ESP-020): WiFi power saving off, 3 join attempts before setup opens, the server's clock as a fallback for internet time, and a watchdog that rejoins WiFi when nothing gets through (30 s at startup, 3 minutes while running).

- Hub enclosure (2026-12-16): a half flowerpot on a louvered saucer, built in Fusion from `hardware/enclosure/build_enclosure.py`, with 3MF print files in `hardware/enclosure/print/`. Brief, parts, extra hardware and open items in `ENCLOSURE.md`. The mux moved to a small header board on the pot floor; the Plant Hub Build Sheet's wiring and shopping list were updated to match.

- HTTPS and more room (ESP-021): `SERVER_URL` starting with `https://` makes the hub use HTTPS, checked against Let's Encrypt's roots in `firmware/include/certs.h`. Tested on the dev board, including with the clock unset; it refuses a site without a Let's Encrypt certificate. The `min_spiffs` partition gives the program 1.875 MB (55% used).

- Real sensor code (`sensors_real.cpp`, ESP-022), now the default (`SIMULATE 0`). Run on the breadboard with the real OLED, button, VEML7700, SHT31-D, mux and one probe: about 2,750 mV dry and 1,044 mV in water (the water dip was measured with a separate test program). Readings and live mode reach the app on the dev server. All the probes passed the `probe_test` bench firmware through the soldered mux (2026-12-22). Not yet tested: all 16 channels in use at once.
- Hub wired through the perfboards (2026-12-21): I2C sensors, OLED, button, mux and one probe on channel 0 all work, and it uploads to the dev server. At the desk upstairs (-72 to -79 dBm) WiFi joins failed often; downstairs near the router it reads -45 dBm. A mux pushed in off by a pin reported steady fake readings on every channel; reseat the mux if unknown channels appear.

- Deployed (2026-12-23): the app is live on Vercel (`DEPLOY.md`), and the hub uploads to `https://garden.mikechuck.com`. Live mode sends a sample every 2 s there (ESP-025), and check-ins only carry the plant list when it changed (ESP-023). No probes are connected to the live site yet.

- Firmware updates over WiFi (ESP-026): `npm run firmware:publish`, steps in `DEPLOY.md`. The hub installs a higher version by itself and goes back to the old one if it can't connect. The hub runs 0.2.0, the first version with it. Tested on the hub with a local server; not yet tested: downloading from the live site, which needs the new server code deployed first.

Next:
1. After the next push: publish a 0.2.1 to check an update from the live site, before the hub is installed
2. Temperature and humidity dropped out for 11 minutes during the update tests (2026-12-23) and came back by themselves. Cause unknown; check the SHT31's connection
3. Calibrate each probe
4. Polish: CSV export link (the server route exists); °F/°C setting undecided
5. Solder the boards (mux EN must go to GND); print the enclosure (hole sizes are set from test prints, see `ENCLOSURE.md`)
6. Six test plants (Basil, Fiddle Leaf Fig, Aloe, Rosemary, Bird of Paradise, Mint) sit on hub-2's probes in the dev database for the screen; delete them when done

Open items:
- Parts: ordered 2026-12-04; sensors, mux, probes, cables and the OLED have arrived. Enclosure hardware (inserts, screws) is listed in `ENCLOSURE.md` and not bought yet.

## Running it

```powershell
copy .env.example .env      # then put any long random string in HUB_KEY
npm run dev                 # app + API
npm run sim -- --backfill 30d --setup   # a month of fake data, 8 demo plants
npm run sim -- --live       # keep a fake hub running (Ctrl+C to stop)
npm test                    # analytics unit tests
```

Firmware (from `firmware/`; copy `include/secrets.example.h` to `include/secrets.h` first):

```powershell
npm run firmware:publish    # from the main folder: update an installed hub over WiFi (DEPLOY.md)
pio run -t upload           # over USB; connects by itself within ~2 min; hold BOOT to make it instant
                            # WiFi is set up from a phone afterwards (Hubs page steps)
pio run -e probe_test -t upload  # bench test for the mux and probes, no WiFi; run the line above to go back
pio device monitor          # serial log
```

## Where the code is

- `server/migrate.js`: telemetry tables (search "Houseplant telemetry")
- `server/index.js`: all telemetry routes (same heading)
- `server/analytics.js`: moisture %, smoothing, watering detection, drying rate, status, DLI, VPD
- `scripts/simulate-hub.js`: the fake hub; the comment at the top explains the model
