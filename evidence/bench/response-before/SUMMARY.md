# Bless benchmark · response-before

**checked** · 2026-12-23T08:40:15.154Z · 100 page modules and one API route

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
| blood | blue-hour | 1 | 73558 | 0 | 172 | 403 | 30.20 [30.20, 30.20] | 48.63 [48.63, 48.63] |
| node | blue-hour | 1 | 73558 | 0 | 172 | 403 | 29.50 [29.50, 29.50] | 56.18 [56.18, 56.18] |
| blood | index | 1 | 73555 | 0 | 175 | 420 | 36.90 [36.90, 36.90] | 62.27 [62.27, 62.27] |
| node | index | 1 | 73555 | 0 | 175 | 419 | 38.10 [38.10, 38.10] | 69.47 [69.47, 69.47] |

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
| blood | blue-hour | 75064 | 258 | 575 |
| node | blue-hour | 75065 | 258 | 575 |
| blood | index | 75059 | 258 | 595 |
| node | index | 75059 | 258 | 594 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| json | blood | 35000 | 0 | 0.090 | 0.165 [0.113, 0.433] | 0.543 | 0.098 | 0.178 | 0.552 | 7722 | 107.0 | 226.5 |
| json | node | 35000 | 0 | 0.075 | 0.103 [0.097, 0.159] | 0.509 | 0.082 | 0.115 | 0.515 | 9913 | 106.6 | 176.0 |
| ssr | blood | 35000 | 0 | 0.077 | 0.125 [0.108, 0.205] | 0.340 | 0.083 | 0.135 | 0.345 | 9816 | 75.4 | 225.9 |
| ssr | node | 35000 | 0 | 0.065 | 0.097 [0.090, 0.110] | 0.222 | 0.072 | 0.107 | 0.246 | 11474 | 75.8 | 176.0 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| json | blood | 35000 | 0 | 1.719 | 4.002 [3.568, 4.573] | 5.731 | 1.726 | 4.009 | 5.737 | 14583 | 204.8 | 231.4 |
| json | node | 35000 | 0 | 1.933 | 4.145 [3.493, 4.588] | 6.013 | 1.944 | 4.156 | 6.019 | 13309 | 184.8 | 175.4 |
| ssr | blood | 35000 | 0 | 1.556 | 2.729 [1.901, 2.928] | 3.918 | 1.562 | 2.735 | 3.925 | 18426 | 186.8 | 165.4 |
| ssr | node | 35000 | 0 | 1.686 | 2.908 [1.971, 3.000] | 3.910 | 1.692 | 2.916 | 3.917 | 17362 | 156.8 | 112.4 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.009 | 0.005 | 0.005 | 0.010 | 0.023 |
| node | 1 | 0.002 | — | 0.005 | 0.005 | 0.010 | 0.023 |
| blood | 32 | 0.000 | 1.423 | 0.007 | 0.005 | 0.011 | 0.026 |
| node | 32 | 0.002 | — | 0.007 | 0.006 | 0.011 | 0.026 |
