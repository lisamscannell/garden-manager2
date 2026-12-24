# ESPlants: UI architecture

How the Houseplants pages are organized. Written before they were built, and
updated since; anything not built yet says so. The goal
is a structure that can grow into the ideas in `IDEAS.md` without a rewrite,
while still reading like the rest of Garden Manager for Lisa.

Status: **agreed 2026-12-04** (ESP-007 to ESP-010), build order steps 1 to 8 done. Visual design: `UI_DESIGN.md`.

---

## 1. Guiding principles

1. **Simple by default, nerdy on demand.** The daily use is a phone glance:
   "who needs water?" That screen stays calm. The Gaggiuino-level detail lives one
   tap deeper, in clearly separated sections.
2. **One place for each kind of logic.** Science (calibration, cycles, fits, VPD,
   DLI) lives on the server in `server/analytics.js`, tested. The client only does
   presentation: scaling to pixels, formatting, layout.
3. **Build the chart engine once.** Every graph (history, cycle overlay, DLI
   bars, sparkline, live gauge) uses the same small set of SVG pieces, so a fix
   or a new feature (hover readout, markers) lands everywhere.
4. **Follow Garden Manager's conventions** (plain JS, plain CSS with its
   variables, `useState`, plain `fetch`, page-as-form editing) and only break one
   with a written reason (section 9).
5. **Easy to hand over.** All new UI in one folder, touching Lisa's existing
   files in exactly two places (a route and a nav link).

---

## 2. Where the code lives

```
src/houseplants/                 everything new; Lisa's src/pages is untouched
  pages/                         one file per route (like src/pages)
    PlantList.jsx                /plants
    PlantDetail.jsx              /plants/:id
    PlantForm.jsx                add/edit, rendered by the pages above (page-as-form)
    ProfileList.jsx              /plants/profiles (ESP-011)
    ProfileForm.jsx              create/edit a care profile (page-as-form)
    HubSetup.jsx                 /plants/hubs
    CalibrateProbe.jsx           guided dry/wet calibration on live readings (ESP-012)
    LiveProbe.jsx                /plants/hubs/:hubId/live?ch=N (ESP-017)
  sections/                      the blocks PlantDetail is made of (see section 4)
    CycleSection.jsx  HistorySection.jsx  EnvironmentSection.jsx
    CareLogSection.jsx  ProbeSection.jsx  CareCheckSection.jsx  ProfileSection.jsx
  charts/                        the chart engine (section 5)
    XYChart.jsx  Sparkline.jsx  CalendarHeatmap.jsx      (BarChart was planned, not built)
    scale.js                     pure math: linear scales, nice ticks, time ticks
  components/                    small shared bits
    SoilColumn.jsx  Field.jsx  RangeField.jsx  ProfileFacts.jsx  EsplantsMark.jsx
  lib/
    api.js                       every fetch() for the feature, one function per route
    format.js                    times ("3 h ago"), units, °C/°F, "est." labels
    careCheck.js                 the Care check's sentences and advice (ESP-014)
    live.js  useLiveProbe.js     live probe mode (ESP-017)
    useWidth.js                  measures a container so charts fill it
    usePolling.js                re-fetch on an interval while the page is open
  houseplants.css                all feature styles; existing variables + chart colors
```

`App.jsx` gets one `<Route path="/plants/*">` and one nav link. Nothing else in
`src/` changes.

---

## 3. Pages and navigation

| Route | Page | Purpose |
|---|---|---|
| `/plants` | PlantList | Cards, thirstiest first. Header: Add plant, Hubs |
| `/plants/:id` | PlantDetail | Everything about one plant (section 4) |
| `/plants/profiles` | ProfileList | Care profiles: list, create, edit, delete (ESP-011) |
| `/plants/hubs` | HubSetup | Hubs, channels, assign probes, calibrate, hub health, firmware version and waiting update |
| `/plants/hubs/:hubId/live` | LiveProbe | Raw mV streaming every ~2 s |

- **Views get URLs; edits don't.** Real routes for anything you'd bookmark or
  go "back" to (a plant, the hub page). Editing uses the existing page-as-form
  pattern: PlantDetail renders `<PlantForm>` in place of itself.
- **Add plant** is PlantList rendering `<PlantForm>` (same pattern as SeedInventory).
- A small Houseplants sub-nav (Plants, Profiles, Hubs) sits above every
  page in the section. Units are a single toggle (section 8).

---

## 4. PlantDetail layout

One scrolling page, in priority order, mobile-first. Sections are separate
components so they can be reordered, collapsed or turned into tabs later
without touching each other.

0. **Order as built:** header, Care check, Profile, Cycles, History, Environment,
   Care log, Probe (collapsed). The Profile section shows the plant's care plan
   and lets you switch profiles or edit the profile itself.
1. **Header:** name, status chip, current %, days until dry, "I watered it",
   Edit, a care-log "+" menu.
2. **Cycle** (the Gaggiuino "shot" view): the current cycle as a curve from the
   last watering, previous cycles as faded ghosts aligned at watering, forecast
   line to the threshold, and the cycle stats strip.
3. **History:** 7/14/30/90-day moisture with threshold line and care markers;
   optional overlays (light, temperature, VPD) on a second axis.
4. **Environment:** DLI calendar with the target band, VPD band, temperature and
   humidity swing.
5. **Care log:** list of events, add/delete.
6. **Probe** (collapsed by default): raw mV, noise, calibration points and date,
   link to hub and live probe.

A range selector at the top drives History and Environment together.

---

## 5. Chart engine

Hand-rolled SVG, no chart library (already decided in `PLAN.md`; gets a
decision record with the section 9 items). The engine is small on purpose:

- **`scale.js`** (pure, unit tested): `linear(domain, range)`, `niceTicks`,
  `timeTicks` (hours / days / weeks depending on span).
- **`XYChart`** is the workhorse (built 2026-12-04; see the comment at the top of
  `charts/XYChart.jsx` for the exact props). Props, roughly:
  ```js
  <XYChart
    x={{ type: 'time' | 'duration', domain }}       // duration = hours since watering (cycle view)
    axes={{ left: { domain, label, unit }, right: { ... } }}
    layers={[                                       // drawn in order
      { kind: 'band', axis: 'left', from, to },     // target range, threshold zone
      { kind: 'line', axis: 'left', points, tone: 'moisture' },
      { kind: 'line', points, tone: 'ghost' },      // previous cycles
      { kind: 'area', axis: 'right', points, tone: 'light' },
      { kind: 'markers', events },                  // care log
    ]}
  />
  ```
  It owns gridlines, axes, a hover/touch crosshair with a readout of every layer
  at that x (the Gaggiuino feel), and gaps: more than 2 h between readings breaks
  the line instead of drawing across an outage.
- **Multiplot rule (History section):** at most two labelled axes. Moisture and
  humidity share the left 0-100% axis; temperature gets the right axis in °F,
  spanning at least 20 °F so a normal day reads as a gentle wave; light is a soft
  background area on its own hidden scale (value shown in the readout). Overlays
  are toggled with chips and drawn thinner than moisture. VPD lives in the
  Environment section rather than adding a third axis.
- **Readout above the chart, not a floating tooltip:** a finger never covers it,
  it doubles as the legend, and it shows the latest values when nothing is
  selected. A care event under the crosshair joins the time label so the chart
  never jumps while dragging. Marker hits are measured in pixels (8 px): on a
  phone one pixel can be over an hour of a 14-day chart.
- **Keyboard:** the chart is focusable; arrow keys move the crosshair, Escape clears it.
- **`CalendarHeatmap`** (daily light): hue encodes the target verdict, shade
  encodes brightness, so a month that is all "below target" still shows its
  sunny and cloudy days. Days with under 20 h of readings are dashed and left
  out of averages, so outages don't skew them.
- **`Sparkline`, `BarChart`, `CalendarHeatmap`** are separate tiny components
  for the shapes XYChart doesn't cover.
- **Sizing:** `useWidth` measures the container; charts draw in real pixels so
  text never stretches. Height is a prop.
- **Colors** come from CSS variables (`--chart-moisture`, `--chart-light`, ...)
  defined in `houseplants.css`, picked to sit with the garden palette, plus one
  "tone" per meaning so the same metric is the same color everywhere.

---

## 6. Data flow

```
database ──► server/analytics.js ──► /api/... JSON ──► lib/api.js ──► page useState ──► sections/charts (props)
```

- **Pages own the data.** Each page fetches what it needs on mount (the
  existing convention) and passes it down as props. Sections and charts never
  fetch.
- **The server does the science.** Endpoints planned for the UI:
  - `GET /api/plants/:id/cycles?count=8` (built): cycles split at waterings, each with
    stats (length, peak, drain-off, rate, half-life, avg DLI/VPD, hours below
    threshold) and its points re-based to hours since watering
  - `?maxPoints=` on readings (not built yet): server downsamples so a 90-day chart sends a few
    hundred points, not 8,600
- **Freshness.** `usePolling` re-fetches every 5 minutes on PlantList and PlantDetail
  (readings arrive every 15 min; the status must flip to "No data" on its own, and
  each refresh rereads 30 days of history, ESP-023), every 30 s on the Hubs page,
  every 2 s on LiveProbe. Polling pauses while the tab is hidden.
- **Saving** follows the existing pattern: `fetch` → on success update local
  state → `alert()` on failure.

---

## 7. States every view must handle

Designed up front, because hardware makes these common:

| State | Where it shows |
|---|---|
| No hubs yet | PlantList, HubSetup: friendly first-run steps |
| Plant with no probe assigned | Card and detail: "Assign a probe" link to HubSetup |
| Probe not calibrated | Card: "Calibrate" link; charts show raw mV instead of % |
| Hub offline (no data 2 h+) | Status chip "No data" + "last seen 3 h ago" |
| Gaps in data | Lines break, never interpolate across an outage |
| Too little history | Rate / forecast / cycle stats show "needs more data" |
| Loading / fetch error | Same as the rest of the app (inline `<p>`) |

---

## 8. Formatting and units

- All formatting goes through `lib/format.js`, never inline in components.
- Temperature is shown in °F (ESP-009). The `tempUnit` setting to switch to °C isn't
  built yet: it would be stored like frost dates (settings table + localStorage cache).
- Estimates (DLI, VPD, half-life) carry an "est." label and a tooltip saying why.
- An optional **"Show raw values"** toggle (localStorage, not built yet) adds mV next to % everywhere,
  the closest thing to Gaggiuino's debug view without cluttering the default.

---

## 9. Convention changes this needs

Agreed and recorded in `DECISIONS.md` (ESP-007 and ESP-008):

1. **Feature folder** `src/houseplants/` instead of more files in `src/pages/`.
   Why: ~25 files with shared charts would swamp `src/pages/`, and one folder is
   easy to review and hand over.
2. **Shared components and hooks.** The app has none today (helpers are copied
   per page). Charts can't be copied per page.
3. **Feature CSS file** `houseplants.css` instead of adding to the 900-line
   `App.css`.
4. Still unchanged: plain JS, `useState` only (no Context or state library),
   plain `fetch`, existing CSS variables, page-as-form editing.

---

## 10. Testing and checking

- `scale.js`, `format.js` and the new server cycle math get `node --test` unit tests.
- Every page is checked in Chrome DevTools at phone width (375 px) and desktop,
  against simulator data, including the states in section 7 (simulator outages,
  unassigned and uncalibrated channels already exist in the demo data).

---

## 11. Build order

Vertical slices, each usable on its own:

Steps 1 to 8 are done. From step 9, the raw-values toggle and the CSV export link are left.

1. **Skeleton:** folder, route, nav link, `api.js`, `format.js`, `houseplants.css`
2. **PlantList:** cards with StatusChip, MoistureBar, Sparkline
3. **PlantForm:** add/edit with care-profile presets
4. **HubSetup:** assign and calibrate (needed before any real hardware works)
5. **Chart engine + History section:** `scale.js`, `XYChart`, markers, hover
6. **Cycles:** server endpoint, Cycle section with ghosts, stats, forecast
7. **Environment + Care log sections**
8. **Probe section, hub health, LiveProbe page**
9. **Polish:** raw-values toggle, CSV export link, empty-state copy

## Questions, now decided

1. °F or °C by default? °F (ESP-009).
2. PlantDetail as one scrolling page (proposed) or tabs? One scrolling page (ESP-010).
3. Agree to the three convention changes in section 9? Yes (ESP-007, ESP-008).
