# Garden Manager

> A vegetable garden management app that tells the gardener what to do each day based on planted seeds, sowing events, and frost dates.

## Context System

This project uses a context framework in `.context/` to prevent context degradation across sessions. You MUST follow these instructions every session.

### Every Session — Start

Before writing any code, read these files in order:

1. **`.context/CURRENT_STATUS.md`** — what was accomplished last session, what's in progress, what's next
2. **`.context/CONVENTIONS.md`** — coding standards to follow
3. **`.context/ARCHITECTURE.md`** — system design and how components connect

Read as needed based on the task:

- `.context/MASTER_PLAN.md` — full roadmap, to understand where current work fits
- `.context/DECISIONS.md` — past architectural decisions, to avoid re-debating settled questions

### Every Session — During Work

- **Follow CONVENTIONS.md** for all code you write
- **Check DECISIONS.md** before proposing architectural changes — the decision may already be made
- **Record new decisions** in `DECISIONS.md` when significant technical choices are made

### Every Session — End

Before the session ends:

1. **Update `.context/CURRENT_STATUS.md`** with what was completed, what's in progress, and what's next
2. **Update the Current Focus section below** if priorities changed
3. **Create a checkpoint** in `.context/CHECKPOINTS/` if the session was long or made significant progress
4. **Suggest a commit message** that includes both code and context changes — never commit or push automatically

## Current Focus

**Phase**: Phase 5 — Polish & Maintenance
**Working on**: See `.context/CURRENT_STATUS.md`. Houseplants (ESPlants) details live in `docs/esplants/` (start with `README.md` there)
**Key constraint**: Plain CSS only; one feature at a time; explain WHY when introducing new concepts

## Live Site Rules

The app is live at `https://garden.mikechuck.com` with Lisa's real data. See `DEPLOY.md`.

- **Every push to `main` updates the live site.** Run `npm test` and `npm run build` first, and ask before pushing.
- **Keep the live database keys out of `.env`.** With `TURSO_DATABASE_URL` set there, `npm run dev`, the simulator and any test data go into the real database. Without it, the app uses the local file `server/garden.db`.
- **Changing tables:** edit `server/migrate.js`, try it locally, then run `npm run migrate` against the live database before pushing code that needs the change. Vercel doesn't run it.
- **Never commit** `.env`, `firmware/include/secrets.h`, a firmware build (it contains the hub key) or a database file. The GitHub repo is public.
- **Don't uninstall the Turso integration in Vercel.** That deletes the live database.

## Reference

| File | Purpose |
|------|---------|
| `.context/CURRENT_STATUS.md` | Where the project stands right now |
| `.context/MASTER_PLAN.md` | Implementation roadmap |
| `.context/ARCHITECTURE.md` | System design and components |
| `.context/DECISIONS.md` | Architecture Decision Records |
| `.context/CONVENTIONS.md` | Coding standards and patterns |
| `.context/SETUP.md` | Dev environment setup |
| `DEPLOY.md` | How the live site works |
| `docs/esplants/` | Houseplants: the hub, firmware, enclosure and UI |
| `.context/CHECKPOINTS/` | Session summaries |

---

# Project Reference

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Update the local database tables, then start the app and API
npm run build     # Production build
npm run lint      # Run ESLint
npm test          # Run the unit and API tests
npm run preview   # Preview production build
npm run migrate   # Create or update the database tables
npm run firmware:publish   # Build the plant hub's firmware and send it out over WiFi (see DEPLOY.md)
npm run sim -- --backfill 30d --setup   # Fake plant hub data (needs npm run dev and HUB_KEY in .env)
```

## Architecture

React + Vite single-page app, an Express API, and a SQLite-based database. On the live site, Vercel serves the built app and runs the API, and the database is hosted by Turso. Full details in `.context/ARCHITECTURE.md`.

**Routing** is defined in [src/App.jsx](src/App.jsx): `/` (Home), `/tasks` (DailyTasks), `/seeds` (SeedInventory), `/starts` (SeedStarts), `/frost` (FrostDates, shown as "My Garden") and `/plants/*` (Houseplants, shown as "ESPlants").

**State** is local React hooks only, with no global state library. Data is loaded and saved with plain `fetch('/api/...')`. `localStorage` only holds a copy of the frost dates and zip code for quick date math; the database is the source of truth.

**API** routes are all in [server/index.js](server/index.js). They use the helpers in [server/db.js](server/db.js), which all need `await`. Tables are created in [server/migrate.js](server/migrate.js).

**Styling** uses plain CSS with garden-themed design tokens defined as CSS variables in [src/index.css](src/index.css) (`--soil`, `--moss`, `--sage`, `--sprout`, `--cream`, `--sky`, `--accent`). Page styles are in [src/App.css](src/App.css), and the Houseplants pages have their own [houseplants.css](src/houseplants/houseplants.css). No Tailwind or CSS-in-JS.

**Page status**: All pages are built. What's still planned is under "Feature Roadmap" below and in `.context/MASTER_PLAN.md`.

## Project Goal
A vegetable garden management app to help the gardener know what actions to take each day, based on what has been planted and key dates.

## Who Is Building This
Lisa — IT Business Analyst, strong technical background (SQL, Power Query, VBA, GraphQL) but new to web development. Explain WHY when introducing new concepts. One feature at a time.

## Gardener's Location
New Boston, MI — average last frost ~May 10, first frost ~Oct 15.

## Feature Roadmap (in priority order)
1. **Frost Dates** ✅ Done
2. **Seed Inventory** ✅ Done — CRUD interface for seed packets. Fields: name/variety, species/type, days to germination, weeks to start before last frost, indoor vs direct sow flag, notes, quantity/year purchased
3. **Seed Starts** ✅ Done, except the event log (see 5) — Individual starting events tied to seed inventory. Fields: which seed, date started, number of cells, status (started/germinated/potted up/hardening off/transplanted), event log
4. **Daily Tasks** ✅ Done — Dynamically generated task list based on today's date vs frost date, seed start statuses, and calculated planting dates
5. **Event Tracking** — Key event log per seed start with dates (not built yet)

## Coding Preferences
- Plain CSS only, use existing CSS variables
- Keep components simple and readable
- Save data through the API to the database, not to localStorage
- Mobile-friendly (used on phone and laptop)
- Build one feature at a time

## Next Step
See "Next Up" in `.context/CURRENT_STATUS.md`.
