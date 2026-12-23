# Bless benchmark · native-r3

**checked** · 2026-12-23T19:31:58.426Z · 100 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · Battery Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --only=http --engines=blood,node --workloads=ssr,static --trials=16 --samples=10000 --warmup=1024`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

**Exploratory.** This run does not cover every full-comparison gate.

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 1 | 73567 | 0 | 172 | 403 | 33.40 [33.40, 33.40] | 61.42 [61.42, 61.42] |
| node | blue-hour | 1 | 73567 | 0 | 172 | 403 | 34.80 [34.80, 34.80] | 70.51 [70.51, 70.51] |
| blood | index | 1 | 73564 | 0 | 175 | 418 | 32.60 [32.60, 32.60] | 85.61 [85.61, 85.61] |
| node | index | 1 | 73564 | 0 | 175 | 420 | 27.30 [27.30, 27.30] | 63.89 [63.89, 63.89] |

Initial external JavaScript requested only by that page, compared with the other direct load in the same production build. Shared scripts are excluded.

| Engine | Initial page | Page-specific gzip B |
| --- | --- | --- |
| blood | blue-hour | 175 |
| node | blue-hour | 175 |
| blood | index | 172 |
| node | index | 172 |

Captured browser resources in gzip bytes. Initial includes the document (with inline data), scripts, styles, and fetch/XHR responses. The route index is a subset. Navigation includes data and extra code. These are per-resource recompressions, excluding headers.

| Engine | Initial page | All initial gzip B | Route index B | All navigation gzip B |
| --- | --- | --- | --- | --- |
| blood | blue-hour | 75072 | 258 | 575 |
| node | blue-hour | 75069 | 258 | 575 |
| blood | index | 75067 | 258 | 593 |
| node | index | 75067 | 258 | 595 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ssr | blood | 160000 | 0 | 0.089 | 0.164 [0.125, 0.208] | 0.380 | 0.096 | 0.177 | 0.390 | 8085 | 76.5 | 175.8 |
| ssr | node | 160000 | 0 | 0.075 | 0.130 [0.100, 0.182] | 0.369 | 0.082 | 0.141 | 0.382 | 9593 | 73.5 | 121.3 |
| static | blood | 160000 | 0 | 0.029 | 0.051 [0.044, 0.054] | 0.070 | 0.034 | 0.059 | 0.081 | 23387 | 20.4 | 169.9 |
| static | node | 160000 | 0 | 0.041 | 0.064 [0.055, 0.072] | 0.091 | 0.048 | 0.072 | 0.103 | 18138 | 45.1 | 118.7 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ssr | blood | 160000 | 0 | 1.182 | 3.163 [2.234, 4.222] | 4.321 | 1.189 | 3.171 | 4.329 | 20749 | 161.0 | 179.9 |
| ssr | node | 160000 | 0 | 1.254 | 2.989 [2.156, 4.204] | 4.064 | 1.260 | 2.996 | 4.072 | 20784 | 125.8 | 124.9 |
| static | blood | 160000 | 0 | 0.606 | 1.248 [1.162, 1.593] | 2.603 | 0.610 | 1.253 | 2.607 | 43540 | 37.2 | 150.5 |
| static | node | 160000 | 0 | 0.622 | 1.305 [1.206, 1.913] | 2.487 | 0.626 | 1.310 | 2.492 | 43663 | 93.3 | 100.9 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.010 | 0.006 | 0.006 | 0.011 | 0.026 |
| node | 1 | 0.002 | — | 0.005 | 0.006 | 0.011 | 0.026 |
| blood | 32 | 0.000 | 1.060 | 0.004 | 0.005 | 0.010 | 0.021 |
| node | 32 | 0.001 | — | 0.004 | 0.005 | 0.009 | 0.021 |
