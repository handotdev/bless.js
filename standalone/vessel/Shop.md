# Runout Records

This is an editable Vessel app. The server uses React and TypeScript, a Blood HTTP listener and a small SQLite database. The example uses the local 0.2.0-alpha.2 SDK inside `vendor/`. Keep that folder and the lockfile with the source.

## Browse and save

Use Node 22.18 or later and npm on the development machine. If you skipped installation, run `npm ci` first.

```sh
npm run dev
```

Open the address the server prints. Search for **Blue Hour**. Choose **List view**, open the record and save it. Go to **Saved picks** and reload. A private window should show an empty list.

## Where to edit

- [The catalog](../../examples/shop/app/page.tsx) puts a server-only `load` beside React state, filtering and search.
- [The detail page](../../examples/shop/app/records/%5Bslug%5D/page.tsx) looks up the record named by the URL.
- [The shelf](../../examples/shop/app/picks.tsx) manages pending writes and shared picks across pages.
- [The API](../../examples/shop/app/api/records/route.ts) handles private reads and writes.
- [The database](../../examples/shop/lib/catalog.server.ts) creates the tables and imports [the seed data](../../examples/shop/lib/seed.server.ts) on first use. Changes to the seed apply to new databases. To try a fresh one without disturbing saved lists, start the server with `VESSEL_SHOP_DB="$PWD/.data/another.sqlite" npm run dev`.

## Build a local executable

Stop the development server. From this directory run

```sh
npm run build -- --standalone
./dist/record-shop --host 127.0.0.1 --port 3000
```

The build needs Node. The executable embeds V8 and React. On Apple silicon, use macOS 15 or later with `codesign` for the build. For Linux, choose a compatible glibc arm64 or x64 host. Standalone cross-build targets are `--target linux-arm64` and `--target linux-x64`. Linux x64 has been exercised under translation. Native hardware verification remains open.

One worker is the default. For a local load test, try `--workers 8` with the same database path. Each worker uses a separate connection. A save creates a new session and its first pick together. If another writer holds the lock past the configured wait, expect a 503 with `Retry-After: 1`. Wait before retrying. Keep transactions synchronous and never retry arbitrary mutations automatically.

The default data path is `.data/shop.sqlite` relative to the server’s working directory. Set `VESSEL_SHOP_DB` to an absolute path in a writable directory when moving the executable. Keep the SQLite journal files together with the database. Session keys live in browser cookies, so use the same hostname after a restart.

For the regular Blood and Node adapter, use `npm run build` followed by `npm start`. To inspect a built route use `npm run explain -- /records/blue-hour`. Keep this alpha on loopback.
