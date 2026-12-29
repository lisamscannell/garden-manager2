# ESPlants: decisions

Same format as `.context/DECISIONS.md`, which covers the rest of the app.

---

## ESP-001: The hub sends raw millivolts; the server calibrates

**Date**: 2026-12-03
**Status**: Accepted

**Context**: Each capacitive probe reads a slightly different voltage for "bone dry" and "soaking wet". Something has to turn millivolts into a moisture %.

**Decision**: The hub only sends raw millivolts. Each probe's dry/wet points live in the `sensors` table, and the server converts to % when data is read.

**Consequences**:
- (+) Recalibrating is a button on the Hub Setup page, never a firmware reflash; old readings are reinterpreted automatically
- (-) % and watering detection are computed per request (cheap at this data size)

**Relevant code**: `server/analytics.js`, `server/index.js` (Houseplant telemetry section)

---

## ESP-002: Hub key in an environment variable; analytics in its own file

**Date**: 2026-12-03
**Status**: Accepted

**Decision**:
- The shared secret is `process.env.HUB_KEY` (`.env` in dev, a Vercel setting in production), NOT the `settings` table, because `GET /api/settings` returns that whole table to anyone.
- The pure math lives in `server/analytics.js` so `npm test` can test it without starting the server.

**Consequences**:
- (-) `ship.bat`, `server-install.sh` and `install-garden.sh` copy server files by name; `server/analytics.js` was added to all three, and any future server file must be too. (Those scripts are gone since the move to Vercel, 2026-12-23.)

---

## ESP-003: One care log instead of a watering log

**Date**: 2026-12-03
**Status**: Accepted

**Context**: The UI ideas (`IDEAS.md`) want repotting, fertilizing, moving and notes as chart markers, not just waterings. A repot also explains a jump in drying rate.

**Decision**: `care_events (id, plantId, ts, type, source, note)` replaced `watering_events`. Watering detection only reads and writes `type = 'watered'`. `db.js` copies any old `watering_events` rows over and drops that table (it never reached production).

**Consequences**:
- (+) One table and one route (`POST /api/plants/:id/events`) for every kind of event
- (-) Deleting a false detection is undone if the probe is later recalibrated or reassigned, since that re-runs detection over the whole history

---

## ESP-004: Target bands stored per plant; presets live in the UI

**Date**: 2026-12-03
**Status**: Superseded by ESP-011

**Decision**: `plants` gets `careProfile, dliMin, dliMax, vpdMin, vpdMax`. A care profile (e.g. "Tropical") is a preset in the frontend that fills in those numbers; the plant keeps its own copy, so it can be tweaked without affecting other plants. `careProfile` only records which preset was used.

**Consequences**: (+) No profiles table to manage. (-) Changing a preset doesn't update plants that already used it.

---

## ESP-005: Live probe mode is in memory, driven by check-ins

**Date**: 2026-12-03
**Status**: Accepted; the samples are now in the database, not in memory (ESP-023)

**Context**: The Gaggiuino-style live view (raw mV every couple of seconds) needs the hub to switch to fast sampling on request. The hub can't receive incoming connections behind home NAT, so it has to ask.

**Decision**:
- The hub checks in with an empty upload every minute; every telemetry response carries `liveUntil`.
- While live, it posts samples with `live: true` every ~2 s. The server keeps the last 300 per hub in memory and never writes them to the database.

**Rationale**: Storing live samples would pollute the history and make a probe dunked in water look like a watering. In memory is fine because PM2 runs a single process; a restart just ends the session.

**Consequences**:
- (+) No new auth route for the device; the existing `X-Hub-Key` upload carries everything
- (-) Up to a minute before live mode starts, so the UI should offer 5+ minute sessions
- (-) ~1,440 check-ins a day per hub (trivial for the server; they only touch `hubs.lastSeen`)

---

## ESP-006: Hub health history in `hub_status`

**Date**: 2026-12-03
**Status**: Accepted

**Decision**: An optional `system` block on uploads (`rssi, uptimeS, freeHeap, buffered, resetReason`) is stored as one row per upload that has readings (about 96 a day), so WiFi signal and memory can be charted over time.

**Consequences**: (-) Rows are stamped with the server's receive time, so a simulator backfill creates no status history; only live runs and the real hub do.

---

## ESP-007: Hand-rolled SVG charts, no chart library

**Date**: 2026-12-04
**Status**: Accepted

**Decision**: One small chart engine in `src/houseplants/charts/` (`scale.js`, `XYChart`, `Sparkline`, `BarChart`, `CalendarHeatmap`), drawn as inline SVG.

**Rationale**: Matches the app's minimal-dependency style, and the charts we want (aligned cycle ghosts, care markers, gaps at outages, a crosshair that reads every series) are custom anyway. Lisa can read and change all of it.

**Consequences**: (-) We own axis ticks, hover and resizing; kept small by building them once.

---

## ESP-008: Houseplants UI in a feature folder with shared components

**Date**: 2026-12-04
**Status**: Accepted

**Context**: Garden Manager keeps one file per route in `src/pages/`, has no shared components or hooks, and puts all styles in `App.css`. The Houseplants UI is ~25 files that share charts and widgets.

**Decision**:
- All new UI lives in `src/houseplants/` (`pages/`, `sections/`, `charts/`, `components/`, `lib/`). Lisa's code changes in two places only: a `/plants/*` route and a nav link in `App.jsx`.
- Shared components and small hooks (`useWidth`, `usePolling`) are allowed inside that folder.
- Styles go in `src/houseplants/houseplants.css`, using the existing CSS variables plus a few chart colors.
- Unchanged: plain JS, `useState` only (no Context or state library), plain `fetch`, page-as-form editing.

**Consequences**: (+) Easy to review and hand over; charts fixed once apply everywhere. (-) Two code styles in one app; the folder's README section in `UI_ARCHITECTURE.md` explains why.

---

## ESP-009: °F by default

**Date**: 2026-12-04
**Status**: Accepted

**Decision**: Temperatures are stored in °C (what the sensor reports) and shown in °F by default, with a `tempUnit` setting stored like the frost dates (settings table, cached in localStorage).

---

## ESP-010: Plant detail is one scrolling page of sections

**Date**: 2026-12-04
**Status**: Accepted

**Decision**: PlantDetail stacks independent section components in priority order (header, cycle, history, environment, care log, probe) rather than tabs.

**Rationale**: Better on a phone (one thumb, no hunting for tabs), and because sections are separate components, switching to tabs later is cheap.

---

## ESP-011: Care profiles are shared and linked, with their own page

**Date**: 2026-12-04
**Status**: Accepted (supersedes ESP-004)

**Context**: Copying a preset's numbers onto each plant (ESP-004) meant changing the watering point for five ferns meant editing five plants, and there was no way to save your own settings for future plants.

**Decision**:
- `care_profiles (id, name UNIQUE, description, dryThresholdPct, dliMin, dliMax, vpdMin, vpdMax)`. Plants have `profileId`; their watering point and targets come from the profile (every plant query joins it, see `PLANT_SELECT` in `server/index.js`).
- Editing a profile changes every plant using it, like a Gaggiuino profile. The edit form names the plants that will change.
- Five starter profiles are inserted only when the table is empty, so deleting or renaming one sticks. All profiles are editable.
- A profile in use can't be deleted (409, naming the plants); every plant always has a profile.
- UI: profiles get their own page, `/plants/profiles` (list, create, edit, delete). The plant form keeps only "About this plant" and a profile picker. A Houseplants sub-nav (Plants, Profiles) links them.

**Consequences**:
- (+) One change updates every plant that should change; custom profiles are reusable.
- (-) A one-off plant needs its own profile to get unusual settings. Per-plant overrides can be added later if that gets annoying.
- `db.js` migrates dev databases from the ESP-004 columns (never shipped).

---

## ESP-012: Calibration uses live samples, with mix-up guards

**Date**: 2026-12-04
**Status**: Accepted

**Context**: The plan had "Record dry / Record wet" store the latest reading. Stored readings arrive every 15 minutes, so tapping "Record wet" right after dipping the probe would save a reading from before the dip: a silently wrong calibration.

**Decision**:
- `POST /api/sensors/:id/calibrate` uses the median of the channel's last 5 live samples from the past 15 s, never stored readings. Without live samples it returns 409.
- The Calibrate page starts live mode on open (10 min), shows the live mV with a trace and a Steady/Settling indicator, enables Record only when the last 5 samples are within 40 mV, and stops live mode when you leave.
- The server refuses a calibration where wet is higher than dry (steps swapped) or the two are under 200 mV apart (probe not in water, or faulty). A working probe differs by about 1,000 mV or more.

**Consequences**: (+) A calibration can't be saved from stale or mixed-up readings. (-) Calibrating needs the hub online, and live mode takes up to a minute to start.

---

## ESP-013: Cycles are compared by half-life; repeat waterings merge

**Date**: 2026-12-04
**Status**: Accepted

**Decision**:
- `GET /api/plants/:id/cycles` splits the last 90 days at waterings (`buildCycles` in `analytics.js`). The current cycle always exists from the moment of watering, even before its first reading.
- The Cycles section compares the current cycle with recent ones by **half-life**, not %/day. Pots dry roughly exponentially (fast when wet), so a cycle 2 days in always has a higher %/day than whole past cycles; the first version reported "17% faster" for a cycle that was tracking its predecessor almost exactly. A half-life is the same at any point in the cycle.
- A manual "I watered it" within 10 minutes of another manual watering returns the existing one instead of adding a duplicate (double taps produced 13 waterings in 7 seconds during testing). The button turns into "Watering logged. Undo".

**Consequences**: (-) Half-life needs ~8 hours of readings, so a brand-new cycle shows "the comparison appears once there are about 8 hours of readings".

---

## ESP-014: The profile is a care plan, and the Care check steers by it

**Date**: 2026-12-04
**Status**: Accepted

**Context**: A profile only drew a dashed line and a green band. Nothing told you what to change, and it wasn't clear what a profile was for beyond the watering point.

**Decision**:
- Profiles gain `soakToPct` (what a good watering should reach), `tempMinC` / `tempMaxC` (stored in °C, typed and shown in °F) and `feedEveryWeeks`. Any setting but the watering point can be blank, which skips that check. The five starters get values for all of them.
- `careCheck` in `analytics.js` judges six parts of the plan from the last finished cycle, the latest watering's peak, the hub's last 7 full days and the care log: **watering** (late: > 12 h below the line; early: still 25+ points above it), **soaking** (peak more than 5 under soak-to), **light**, **air**, **temperature** (the week's lowest and highest) and **feeding** (due after N weeks; rests November to February).
- The server returns verdicts and numbers (`status`, `reason`, facts); `src/houseplants/lib/careCheck.js` writes the sentences and advice. Units and wording stay in the app.
- Shown as a Care check section at the top of each plant page (problems first, "I fed it" when feeding is due), and as the single most important issue on each plant card (`topIssue`, most harmful first; "Needs water" is skipped because the list already groups by it).
- The profile form is organized by the plan (Watering, Light, Air, Temperature, Feeding), each section saying what the Care check does with it.

**Consequences**:
- (+) Every profile setting now leads to advice.
- (-) The feeding season is fixed to March-September (`GROWING_MONTHS`, a shortcut comment marks it).
- (-) Plants on one hub share light and air, so their light and air verdicts match; expected with one sensor set per hub.

---

## ESP-015: Profiles set humidity, not VPD; profile ranges show on the History chart

**Date**: 2026-12-04
**Status**: Accepted (changes the air part of ESP-014)

**Context**: VPD was too technical as a profile setting: care guides, plant tags and humidifiers all speak relative humidity, and nobody knows a fern's VPD offhand.

**Decision**:
- Profiles store `rhMin` / `rhMax` (%) instead of a VPD range. Starters: tropical foliage 40-60, humidity lover 55-75, drought tolerant 30-50, bright-light tree 40-60, succulent 20-40. The Care check's air row judges the week's average humidity.
- VPD stays on the Environment section, with its target **derived** from the humidity range at the room's average temperature over full days (`vpdBandFromRh`), and the chart says so ("55 to 75% at this room's average 70°F"). The heat side of VPD is covered by the temperature range.
- The History chart shows the profile's ranges: labelled lines for the watering point and soak level; dashed range lines in the series' color for humidity and temperature when those overlays are on; a soft orange highlight under any stretch of a line outside its range (including moisture below the watering point); and the readout flags out-of-range values ("Humidity 45% below 55 to 75%"). Light has no range here: its target is a daily total, shown on Environment.
- Shaded bands were tried first and dropped: humidity's and temperature's overlapped into unreadable mud on a phone.

**Consequences**: (+) Settings anyone can fill in from a plant tag; the chart answers "is everything within profile?" at a glance. (-) The derived VPD band uses one average temperature for the whole window.

---

## ESP-016: A plant's location is its hub's name

**Date**: 2026-12-04
**Status**: Accepted

**Context**: Plants sit close to the hub their probe is plugged into, and the hub supplies their light, temperature and humidity. A separate location on each plant duplicated that and could drift out of sync with where the hub actually is.

**Decision**:
- Plants have no location field. `PLANT_SELECT` returns `location` as the name of the hub the plant's probe is on, or null while that hub is unnamed (its name is then just its ID).
- Hubs have one setting, a room name ("Landing"), which replaces the separate name and location. The Hubs page asks for it as "Room name: shown as the location of every plant on this hub".
- `hubLabel()` words a hub consistently: "the Landing hub" once named, "ESPlants hub hub-1" before.
- The simulator's `--setup` names the demo hub "Living room". `db.js` drops the old `plants.location` and `hubs.location` columns (dev data only).

**Consequences**: (+) One name per room, set once. (-) A plant without a probe has no location; it gets one when its probe is assigned.

---

## ESP-017: Probe section and Live Probe page

**Date**: 2026-12-04
**Status**: Accepted

**Decision**:
- **Probe section** (last on the plant page, collapsed by default): channel and hub, latest raw mV and %, dry/wet points, when it was calibrated (`sensors.calibratedAt`, set whenever the dry or wet point changes), reading noise, and a 24 h raw-mV chart with the calibration points as reference lines. "Watch it live" opens the Live Probe page with this channel highlighted; "Recalibrate" opens its calibration on the Hubs page (route state `{ calibrateId, returnTo }`) and returns to the plant.
- **Reading noise** (`readingNoise` in `analytics.js`) is the spread of reading-to-reading changes divided by √2, ignoring jumps over 200 mV (waterings). Between 15-minute readings the soil barely dries, so a change is mostly noise. The first version (distance from a 3-reading median) read 2 mV for a probe with ±15 mV of noise, because the median is often the reading itself.
- **Live Probe page** (`/plants/hubs/:hubId/live?ch=N`): every channel on the hub as a dark gauge tile (plant, live mV, %, a one-minute trace, Steady/Settling), with "Streaming until 2:17 AM, Keep going". Opened from the Hubs page ("Watch live") or a plant's Probe section.
- **`useLiveProbe` + `lib/live.js`**: the live-mode lifecycle (start on open, poll every 2 s, stop on leave) and the per-channel view (`channelView`) are shared by the Calibrate and Live Probe pages. Extending a running session keeps its samples, so traces don't reset.

**Consequences**: (-) Probes calibrated before this change show "calibrated before this was tracked".

---

## ESP-018: Hub WiFi setup through its own setup network

**Date**: 2026-12-04
**Status**: Accepted

**Context**: A new hub has to learn the home WiFi password. Garden Manager can't give it the password: until the hub is on WiFi, the app has no way to reach it. Phone browsers (Safari above all) can't talk to it over Bluetooth or USB either.

**Decision**:
- With no saved WiFi, or when the saved one can't be reached at power-up, the hub opens an open network named `ESPlants-<hubId>` with a page at 192.168.4.1 to pick the home WiFi. This uses the WiFiManager library (`tzapu/WiFiManager`) instead of hand-written portal code.
- The password is saved on the chip, not in `secrets.h`, so it survives reflashing. `secrets.h` now holds only `HUB_KEY` and `SERVER_URL`, which are set once when the hub is built.
- The setup network closes after 5 minutes and the hub retries the saved WiFi, so after a power cut it doesn't wait in setup while the router reboots. Holding the wake button (GPIO33) at power-up opens setup on purpose, e.g. for a new router.
- The Hubs page shows the steps: full when no hub has reported yet, collapsed under "Add another hub, or move one to a new WiFi" otherwise.
- NTP tries `pool.ntp.org`; if there's no time after 20 s it logs the gateway and DNS, then switches to time servers by IP address. On the dev board the pool missed once in four boots. (Replaced by the server-clock fallback in ESP-020.)
- The setup page is restyled to match Garden Manager: `firmware/include/wm_strings_esplants.h` is our copy of WiFiManager's strings file (page text, styles, network rows), picked with `WM_STRINGS_FILE`. WiFiManager is pinned to 2.0.17 because the copy must match that version; to upgrade, copy the new version's `wm_strings_en.h` and redo the changes between the `ESPlants:` comment and the end of `HTTP_STYLE`. The phone has no internet during setup, so headings fall back to Georgia.

**Consequences**: (+) Lisa can set up or move a hub from her phone without a computer, on a page that looks like the rest of Garden Manager. (-) The setup page stops updating when the hub switches networks; its "Connecting to your WiFi" page and the guide both say this is normal. (-) The setup network is open, so a neighbour in range during those 5 minutes could pick the WiFi; the hub key still stops anyone posting data as the hub.
---

## ESP-019: The hub's screen

**Date**: 2026-12-04
**Status**: Accepted

**Context**: The hub only knows probe channels and millivolts. Plant names, calibration and watering status live on the server.

**Decision**:
- Every telemetry reply (uploads and minute check-ins) carries the hub's room `name` and its `plants` (`name`, `pct`, `status`, `days`), sorted thirstiest first with the same comparator as the plant list (`byThirst`). The hub just draws them, so a rename or assignment shows on the screen within a minute.
- 128x64 layout: every page has a status line (room, page n/m on plant pages only, "now"/"3m"/"offline", WiFi bars). The room name gets the space up to the upload age where there's no page number (15 characters next to "now").
- Pages: **home** (Light, Hum, Temp in large type, read from the sensors each time it opens; no "lux" and short labels because a large line holds 10 characters), the **hub page** (ID, firmware, running time, IP, WiFi dBm), and the **plant pages** (four per page: name in 11 characters, longer ones end in ".", a moisture bar and %; "Needs water" rows inverted, uncalibrated probes "--"). Only the plant pages are numbered.
- The button (GPIO33, the same one that opens WiFi setup at power-up): a press wakes the screen on home, then switches between home and the hub page, or turns to the next plant page; holding it 0.7 s switches between those info pages and the plants. Nothing turns by itself. The screen starts on home and turns off after 30 s without a press, against burn-in.
- Startup and WiFi setup show full-screen messages; setup names the network to join and 192.168.4.1.
- Adafruit SSD1306 + GFX for drawing, ArduinoJson for the reply (the hand-parsed `liveUntil` no longer covered it).
- With `MIRROR_SCREEN` (on while `SIMULATE` is), each new frame is printed to serial as `FRAME <hex>`, and `firmware/tools/oled-viewer.html` draws it in Chrome over Web Serial. That is how the screen was built and tested before the OLED arrived.

**Consequences**: (+) Works with no display attached; the same code drives the real one. (-) Each check-in now runs the plant summaries for that hub's plants (about 16 ms for six plants on the dev server).

---

## ESP-020: Hub startup on weak WiFi

**Date**: 2026-12-04
**Status**: Accepted

**Context**: On the dev board's weak signal (-73 to -81 dBm) three things failed intermittently: internet time (NTP) not answering, uploads timing out after 10 s, and a single failed WiFi join opening the setup network for 5 minutes.

**Decision**:
- WiFi power saving is off (`WiFi.setSleep(false)`). The hub runs on a charger, and the radio sleeping between beacons made pings take ~205 ms on average; with it off, 17 ms. The HTTP timeout is 15 s.
- If internet time hasn't arrived 10 s after joining WiFi, the hub checks in every 10 s and sets its clock from the reply's `now`. This replaced trying time servers by IP address, which also failed sometimes. Tested by pointing NTP at a name that doesn't exist.
- WiFiManager tries the saved WiFi 3 times before opening setup.
- Rejoin watchdog (`rejoinIfStuck`): three times the hub stayed joined to WiFi and answered pings while none of its own requests arrived, for a minute or more after a restart. If nothing has got through for 30 s while waiting for the time, or 3 minutes while running, it disconnects and joins the saved WiFi again. Tested with the API stopped: it rejoined in about 1 s, and in one run internet time, silent for the 30 s before, answered within 6 s of rejoining.
- The serial mirror prints a blank line before each frame, and the viewer finds `FRAME` anywhere in a line, because the first bytes after a quiet spell sometimes arrived garbled. Once the USB link itself misbehaved (the same fragment repeated far faster than the link can carry); unplugging and replugging the USB cable cleared it.

**Consequences**: (+) The hub needs only WiFi and Garden Manager to start, and gets itself unstuck. (-) Slightly more power use, irrelevant on a charger. (-) If Garden Manager itself is down, the hub rejoins WiFi every 3 minutes, which is harmless.
---

## ESP-021: HTTPS to production, and a larger program partition

**Date**: 2026-12-04
**Status**: Accepted

**Context**: The hub key travels in a header, so production traffic must be encrypted, and the hub must not trust just any server. The firmware had also reached 82.8% of its 1.25 MB program slot.

**Decision**:
- `SERVER_URL` decides: `https://...` uses `WiFiClientSecure` with `setCACert(LETS_ENCRYPT_ROOTS)`; `http://` (the dev server on the LAN) stays plain. No `setInsecure()`.
- `include/certs.h` holds four Let's Encrypt roots: ISRG Root X1 and X2, and the newer Root YR and YE (valid to 2045). Production (`garden.mikechuck.com`) is issued by YR2 under Root YR and sends Root YR cross-signed by X1, so X1 covers it today and Root YR keeps it working once Let's Encrypt stops cross-signing, without reflashing an installed hub. X1's fingerprint matches Windows' trusted store; the downloaded Root YR has the same key as the cross-signed copy the server sends.
- Tested on the dev board: production answered over HTTPS (Express's "Cannot POST /api/telemetry", the route not deployed yet), including with the clock unset, so the server-clock fallback works over HTTPS; google.com was refused with "X509 - Certificate verification failed" before anything was sent.
- The watchdog counts any HTTP reply (even an error) as getting through, so a hub with a wrong key doesn't keep rejoining WiFi.
- Partition table `min_spiffs.csv`: 1.875 MB per program slot (55% used), still two slots so updates over WiFi stay possible later, and the saved-WiFi area is at the same address, so WiFi setup survived the switch.

**Consequences**: (+) The production hub is ready to point at `https://garden.mikechuck.com` once the server code is deployed. (-) If Let's Encrypt ever moves to roots beyond these four, `certs.h` needs updating before the hub can connect.

---

## ESP-022: Reading the real sensors

**Date**: 2026-12-20
**Status**: Accepted

**Context**: With the parts on a breadboard, empty mux channels didn't read as "nothing": they float, picking up mains hum or a fading copy of the channel before. Uploading those would create probes that don't exist.

**Decision**:
- `readMoisture` averages over one 60 Hz mains cycle and also measures the noise. A channel counts as having a probe only between 500 and 3,100 mV with noise under 40 mV. Over 23 scans the probe had 5 to 8 mV of noise; the empty channel right after it, the only one above 500 mV, had 297 to 700.
- No capacitor on the mux's SIG pin: one probe was steady to within 10 mV without it.
- Light: gain 1/8, measured again at gain 2 in a dim room, both at 100 ms, with Vishay's correction above 1,000 lux. Lux per count comes from Vishay's current application note (0.0042 at the most sensitive setting); Adafruit's library still has the older 0.0036, which reads about 14% low.
- Both I2C sensors are read directly, without adding libraries.

**Consequences**: (+) Unused channels stay out of the app, and an unplugged probe goes missing instead of reporting nonsense. (-) A probe stuck at 3.3 V (miswired or faulty) also just goes missing.

---

## ESP-023: Live samples in the database, and lighter check-ins

**Date**: 2026-12-23
**Status**: Accepted

**Context**: On Vercel, the hub and the app may reach different copies of the server, so live samples can't sit in one copy's memory. Turso's free plan also counts rows read (500 million a month), and every one-minute check-in reread 30 days of history for the hub's screen: about 2.5 billion rows a month for 16 probes.

**Decision**:
- Live samples go in their own table, `live_samples`, and `hubs.liveUntil` holds the session's end. Starting or stopping a session clears that hub's samples. They still never enter `moisture_readings`.
- The reply carries `plants` on uploads with readings, and on the first check-in after a plant, profile, probe, hub name or care event changes (`hubs.screenStale`). Otherwise it's left out, and the hub keeps the list it has. No firmware change.

**Consequences**: (+) Measured on Turso with 30 days of history and 8 plants: a check-in reads 3 rows, an upload or a plant list refresh about 28,000. (+) Changes still reach the screen within a minute. (-) An open Houseplants page rereads the history too, so it refreshes every 5 minutes instead of every minute.

---

## ESP-024: The hub can have a backup address

**Date**: 2026-12-23
**Status**: Accepted

**Context**: The new site is tested at `garden.xanderscannell.com` before `garden.mikechuck.com` moves to it, and changing the hub's address means flashing it over USB.

**Decision**: `secrets.h` can also set `SERVER_URL_BACKUP`. When an upload to one address fails (no connection, bad certificate, or any reply but 200), the hub sends it to the other and stays there until the next 15-minute reading, when it tries `SERVER_URL` first again.

**Consequences**: (+) Until the switchover, `garden.mikechuck.com` answers 404 and uploads go to the test address; once it serves the new app, the hub moves over by itself within 15 minutes. (-) The hub key is sent to both addresses, so both must be ours.

**Update (2026-12-23)**: The move is done, and the hub has no backup address set. The setting still works if it's needed again.

---

## ESP-025: One connection for live samples

**Date**: 2026-12-23
**Status**: Accepted

**Context**: Over HTTPS, live samples arrived every 4 to 5 s instead of every 2, because each post opened a new secure connection. Calibration needs three samples within 15 s.

**Decision**: The hub keeps its connection open between posts, and opens a new one if the last post was more than 10 s ago. The server or router may have silently dropped an idle connection, which would look like a failed upload and switch the hub to its backup address.

**Consequences**: (+) Measured on the hub at -67 dBm: a sample every 2 s, and at least 7 in any 15 s. One-minute check-ins still open a new connection each time.

---

## ESP-026: Firmware updates over WiFi

**Date**: 2026-12-23
**Status**: Accepted

**Context**: Once the hub is installed, a USB cable is no way to update it. The compiled firmware contains the hub key, and the GitHub repo is public, so a build can't be committed or served openly. A bad build must not leave the hub unreachable.

**Decision**:
- `npm run firmware:publish` builds the firmware and uploads it to the server the build reports to. The build is stored in the database (`hub_firmware`), one per hub because the hub's ID is compiled in. It's about 1.1 MB, under Vercel's 4.5 MB limit for requests and replies. Vercel Blob would have added a package, a store and another secret; moving the key out of the build would have added a setup step to every hub.
- Publishing and downloading both need the hub key, and the download is marked `no-store`.
- Publishing is the approval: the hub installs by itself. The app has no login, so an Install button would have been open to anyone with the address.
- Every reply to an upload or check-in names the waiting build (`version`, `md5`, `size`), read without loading the file. Only a higher version is offered, so a hub flashed over USB with something newer isn't put back.
- The hub starts an update only when live mode is off and no readings are waiting in RAM. It checks the size and MD5, and the chip checks the program's own checksum. After a failed download it waits 15 minutes.
- A new version is on trial until Garden Manager accepts an upload from it. After 10 minutes, or any restart before that, the ESP32's bootloader starts the old version. The installed Arduino core supports this, but it confirms new versions by itself before `setup()` unless `verifyRollbackLater()` returns true (`ota.cpp`).
- The hub remembers the MD5 of a build it gave up on, never installs it again, and reports it, so the Hubs page can say so.

**Tested on the hub** (against a local server, over HTTP): an update from 0.1.1 to 0.1.2; a corrupted download and one cut off halfway, both refused, with the retry 15 minutes later working; an offer during live mode, held until it ended; a build with a wrong server address, which went back after 10 minutes and wasn't offered again. The hub then updated itself to 0.2.0, which reports to the live site.

**Tested from the live site** (0.2.0 to 0.2.1, over HTTPS at -69 dBm): the first download stopped partway and was refused, for an unknown reason. The second, after restarting the hub, took 26 s and worked.

**Consequences**: (+) No USB after the first version with this. (-) The trial only proves the hub can connect, not that its sensors work. (-) If the site or WiFi is down, or the hub is unplugged, in the first minutes after an update, a good build is given up on too; publish it again under a higher version. (-) Readings taken during a trial that fails are lost. (-) Anyone with the hub key can publish firmware, not just send readings.

---

## ESP-027: The hub enclosure is table-top only

**Date**: 2026-12-29
**Status**: Accepted

**Context**: The half-pot enclosure (wall or shelf, cables out the bottom) was printed and assembled. It did not fit once all the wires were in.

**Decision**: A full round pot that stands on a table. Probe plugs and USB go straight in through the back. Both boards stand on a base, so they are wired in the open and the pot is lowered over them.

**Consequences**: (+) About 2.5 times the room inside. (+) The soldered boards are reused as they are. (+) Probes can be swapped without opening the case. (-) No wall mounting. (-) 120 mm across instead of 104 x 56. (-) A tug on a cable now pulls its plug straight off, so the cable clamp matters more.
