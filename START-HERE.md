# ✦ Bless

**React without the ceremony.** Local alpha, ready to try on this Mac. Use Node 22.18.0 and npm 10.9.3. Dependencies and the experimental Blood 0.0.19 listener are already here. No global compiler or registry copy of Bless is needed.

```sh
cd /Users/han/Desktop/bless
npm run shop
```

Open [Runout Records](http://127.0.0.1:3000). Type **Blue**, switch to list view, open **Blue Hour**, save it, then go Back. Both the filter and layout should survive. Leave it running. In a second terminal, inspect the last request and create an app from the local tarballs.

```sh
cd /Users/han/Desktop/bless
npm run inspect -- /records/blue-hour
npm run create -- my-app --offline
cd my-app
npm run dev -- --port 3001
```

Open [your app](http://127.0.0.1:3001), click **Add a star** twice, then edit the greeting in `app/page.tsx`. Both stars should stay. Stop that dev server with Ctrl-C, then run `npm run build && npm start -- --port 3001`.

**Strongest evidence so far.** [The packed generator](artifacts/) installed offline outside this repository. Real Chrome kept state through an edit. Both production adapters served a new dynamic route with the source directory removed. [See the run](evidence/clean/smoke.json).

**Biggest open issue.** The native path adds a private hop for dynamic rendering. The short rehearsal is insufficient to establish a latency win over direct Node. The full benchmark, optimization review and distribution audit are in progress.

## What is running

- Blood accepts HTTP and picks the route. Node stays warm for React and application code. Both use the same build. Use `npm run shop -- --engine node` to request the direct Node control.
- The macOS arm64 and Linux arm64 glibc listeners have passed native wire checks. No other platform is certified. The shop uses Node's experimental SQLite module. A warning from Node 22 is expected.
- Inspect [the page](examples/shop/app/page.tsx), [the loader dependency](examples/shop/lib/catalog.server.ts) and [the API](examples/shop/app/api/records/route.ts). Only return public JSON. A server-only import cannot protect what a loader sends back.
- The [one-page guide](README.md) covers the app model. The [handoff](PROGRESS.md) records blockers and checkpoints.

Run `npm run smoke` for the isolated tarball test. It requires Google Chrome and a populated project npm cache. Run `npm run bench` for a [matched local comparison](bench/README.md) with the pinned Next.js control.
