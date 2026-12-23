# Runout Records

A fictional record shop built with Bless's public API. There are twelve original releases, full track lists and a private crate of saved picks. Everything the browser needs lives here.

From the Bless workspace root after dependency setup, run `npm run shop`. Open [the shop](http://127.0.0.1:3000/), press `/`, type `Sato` and choose **List view**. Open **Blue Hour**, save it, then use Back. The search and genre live in the URL. The view switch lives in the persistent layout. Reload to see the pick survive a browser refresh.

## Where to edit

- [app/page.tsx](app/page.tsx) reads the public catalog from SQLite, renders a normal GET search form and filters instantly after hydration. Try [a shared search](http://127.0.0.1:3000/?q=Sato&genre=Jazz).
- [app/records/[slug]/page.tsx](app/records/%5Bslug%5D/page.tsx) reads a typed path parameter and sends a genuine 404 for a missing record. The sleeve and track list work with JavaScript off.
- [app/layout.tsx](app/layout.tsx) keeps the view and [pick controls](app/picks.tsx) mounted across client navigation.
- [app/api/records/route.ts](app/api/records/route.ts) returns the current session's `{ picks: string[] }`. POST JSON `{ "slug": "blue-hour", "saved": true }` to save, or pass `false` to remove. Both operations are idempotent. The first save creates an opaque HttpOnly cookie. Picks expire after 30 days. A private browser window gets a separate crate. Editing picks requires JavaScript.
- [app/saved/page.tsx](app/saved/page.tsx) also reads the current session on a direct visit, so saved records remain readable without JavaScript.

The public catalog and detail loaders opt into 60 seconds of public data reuse. Returned loader values can be read in page source. Personal picks stay out of these results. The saved page and API send `private, no-store`.

## Data and artwork

[lib/catalog.server.ts](lib/catalog.server.ts) uses Node's built-in [SQLite API](https://nodejs.org/download/release/v22.18.0/docs/api/sqlite.html). It is experimental in Node 22.18.0, which prints a warning on first use. This deliberately small app uses a single synchronous connection, with the database stored at `.data/shop.sqlite` relative to the app. Keep that directory writable. To try edits to [lib/seed.server.ts](lib/seed.server.ts), point `BLESS_SHOP_DB` at a new file before starting. Existing rows survive restarts.

The twelve [sleeves](public/sleeves/) are generated from original vector compositions in [art/press.mjs](art/press.mjs). Run `node art/press.mjs` from this directory to rebuild them. The bundled Latin fonts are unmodified Fontsource distributions under the SIL Open Font License.

| Font | Pinned package | License |
| --- | --- | --- |
| Bricolage Grotesque | `@fontsource-variable/bricolage-grotesque@5.3.2` | [OFL](public/type/bricolage-grotesque-LICENSE.txt) |
| DM Sans | `@fontsource-variable/dm-sans@5.3.1` | [OFL](public/type/dm-sans-LICENSE.txt) |
| IBM Plex Mono Medium | `@fontsource/ibm-plex-mono@5.3.2` | [OFL](public/type/ibm-plex-mono-LICENSE.txt) |

## Local failure tests

From `examples/shop` use a disposable database and keep the server bound to loopback.

```sh
BLESS_TEST=1 BLESS_SHOP_DB=.work/shop-blood.sqlite ../../node_modules/.bin/bless dev --port 3169 --engine blood
```

Open [the test controls](http://127.0.0.1:3169/?test=1) to exercise interrupted navigation to `/slow`, a deliberate failure at `/broken` and recovery at `/broken?retry=1`. The slow loader waits 900 ms and listens for cancellation. [A missing record](http://127.0.0.1:3169/records/missing) always returns 404.

Only test mode accepts `POST /api/fixture` with JSON such as `{ "slug": "blue-hour", "title": "Blue Hour Recut" }`. It changes the SQLite title and calls `invalidate()` from `blessjs/server` to refresh both public loaders. Set the title back to `Blue Hour` before running the browser checks. Keep `BLESS_TEST` unset outside testing.

## Browser checks

With the test server running and Chrome installed, open a second terminal in `examples/shop`.

```sh
node qa/browser.mjs blood 3169
```

The walk verifies accessible link targets, keyboard and touch input, native hash links, same-path history, list state, a second browser session and reads with JavaScript disabled. The browser uses a fresh profile and saves results to `.work/qa-blood/`. To check the Node adapter, stop the server and change `blood` to `node` in both commands. To add the optional local axe scans, follow the [evidence notes](../../evidence/shop/README.md).
