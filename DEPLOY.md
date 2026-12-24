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

The hub uploads to the address in `firmware/include/secrets.h`. If the site moves to another address, it needs a build with the new one (published while the old address still works, or flashed over USB), and the new address needs a Let's Encrypt certificate.

### Updating its firmware over WiFi

Once per computer:

- Install Python, then PlatformIO, which builds the firmware: `pip install platformio`. `pio --version` should then work.
- Copy `firmware/include/secrets.example.h` to `firmware/include/secrets.h`. Set `HUB_KEY` to the live site's key and `SERVER_URL` to `https://garden.mikechuck.com`. Both are built into the firmware, so with a wrong one the hub can't connect.

For each update:

1. Raise `FIRMWARE_VERSION` in `firmware/include/config.h`. The hub only installs a higher version, so to undo a change, publish the old code under a new, higher number.
2. Run `npm run firmware:publish`. It needs PlatformIO and your `firmware/include/secrets.h`. It builds the firmware and uploads it to the address in `secrets.h`, without a push or a deployment.
3. Leave the hub plugged in. It installs the update by itself, usually within a few minutes. The Hubs page shows the update as waiting, then the new version number. If a download fails, the hub tries again every 15 minutes.

If the new version can't reach the site within 10 minutes, or restarts before it does, the hub goes back to the old version, and the Hubs page says so. It never tries that same build again: fix it and publish a higher version. This only checks the connection, so look at the readings after an update too.

The build contains the hub key. Never commit it or put it anywhere public.

Changing the hub key needs the USB cable: set the new one in Vercel and redeploy, then put it in `secrets.h` and flash the hub (`docs/esplants/README.md`).
