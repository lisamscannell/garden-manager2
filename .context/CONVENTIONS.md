# Project Conventions

## Language and Runtime

- **Language**: JavaScript (no TypeScript)
- **Version**: Node.js (ESM modules — `"type": "module"` in package.json)
- **Package manager**: npm

## Code Style

- **Linter**: ESLint 9 (flat config) with `eslint-plugin-react-hooks` and `eslint-plugin-react-refresh`
- **Formatter**: None configured — consistent with existing code style
- **Type checker**: None (plain JS)

## Naming Conventions

| Element | Convention | Example |
|---------|-----------|---------|
| React components | PascalCase | `SeedInventory`, `SowingForm` |
| Component files | PascalCase | `SeedInventory.jsx`, `TaskForm.jsx` |
| Non-component files | camelCase | `db.js`, `index.js` |
| Functions | camelCase | `handleSave`, `parseCSV`, `fetchWeather` |
| State variables | camelCase | `seeds`, `editingSeed`, `showForm` |
| CSS classes | kebab-case | `seed-card`, `save-btn`, `page-title` |
| DB column names | camelCase | `plantType`, `springSowLeadWeeks` |
| Internal-only fields | `_prefixed` | `_type`, `_overdueness`, `_lastSowDate` |

## Styling Rules

- **Plain CSS only** — no Tailwind, no CSS-in-JS, no styled-components
- Use existing CSS variables for all colors: `var(--soil)`, `var(--moss)`, `var(--sage)`, `var(--sprout)`, `var(--cream)`, `var(--sky)`, `var(--accent)`
- Page-level styles go in `src/App.css`; `src/index.css` holds the variables and basics. Houseplants styles go in `src/houseplants/houseplants.css`
- Component-specific layout can use inline `style={{}}` for one-off adjustments
- Mobile-first — the app is used on phone and laptop

## Component Patterns

- **Shared code**: The garden pages keep their helpers in each file. The Houseplants pages share components, charts and hooks inside `src/houseplants/` (ESP-008)
- **State**: Local `useState` only — no global state, no Context API, no Redux
- **Effects**: `useEffect` with empty `[]` for on-mount data fetching
- **Form pattern**: Parent page renders the form component full-page when editing (replaces list view)
  ```jsx
  if (editingSeed) return <SeedForm ... />
  // otherwise render list
  ```
- **API calls**: Plain `fetch()` — no axios or query library
- **Error handling**: `alert()` for save errors, inline `<p>` for display errors

## Data Conventions

- **Frost dates**: Stored as `MM-DD` strings (e.g. `"05-10"`), never full ISO dates
- **All other dates**: ISO format `YYYY-MM-DD`
- **`seasons` field**: JavaScript array `["Spring", "Summer"]`; stored as JSON string in SQLite
- **IDs**: `seed-{timestamp}-{random}` for seeds; `YYMMDD-{rowid}-{n}` for sowing events; `task-{timestamp}-{random}` for tasks
- **Houseplant times**: Unix seconds (`ts`), because that is what the hub sends

## Database Rules

- Every `db.all`, `db.get`, `db.run` and `db.batch` call needs `await`. The live database is across the network
- Writes that belong together go in one `db.batch([...])`, so they all succeed or none do
- Pass every `@name` value a statement uses. A missing one is refused, so a field can't be blanked by accident
- New tables and columns go in `server/migrate.js`, written so running it twice is harmless

## File Organization

```
src/
  pages/          # One file per route/page
  App.jsx         # Router + nav shell
  houseplants/    # Houseplants feature: pages, sections, charts, components, lib
  App.css         # App shell and garden page styles
  index.css       # CSS variables and base styles
  main.jsx        # React entry point

api/
  index.js        # Entry point for Vercel, uses server/index.js

server/
  index.js        # All Express routes
  db.js           # DB connection + query helpers (always await them)
  migrate.js      # Schema: tables and columns
  analytics.js    # Plant math, no database access
  garden.db       # Local test data (not in git)
```

## Git Conventions

- Commit messages are plain English descriptions (no enforced type prefix)
- Commit when a feature is working, not per-file
- Pushing to `main` updates the live site, so run `npm test` and `npm run build` first

## Tests

- `npm test` runs Node's built-in test runner on `*.test.js` files, which sit next to the code they test
- `server/api.test.js` runs the real server on a throwaway database

## Import Order

1. React and React hooks (`import { useState } from 'react'`)
2. react-router-dom
3. Local components (`import SeedForm from './SeedForm'`)
4. CSS files
