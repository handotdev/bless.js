# The first private read after public traffic

A cookie can send a visitor to live React on a URL that Blood just served from the build. The public requests have done no work in React. How long does that visitor wait?

The [five-server run](RESULTS.md) verified 5,529,600 timed responses. It also measured the very first private request separately, before any private warmup. On Linux ARM64 the default preview served public HTML in **0.285 ms** at the median, then took **7.989 ms** for that first live response. A later block on the same private page took **0.775 ms** at the median.

## Completion time in milliseconds

Each cell is the median of ten rounds on the same M4 Pro. Linux ran under Docker. The first private request uses a new loopback connection. The timed blocks use 32 keep-alive clients. The [full tables](RESULTS.md) include one client, time to first byte, p95, p99, throughput, CPU and memory.

| System and workload | alpha.18 | [Earlier preview](../ranges/README.md) | Updated preview | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mac, public HTML | 1.230 | 0.346 | 0.338 | 0.659 | 0.357 |
| Mac, first private request | 0.646 | 8.617 | 8.477 | 5.564 | 0.406 |
| Mac, first private block | 0.669 | 1.141 | 1.092 | 0.979 | 0.357 |
| Mac, repeat private block | 0.595 | 0.647 | 0.637 | 0.627 | 0.360 |
| Mac, private page with more headers | 0.716 | 0.643 | 0.581 | 0.710 | 0.346 |
| Mac, API with more headers | 0.824 | 0.767 | 0.698 | 0.830 | 0.332 |
| Linux, public HTML | 1.456 | 0.286 | 0.285 | 0.621 | 0.324 |
| Linux, first private request | 0.612 | 8.141 | 7.989 | 5.461 | 0.498 |
| Linux, first private block | 0.823 | 1.388 | 1.329 | 1.067 | 0.327 |
| Linux, repeat private block | 0.739 | 0.809 | 0.775 | 0.618 | 0.328 |
| Linux, private page with more headers | 0.899 | 0.817 | 0.727 | 0.713 | 0.339 |
| Linux, API with more headers | 1.031 | 0.962 | 0.866 | 0.855 | 0.330 |

## What changed

The renderer puts approved headers straight into the live Web Request on uncached GET and HEAD reads. Node exposes a list of the original header fields. Vessel scans those field names for a second Host and remembers the last valid authority string to avoid repeating its grammar check. Each request still gets a separate cancellation signal, credentials and headers. The [request tests](../../../../tests/prerender.mjs) check clones, proxy fields, configured origins, repeated credentials and duplicate hosts on the actual listeners.

The two preview packages contain identical Blood listeners. With the larger header set, median completion improved in all ten rounds for both the API and private HTML on both systems. Median gains ranged from 9% to 11%. The Mac API p95 fell from 1.526 to 1.405 ms. Linux fell from 1.897 to 1.718 ms. Direct Node, which shares the updated renderer, used less CPU. Standalone led on live latency in this small application.

The update helped less with a cookie alone. At one client on Linux the private median rose from 0.124 to 0.127 ms and p95 rose 7%. The first private block still trailed alpha.18 on both systems. On Mac its p95 rose from 2.358 ms on the earlier preview to 2.401 ms.

## Why order matters

Every server starts fresh. The first two blocks request public HTML and navigation JSON on the same URL. Alpha.18 and standalone render both live. Direct Node and both previews serve the same prebuilt output. Only the default previews skip the renderer entirely. The first private request includes any remaining work to load modules, initialize React or serve the first request in that process. It excludes process launch. The [earlier study](../candidate/README.md) also compares equal work in the renderer.

The next two blocks repeat that URL with a cookie, each with two checks, 512 warmups and 4,096 timed requests. The separate first request is the first check of the first private block. The later controls rotate through five positions. Two use the same cookie plus ten fields, including a user agent, origin, language and application metadata. The single-client page uses a cookie alone. The API echoes the cookie. Every API response carries a unique invocation number within its block.

Those later controls isolate the difference between the two packages under each workload. Comparing an early cookie-only block with a later block with more headers would mix the effect of headers with additional warmup. These local measurements exclude public networks, TLS and external databases.

## What the build costs

The [production build comparison](RESULTS.md#production-builds-on-macos-arm64) checked both packages on the original live catalog and the same catalog with 100 more API handlers. Of those extra handlers, 50 read a cookie and 50 ignore the request. The preview identified the latter 50 and the original catalog API as eligible to skip building a Web Request. The test started each app and verified all 7,248 responses, including every cookie value.

| App | alpha.18 clean | Preview clean | alpha.18 repeat | Preview repeat |
| --- | ---: | ---: | ---: | ---: |
| 101 routes | 546.3 | 553.9 | 443.3 | 442.6 |
| 201 routes | 574.0 | 577.5 | 477.7 | 472.8 |

Times are medians in milliseconds over 12 rounds on macOS ARM64. When comparing SDKs within each round, median elapsed time changed by less than 0.5% in either direction. Taking the median of the paired differences gives a different result from comparing the two column medians. Across all 96 builds the interactive homepage loaded the same 232,030 uncompressed script bytes.

Bundling the larger app took 180 ms versus 169.5 ms on a clean build and 187 ms versus 170 ms on a repeat build. Type checking ran in parallel and took longer than bundling on both packages. A project with a different balance of work may see a different effect.

## Failure and recovery

The [ten-minute check](RESULTS.md#sustained-recovery-test) ran separately from the timed comparisons. It verified 107,498 operations, including 58,420 private gzip reads, 11,685 partial file reads and 1,169 cancelled downloads. Across 60 samples the listener used 34.5 to 34.7 MiB of resident memory and held 24 to 26 file descriptors.

Halfway through, the test killed the renderer and verified four public reads before identifying the replacement process. The combined check took 200 ms, including those reads, detection and restart. Other local correctness tests ran during this check.

The [nginx integration test](../../../../tests/delivery-proxy.mjs) covers a different failure mode. It holds a single HTTP/2 connection open across worker replacement, verifies the private session still sees its saved row in SQLite and checks that another session sees an empty shelf. The proxy runs locally. Neither check measures a hosted deployment.

## Reproduction

Use `node native/experiments/phase1/report.mjs headers` and `node --test tests/delivery-report.test.mjs` to check the [macOS](macos.json.gz), [Linux](linux-arm64.json.gz) and [recovery](soak.json.gz) archives offline. Replay verifies the order, clock continuity, package digests, response bytes, handler counts and process counts.

For a new measurement, [pack](../../../../tools/npm/README.md) `0.2.0-alpha.19` at `5df3df1` and `8b44cb7` in separate checkouts. Put the earlier SDK at `.work/before-headers.tgz` and alpha.18 at `.work/alpha18.tgz` in the second checkout. Use the local pinned Docker image. Run each command separately, keeping the host awake. The recorded runs also wrote `node bench/peers/clock.mjs --stamp` immediately before and after each measurement.

```sh
export VESSEL_BENCH_HEADERS=1 VESSEL_BENCH_STANDALONE=1
export VESSEL_BENCH_ARCHIVE=.work/before-headers.tgz
node bench/delivery.mjs mac-live 10 .work/alpha18.tgz
VESSEL_BENCH_DOCKER=1 node bench/delivery.mjs linux-live 10 .work/alpha18.tgz
VESSEL_BENCH_RANGES=1 VESSEL_BENCH_COMPRESSION=1 node bench/delivery-soak.mjs recovery 600
```

### Repeat the build measurement

Start with the input directory created during [catalog staging](../peers/README.md#check-the-results), the same packaged SDK and the [build driver](../../../../bench/peers/build.mjs) from `6232cb3`. Set `CATALOG` to that input directory. The test needs a Mac with Apple silicon, Node 22.18.0 and the locked workspace dependencies to reproduce this setup. The [recorded builds](build.json.gz) are readable on any supported host.

```sh
CI=1 npm_config_offline=true node bench/peers/build.mjs "$CATALOG" .work/local-build.json 12
```

The driver copies the 108 original source files, public assets and TypeScript configuration into separate directories. It checks the source hashes and dependency versions. Installing packages, preparing source files and starting the servers are outside the measured build times. The operating system can reuse file cache across runs. Each SDK goes first equally often for each app size.
