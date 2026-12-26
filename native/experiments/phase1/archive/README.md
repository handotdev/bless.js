# Default Vessel with a shared page archive

The [follow-up study](../reads/README.md) repeats the website tests with the updated app, tests public reads behind a proxy and compares live loaders with this build.

[Full tables](RESULTS.md) · [Live React vs Next.js](CATALOG.md) · [10,000-page build and startup](../SCALE.md) · [First implementation](../README.md) · [Server driver](../../../../bench/delivery.mjs)

The clearest improvement came from serving a public page without running React on every request. An anonymous visit to a local copy of Vessel’s homepage finished in 0.36 ms on macOS and 0.33 ms on Linux at 16 clients. With a cookie, that same URL ran through React in 15.93 and 13.86 ms. This is a measurement of warm servers on loopback. It excludes the public network, TLS, a CDN, database access, page rendering in the browser and cold starts.

## What the measurements support

Each cell shows median completion in milliseconds for alpha.18 → the private Phase 1 preview. The fraction counts paired rounds in which the preview had lower median latency. The full tables include first byte, p95, CPU, rate and the other engines.

| Request | Clients | macOS ARM64 | Linux ARM64 |
| --- | ---: | ---: | ---: |
| Public homepage | 16 | 15.119 → 0.358 (8/8) | 12.970 → 0.334 (8/8) |
| Homepage with a cookie | 16 | 14.938 → 15.931 (2/8) | 12.923 → 13.859 (2/8) |
| Guide navigation, gzip | 16 | 1.653 → 0.216 (8/8) | 1.581 → 0.243 (8/8) |
| Public benchmark report | 8 | 165.323 → 0.830 (8/8) | 160.023 → 0.897 (8/8) |
| Literal redirect | 32 | 0.620 → 0.331 (6/6) | 0.530 → 0.274 (6/6) |
| 256 KiB file with routing rules | 16 | 5.486 → 0.830 (6/6) | 3.206 → 1.054 (6/6) |
| Conditional 256 KiB file | 16 | 0.702 → 0.200 (8/8) | 0.943 → 0.209 (8/8) |
| 4 MiB file | 8 | 22.826 → 4.363 (8/8) | 7.573 → 4.823 (8/8) |
| Live 256 KiB HTML | 16 | 15.468 → 8.014 (8/8) | 14.763 → 8.758 (8/8) |
| Cached 256 KiB navigation | 16 | 3.902 → 1.276 (8/8) | 2.481 → 0.985 (8/8) |
| Live list of 192 records | 16 | 6.106 → 5.820 (6/8) | 6.141 → 6.056 (5/8) |
| Small live HTML | 32 | 0.757 → 0.815 (4/8) | 0.894 → 0.902 (5/8) |

**Public pages.** Direct Node served the same homepage snapshot in 0.454 ms on macOS and 0.410 ms on Linux. Standalone rendered it live in 10.539 and 10.865 ms. Most of the change from alpha.18 comes from moving render work to build time. Blood avoids the additional trip to the Node renderer. The server still runs one renderer for personalized pages, unlisted parameters and writes.

**Live pages.** On the large HTML test, direct Node finished in 6.931 and 8.259 ms. Standalone finished in 2.414 and 2.684 ms. Default Vessel often sent its first byte before direct Node but finished later. The large string test benefits from Node 22 serialization changes. The structured list changed much less. The live homepage lost six of eight rounds against alpha.18 on each platform. Its first byte on the Mac went from 7.399 to 15.883 ms.

**Files.** Conditional requests save a complete transfer. The preview and direct Node returned 304. Alpha.18 and standalone returned 200 and the full file. With eight clients the 4 MiB file finished earlier, though first byte went from 0.560 to 1.314 ms on macOS and 1.133 to 1.342 ms on Linux. Smaller files were mixed. The plain 2 MiB file on macOS went from 2.115 to 2.267 ms.

**Memory.** Blood supervised the renderer, replacing a separate Node supervisor. Median idle resident memory for the controlled fixture fell from 116.6 to 67.1 MiB on macOS and from 126.7 to 70.9 MiB on Linux. During 48 paused 2 MiB downloads, the additional resident memory fell from 98.85 to 1.66 MiB on macOS and from 2.29 to 0.24 MiB on Linux. These are sums across processes. Shared pages can be counted more than once, and kernel socket buffers are excluded.

## Live React and Next.js

The [separate 100-page comparison](CATALOG.md) forces a fresh render on every HTML request. At 32 clients Vessel finished the live HTML request earlier than direct Node and Next.js in all six rounds on the Mac. Median completion was 1.038 ms, 1.121 ms and 21.264 ms respectively. At one client direct Node led in every round, with a median of 0.074 ms against Vessel’s 0.099 ms. Next.js had the quicker navigation back to the catalog in Chrome. Vessel reached a working development page in 426 ms and finished a clean strict build in 558 ms, compared with 1,405 ms and 2,441 ms for Next.js.

## When downloads compete with page requests

Four continuous file downloads let each server reach its own limit. The foreground page went from 0.183 to 0.269 ms on macOS while throughput rose from 408 to 4,535 MiB/s. On Linux, the foreground page went from 0.315 to 0.243 ms while throughput rose from 1,459 to 4,580 MiB/s. The two servers did different amounts of background work.

To hold file work constant, a second run delivered 64 files of 4 MiB over four sockets at a target of 128 MiB/s. Four other clients repeatedly requested the small live page for two seconds. Each server had to finish every download. The preview improved foreground p50 in eight of eight paired rounds on macOS and seven of eight on Linux. Direct Node still had the lowest Linux latency in this test.

| Small page with fixed downloads | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| macOS p50 / p95, ms | 0.095 / 0.184 | 0.086 / 0.164 | 0.081 / 0.172 | 0.082 / 0.130 |
| Linux p50 / p95, ms | 0.140 / 0.245 | 0.129 / 0.219 | 0.083 / 0.179 | 0.111 / 0.154 |

The eight suites together verified 11,295,019 timed foreground responses. This count includes 8,937,771 requests from the timed foreground loops with and without fixed downloads. It excludes warmups, background transfers, paused readers and the separate recovery test. Foreground clients complete different request counts in two seconds, so the tables weight each round equally.

## Recovery under load

The [ten-minute recovery test](../../../../bench/delivery-soak.mjs) completed 97,083 checked operations, including 59,195 private or unlisted reads and 1,184 deliberate download cancellations. Five minutes in, the driver killed the renderer. Verifying three public responses and finding the replacement took 217 ms together. Blood restarted the renderer once. The listener used 34.44 to 34.75 MiB of resident memory and held 23 to 25 descriptors across 60 samples. This was a separate reliability run alongside local tests. It does not establish a production latency guarantee.

## How the comparison works

The private SDK used the local version label `0.2.0-alpha.19` at `da2db80f27840c2d45165509adbf86a1e51ad804`. All regular servers used the same build. Alpha.18 supplied its own listener, supervisor and renderer. Direct Node used the same preview JavaScript without Blood. Standalone compiled the same source for its embedded V8 runtime. It lacks the configured redirect support, so that comparison has three engines. Both operating systems ran on the same Apple M4 Pro. Linux ran in a network-isolated ARM64 Docker container.

The [website fixture](../../../../tests/site-fixture.mjs) copies all 16 pages and explicitly opts them into prerendering in a temporary project. The [website test](../../../../tests/prerender-docs.mjs) compares HTML and navigation JSON with live rendering on both regular adapters. Standalone minifies a function used by the homepage animation. Cross-build comparisons normalize build IDs and that one script. The driver checks exact bytes within each build. The controlled string workload renders an excerpt and transfers the full payload as hydration data. Its repeated text compresses unusually well.

Every server starts fresh for its round. Order rotates and reverses in the second cycle. The workers warm keep-alive sockets, then verify reuse, status, headers, body hashes and cache decisions for every measured request. First byte is the first socket data event at the client. Completion includes the response body. The tables report medians of per-round statistics. Fixed-arrival rows also include the scheduled wait. CPU includes descendants. The paused-reader check uses a fresh server and validates all 96 MiB after resuming.

## Reproduce

The [reader](../report.mjs) checks both timing studies, including the server and workload order, SDK and listener identities, response sizes, cache decisions, complete request counts, equal-volume downloads and recovery evidence. Each compressed JSON file holds block measurements and environment metadata.

```sh
node native/experiments/phase1/report.mjs archive
node --test tests/delivery-report.test.mjs
```

To collect new measurements, use the measured revision on Apple silicon with Node 22.18.0, Xcode command line tools and the [pinned Linux image](../../../../tools/npm/template/Dockerfile.vercel). Follow the [package guide](../../../../tools/npm/README.md) to prepare the npm cache. Run the commands sequentially with fresh labels. The reference SDK must match its pinned SHA-512.

```sh
npm ci --ignore-scripts --include=dev --include=optional
npm run prime:npm
VESSEL_NPM_VERSION=0.2.0-alpha.19 npm run pack:npm -- --preview
npm pack vessel-react@0.2.0-alpha.18 --ignore-scripts --pack-destination .work
control=.work/vessel-react-0.2.0-alpha.18.tgz

for platform in mac linux
do
  if [ "$platform" = linux ]; then export VESSEL_BENCH_DOCKER=1; else unset VESSEL_BENCH_DOCKER; fi
  VESSEL_BENCH_STANDALONE=1 VESSEL_BENCH_SITE=1 npm run bench:delivery -- "$platform-site" 8 "$control"
  VESSEL_BENCH_ROUTING=1 npm run bench:delivery -- "$platform-routing" 6 "$control"
  VESSEL_BENCH_STANDALONE=1 npm run bench:delivery -- "$platform-main" 8 "$control"
  VESSEL_BENCH_STANDALONE=1 VESSEL_BENCH_COMPETITION=1 npm run bench:delivery -- "$platform-competition" 8 "$control"
done
unset VESSEL_BENCH_DOCKER
npm run soak:delivery -- mac-recovery 600
```

These commands write new results under `.work/delivery/`. The checked-in reports continue to describe the archived files.
