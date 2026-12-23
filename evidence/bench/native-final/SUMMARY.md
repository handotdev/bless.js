# Bless benchmark · native-final

**checked** · 2026-12-23T09:19:16.598Z · 100 page modules and one API route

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
| blood | blue-hour | 1 | 73567 | 0 | 172 | 404 | 33.50 [33.50, 33.50] | 52.69 [52.69, 52.69] |
| node | blue-hour | 1 | 73567 | 0 | 172 | 403 | 32.40 [32.40, 32.40] | 54.39 [54.39, 54.39] |
| blood | index | 1 | 73564 | 0 | 175 | 421 | 38.20 [38.20, 38.20] | 73.83 [73.83, 73.83] |
| node | index | 1 | 73564 | 0 | 175 | 420 | 26.10 [26.10, 26.10] | 56.33 [56.33, 56.33] |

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
| blood | blue-hour | 75073 | 258 | 576 |
| node | blue-hour | 75072 | 258 | 575 |
| blood | index | 75066 | 258 | 596 |
| node | index | 75065 | 258 | 595 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ssr | blood | 160000 | 0 | 0.079 | 0.136 [0.107, 0.346] | 0.318 | 0.086 | 0.146 | 0.327 | 9214 | 76.2 | 176.1 |
| ssr | node | 160000 | 0 | 0.065 | 0.109 [0.077, 0.219] | 0.313 | 0.072 | 0.118 | 0.321 | 10885 | 72.9 | 120.8 |
| static | blood | 160000 | 0 | 0.026 | 0.042 [0.030, 0.074] | 0.060 | 0.030 | 0.048 | 0.069 | 26159 | 20.1 | 170.1 |
| static | node | 160000 | 0 | 0.039 | 0.056 [0.046, 0.123] | 0.075 | 0.045 | 0.063 | 0.084 | 19274 | 44.2 | 118.7 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ssr | blood | 160000 | 0 | 1.140 | 2.957 [2.036, 4.261] | 3.882 | 1.146 | 2.963 | 3.888 | 22228 | 159.6 | 180.3 |
| ssr | node | 160000 | 0 | 1.238 | 2.825 [2.161, 3.652] | 3.777 | 1.245 | 2.832 | 3.782 | 22447 | 124.7 | 124.1 |
| static | blood | 160000 | 0 | 0.590 | 1.189 [1.046, 1.822] | 2.076 | 0.593 | 1.193 | 2.081 | 47189 | 35.7 | 151.0 |
| static | node | 160000 | 0 | 0.605 | 1.247 [1.185, 3.330] | 2.305 | 0.609 | 1.251 | 2.310 | 45774 | 92.8 | 100.1 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.009 | 0.005 | 0.006 | 0.011 | 0.025 |
| node | 1 | 0.002 | — | 0.005 | 0.005 | 0.011 | 0.024 |
| blood | 32 | 0.000 | 1.023 | 0.004 | 0.005 | 0.009 | 0.021 |
| node | 32 | 0.001 | — | 0.004 | 0.005 | 0.009 | 0.020 |
