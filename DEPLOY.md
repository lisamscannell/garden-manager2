# Deploying Garden Manager

The live site is `https://garden.mikechuck.com`, on Vercel with a Turso database.

`vercel.json` holds the setup: Vite builds the frontend, and every `/api` request runs `api/index.js`, which is the Express app. It runs in Virginia (`iad1`), next to the Turso database, `garden-db`.

The Vercel project is `garden-manager2`, and every push to `main` updates the site. `garden-db` was created through Vercel's Turso integration: **uninstalling that integration deletes the database**.

## Settings

These are set in the Vercel project, for the **Production** environment only, so preview sites can't change real data:

- `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`: added by the Turso integration
- `HUB_KEY`: the same value as in the hub's `firmware/include/secrets.h`

Vercel only uses changed settings after a new deployment.

## Changing the database tables

After changing `server/migrate.js`, put the Turso values in `.env` and run `npm run migrate`. Vercel doesn't run it. Take them out again afterwards, because `npm run dev` uses the live database while they're there.

## The plant hub

The hub uploads to the address in `firmware/include/secrets.h`. If the site moves to another address, it needs flashing with the new one, and the new address needs a Let's Encrypt certificate.
