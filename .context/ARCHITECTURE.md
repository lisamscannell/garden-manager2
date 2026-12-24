# System Architecture

## High-Level Overview

Full-stack app: a React single-page app, an Express REST API, and a SQLite-based database. The same code runs in both places; only what serves it changes.

```
                     Development                     Live site (garden.mikechuck.com)
Browser              Vite, port 5173                 Vercel, built files from dist/
   │ fetch('/api/...')
   ▼
Express API          node server/index.js, :3001     Vercel function, api/index.js
   │ @libsql/client
   ▼
Database             server/garden.db (a file)       Turso, hosted ("garden-db")

ESPlants hub (ESP32) ── POST /api/telemetry ──► Express API
```

The database client uses Turso when `TURSO_DATABASE_URL` is set, and the local file otherwise. See `DEPLOY.md` for the live site.

localStorage is used as a fast read cache for frost dates and zip code (written on save, read on startup). The canonical source is the database.

## Components

### Frontend — React SPA

**Purpose**: All UI, routing, and user interaction
**Tech stack**: React 19, Vite 8, react-router-dom v7, plain CSS
**Key files**:
- `src/App.jsx` — root component, nav shell, route definitions, loads settings from API on mount
- `src/index.css` — global styles and CSS design tokens
- `src/App.css` — app shell layout and the styles for the garden pages
- `src/houseplants/`: everything for the Houseplants pages, including its own CSS

**Routes**:
| Path | Component | Status |
|------|-----------|--------|
| `/` | Home (dashboard) | Done |
| `/tasks` | DailyTasks | Done |
| `/seeds` | SeedInventory | Done |
| `/starts` | SeedStarts | Done |
| `/frost` | FrostDates ("My Garden") | Done |
| `/plants/*` | Houseplants ("ESPlants"): plants, profiles, hubs, live probe | Done |

**Notes**: No global state — all state is local `useState` per page. No context, no Redux. The Houseplants pages also share components and small hooks inside their own folder; see `docs/esplants/UI_ARCHITECTURE.md`.

---

### Backend — Express REST API

**Purpose**: Data persistence, business logic
**Tech stack**: Express 5, Node.js (ESM), @libsql/client
**Key files**:
- `server/index.js` — all route handlers
- `server/analytics.js`: the plant math (moisture %, watering detection, drying rate, light), no database access
- `api/index.js`: hands the Express app to Vercel
- `server/db.js`: database connection and the `all` / `get` / `run` / `batch` helpers (all need `await`)
- `server/migrate.js`: creates tables and columns; run by `npm run dev` and `npm run migrate`

**Endpoints**:
| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/seeds` | List all seeds |
| POST | `/api/seeds` | Create seed |
| PUT | `/api/seeds/:id` | Update seed |
| DELETE | `/api/seeds/:id` | Delete seed |
| GET | `/api/sowing-events` | All sowing events (joined with seed) |
| GET | `/api/sowing-events/seed/:seedId` | Events for one seed |
| POST | `/api/sowing-events` | Create sowing event |
| PUT | `/api/sowing-events/:id` | Update sowing event |
| GET | `/api/tasks` | Pending tasks (joined with seed) |
| GET | `/api/tasks/sowing/:sowingEventId` | Tasks for one sowing event |
| POST | `/api/tasks` | Create task |
| PUT | `/api/tasks/:id` | Update task |
| GET | `/api/settings` | All settings as `{ key: value }` |
| PUT | `/api/settings` | Upsert one or more settings |
| POST | `/api/telemetry` | Readings from a plant hub (needs the `X-Hub-Key` header) |
| PUT | `/api/firmware/:hubId/:version` | Publish a hub's firmware (needs the `X-Hub-Key` header) |
| GET | `/api/firmware/:hubId` | Download it, for the hub (needs the `X-Hub-Key` header) |
| GET, POST, PUT, DELETE | `/api/plants` | Houseplants; also `/readings`, `/cycles`, `/environment`, `/events` and `/export.csv` for each plant |
| GET, POST, PUT, DELETE | `/api/profiles` | Care profiles |
| GET, PUT, DELETE | `/api/hubs` | Plant hubs; also `/status` and `/live` for each hub |
| PUT | `/api/sensors/:id` | Assign or calibrate a probe; also `/calibrate` and `/probe` |
| DELETE | `/api/events/:id` | Remove a plant care event |

The Houseplants routes are described in `docs/esplants/PLAN.md`, section 3.

Only `/api/telemetry` and `/api/firmware` check a key. There is no login, so anyone with the site's address can read and change the data.

---

### Database: SQLite, or Turso on the live site

**Purpose**: Persistent storage
**Tech stack**: SQLite through @libsql/client: the file `server/garden.db`, or Turso (ADR-005). Tables are created in `server/migrate.js`
**Schema**:

```sql
seeds (id, plantType, category, seasons[JSON], variety, status, dateAdded,
       vendor, itemNumber, link, maturityDays, harvestType,
       springSowLeadWeeks, springTransplantLeadWeeks, fallSowLeadWeeks,
       preferredSowingType, successionWeeks, anticipatedHeight,
       recommendedSpacing, hrsSun, notes, skipYear)

sowing_events (id, seedId→seeds, plannedSowDate, actualSowDate,
               emergenceDate, transplantDate, sowingMethod,
               sowingContainer, sowingStatus, notes)

tasks (id, sowingEventId→sowing_events, category, description,
       notes, dueDate, status)

settings (key PK, value)

-- Houseplants (details in docs/esplants/PLAN.md)
care_profiles, plants, hubs, sensors, moisture_readings, env_readings,
hub_status, live_samples, hub_firmware, care_events
```

**Notes**: `seasons` is stored as a JSON string; serialization handled in `server/index.js` `toRow`/`fromRow` helpers. Sowing event IDs are generated as `YYMMDD-{seedRowId}-{count}`.

## Data Flow

1. User opens app → `App.jsx` fetches `/api/settings` and writes frost dates to localStorage
2. Page components fetch their data on mount via `useEffect` → `fetch('/api/...')`
3. User saves data → POST/PUT to API → API writes to the database → response updates local React state
4. DailyTasks "What needs starting?" reads frost dates from localStorage for date math, then fetches seeds + sowing events from API
5. The plant hub posts readings every 15 minutes and checks in every minute → API stores them and looks for waterings → the Houseplants pages re-fetch every 5 minutes
6. `npm run firmware:publish` stores a firmware build in the database → the reply to the hub's next check-in mentions it → the hub downloads and installs it (`DEPLOY.md`)

## External Dependencies

| Dependency | Purpose | Version |
|-----------|---------|---------|
| react-router-dom | Client-side routing | v7 |
| express | REST API server | v5 |
| @libsql/client | SQLite driver for local files and Turso | v0.18 |
| concurrently | Run Vite + Express together in dev | v9 |
| wttr.in | Weather data (external API, no key needed) | — |
| open-meteo archive | Historical precipitation (external API) | — |
| Vercel | Hosts the live site and API; deploys on every push to `main` | n/a |
| Turso | Hosts the live database | n/a |

## Key Design Patterns

- **Page-as-form**: When editing, the page replaces its list view with a form component (e.g. `SeedInventory` renders `SeedForm` when `editingSeed !== null`)
- **localStorage cache**: Frost dates written to localStorage on save for fast client-side date math; the database is the source of truth
- **CSS variables**: All colors via `--soil`, `--moss`, `--sage`, `--sprout`, `--cream`, `--sky`, `--accent` defined in `src/index.css`
