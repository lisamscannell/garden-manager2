# Architecture Decision Records

Decisions about the houseplants feature (ESP-001 and up) are in `docs/esplants/DECISIONS.md`.

---

## ADR-001: SQLite + Express backend over localStorage-only

**Date**: ~2026-03
**Status**: Accepted; the better-sqlite3 driver was replaced in ADR-005

**Context**:
Initial plan was localStorage-only persistence. As the data model grew (seeds, sowing events, tasks), localStorage became limiting — no relational queries, no cross-tab consistency, size limits.

**Decision**:
Add an Express server with better-sqlite3. Frontend fetches from `/api/...` endpoints. localStorage is kept only as a read cache for frost dates (for fast client-side date math without an async call).

**Rationale**:
- better-sqlite3 is synchronous, which simplifies server code
- SQLite is zero-config — no separate database process
- Relational tables let us JOIN seeds → sowing_events → tasks cleanly

**Consequences**:
- (+) Full relational queries; data survives page reloads robustly
- (+) Can add server-side logic (e.g. sowing event ID generation)
- (-) Requires running the server; `npm run dev` uses `concurrently` to run both

**Relevant code**: `server/db.js`, `server/index.js`

---

## ADR-002: Plain CSS with design tokens, no utility frameworks

**Date**: ~2026-01 (project start)
**Status**: Accepted

**Context**:
Lisa is new to web development. Tailwind and CSS-in-JS add conceptual overhead on top of learning React.

**Decision**:
Plain CSS only. All colors as CSS variables in `src/index.css`: `--soil`, `--moss`, `--sage`, `--sprout`, `--cream`, `--sky`, `--accent`.

**Rationale**:
- Easier to understand and modify
- No build-time config
- CSS variables give consistency without a framework

**Consequences**:
- (+) Simple, readable, no dependencies
- (-) More verbose than utility classes for layout

**Relevant code**: `src/index.css`

---

## ADR-003: Tasks linked to sowing events, not directly to seeds

**Date**: ~2026-03
**Status**: Accepted

**Context**:
Garden tasks (fertilize, water, harden off) apply to a specific planting instance, not to a seed variety in general. A tomato planted in March and one planted in April need separate task tracking.

**Decision**:
`tasks.sowingEventId` references `sowing_events`, which in turn references `seeds`. Tasks display seed info via JOIN in the API.

**Rationale**:
- Each sowing event is an independent growing instance
- Tasks carry meaning relative to that instance's timeline (e.g. "transplant in 2 weeks")

**Consequences**:
- (+) Correct modeling — tasks are per-planting, not per-variety
- (-) Cannot create a task without first creating a sowing event

**Relevant code**: `server/migrate.js` (schema), `server/index.js` (task endpoints with JOIN)

---

## ADR-004: Frost dates stored as MM-DD strings

**Date**: ~2026-01
**Status**: Accepted

**Context**:
Frost dates are recurring annual events — "last frost is usually May 10 every year." Storing as a full `YYYY-MM-DD` requires updating every year.

**Decision**:
Store frost dates as `MM-DD` (e.g. `"05-10"`). When used for date math, append the current year at runtime.

**Rationale**:
- Set once, works every year
- Avoids "did I remember to update the year?" bugs

**Consequences**:
- (+) User sets it once, app handles the annual rollover
- (-) Requires year-appending logic wherever frost dates are used (see `FrostDates.jsx`, `DailyTasks.jsx`)

**Relevant code**: `src/pages/FrostDates.jsx`, `src/pages/DailyTasks.jsx`

---

## ADR-005: Turso-compatible database client

**Date**: 2026-12-23
**Status**: Accepted (replaces the better-sqlite3 part of ADR-001)

**Context**:
The app moved to Vercel so Lisa can own it. Vercel can't keep a SQLite file between requests, so the data has to live in a hosted database.

**Decision**:
Use `@libsql/client` everywhere. It opens the local file in development and a hosted Turso database when `TURSO_DATABASE_URL` is set. The schema moved from `db.js` to `migrate.js`, so it isn't re-checked every time Vercel starts the server.

**Rationale**:
- Turso is SQLite-based, so the SQL stayed the same. Postgres would have needed rewritten SQL and quoted camelCase columns.
- One client in both places means development runs the same code as production.

**Consequences**:
- (+) Development still needs no database setup
- (-) Every database call needs `await`
- (-) Writes that belong together go through `db.batch([...])`, which can't read a result halfway
- The client saves NULL for a missing `@name` value, where better-sqlite3 refused. `statement()` in `db.js` keeps refusing.

**Relevant code**: `server/db.js`, `server/migrate.js`, `server/api.test.js`

---

## ADR-006: Host on Vercel, with Turso through its integration

**Date**: 2026-12-23
**Status**: Accepted

**Context**:
The site ran on a DigitalOcean server that Lisa didn't own, and updates were built and uploaded by hand.

**Decision**:
Host the site in Lisa's Vercel account (project `garden-manager2`), connected to her GitHub repo. The database (`garden-db`) comes from Vercel's Turso integration, which adds its address and token to the project. Both run in Virginia, close to each other.

**Rationale**:
- Lisa owns and controls all of it
- Pushing to `main` is the whole deployment
- One account shows the site, its settings, and the database's usage and billing

**Consequences**:
- (+) No server to maintain
- (-) A bad push reaches the live site, so test before pushing
- (-) Uninstalling the integration deletes the database
- (-) The server can run as several copies, so nothing can be kept in its memory between requests (see ESP-023)

**Relevant code**: `vercel.json`, `api/index.js`, `DEPLOY.md`

---

<!-- Copy the template above for each new decision.
     Number sequentially: ADR-007, ADR-008, etc.
     When a decision is reversed, set Status to "Superseded by ADR-XXX" -->
