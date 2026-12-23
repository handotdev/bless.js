# Bless benchmark · native-r2

**checked** · 2026-12-23T10:47:53.389Z · 100 page modules and one API route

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
| blood | blue-hour | 1 | 73567 | 0 | 172 | 403 | 21.20 [21.20, 21.20] | 54.91 [54.91, 54.91] |
| node | blue-hour | 1 | 73567 | 0 | 172 | 402 | 25.30 [25.30, 25.30] | 42.71 [42.71, 42.71] |
| blood | index | 1 | 73564 | 0 | 175 | 420 | 34.50 [34.50, 34.50] | 67.08 [67.08, 67.08] |
| node | index | 1 | 73564 | 0 | 175 | 420 | 32.80 [32.80, 32.80] | 59.85 [59.85, 59.85] |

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
| blood | blue-hour | 75074 | 258 | 575 |
| node | blue-hour | 75073 | 258 | 574 |
| blood | index | 75067 | 258 | 595 |
| node | index | 75066 | 258 | 595 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ssr | blood | 160000 | 0 | 0.074 | 0.100 [0.081, 0.137] | 0.242 | 0.081 | 0.108 | 0.249 | 10305 | 76.2 | 175.8 |
| ssr | node | 160000 | 0 | 0.064 | 0.093 [0.071, 0.104] | 0.233 | 0.071 | 0.101 | 0.241 | 11384 | 74.3 | 119.5 |
| static | blood | 160000 | 0 | 0.026 | 0.033 [0.031, 0.043] | 0.039 | 0.031 | 0.038 | 0.046 | 27501 | 19.5 | 169.7 |
| static | node | 160000 | 0 | 0.041 | 0.045 [0.043, 0.053] | 0.057 | 0.047 | 0.051 | 0.063 | 19097 | 43.7 | 117.2 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ssr | blood | 160000 | 0 | 1.166 | 2.531 [2.052, 3.538] | 3.437 | 1.172 | 2.537 | 3.444 | 23157 | 160.8 | 179.3 |
| ssr | node | 160000 | 0 | 1.201 | 2.373 [1.987, 3.257] | 3.078 | 1.207 | 2.378 | 3.084 | 23831 | 125.2 | 121.7 |
| static | blood | 160000 | 0 | 0.569 | 1.144 [0.810, 1.196] | 1.604 | 0.573 | 1.149 | 1.610 | 51082 | 36.1 | 149.7 |
| static | node | 160000 | 0 | 0.571 | 1.171 [0.835, 1.238] | 1.584 | 0.576 | 1.176 | 1.589 | 49917 | 96.0 | 98.2 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.009 | 0.005 | 0.005 | 0.009 | 0.021 |
| node | 1 | 0.002 | — | 0.005 | 0.006 | 0.010 | 0.024 |
| blood | 32 | 0.000 | 1.069 | 0.004 | 0.006 | 0.011 | 0.023 |
| node | 32 | 0.001 | — | 0.004 | 0.005 | 0.010 | 0.022 |
