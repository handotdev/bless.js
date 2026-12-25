# Start with VesselJS

Use Node.js 22.18+ and npm 10+. Start in the folder where you keep your projects.

```sh
npx create-vessel-app@latest my-app
cd my-app
npm run dev
```

Open the URL in your terminal. Vessel starts at port 3000 and tries each higher port in order if needed. You can also [choose a port](README.md#choose-a-port) with `--port` or `PORT`.

Click **Add a star** twice, then change `greeting` from `"Hello"` to `"Welcome"` in `app/page.tsx`. The heading updates and both stars stay. Add a [dynamic route](https://vesseljs.com/start#part-3) to see how server data and React state work together.

The installer adds [vessel-react](https://www.npmjs.com/package/vessel-react) to your dependencies. Use `vessel-react` for types and components, and `vessel-react/server` for server utilities. Commit `package-lock.json` and run `npm ci` on your next machine.

Blood comes bundled for Apple silicon Macs and glibc Linux on ARM64 and x64. Use `npm run dev -- --engine node` to select the direct Node.js server. See [installation options](https://vesseljs.com/start#installation) for offline installs and troubleshooting.

## Change a query without losing your search

Keep the dev server running. In a second terminal, copy [the SQLite example](examples/docs/samples/crate.tsx) into `my-app/app/crate/page.tsx`. If you created `my-app` in the repository root, you can run

```sh
mkdir my-app/app/crate && cp examples/docs/samples/crate.tsx my-app/app/crate/page.tsx
```

Open `/crate` on your dev server and type `i`. In `app/crate/page.tsx`, change `DESC` to `ASC`. After Rain moves above Melt Index. Follow **Back to the starter**, then use your browser’s Back button. The URL restores the query. In `my-app`, run `npm run explain -- '/crate?q=i'`. The [data guide](https://vesseljs.com/data#part-3) shows how to inspect the browser code.

## Run the repository examples

The repository includes the original shop and the benchmark fixtures. Run these commands in the repository root. You can leave the starter running. The shop will use the next free port.

```sh
npm ci --ignore-scripts --userconfig=/dev/null
npm run restore
npm run shop
```

Open Runout Records at the URL printed in the terminal. Search **Blue**, switch to **List view**, open **Blue Hour**, save it and go Back. Your search and layout stay put. Leave the shop running. In a second terminal at the repository root, inspect that visit.

```sh
npm run inspect -- /records/blue-hour
```

For the [current benchmarks](https://vesseljs.com/benchmarks), we compared the standalone server with Next.js, TanStack Start and React Router. The [earlier 0.1 run](BENCHMARKS.md) measured a 1.075 s build versus 3.283 s for Next.js and 47.8% less external JavaScript on Blue Hour. The two studies used different server builds.

## Go one step further

- Try [one SQLite query and a hook](#change-a-query-without-losing-your-search) in your own starter. One file uses the database bundled with Node.
- Run `npm run docs` from the repository root. Open [the guide](http://127.0.0.1:3100/start) and press ⌘K or Ctrl-K. In [the benchmark explorer](http://127.0.0.1:3100/benchmarks#part-2), choose **TanStack Start** under **Compare with** and switch from **macOS · Fresh HTML** to **Small SVG**. The [README](README.md) adds a typed weather page and a GET handler.
- Compare the [catalog page](examples/shop/app/page.tsx), its [SQLite read](examples/shop/lib/catalog.server.ts) and the [picks API](examples/shop/app/api/records/route.ts). Private code stays on the server. Every value returned by `load` becomes public. The experimental SQLite notice from Node 22 is expected.
- Revisit Blue Hour after your first save and inspect it again. The session cookie bypasses public reuse. `npm run --silent inspect -- /records/blue-hour --json` prints only JSON. [Compare the records](evidence/explain/detail.txt) and [a much heavier build](evidence/explain/increased.txt). Inspect never replays a request.
- The listener chooses the route and passes application requests to warm JavaScript. `npm run shop -- --engine node` runs a direct Node server after you stop the first one. A failed Blood launch never switches engines. Native builds have passed on macOS arm64 and Linux arm64 with glibc. See [architecture and limits](ARCHITECTURE.md).

## Starting from a fresh checkout

Use Node 22.18.0 and npm 10.9.3 to reproduce the run. Here’s the full setup from the repository root. If you followed the shop walkthrough above, only the second install remains. That separate Next.js tree is for benchmarking and verification.

```sh
npm ci --ignore-scripts --userconfig=/dev/null
npm ci --prefix bench/next --cache .work/bench-npm --userconfig=/dev/null --ignore-scripts --no-fund --no-audit
npm run restore
```

A cold npm cache needs public package downloads. The [archived release](VERIFICATION.md#exact-distributions) includes the original installer, runtime and checksums used by the offline tests. For a new app, use the [npm starter](#start-with-vesseljs).

| From the repository root | Purpose |
| --- | --- |
| `npm run test:checkout` | Check the workspace, [local SDK](standalone/START-HERE.md), starters and docs export |
| `npm run test:npm` | Install both [npm packages](tools/npm/README.md) through a temporary local registry |
| `npm run check:production` | Verify the standalone archive and test records. See [live tests and platform limits](standalone/production/README.md) |
| `npm run smoke` | Install from tarballs in a fresh temporary directory with Chrome |
| `npm run verify` | Run the [offline verification suite](VERIFICATION.md), including both servers and evidence checks |
| `npm run bench` | Collect a [fresh comparison](bench/README.md) in a new directory. Stop other project loads first |
| `npm run docker:smoke -- --https` | Rebuild the Linux arm64 shop and test saved picks across container replacement behind local nginx |

Use Google Chrome for the browser checks. The macOS meter needs Clang and the macOS SDK. Docker is optional. All host ports default to loopback.
