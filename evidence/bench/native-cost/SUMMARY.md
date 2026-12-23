# Bless benchmark · native-cost

**checked** · 2026-12-23T08:17:23.548Z · 100 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --only=http --engines=blood,node --trials=7 --workloads=ssr,static,json,wave --samples=5000 --warmup=512`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

**Exploratory.** This run does not cover every full-comparison gate.

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 1 | 73323 | 0 | 172 | 403 | 30.70 [30.70, 30.70] | 49.72 [49.72, 49.72] |
| node | blue-hour | 1 | 73323 | 0 | 172 | 404 | 38.90 [38.90, 38.90] | 54.71 [54.71, 54.71] |
| blood | index | 1 | 73320 | 0 | 175 | 419 | 29.70 [29.70, 29.70] | 64.13 [64.13, 64.13] |
| node | index | 1 | 73320 | 0 | 175 | 419 | 39.40 [39.40, 39.40] | 66.64 [66.64, 66.64] |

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
| blood | blue-hour | 76869 | 2297 | 575 |
| node | blue-hour | 76868 | 2297 | 576 |
| blood | index | 76861 | 2297 | 594 |
| node | index | 76861 | 2297 | 594 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| json | blood | 35000 | 0 | 0.097 | 0.193 [0.151, 0.294] | 0.567 | 0.105 | 0.209 | 0.578 | 7137 | 110.9 | 209.2 |
| json | node | 35000 | 0 | 0.084 | 0.156 [0.145, 0.286] | 0.604 | 0.094 | 0.175 | 0.614 | 8034 | 106.6 | 154.9 |
| ssr | blood | 35000 | 0 | 0.089 | 0.181 [0.135, 0.246] | 0.375 | 0.096 | 0.196 | 0.381 | 7850 | 71.2 | 209.0 |
| ssr | node | 35000 | 0 | 0.069 | 0.176 [0.134, 0.217] | 0.433 | 0.076 | 0.197 | 0.448 | 8390 | 62.0 | 154.6 |
| static | blood | 35000 | 0 | 0.028 | 0.055 [0.042, 0.063] | 0.091 | 0.033 | 0.062 | 0.104 | 23379 | 21.0 | 208.6 |
| static | node | 35000 | 0 | 0.042 | 0.072 [0.063, 0.128] | 0.097 | 0.049 | 0.082 | 0.112 | 17217 | 43.1 | 154.4 |
| wave | blood | 35000 | 0 | 0.033 | 0.063 [0.045, 0.097] | 0.116 | 0.039 | 0.073 | 0.134 | 19442 | 20.4 | 208.6 |
| wave | node | 35000 | 0 | 0.043 | 0.081 [0.071, 0.104] | 0.130 | 0.050 | 0.092 | 0.144 | 15440 | 44.1 | 154.2 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| json | blood | 35000 | 0 | 2.013 | 5.170 [3.614, 7.482] | 7.056 | 2.020 | 5.183 | 7.068 | 12571 | 181.3 | 224.1 |
| json | node | 35000 | 0 | 2.111 | 5.002 [3.599, 9.466] | 7.305 | 2.121 | 5.030 | 7.318 | 12282 | 152.8 | 172.8 |
| ssr | blood | 35000 | 0 | 1.173 | 2.636 [1.967, 4.340] | 3.616 | 1.179 | 2.643 | 3.621 | 22338 | 171.0 | 211.9 |
| ssr | node | 35000 | 0 | 1.315 | 2.481 [2.046, 2.837] | 3.253 | 1.322 | 2.489 | 3.258 | 20870 | 136.9 | 156.2 |
| static | blood | 35000 | 0 | 0.607 | 1.306 [0.947, 1.368] | 1.704 | 0.611 | 1.316 | 1.708 | 44623 | 40.2 | 212.0 |
| static | node | 35000 | 0 | 0.614 | 1.309 [1.059, 2.767] | 1.701 | 0.618 | 1.314 | 1.705 | 44929 | 86.7 | 156.2 |
| wave | blood | 35000 | 0 | 0.690 | 1.373 [1.080, 1.900] | 1.870 | 0.694 | 1.379 | 1.875 | 39482 | 36.4 | 204.1 |
| wave | node | 35000 | 0 | 0.704 | 1.563 [1.445, 2.350] | 1.794 | 0.709 | 1.579 | 1.802 | 38180 | 80.3 | 153.1 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.010 | 0.006 | 0.006 | 0.012 | 0.029 |
| node | 1 | 0.002 | — | 0.005 | 0.006 | 0.011 | 0.025 |
| blood | 32 | 0.000 | 1.070 | 0.004 | 0.005 | 0.011 | 0.022 |
| node | 32 | 0.001 | — | 0.004 | 0.005 | 0.011 | 0.022 |
