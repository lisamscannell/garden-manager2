# Development Environment Setup

## Prerequisites

- Node.js 22.12 or newer (v24 is what it was last tested with)
- npm (comes with Node)
- No database setup needed: a local SQLite file is created automatically

## Installation

```bash
# Clone or open the repo
cd garden-manager

# Install dependencies (frontend + backend)
npm install
```

## Environment Variables

None required for the garden pages. To work on the Houseplants pages with the hub or the simulator, copy `.env.example` to `.env` and set `HUB_KEY`.

To build or update the hub's firmware you also need PlatformIO and `firmware/include/secrets.h`; see "The plant hub" in `DEPLOY.md`.

Leave `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` out. With them set, `npm run dev` uses the **live** database, and anything you try changes the real data.

## Running Locally

```bash
npm run dev
```

This first runs `server/migrate.js`, which creates any missing tables. Then it uses `concurrently` to start two processes simultaneously:
- **Vite** (React frontend) on `http://localhost:5173` (or next available port)
- **Express API** on `http://localhost:3001`

Vite proxies `/api/...` requests to Express (configured in `vite.config.js`).

The SQLite database file (`server/garden.db`) is created automatically on first run. It starts empty and isn't in git, so each computer has its own test data.

To fill the Houseplants pages with a month of fake readings, run this in a second terminal while the app is running:

```bash
npm run sim -- --backfill 30d --setup
```

## Building for Production

```bash
npm run build   # builds the React app to dist/, to check that it works
```

You don't need to build or upload anything to publish. Vercel does it on every push to `main` (see `DEPLOY.md`).

## Testing

```bash
npm test
```

## Linting

```bash
npm run lint
```

## Common Issues

### "Cannot find module @libsql/client"
**Fix**: Run `npm install`. A package is missing or was installed for a different computer.

### Port already in use
**Fix**: Kill the process on port 3001 or 5173, or set `PORT=xxxx` env var before `npm run dev`.

### garden.db not found / empty data
**Fix**: The DB file is at `server/garden.db` and is created automatically by `server/migrate.js`, which `npm run dev` runs first. Running it again never deletes data. The local file only has test data; Lisa's real data is on the live site.
