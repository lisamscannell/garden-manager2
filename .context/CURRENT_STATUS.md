# Project Status

**Last updated**: 2026-12-30

## Current Position

**Phase**: Phase 5 — Polish & Maintenance
**Subphase**: All pages built; live on Vercel since 2026-12-23
**Progress**: ~95% complete

## Recently Completed

- Seed Inventory — full CRUD, CSV import with a template, category/season filters
- Seed Starts (Sowing Events) — create, track status, tasks per start
- Daily Tasks page — 4 sections: Starts Planned This Week, Garden Tasks, Upcoming Transplants, What Needs Starting
- Task persistence — tasks stored in SQLite, editable via TaskForm
- Garden settings persistence — frost dates and zip code saved to SQLite via `/api/settings`
- **2026-04-26**: Fixed "New Sowing Event" button missing when opening a seed from Daily Tasks "What Needs Starting?" — wired up `onNewSowingEvent` and `onOpenSowingEvent` props in DailyTasks, added `sowingForSeed` and `seedForReturn` states
- **2026-04-26**: Added "Dense Container" option to Sowing Container dropdown in SowingForm
- **2026-04-26**: Skip Year feature — seeds can be skipped for the current calendar year from "What Needs Starting?" cards; `skipYear INTEGER` column added to seeds table; skipped seeds auto-reappear next year; Un-skip available in SeedForm
- **2026-04-26**: "Start Now" button on "What Needs Starting?" cards — opens new sowing event form directly without going through the seed detail form
- **2026-04-27**: Sowing form auto-sets Status = Anticipated when Planned Sow Date is entered; Status = Active when Actual Sow Date is entered
- **2026-04-27**: Fixed "What Needs Starting?" suppression — Active/Anticipated events now suppress seeds regardless of whether a date is filled in
- **2026-04-27**: Avg Days to Emergence stat on Seed Packet form (Growing Details section) — calculated from all historical sowing events with both actualSowDate and emergenceDate
- **2026-04-27**: Expected emergence date on Seed Starts "Watch for Emergence" section — computed per-seed from historical average, shown as "sow date → expected date" in green italic
- **2026-04-27**: Home page dashboard: days to last frost, active starts and pending tasks, then "Action Needed" and "Watch This Week" (emergence, transplants, first harvests)
- **2026-12**: Houseplants (ESPlants): plants, care profiles, hubs, calibration and live probe pages, plus the ESP32 hub and its firmware. See `docs/esplants/README.md`
- **2026-12-23**: Live site moved from DigitalOcean to Vercel and Turso, at `garden.mikechuck.com` (ADR-005, ADR-006). The hub uploads there

- **2026-12-23**: The hub can update its firmware over WiFi (ESP-026): `npm run firmware:publish`, steps in `DEPLOY.md`. Live, and the hub has updated itself from the live site to 0.2.1

## In Progress

- **Hub enclosure**: the half-pot wall version didn't fit once wired, so it was redesigned as a round table-top pot (2026-12-29, `docs/esplants/ENCLOSURE.md`). Modeled and exported; not printed yet. Measure the USB plug and the harness wires first.
- **Shutting down the old DigitalOcean copy**: compare its data with the live site one last time first.
- **ESPlants**: the assembled hub is live, downstairs where WiFi is strong (-48 dBm; it dropped off upstairs). Channel 15 is calibrated, on a test plant; 0, 14 and 15 read correctly (2026-12-30), the rest are untested in the final build. From behind, channel 0 is at the left: the header board drawing had the order backwards. Its docs stay in `docs/esplants/`, because they cover hardware and firmware too.

## Next Up

1. Finish the Home page dashboard: seeds in inventory in the quick stats, and links to every section (MASTER_PLAN 5.1)
2. Event Tracking — key event log per seed start with dates (listed in roadmap but not fully fleshed out)
3. Houseplants: calibrate the probes and assign them to plants; the rest is under "Next" in `docs/esplants/README.md`

## Active Files and Modules

```
src/pages/
├── Home.jsx               [status: done, two dashboard items left: MASTER_PLAN 5.1]
├── DailyTasks.jsx         [status: done]
├── TaskForm.jsx           [status: done]
├── SeedInventory.jsx      [status: done]
├── SeedForm.jsx           [status: done]
├── SeedStarts.jsx         [status: done]
├── SowingForm.jsx         [status: done]
└── FrostDates.jsx         [status: done]

src/houseplants/           [status: done, see docs/esplants/]

server/
├── index.js               [status: done, all REST endpoints]
├── analytics.js           [status: done, plant math]
├── db.js                  [status: done, connection and query helpers]
├── migrate.js             [status: done, tables and columns]
└── garden.db              [local test data, not in git]

api/index.js               [status: done, entry point for Vercel]
firmware/                  [status: working, on the hub]
```

## Recent Decisions

- **2026-12-23**: Host on Vercel with Turso (see DECISIONS.md #ADR-005 and #ADR-006)
- **2026-03-xx**: Migrated persistence from localStorage to SQLite (see DECISIONS.md #ADR-001)
- **2026-03-xx**: Tasks linked to sowing events, not seeds directly (see DECISIONS.md #ADR-003)

## Open Questions

- None right now.
- *Answered*: Should the Home page show a summary dashboard or redirect to Tasks? A summary dashboard, built 2026-04-27.

## Notes for Claude

- `seasons` field on seeds is stored as a JSON string in SQLite (`'["Spring","Summer"]'`) but parsed to an array in JS — always pass as array from the frontend, the server handles serialization
- Frost dates are stored as `MM-DD` strings (e.g. `"05-10"`), not full ISO dates — date math appends the current year
- The `/frost` route is labeled "My Garden" in the nav — it handles garden settings, not just frost
- `skipYear` on seeds is an INTEGER (year number, e.g. 2026) or null — not a boolean; comparison is `s.skipYear !== currentYear` so it auto-expires each January
- DailyTasks has two sowing-related states: `sowingForSeed` (new event) and `editingEvent` (edit existing); `seedForReturn` tracks which seed to go back to when an event was opened from within SeedForm
- `SeedStarts.jsx` (`/starts`) lists sowing events in grouped sections: Watch for Emergence, Active Indoors, Active Outdoors, In Ground, Anticipated. New sowing events are created from a seed (SeedInventory or DailyTasks) through `SowingForm`
- Avg Days to Emergence is computed client-side from all sowing events (no DB column); calculated in both SeedForm (per-packet stat) and SeedStarts (for expected emergence date display)
- There is no event log per sowing event yet, only its dates and tasks; that is the planned Event Tracking feature
- The Houseplants care log (`care_events`) is separate and only covers houseplants
