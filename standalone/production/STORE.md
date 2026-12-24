# The private record shop on Vessel 0.2.0-alpha.2

This comparison measures complete, signed-in HTTP responses on one Apple M4 Pro. Each configuration handles the same store, including 20% writes. All figures are medians of 14 blocks. For latency the median is taken over each block's percentile, with lower times preferred. CPU measures server time per completed request. RSS uses the larger of two process samples at the boundaries of each block. Memory can peak between samples. Timing excludes browser interactions and setup.

The default standalone server uses one V8 worker. The eight-worker result helps size a deployment. It uses additional parallelism and memory. All other rows use one production process with that framework's standard thread settings.

## Linux ARM64 in Docker

At 32 clients, one-worker Vessel led all five controls in throughput and p95 in every round. Its median throughput was 12,457 requests/s. The paired ratios were 9.28× Next.js App Router, 5.54× Pages Router and 1.60× Vessel on Node. At one client the gap with Node narrowed to 1.09×, with nine wins in 14 pairs. Eight workers raised throughput to 25,675 requests/s at 32 clients. CPU time per request more than doubled and p99 was almost unchanged.

All seven apps used SQLite on the same private, memory-backed filesystem in a Linux ARM64 VM. This measures a local application workload. Disk latency and durability on a production volume need separate tests. [Study summary](evidence/store/linux-arm64/summary.json)

### With 32 clients

| Production server | Requests/s ↑ | p50 ms ↓ | p95 ms ↓ | p99 ms ↓ | CPU µs/req ↓ | RSS MiB ↓ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel standalone, 1 worker | 12,457 | 2.422 | 3.354 | 4.082 | 105 | 62.8 |
| Vessel on Node | 7,992 | 3.666 | 6.172 | 9.272 | 148 | 181.3 |
| Next.js App Router | 1,371 | 29.372 | 42.671 | 51.158 | 937 | 356.5 |
| Next.js Pages Router | 2,303 | 12.907 | 20.738 | 29.324 | 519 | 319.9 |
| React Router on Node | 3,567 | 8.268 | 13.453 | 18.486 | 342 | 241.2 |
| TanStack Start | 4,407 | 6.534 | 11.624 | 16.120 | 277 | 244.8 |
| Vessel standalone, 8 workers | 25,675 | 0.980 | 2.693 | 4.079 | 230 | 165.6 |

### With one client

| Production server | Requests/s ↑ | p50 ms ↓ | p95 ms ↓ | p99 ms ↓ | CPU µs/req ↓ | RSS MiB ↓ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel standalone, 1 worker | 3,686 | 0.222 | 0.437 | 0.588 | 171 | 62.7 |
| Vessel on Node | 3,446 | 0.227 | 0.467 | 0.720 | 223 | 157.6 |
| Next.js App Router | 717 | 1.256 | 2.642 | 4.083 | 1,437 | 333.0 |
| Next.js Pages Router | 1,360 | 0.602 | 1.268 | 2.052 | 708 | 298.1 |
| React Router on Node | 1,883 | 0.431 | 0.988 | 1.697 | 474 | 223.3 |
| TanStack Start | 2,406 | 0.323 | 0.776 | 1.404 | 373 | 236.3 |
| Vessel standalone, 8 workers | 2,667 | 0.325 | 0.590 | 0.746 | 284 | 155.4 |

## Mac after the x64 rehearsal

At 32 clients, one-worker Vessel served 11,207 requests/s. Its paired throughput was 7.02× Next.js App Router, 4.47× Pages Router and 1.67× Vessel on Node. It had the higher throughput and lower p95 in all 14 pairs against each of those three. Eight workers raised throughput to 21,706 requests/s. They also increased CPU per request from 104 to 187 µs and p99 from 3.982 to 5.764 ms. With just one client, one worker was faster and used less memory. [Study summary](evidence/store/repeat/summary.json)

### With 32 clients

| Production server | Requests/s ↑ | p50 ms ↓ | p95 ms ↓ | p99 ms ↓ | CPU µs/req ↓ | RSS MiB ↓ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel standalone, 1 worker | 11,207 | 2.770 | 3.383 | 3.982 | 104 | 68.6 |
| Vessel on Node | 6,818 | 4.403 | 6.578 | 9.739 | 161 | 183.5 |
| Next.js App Router | 1,596 | 26.006 | 34.793 | 40.237 | 788 | 376.6 |
| Next.js Pages Router | 2,446 | 12.406 | 16.461 | 25.321 | 459 | 320.9 |
| React Router on Node | 3,699 | 8.144 | 11.895 | 17.409 | 310 | 249.8 |
| TanStack Start | 4,627 | 6.492 | 10.032 | 13.904 | 253 | 253.2 |
| Vessel standalone, 8 workers | 21,706 | 1.077 | 2.732 | 5.764 | 187 | 170.0 |

### With one client

| Production server | Requests/s ↑ | p50 ms ↓ | p95 ms ↓ | p99 ms ↓ | CPU µs/req ↓ | RSS MiB ↓ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel standalone, 1 worker | 6,172 | 0.142 | 0.248 | 0.318 | 114 | 66.7 |
| Vessel on Node | 4,274 | 0.188 | 0.375 | 0.564 | 181 | 162.1 |
| Next.js App Router | 905 | 1.043 | 1.843 | 2.692 | 1,113 | 360.7 |
| Next.js Pages Router | 1,893 | 0.452 | 0.822 | 1.144 | 505 | 310.3 |
| React Router on Node | 2,733 | 0.327 | 0.620 | 0.858 | 345 | 227.6 |
| TanStack Start | 3,303 | 0.257 | 0.529 | 0.768 | 273 | 237.0 |
| Vessel standalone, 8 workers | 4,003 | 0.227 | 0.378 | 0.463 | 216 | 160.3 |

The repeat began after the [x64 rehearsal](evidence/linux-x64-extended.json) finished. The original study began on AC power. The repeat began on battery. The Mac reports its power source at launch only. Ordinary development work continued, so the difference between studies cannot be attributed to the background workload alone.

## Comparing the default server by round

Each ratio divides the throughput of one-worker Vessel by the other server’s throughput in the same round, then takes the median of those ratios. A ratio above 1 favors one-worker Vessel. The two win columns for each client count show how often one-worker Vessel served more requests per second or completed the p95 request sooner. Each row has 14 pairs. The experiments share a host and time window, so these are descriptive counts.

| Host | Other server | 1 client ratio | Faster | Lower p95 | 32 clients ratio | Faster | Lower p95 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Linux | Vessel on Node | 1.09× | 9/14 | 9/14 | 1.60× | 14/14 | 14/14 |
| Linux | Next.js App Router | 5.44× | 14/14 | 14/14 | 9.28× | 14/14 | 14/14 |
| Linux | Next.js Pages Router | 2.77× | 14/14 | 14/14 | 5.54× | 14/14 | 14/14 |
| Linux | React Router on Node | 1.87× | 14/14 | 14/14 | 3.59× | 14/14 | 14/14 |
| Linux | TanStack Start | 1.55× | 14/14 | 14/14 | 2.89× | 14/14 | 14/14 |
| Linux | Vessel standalone, 8 workers | 1.41× | 14/14 | 13/14 | 0.48× | 0/14 | 3/14 |
| Mac | Vessel on Node | 1.42× | 14/14 | 14/14 | 1.67× | 14/14 | 14/14 |
| Mac | Next.js App Router | 6.74× | 14/14 | 14/14 | 7.02× | 14/14 | 14/14 |
| Mac | Next.js Pages Router | 3.22× | 14/14 | 14/14 | 4.47× | 14/14 | 14/14 |
| Mac | React Router on Node | 2.29× | 14/14 | 14/14 | 3.09× | 14/14 | 14/14 |
| Mac | TanStack Start | 1.79× | 14/14 | 14/14 | 2.51× | 14/14 | 14/14 |
| Mac | Vessel standalone, 8 workers | 1.48× | 14/14 | 14/14 | 0.49× | 0/14 | 1/14 |

## Pages, private reads and writes at 32 clients

A shopper saving or removing a record saw a p95 of 3.312 ms on single-worker Vessel in Linux, compared with 6.091 ms on the same app on Node. The HTML bodies were the same size on average. Eight workers reduced write p95 on both systems, while write p99 rose from 4.062 to 4.260 ms on Linux and from 3.989 to 5.885 ms on the Mac. Choose the worker count using a latency target and a CPU budget alongside throughput.

These are the same mixed requests, grouped after timing. Each 10,240-request block has 6,144 server-rendered pages, 2,048 private list reads and 2,048 saves or removals. The size column is the median of the mean uncompressed HTML body size per block. Each latency column is the median of 14 completion percentiles. Smaller is better. The Mac figures use the repeat.

| Host | Production server | HTML KiB | HTML p95 ms | Read p95 ms | Write p95 ms | Write p99 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Linux | Vessel standalone, 1 worker | 9.03 | 3.375 | 3.318 | 3.312 | 4.062 |
| Linux | Vessel on Node | 9.03 | 6.216 | 6.198 | 6.091 | 9.317 |
| Linux | Next.js App Router | 13.73 | 45.289 | 12.532 | 10.967 | 16.785 |
| Linux | Next.js Pages Router | 9.72 | 20.808 | 21.563 | 19.934 | 29.199 |
| Linux | React Router on Node | 12.49 | 13.628 | 13.288 | 13.296 | 18.573 |
| Linux | TanStack Start | 9.26 | 11.678 | 11.591 | 11.419 | 15.947 |
| Linux | Vessel standalone, 8 workers | 9.03 | 2.720 | 2.516 | 2.857 | 4.260 |
| Mac | Vessel standalone, 1 worker | 9.03 | 3.401 | 3.319 | 3.384 | 3.989 |
| Mac | Vessel on Node | 9.03 | 6.625 | 6.426 | 6.656 | 9.939 |
| Mac | Next.js App Router | 13.73 | 36.405 | 10.371 | 8.522 | 11.368 |
| Mac | Next.js Pages Router | 9.72 | 16.438 | 16.774 | 16.439 | 25.290 |
| Mac | React Router on Node | 12.49 | 11.967 | 11.672 | 11.721 | 17.380 |
| Mac | TanStack Start | 9.26 | 9.967 | 10.065 | 10.044 | 13.798 |
| Mac | Vessel standalone, 8 workers | 9.03 | 2.773 | 2.399 | 2.956 | 5.885 |

Run `node standalone/production/store-operations.mjs shop-local` on a local run for the [breakdown](store-operations.mjs). It replays the response files and computes both client counts. The checkout tests verify the counts and summaries against the [Linux](evidence/store/linux-arm64/operations.json.gz), [Mac repeat](evidence/store/repeat/operations.json.gz) and [first Mac](evidence/store/overlap/operations.json.gz) block records.

## Mac with the x64 rehearsal running

The [first study](evidence/store/overlap/summary.json) ran while a translated Linux x64 test client and server exercised a separate database on this Mac. The host also handled ordinary development activity. Each result below is the median of 14 blocks. Throughput is in requests per second. Times are end-to-end p95 in milliseconds.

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

The [original Mac driver](evidence/history/store-benchmark-release-02.mjs.txt) and [Linux client](store-linux-client.mjs) built the shop with the packaged alpha.2 SDK. The [current Mac driver](store-benchmark.mjs) shares the [request loop and database checks](store-requests.mjs) with Linux. The standalone executable matched the [release hash](evidence/apps.json) on disk. The Vessel Node build had the same route manifest and browser assets. The [other apps](../frameworks/storefront.mjs) kept the React view bodies, loader logic, fonts, styles, validation and SQLite queries. Each used its own routing and rendering conventions.

- Vessel standalone uses a Blood HTTP listener and router with embedded V8. One worker is the default. The eight-worker run used the same executable. The Node comparison used `vessel start --engine node`.
- Next.js 16.5.3 ran two separate production builds with `next start`. The App Router rendered dynamically. The Pages Router used `getServerSideProps`. Both used an App Router handler for the JSON endpoint. React Router 8.5.5 used its [Node adapter](../frameworks/router-node.mjs). TanStack Start 1.170.3 ran with Nitro. Projects pinned React and React DOM 19.3.1. Framework-specific bundled code and response sizes differed.
- On the Mac, Chrome checked actual hydration, style, navigation, saved records and reload in two separate browser contexts before timing. The driver also checked the results on disk. These checks were outside the clock.
- The [ten-request cycle](../frameworks/store-traffic.mjs) included search, two detail views, two private list reads, a save, two saved-page renders, a catalog render and a removal. This is **60% full HTML, 20% JSON reads and 20% writes**. All clients had distinct signed-in state. On Vessel the [cache decisions](../../packages/blessjs/src/standalone/shared-cache.mjs) were `bypass` on catalog, search and detail pages and `fresh` on private shelves. Both paths rerun the loader. No timed request recorded a Vessel cache hit. The driver checked each response and verified the final private lists, session count, SQLite integrity and foreign keys after each server exited.
- Each of 14 rounds ran all seven configurations serially, each with a fresh process and database. The [order](../../bench/options.mjs) rotated and then reversed. Each configuration occupied each position twice. One and 32 concurrent clients took turns going first. Each block had 640 warmup requests followed by 10,240 timed requests. Each study verified 2,007,040 timed responses including 401,408 writes.
- All three studies ran on a 14-core Apple M4 Pro, over HTTP/1.1 loopback with reused connections and uncompressed bodies. The Mac client used Node 22.18.0. The Linux client used Node 26.15.1 and shared the ARM64 Docker VM with the server. All Node servers used the pinned 26.15.1 runtime. Each client waited for its complete response before issuing another request. Throughput includes the client's response checks. Latency measures the completed response. Timing excludes builds, enrollment, warmup and final database checks.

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
