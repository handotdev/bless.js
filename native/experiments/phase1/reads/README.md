# Live loaders and public pages behind a proxy

The [next comparison](../gzip/README.md) tests gzip on the same website, including the homepage and guide with a session cookie.

[Five-way results](RESULTS.md) · [Live React vs Next.js](CATALOG.md) · [Large transfers and memory](../archive/README.md) · [10,000 public paths](../SCALE.md) · [Using prerender](../../../../examples/docs/public/deployment.md#serve-public-pages-alongside-live-routes)

On a local copy of Vessel’s website, an anonymous homepage request with forwarding headers finished in **0.32 ms on macOS** and **0.37 ms on Linux** at 16 clients. The earlier preview took 5.49 and 6.58 ms. The new server recognizes six transport fields it already removes before calling application code. It can now serve this public page from the build. Adding a cookie to the same request still runs the loader.

Live pages also improved. At 32 clients, the updated default server finished the parameter-only page sooner than both alpha.18 and the earlier preview in all ten rounds on each platform. The load function still ran on every request. The production compiler [recognizes loaders](../../../../packages/blessjs/src/split.mjs) that cannot read the Web Request. For those loaders the renderer can skip constructing it. The update also [reduces work per trace](../../../../packages/blessjs/src/trace.mjs).

## Median completion, ms

Each cell shows **alpha.18 / earlier preview / updated preview** on Node 22. Medians give equal weight to each of ten rounds. The two local builds share a version label, `0.2.0-alpha.19`. The [report reader](../report.mjs) distinguishes them by package integrity and native listener digest.

| Request | Clients | macOS ARM64 | Linux ARM64 |
| --- | ---: | ---: | ---: |
| Public homepage | 16 | 5.763 / 0.312 / 0.306 | 6.036 / 0.346 / 0.333 |
| With forwarding metadata | 16 | 5.677 / 5.488 / 0.317 | 6.246 / 6.576 / 0.367 |
| With a cookie | 16 | 5.888 / 6.018 / 5.751 | 6.618 / 7.295 / 6.585 |
| With both | 16 | 5.741 / 5.330 / 5.198 | 6.232 / 6.386 / 6.157 |
| Public guide navigation, gzip | 16 | 1.261 / 0.207 / 0.201 | 1.535 / 0.250 / 0.262 |
| Live parameter only | 1 | 0.083 / 0.082 / 0.078 | 0.146 / 0.145 / 0.145 |
| Live parameter only | 32 | 0.633 / 0.597 / 0.523 | 0.796 / 0.734 / 0.652 |
| Live without loader arguments | 32 | 0.634 / 0.598 / 0.522 | 0.791 / 0.718 / 0.619 |
| Live request with cookie | 32 | 0.751 / 0.819 / 0.711 | 0.920 / 0.885 / 0.915 |
| Live list of 192 records | 16 | 6.286 / 5.837 / 5.571 | 6.482 / 6.313 / 6.127 |
| Live 256 KiB HTML | 16 | 15.322 / 7.889 / 7.593 | 14.770 / 9.622 / 8.969 |
| Cached 64 KiB navigation | 32 | 2.521 / 1.175 / 1.149 | 1.696 / 1.332 / 1.244 |

**Public visits.** Only explicitly listed pages use the snapshot. The comparison with alpha.18 includes moving React rendering to build time. Direct Node also handles snapshots. It served the homepage with forwarding headers in 0.412 ms on macOS and 0.481 ms on Linux. Standalone rendered the same page live in 4.252 and 4.836 ms.

**Request-aware pages.** The tiny private read on Linux changed by less than 1% against alpha.18. On the Mac, the homepage with a cookie finished slightly sooner at p50, but the first byte went from 2.802 to 5.713 ms and completion p95 went from 6.823 to 9.567 ms. Linux p95 on that page went from 12.407 to 12.199 ms. Linux also had a slower p95 for the 192-record page, up from 8.072 to 10.162 ms.

**Server choice.** Direct Node had the lowest single-client latency for the live parameter page on both systems. At 32 clients Vessel led direct Node on the Mac and trailed it on Linux. Standalone was quicker than both at 32 clients and completed the large HTML test in 2.383 and 2.691 ms. Its [runtime and deployment constraints](../../../../examples/docs/public/deployment.md) differ from those of the regular server.

**Node 24.** On the Mac with Node 24.5.0, the parameter-only page went from 0.701 to 0.570 ms at 32 clients against alpha.18. The no-argument loader went from 0.588 to 0.506 ms. Both improved in every round. Live 256 KiB HTML improved from 10.243 to 8.371 ms against alpha.18 and was effectively unchanged from the earlier preview (8.335 ms).

## Live React compared with Next.js

The [100-page catalog](CATALOG.md) checks a different app with fresh HTML on every visit. At 32 clients median completion was 1.037 ms for Vessel, 1.056 ms for direct Node and 22.597 ms for Next.js App Router 16.5.3. Vessel led direct Node in four of six rounds. The ranges overlapped and Vessel used more CPU per request (64.1 vs 50.1 µs). At one client direct Node led in all six rounds.

The median clean strict build took 569 ms on Vessel and 2,536 ms on Next.js. Chrome reached a working catalog control sooner on Vessel. Next.js was quicker navigating from a record back to the catalog. The [variation table](CATALOG.md#variation-and-cost) gives the full spread of development launches, clean builds and live HTML medians on the shared Mac.

## Recovery under load

The [ten-minute run](RESULTS.md#sustained-recovery-test) completed 96,961 checked operations, including 59,120 reads that had to bypass the public copy. Halfway through, the driver killed the Node renderer. Blood kept serving public content and replaced the renderer once. Checking three public responses and identifying the replacement took 461 ms in total. Across 60 samples, the listener held 23 to 25 file descriptors and used 34.47 to 34.73 MiB of resident memory. Other local checks ran during this test. Its purpose is to detect incorrect responses and resource growth, so use the separate timed suites to compare speed.

## How to interpret the results

The [driver](../../../../bench/delivery.mjs) gave each server the same app source. Alpha.18 used its own listener and two Node processes. The earlier and updated previews used their respective Blood listeners and one Node renderer each. Direct Node used the updated renderer by itself. These four servers shared a production build. Standalone used its own build of that source and its embedded V8.

The [website fixture](../../../../tests/site-fixture.mjs) copied all 16 pages, opted them into public prerendering and kept the same number formatting code on every engine. The [formatter change](../../../../examples/docs/lib/trial-stats.ts) reduced the cost of a live render across engines. Comparing site times directly with the [earlier report](../archive/README.md) would mix that app change with the framework changes.

A fresh server ran in each round. Server order rotated, then reversed in the second cycle. Each workload used warm keep-alive connections. The driver compared every response with the expected status, headers and body hash. Only the cross-build comparison normalizes build identifiers and a minified inline animation script on the homepage. The site test sends forwarding fields directly so the measurement excludes proxy latency. A [separate integration test](../../../../tests/prerender.mjs) puts a forwarding proxy between the client and each regular server.

Times describe loopback traffic on one Apple M4 Pro. Linux ARM64 ran in a network-isolated Docker container on that machine. First byte means the first socket data event. Completion includes the body. Measurements exclude network distance, TLS, external services and browser rendering. Each round carries equal weight. Paired wins help distinguish a consistent improvement from a small median difference.

## Reproduce

Run the offline checks at the head of this branch. They verify package and listener identities, request counts, workload order, cache decisions, comparable bodies, process counts and recovery.

```sh
node native/experiments/phase1/report.mjs reads
node native/experiments/phase1/catalog.mjs reads
node --test tests/delivery-report.test.mjs
```

To collect new measurements, follow the [package instructions](../../../../tools/npm/README.md) on Apple silicon. Use Node 22.18.0, the locked dependencies, Xcode Command Line Tools and the [pinned Linux image](../../../../tools/npm/template/Dockerfile.vercel). Pack private previews at `da2db80f27840c2d45165509adbf86a1e51ad804` and `c16a1cd98545c2d1d6a2fd3c9032f94c5148b8e8` with `VESSEL_NPM_VERSION=0.2.0-alpha.19 npm run pack:npm -- --preview`. Copy the first `.work/npm-release/vessel-react-0.2.0-alpha.19.tgz` into the second checkout as `.work/earlier.tgz`. The driver checks its SHA-512 before launching any control server.

In the second checkout, run each suite separately with fresh labels. The [catalog](CATALOG.md#reproduce) has its own run instructions.

```sh
npm pack vessel-react@0.2.0-alpha.18 --ignore-scripts --pack-destination .work
control=.work/vessel-react-0.2.0-alpha.18.tgz
export VESSEL_BENCH_ARCHIVE=.work/earlier.tgz
export VESSEL_BENCH_STANDALONE=1
for platform in mac linux
do
  if [ "$platform" = linux ]; then export VESSEL_BENCH_DOCKER=1; else unset VESSEL_BENCH_DOCKER; fi
  VESSEL_BENCH_READS=1 node bench/delivery.mjs "$platform-reads" 10 "$control"
  VESSEL_BENCH_SITE=1 node bench/delivery.mjs "$platform-site" 10 "$control"
done
unset VESSEL_BENCH_DOCKER
npm run soak:delivery -- reads-recovery 600
# With Node 24.5.0 active and the same environment
VESSEL_BENCH_READS=1 node bench/delivery.mjs mac-reads-24 10 "$control"
```

Each run writes its own file in `.work/delivery/`. The checked-in Markdown is generated from the original compressed measurements alongside it.
