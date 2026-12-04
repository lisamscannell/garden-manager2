# ESPlants: UI ideas

The name is a nod to Gaggiuino, so the goal is the same feel: every number is
visible, every curve can be inspected and compared, and the behavior is tunable.

The core idea: **a watering cycle is a "shot".** A pot gets watered, drains,
dries out and gets watered again. Build the UI around that cycle and most of the
features below follow from it.

Status key: **[now]** = buildable from data already collected, **[schema]** =
needs the groundwork in "Design now" (see README), **[later]** = nice to have.

## Gaggiuino feature → ESPlants version

| Gaggiuino | ESPlants | Status |
|---|---|---|
| Shot graph (pressure, flow, temp, weight) | **Cycle graph:** moisture % from one watering to the next, with light, temperature and VPD on secondary axes | [now] |
| Reference shot ghost | **Ghost of previous cycles**, aligned at the moment of watering, so a faster-drying cycle stands out | [now] |
| Shot stats | **Cycle stats:** length, peak % after watering, drain-off in the first 2 h, drying rate, average DLI and VPD, minimum %, hours below threshold | [now] |
| Profiles | **Care profiles:** species presets (Succulent, Tropical, Fussy Calathea) setting threshold, target DLI and target VPD range; editable per plant | [schema] |
| Shot history | **Cycle history table**, sortable, one sparkline per cycle | [now] |
| Predicted end weight | **Forecast line** from the current curve to its predicted dry time, with an uncertainty band | [now] |
| Calibration / system info | **Probe diagnostics:** raw mV, noise, dry-point drift, calibration date; **hub page:** uptime, WiFi signal, free memory, buffered readings, reset reason | [schema] |
| Live gauges | **Live probe mode:** raw mV updating every couple of seconds (dip a probe in water and watch it move) | [schema] |

## Derived metrics

- **VPD (vapor pressure deficit, kPa)** from temperature and humidity. Drives how fast leaves lose water. Show it as a band against the species target. [now]
- **Moisture half-life.** Pots dry roughly exponentially, so fit `pct = a·e^(−kt)` per cycle and show the half-life in days. More honest than the current straight-line %/day. [now]
- **Thirst vs environment.** Scatter of drying rate against DLI or VPD per cycle ("your Pothos drinks 2× faster on sunny days"). [now]
- **Pot-bound indicator.** Drying rate creeping up over months under similar conditions: time to repot. Repot events (care log) explain the jumps. [schema]
- **Watering dose.** How far moisture rose. A rise to only 60% suggests the soil didn't soak through. [now]
- **Watering habits.** Histogram of moisture at the moment of watering ("you water the Monstera at 41% on average; threshold 30%"), streaks, stress hours below threshold, and hours above ~85% (rot risk). [now]
- **Light calendar.** GitHub-style heatmap of daily DLI per hub with the species target band; photoperiod (hours above ~100 lux); day-length trend through winter. [now]
- **Environment stability.** Daily temperature and humidity swing; cold-draft detection (sudden temperature drop). [now]

## Other

- **Care log** markers on every chart: watered, repotted, fertilized, moved, pruned, free-text note. [schema]
- **CSV export** per plant, for spreadsheet analysis. [schema]
- **Dark "lab" theme** for the nerd pages, kept to the existing CSS variables. [later]

## Honest labels

- Capacitive moisture is a relative reading, not volumetric water content.
- Light is measured once per hub, not per plant.
- VPD here uses air temperature, not leaf temperature.

Mark these "est." in the UI so the nerdy numbers stay trustworthy.
