# The private record shop on Vessel 0.2.0-alpha.2

## Mac with the x64 rehearsal running

The [first study](evidence/store/overlap/summary.json) ran while a translated Linux x64 test client and server exercised a separate database on this Mac. The host also handled ordinary development activity. Each result below is the median of 14 blocks. The throughputs are requests per second. Times are end-to-end p95 in milliseconds.

| Production server | 1 client req/s | 1 client p95 | 32 clients req/s | 32 clients p95 |
| --- | ---: | ---: | ---: | ---: |
| Vessel standalone, 1 worker | 5,448 | 0.293 | 10,712 | 3.616 |
| Vessel on Node | 3,875 | 0.428 | 5,884 | 7.837 |
| Next.js App Router | 805 | 2.163 | 1,501 | 37.434 |
| Next.js Pages Router | 1,519 | 1.047 | 2,169 | 21.467 |
| React Router on Node | 2,164 | 0.785 | 3,251 | 13.679 |
| TanStack Start | 2,858 | 0.606 | 4,074 | 11.675 |
| Vessel standalone, 8 workers | 3,403 | 0.454 | 19,511 | 3.123 |

The default standalone server had higher throughput and lower p95 than both Next.js routers, React Router, TanStack Start and the Vessel Node build in all 14 paired rounds at both client counts. At 32 clients the eight-worker server had higher throughput in all 14 rounds and lower p95 in 12. With one client the default server won both measures in all 14 rounds.

## What the timing measures

The [driver](store-benchmark.mjs) built the shop with the packaged alpha.2 SDK. The standalone executable matched the [release hash](evidence/apps.json) on disk. The Vessel Node build had the same route manifest and browser assets. The [other apps](../frameworks/storefront.mjs) kept the React view bodies, loader logic, fonts, styles, validation and SQLite queries. Each used its own routing and rendering conventions.

- Vessel standalone uses a Blood HTTP listener and router with embedded V8. One worker is the default. The eight-worker run used the same executable. The Node comparison used `vessel start --engine node`.
- Next.js 16.5.3 ran two separate production builds with `next start`. The App Router rendered dynamically. The Pages Router used `getServerSideProps`. Both used an App Router handler for the JSON endpoint. React Router 8.5.5 used its [Node adapter](../frameworks/router-node.mjs). TanStack Start 1.170.3 ran with Nitro. Projects pinned React and React DOM 19.3.1. Framework-specific bundled code and response sizes differed.
- Chrome checked actual hydration, style, navigation, saved records and reload in two separate browser contexts before timing. The driver also checked the results on disk. These checks were outside the clock.
- The [ten-request cycle](../frameworks/store-traffic.mjs) included search, two detail views, two private list reads, a save, two saved-page renders, a catalog render and a removal. This is **60% full HTML, 20% JSON reads and 20% writes**. All clients had distinct signed-in state. The driver checked each response and verified the final private lists, session count, SQLite integrity and foreign keys after each server exited.
- Each of 14 rounds ran all seven configurations serially, each with a fresh process and database. The [order](../../bench/options.mjs) rotated and then reversed. Each configuration occupied each position twice. One and 32 concurrent clients took turns going first. Each block had 640 warmup requests followed by 10,240 timed requests. Each study verified 2,007,040 timed responses including 401,408 writes.
- The Mac client ran on the same 14-core Apple M4 Pro as the server, over HTTP/1.1 loopback with reused connections and uncompressed bodies. Node 22.18.0 drove the Mac traffic. All Node servers used the pinned 26.15.1 runtime. Each client waited for its complete response before issuing another request. Throughput includes the client's response checks. Latency measures the completed response. Timing excludes builds, enrollment, warmup and final database checks.

This measures one store on one machine. A different mix of rendering, writes, caching, network latency or workers can change the result. There is no timed browser navigation, CDN, TLS, remote database, autoscaling, cold start or deployment comparison here. The other frameworks ran one production process each. The eight-worker row illustrates the effect of additional Vessel workers within one process. A comparison of complete applications cannot isolate the effect of Blood as a language.

## Reproduce the comparison

Run these commands at the repository root on an Apple silicon Mac with Chrome, a C compiler, Node 22.18+ and npm 10+. Use the [checkout setup](README.md#reproduce-from-a-clean-checkout) first, including `prepare:production`. The comparison has its own [pinned toolchain](../frameworks/setup.mjs) and package cache. Omit `--fetch` once this second cache is populated. A fresh preparation downloads the pinned public Node archive and npm packages.

```sh
node standalone/frameworks/setup.mjs --fetch
node standalone/production/store-benchmark.mjs shop-local study
node standalone/production/store-check.mjs shop-local
```

Choose a new name for each run. Replace `study` with `test` for a one-round functional check. The study writes build logs, a run record and one compressed response file per block to `.work/p0/stores/shop-local/`. The [independent checker](store-check.mjs) replays every request, including the expected record and visible list, and recomputes the timing and resource summaries.

The repository retains the [complete short run](evidence/store/smoke/) with all 8,960 response rows and the build logs, block records, sample digests and summaries for full studies. The large per-request files for full studies stay in the local work directory. [Checkout tests](store.test.mjs) replay the short run and recalculate the full-study tables from the retained blocks. They also reject a wrong private list even when its timing and updated file digest appear valid.

### Linux ARM64

The [Linux driver](store-linux.mjs) requires an ARM64 Docker engine, the [pinned Node image and build inputs](../frameworks/linux-inputs.mjs) and room for a 4 GiB temporary filesystem. Start with the prepared checkout. Use fresh names for the repack and run.

```sh
npm run pack:production -- bench-repack
node standalone/frameworks/linux-inputs.mjs bench-repack --fetch
node standalone/production/store-linux.mjs shop-linux study bench-repack
node standalone/production/store-check.mjs shop-linux
```

Only preparation may download public dependencies or build the pinned support library. Omit `--fetch` with a warm cache. The measurement itself disables pulls and networking. The [client](store-linux-client.mjs) rebuilds and runs the servers under an unprivileged UID, using only the staged read-only inputs and disposable memory-backed storage. A guest with a measured process other than the expected production server fails verification.

The Linux run uses Node 26.15.1 for both the driver and Node servers. Each configuration gets a two-session HTTP check before timing. The [complete pilot](evidence/store/arm-smoke/) retains every measurement. Its application inputs, dependency pins and generated files match the Mac version. Chrome runs on the Mac only. The different filesystems, load generators and CPU accounting make cross-OS ratios unsuitable for ranking servers.
