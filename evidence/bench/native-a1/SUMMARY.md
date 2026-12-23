# Bless benchmark · native-a1

**checked** · 2026-12-23T09:57:07.315Z · 100 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --only=http --engines=blood,node --workloads=ssr,static --trials=16 --samples=10000 --warmup=1024`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

**Exploratory.** This run does not cover every full-comparison gate.

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 1 | 73567 | 0 | 172 | 404 | 22.70 [22.70, 22.70] | 48.87 [48.87, 48.87] |
| node | blue-hour | 1 | 73567 | 0 | 172 | 402 | 24.70 [24.70, 24.70] | 57.75 [57.75, 57.75] |
| blood | index | 1 | 73564 | 0 | 175 | 421 | 35.10 [35.10, 35.10] | 88.74 [88.74, 88.74] |
| node | index | 1 | 73564 | 0 | 175 | 422 | 38.30 [38.30, 38.30] | 68.19 [68.19, 68.19] |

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
| blood | blue-hour | 75074 | 258 | 576 |
| node | blue-hour | 75070 | 258 | 574 |
| blood | index | 75066 | 258 | 596 |
| node | index | 75067 | 258 | 597 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ssr | blood | 160000 | 0 | 0.077 | 0.119 [0.092, 0.379] | 0.318 | 0.086 | 0.130 | 0.331 | 9333 | 66.3 | 176.6 |
| ssr | node | 160000 | 0 | 0.066 | 0.115 [0.072, 0.339] | 0.334 | 0.074 | 0.128 | 0.346 | 10207 | 70.3 | 121.2 |
| static | blood | 160000 | 0 | 0.027 | 0.041 [0.030, 0.096] | 0.055 | 0.035 | 0.050 | 0.066 | 24003 | 18.4 | 170.6 |
| static | node | 160000 | 0 | 0.038 | 0.053 [0.044, 0.139] | 0.081 | 0.046 | 0.063 | 0.094 | 18422 | 41.9 | 119.3 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ssr | blood | 160000 | 0 | 1.203 | 2.957 [2.219, 3.507] | 4.044 | 1.212 | 2.966 | 4.052 | 21601 | 166.2 | 180.3 |
| ssr | node | 160000 | 0 | 1.184 | 2.894 [2.111, 3.342] | 3.936 | 1.192 | 2.903 | 3.944 | 22639 | 125.2 | 122.7 |
| static | blood | 160000 | 0 | 0.689 | 1.366 [1.184, 1.749] | 1.857 | 0.695 | 1.373 | 1.864 | 41880 | 32.3 | 150.7 |
| static | node | 160000 | 0 | 0.706 | 1.427 [1.249, 1.847] | 2.226 | 0.712 | 1.434 | 2.233 | 40115 | 85.9 | 99.0 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.009 | 0.005 | 0.005 | 0.010 | 0.023 |
| node | 1 | 0.002 | — | 0.005 | 0.005 | 0.011 | 0.024 |
| blood | 32 | 0.000 | 0.962 | 0.004 | 0.005 | 0.009 | 0.021 |
| node | 32 | 0.001 | — | 0.004 | 0.005 | 0.009 | 0.020 |
