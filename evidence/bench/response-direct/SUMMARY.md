# Bless benchmark · response-direct

**checked** · 2026-12-23T08:42:23.125Z · 100 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --only=http --engines=blood,node --trials=7 --workloads=json,ssr --samples=5000 --warmup=512`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

**Exploratory.** This run does not cover every full-comparison gate.

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 1 | 73558 | 0 | 172 | 404 | 31.70 [31.70, 31.70] | 50.37 [50.37, 50.37] |
| node | blue-hour | 1 | 73558 | 0 | 172 | 404 | 36.00 [36.00, 36.00] | 112.62 [112.62, 112.62] |
| blood | index | 1 | 73555 | 0 | 175 | 420 | 34.70 [34.70, 34.70] | 69.56 [69.56, 69.56] |
| node | index | 1 | 73555 | 0 | 175 | 420 | 41.60 [41.60, 41.60] | 55.10 [55.10, 55.10] |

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
| blood | blue-hour | 75065 | 258 | 576 |
| node | blue-hour | 75063 | 258 | 576 |
| blood | index | 75057 | 258 | 595 |
| node | index | 75059 | 258 | 595 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| json | blood | 35000 | 0 | 0.077 | 0.183 [0.117, 0.422] | 0.438 | 0.084 | 0.203 | 0.456 | 9161 | 71.3 | 186.7 |
| json | node | 35000 | 0 | 0.071 | 0.152 [0.089, 0.219] | 0.322 | 0.079 | 0.165 | 0.329 | 9688 | 62.9 | 127.6 |
| ssr | blood | 35000 | 0 | 0.099 | 0.169 [0.144, 0.367] | 0.392 | 0.107 | 0.183 | 0.402 | 7733 | 73.6 | 183.5 |
| ssr | node | 35000 | 0 | 0.082 | 0.142 [0.133, 0.223] | 0.374 | 0.089 | 0.155 | 0.382 | 8724 | 76.9 | 127.3 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| json | blood | 35000 | 0 | 0.860 | 2.032 [1.391, 2.961] | 2.885 | 0.867 | 2.047 | 2.891 | 31279 | 221.8 | 177.0 |
| json | node | 35000 | 0 | 1.019 | 2.159 [1.783, 2.898] | 3.529 | 1.026 | 2.168 | 3.535 | 26690 | 179.2 | 122.0 |
| ssr | blood | 35000 | 0 | 1.760 | 3.264 [1.985, 4.261] | 4.675 | 1.769 | 3.269 | 4.681 | 16581 | 173.2 | 165.7 |
| ssr | node | 35000 | 0 | 1.865 | 3.522 [2.149, 4.314] | 4.627 | 1.873 | 3.533 | 4.642 | 15374 | 145.4 | 110.6 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.011 | 0.006 | 0.006 | 0.013 | 0.028 |
| node | 1 | 0.002 | — | 0.005 | 0.006 | 0.012 | 0.027 |
| blood | 32 | 0.000 | 1.544 | 0.007 | 0.006 | 0.011 | 0.027 |
| node | 32 | 0.001 | — | 0.007 | 0.006 | 0.011 | 0.027 |
