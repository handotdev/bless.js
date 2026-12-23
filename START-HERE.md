# ✦ Bless

**React without the ceremony.** Use Node 22.18+ and npm 10. Bless bundles experimental Blood 0.0.19 listeners for Apple silicon Macs and Linux arm64 with glibc. For just the starter, [download one file](README.md#create-an-app).

From the repository root, run the first two commands once per checkout. Then start the shop.

```sh
npm ci --ignore-scripts --userconfig=/dev/null
npm run restore
npm run shop
```

Open [Runout Records](http://127.0.0.1:3000). Search **Blue**, switch to **List view**, open **Blue Hour**, save it and go Back. Your search and layout stay put. Leave the shop running. In a second terminal at the repository root, inspect that visit and create an app.

```sh
npm run inspect -- /records/blue-hour
npm run create -- my-app --offline
cd my-app
npm run dev -- --port 3001
```

Open [your app](http://127.0.0.1:3001). Click **Add a star** twice, then change `greeting` from `"Hello"` to `"Welcome"` in `app/page.tsx`. The heading and tab title update. Both stars stay. Stop this server with Ctrl-C and run `npm run build && npm start -- --port 3001`.

**Best result** · A strict build of [100 interactive pages](BENCHMARKS.md) took 1.075 s versus 3.283 s for Next.js on an M4 Pro. Blue Hour shipped 47.8% less external JavaScript on the shared fixture.

**Biggest weakness** · Sending React work to a second process cost CPU and [added 8.1% to single-client SSR p95](BENCHMARKS.md#focused-native-repeat) versus direct Node in the 16-round test. Serving a small poster directly through Blood cut p95 by 26%. Use this [local alpha](VERIFICATION.md) for prototypes and keep the experimental listener off the public internet.

## Go one step further

- Try [one SQLite query and a hook](#change-a-query-without-losing-your-search) in your own starter. One file uses the database bundled with Node.
- Run `npm run docs` from the repository root. Open [the guide](http://127.0.0.1:3100) and press ⌘K or Ctrl-K. It runs on Bless. In [the benchmark explorer](http://127.0.0.1:3100/benchmarks#part-2), choose **Bless only** and switch from **Fresh HTML** to **Small poster**. The [one-page README](README.md) adds a typed weather page and a GET handler.
- Compare the [catalog page](examples/shop/app/page.tsx), its [SQLite read](examples/shop/lib/catalog.server.ts) and the [picks API](examples/shop/app/api/records/route.ts). Private code stays on the server. Every value returned by `load` becomes public. The experimental SQLite notice from Node 22 is expected.
- Revisit Blue Hour after your first save and inspect it again. The session cookie bypasses public reuse. `npm run --silent inspect -- /records/blue-hour --json` prints only JSON. [Compare the records](evidence/explain/detail.txt) and [a much heavier build](evidence/explain/increased.txt). Inspect never replays a request.
- The listener chooses the route and passes application requests to warm JavaScript. `npm run shop -- --engine node` runs a direct Node server after you stop the first one. A failed Blood launch never switches engines. Native builds have passed on macOS arm64 and Linux arm64 with glibc. See [architecture and limits](ARCHITECTURE.md).

## Change a query without losing your search

With the starter running in development on port 3001, add [this page](examples/docs/samples/crate.tsx) from another terminal in the repository root. It uses the starter stylesheet. The SQLite table lives for one request.

```sh
mkdir my-app/app/crate && cp examples/docs/samples/crate.tsx my-app/app/crate/page.tsx
```

Open [My crate](http://127.0.0.1:3001/crate) and type `i`. In `my-app/app/crate/page.tsx` change `DESC` to `ASC`. After Rain moves above Melt Index. Follow **Back to the starter**, then use your browser’s Back button. The query survives in the URL. From `my-app`, run `npm run explain -- '/crate?q=i'`. [The guide](http://127.0.0.1:3100/data#part-3) shows how to check the browser code and deliberately break and repair the inferred type.

## Starting from a fresh checkout

Use Node 22.18.0 and npm 10.9.3 to reproduce the run. Here’s the full setup from the repository root. If you followed the shop walkthrough above, only the second install remains. That separate Next.js tree is for benchmarking and verification.

```sh
npm ci --ignore-scripts --userconfig=/dev/null
npm ci --prefix bench/next --cache .work/bench-npm --userconfig=/dev/null --ignore-scripts --no-fund --no-audit
npm run restore
```

A cold npm cache needs public package downloads. If an offline install stops partway through, keep your new directory and run `npm ci --ignore-scripts --userconfig=/dev/null` inside it while online. The [generator](artifacts/create-bless-0.1.0-alpha.1.tgz) carries the [runtime](artifacts/blessjs-0.1.0-alpha.1.tgz) and pins the app dependencies. The [checksums](artifacts/SHA256SUMS) identify the pair.

| From the repository root | Purpose |
| --- | --- |
| `npm run smoke` | Install from tarballs in a fresh temporary directory with Chrome |
| `npm run verify` | Run the [offline verification suite](VERIFICATION.md), including both servers and evidence checks |
| `npm run bench` | Collect a [fresh comparison](bench/README.md) in a new directory. Stop other project loads first |
| `npm run docker:smoke -- --https` | Rebuild the Linux arm64 shop and test saved picks across container replacement behind local nginx |

Use Google Chrome for the browser checks. The macOS meter needs Clang and the macOS SDK. Docker is optional. All host ports default to loopback.
