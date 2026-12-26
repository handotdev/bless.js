# Default Vessel response delivery

The production CLI lets Blood serve files, known redirects and [explicitly public pages](../../../examples/docs/public/deployment.md#serve-public-pages-alongside-live-routes). Blood also supervises one Node renderer when `process.execve` is available. React, TypeScript, loaders and npm dependencies keep working in the regular app. See [ownership and fallback behavior](../../README.md#production-ownership).

## Current preview

The regular production app still runs React in Node. Blood can finish public reads without sending a request to Node. [Side A](../../../examples/delivery/README.md) shows both paths in one app. This checkout contains a private preview of the SDK. The following measurements use its `8b44cb7` build alongside the released alpha.18 package.

| What happens | Result | Evidence |
| --- | --- | --- |
| A reader opens an explicitly public page | 0.285 ms at p50 versus 1.456 ms for a live render on alpha.18 | [Public HTML](headers/RESULTS.md) |
| The first reader with a cookie opens the same page | 7.989 ms versus 0.612 ms on alpha.18, which already ran React for public visitors | [First private request](headers/README.md#why-order-matters) |
| 32 clients request live catalog pages after warmup | 35,495 responses per second versus 27,734, with p95 falling from 1.961 to 1.579 ms | [Eight configurations](peers/LATEST.md) |
| The same clients request a live JSON endpoint | 51,567 responses per second versus 35,627 | [API comparison](peers/LATEST.md#json-at-32-clients) |
| A team builds 101 routes and then adds 100 API handlers | 554 and 578 ms for clean builds, with median paired changes under 0.5% | [96 builds on macOS](headers/README.md#what-the-build-costs) |

The request tests above ran locally on Linux ARM64 in Docker on an M4 Pro. Each row compares the preview and alpha.18 under the same conditions within its own test. The first private request includes opening a new connection. The other rows use 32 clients with connection reuse. The tests exclude the public network and TLS.

Direct Node used less CPU on live HTML. Standalone had the lowest median at 32 clients for that workload and supports a narrower set of applications. The preview gained most when Blood could serve a public response directly. The [proxy check](../../../tests/delivery-proxy.mjs) exercises those responses over HTTP/2 with the renderer paused.

## Which comparison to use

| Question | Evidence |
| --- | --- |
| Can a video player fetch part of a file? | [64 KiB reads, full transfers and memory with 48 paused downloads](ranges/README.md) |
| Do 256 new connections still encounter 502 responses? | [52 launches per build, including all warmups](burst/LIVE.md) |
| Where does the preview lead or trail other servers? | [Eight production configurations on Linux, 24 rounds](peers/README.md) |
| How much does the private path depend on earlier traffic? | [Website, files and equal warmup on two platforms](candidate/README.md) |
| Which API handlers can avoid building a Request? | [5.2 million JSON responses and a cookie control](api/README.md) |
| How much faster are live pages with gzip? | [Five servers, CPU, memory and recovery](gzip/README.md) |
| Does that slow down a competing file read? | [Fixed traffic and bursts](gzip/PRESSURE.md) |
| Do public reads still work through a proxy? | [Public and private pages, loaders and navigation](reads/README.md) |
| How does live React compare with Next.js? | [100 interactive pages, six rounds and browser timings](reads/CATALOG.md) |
| What changed for files, redirects and memory? | [Conditional requests, 4 MiB transfers, paused readers and process counts](archive/README.md) |
| What happens with 10,000 public paths? | [One page archive versus separate files](SCALE.md) |

The preview builds share an npm version label. Each study records its own source revision and package digest. Use the comparisons within a study because the fixtures and server changed between studies. Run `node --test tests/delivery-report.test.mjs` to regenerate and check the tables offline.

## First implementation and historical results

The original results below used separate files for each public path. The [later archive](SCALE.md) cut median startup for 10,000 paths from 10.06 seconds to 286 ms.

[Timing tables, process measurements and the recovery run](RESULTS.md) · [Test driver](../../../bench/delivery.mjs) · [Mixed website](../../../tests/site-fixture.mjs) · [Stress test](../../../bench/delivery-soak.mjs)

These experiments compare a private Phase 1 build with the published alpha.18 serving stack, the direct Node adapter and the standalone Blood + V8 executable. They measure a warm single-machine server on loopback. They exclude DNS, TLS, public networks, CDN hits, database access, browser rendering and cold starts.

## What changed

Across 2,357,248 timed responses, the clearest wins came from avoiding work. The public homepage at 16 clients completed in 0.31 ms on macOS and 0.35 ms on Linux, down from 13.21 and 13.88 ms with live rendering on alpha.18. Direct Node served the same snapshot in 0.45 and 0.44 ms. Most of the gain came from prerendering. The site fixtures are local copies at the measured revision. No requests went to the hosted website.

| Median for alpha.18 → Phase 1 | macOS ARM64 | Linux ARM64 |
| --- | ---: | ---: |
| 256 KiB fresh HTML, 16 clients | 16.05 → 8.87 ms | 15.33 → 9.59 ms |
| 256 KiB cached navigation, 16 clients | 4.63 → 1.85 ms | 2.55 → 1.20 ms |
| 4 MiB file, 8 clients | 26.75 → 5.37 ms | 7.57 → 5.22 ms |
| Small HTML, 32 clients | 0.80 → 0.97 ms | 0.94 → 1.01 ms |
| Idle resident memory, controlled fixture | 117.1 → 67.3 MiB | 127.0 → 70.9 MiB |

The large file finished sooner, but at eight clients its first byte arrived later on both platforms. During four continuous downloads on the Mac, the new server delivered 3,465 MiB/s in the background versus 305 MiB/s. The small foreground page took 0.57 ms versus 0.24 ms. That test measures contention at each server’s own limit.

The homepage with a cookie still took 13 to 15 ms under load. On macOS the median wait for its first byte rose from 6.50 to 13.32 ms. Direct Node and standalone often finished fresh React pages sooner. The 192-record fixture barely changed on either platform. These measurements support the explicit public-page optimization and leave room to improve live rendering.

## What runs

| Name | Serving processes | Public page | Private page |
| --- | --- | --- | --- |
| alpha.18 | Node supervisor, Blood listener, Node renderer | Live React | Live React |
| Phase 1 | Blood listener and supervisor, Node renderer | Native snapshot | Live React |
| Direct Node | Node | Node snapshot | Live React |
| Standalone | Blood and embedded V8 | Live React | Live React |

The first three read one identical regular build. Alpha.18 serves that build with its own listener and renderer. This isolates serving changes and excludes differences between the compilers. Direct Node shares the preview’s JavaScript improvements. The standalone compiler uses the same source and its own embedded build. The [separate routing test](../../../bench/delivery.mjs) uses the three engines that support the configuration.

- **Website.** Copy the actual Vessel site and add a literal `prerender = true` to each public page. List the existing guide and report paths with `generateStaticParams()`. The [integration test](../../../tests/prerender-docs.mjs) compares the generated HTML and JSON byte for byte to the live responses on both adapters. The request with a cookie uses the exact homepage URL. The inline animation serializes functions and is smaller in the minified standalone build. The test checks the full body within each build. Only the cross-build comparison strips that one script from the homepage and normalizes build IDs.
- **Controlled workload.** The fresh pages load either a plain string or 192 structured records. The string size labels describe the loader payload. The component renders a short excerpt plus a button and the page carries the full hydration state. The separate records page renders 192 actual list items. Cached navigation uses a warm public loader entry with a one-hour lifetime. The repeated 8 KiB text compresses unusually well. The file sizes refer to exact binary response bodies.
- **Conditional requests.** First fetch the file, then send its validator if present. Compare status, body length and bytes. The control without an ETag pays for a full download. The measured delta includes that saved work.
- **Configuration.** A literal redirect and a public file coexist with a trailing slash policy. The driver checks the 307 location and the navigation JSON independently on every response.

## Measurement

Each suite rotates the order of fresh servers and reverses the second cycle. Each engine goes first and last twice. Workload order rotates within a round. One to four worker threads use warm keep-alive sockets, discarding at least two requests per client and one eighth of each block. Every timed request must reuse its socket. Each response must have the expected status, cache decision, encoding and SHA-256. The regular engines must produce identical decompressed bytes for the same request. A disagreement fails the run.

First byte starts immediately before the HTTP call and stops at the first socket data event. Completion stops at the response end event. Copying and hashing the full response happens after this timestamp and before sending another request. This work affects throughput, dispatch timing and contention on the shared machine. Rates can be client-limited. Reported p50 and p95 values are medians of per-round percentiles. The wins column is a paired direction count. Small differences should be treated cautiously.

Most workloads immediately issue the next request on completion. Two paced cases stagger four independent sockets over one second, keeping every original deadline when a response is late. The scheduling table includes that delay. The mixed case adds four continuous 4 MiB downloads and reports their throughput alongside the small foreground page. A slower background transfer can make a foreground response look faster.

The [process meter](../../../bench/system.mjs) counts the server and its descendants before and after each block. CPU includes renderer work and excludes the test client. Linux CPU samples have coarse tick resolution. Idle RSS is taken 200 ms after readiness. A second server pauses 48 readers after headers for 200 ms before resuming them. RSS excludes kernel buffers and may count shared pages repeatedly. The two platforms have different socket buffers and run on the same underlying Mac. Compare engines within one platform.

## Reproduce

Read the archived blocks and check the generated tables without installing any packages.

```sh
node native/experiments/phase1/report.mjs
node --test tests/delivery-report.test.mjs
```

For a fresh experiment use the measured revision `0ba35cf4ea49ba7e2958b88280de0e41efd9696d`, an Apple silicon Mac with the command line tools, Node 22.18.0 and the [pinned Linux image](../../../tools/npm/template/Dockerfile.vercel) already available locally. Follow the [package instructions](../../../tools/npm/README.md) to restore the pinned inputs. The benchmark verifies the reference archive against a fixed SHA-512 before extraction. The preview version is a local label.

```sh
npm ci --ignore-scripts --include=dev --include=optional
npm run prime:npm
VESSEL_NPM_VERSION=0.2.0-alpha.19 npm run pack:npm -- --preview
npm pack vessel-react@0.2.0-alpha.18 --ignore-scripts --pack-destination .work
control=.work/vessel-react-0.2.0-alpha.18.tgz

node tests/prerender-docs.mjs --browser
npm run soak:delivery -- check-soak 600
VESSEL_BENCH_STANDALONE=1 npm run bench:delivery -- check-mac 8 "$control"
VESSEL_BENCH_STANDALONE=1 VESSEL_BENCH_SITE=1 npm run bench:delivery -- check-site 8 "$control"
VESSEL_BENCH_ROUTING=1 npm run bench:delivery -- check-routes 6 "$control"
```

Repeat the three timing commands with `VESSEL_BENCH_DOCKER=1` and fresh labels for Linux ARM64. Run one command at a time. The driver writes the measured blocks to `.work/delivery/LABEL.json`. Each archived `.json.gz` holds the complete block report with version, binary hashes, machine information, timings and resource snapshots. No individual visitor or application data is recorded.
