# Bless benchmark · release-final

**checked** · 2026-12-23T09:21:07.074Z · 100 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Next 16.5.3 (bundled React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --samples=5000 --warmup=512`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

## Development

Milliseconds from process launch to a checked HTML response and to a working button on that same request. The edit column pools state-preserving saves through the next paint opportunity.

| Engine | Starts | HTML | Interactive | Edits | Edit ms |
| --- | --- | --- | --- | --- | --- |
| blood | 5 | 437.92 [270.12, 553.74] | 488.04 [319.73, 598.40] | 25 | 60.06 [42.20, 75.76] |
| next | 5 | 1331.84 [1283.31, 3321.39] | 1427.23 [1389.12, 3424.11] | 25 | 43.79 [25.68, 62.33] |
| node | 5 | 271.84 [263.05, 441.79] | 320.81 [307.89, 486.62] | 25 | 60.05 [44.51, 74.90] |

## Build

Wall-clock seconds including strict type checks. Both Bless engines use this same output.

| Framework | Build | Trials | Seconds |
| --- | --- | --- | --- |
| bless | warm | 5 | 1.018 [0.533, 1.090] |
| bless | clean | 5 | 1.123 [0.628, 1.254] |
| next | warm | 5 | 2.587 [2.437, 2.624] |
| next | clean | 5 | 3.567 [3.426, 3.618] |

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 5 | 73567 | 0 | 172 | 403 | 28.90 [25.90, 40.60] | 50.37 [43.94, 76.87] |
| next | blue-hour | 5 | 140865 | 1800 | 0 | 787 | 37.90 [34.90, 57.40] | 52.15 [47.54, 120.10] |
| node | blue-hour | 5 | 73567 | 0 | 172 | 403 | 32.00 [19.40, 36.60] | 53.37 [46.94, 65.36] |
| blood | index | 5 | 73564 | 0 | 175 | 421 | 36.90 [33.00, 41.30] | 61.37 [53.04, 71.07] |
| next | index | 5 | 140865 | 1707 | 0 | 966 | 36.00 [30.30, 45.90] | 103.87 [45.04, 124.92] |
| node | index | 5 | 73564 | 0 | 175 | 420 | 32.00 [29.20, 40.90] | 62.07 [48.60, 70.14] |

Initial external JavaScript requested only by that page, compared with the other direct load in the same production build. Shared scripts are excluded.

| Engine | Initial page | Page-specific gzip B |
| --- | --- | --- |
| blood | blue-hour | 175 |
| next | blue-hour | 0 |
| node | blue-hour | 175 |
| blood | index | 172 |
| next | index | 0 |
| node | index | 172 |

Captured browser resources in gzip bytes. Initial includes the document (with inline data), scripts, styles, and fetch/XHR responses. The route index is a subset. Navigation includes data and extra code. These are per-resource recompressions, excluding headers.

| Engine | Initial page | All initial gzip B | Route index B | All navigation gzip B |
| --- | --- | --- | --- | --- |
| blood | blue-hour | 75073 | 258 | 575 |
| next | blue-hour | 143500 | 0 | 787 |
| node | blue-hour | 75074 | 258 | 575 |
| blood | index | 75067 | 258 | 596 |
| next | index | 143419 | 0 | 966 |
| node | index | 75066 | 258 | 595 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 25000 | 0 | 0.093 | 0.234 [0.131, 0.358] | 0.467 | 0.105 | 0.251 | 0.493 | 7102 | 84.0 | 178.2 |
| hit | next | 25000 | 0 | 1.203 | 2.261 [1.808, 2.831] | 3.412 | 1.240 | 2.327 | 3.542 | 714 | 102.8 | 277.9 |
| hit | node | 25000 | 0 | 0.070 | 0.170 [0.090, 1.378] | 0.405 | 0.079 | 0.187 | 0.427 | 9078 | 81.4 | 122.0 |
| json | blood | 25000 | 0 | 0.068 | 0.133 [0.107, 0.278] | 0.367 | 0.077 | 0.146 | 0.416 | 10380 | 87.2 | 190.0 |
| json | next | 25000 | 0 | 0.250 | 0.677 [0.339, 0.731] | 1.266 | 0.274 | 0.724 | 1.319 | 2770 | 106.4 | 303.6 |
| json | node | 25000 | 0 | 0.049 | 0.088 [0.069, 0.284] | 0.161 | 0.057 | 0.098 | 0.172 | 14158 | 86.7 | 141.1 |
| miss | blood | 25000 | 0 | 0.088 | 0.212 [0.139, 0.601] | 0.498 | 0.098 | 0.230 | 0.512 | 7433 | 75.9 | 183.9 |
| miss | next | 25000 | 0 | 1.384 | 2.616 [2.001, 4.230] | 4.114 | 1.429 | 2.715 | 4.249 | 614 | 111.9 | 298.5 |
| miss | node | 25000 | 0 | 0.073 | 0.158 [0.098, 0.965] | 0.469 | 0.083 | 0.177 | 0.497 | 8542 | 62.4 | 128.6 |
| ssr | blood | 25000 | 0 | 0.105 | 0.208 [0.115, 0.528] | 0.536 | 0.119 | 0.225 | 0.554 | 6981 | 67.6 | 180.3 |
| ssr | next | 25000 | 0 | 1.330 | 2.737 [1.673, 3.965] | 4.480 | 1.380 | 2.820 | 4.630 | 620 | 93.3 | 293.2 |
| ssr | node | 25000 | 0 | 0.064 | 0.128 [0.075, 0.373] | 0.290 | 0.073 | 0.141 | 0.300 | 10106 | 63.6 | 131.8 |
| static | blood | 25000 | 0 | 0.024 | 0.047 [0.040, 0.076] | 0.080 | 0.031 | 0.057 | 0.104 | 24808 | 18.4 | 190.0 |
| static | next | 25000 | 0 | 0.126 | 0.263 [0.165, 0.548] | 0.624 | 0.138 | 0.284 | 0.681 | 5870 | 96.4 | 303.8 |
| static | node | 25000 | 0 | 0.035 | 0.052 [0.046, 0.094] | 0.076 | 0.043 | 0.062 | 0.092 | 19057 | 41.1 | 141.8 |
| wave | blood | 25000 | 0 | 0.029 | 0.054 [0.045, 0.091] | 0.100 | 0.037 | 0.064 | 0.114 | 19297 | 18.4 | 187.4 |
| wave | next | 25000 | 0 | 0.147 | 0.345 [0.154, 0.484] | 0.811 | 0.161 | 0.381 | 0.853 | 4835 | 83.1 | 306.5 |
| wave | node | 25000 | 0 | 0.041 | 0.062 [0.051, 0.176] | 0.084 | 0.049 | 0.073 | 0.097 | 16875 | 37.3 | 141.8 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 25000 | 0 | 0.993 | 2.866 [1.751, 7.142] | 3.724 | 1.001 | 2.876 | 3.732 | 26755 | 142.2 | 203.0 |
| hit | next | 25000 | 0 | 28.122 | 37.724 [27.645, 42.325] | 46.483 | 28.142 | 37.785 | 46.499 | 1089 | 123.3 | 335.5 |
| hit | node | 25000 | 0 | 1.103 | 2.961 [1.797, 6.816] | 3.223 | 1.111 | 2.974 | 3.232 | 25053 | 110.5 | 148.0 |
| json | blood | 25000 | 0 | 0.825 | 1.882 [1.406, 7.151] | 3.261 | 0.833 | 1.896 | 3.269 | 31839 | 138.5 | 202.4 |
| json | next | 25000 | 0 | 5.744 | 9.942 [7.561, 14.180] | 14.150 | 5.759 | 9.955 | 14.185 | 5185 | 130.0 | 465.0 |
| json | node | 25000 | 0 | 0.832 | 2.004 [1.676, 5.280] | 3.351 | 0.840 | 2.012 | 3.359 | 31433 | 130.5 | 173.2 |
| miss | blood | 25000 | 0 | 1.217 | 3.192 [2.515, 5.641] | 5.374 | 1.226 | 3.200 | 5.414 | 20843 | 156.7 | 222.7 |
| miss | next | 25000 | 0 | 28.624 | 37.322 [29.939, 48.497] | 43.041 | 28.651 | 37.345 | 43.057 | 1083 | 148.6 | 503.5 |
| miss | node | 25000 | 0 | 1.283 | 3.374 [2.147, 16.619] | 6.292 | 1.291 | 3.384 | 6.331 | 18338 | 118.5 | 165.8 |
| ssr | blood | 25000 | 0 | 1.065 | 3.103 [1.921, 4.915] | 6.353 | 1.073 | 3.110 | 6.361 | 20296 | 140.5 | 202.7 |
| ssr | next | 25000 | 0 | 24.667 | 29.418 [28.355, 50.061] | 39.048 | 24.695 | 29.490 | 39.066 | 1279 | 120.0 | 600.9 |
| ssr | node | 25000 | 0 | 1.157 | 2.891 [2.203, 7.105] | 3.449 | 1.167 | 2.899 | 3.462 | 22584 | 102.6 | 163.6 |
| static | blood | 25000 | 0 | 0.728 | 1.626 [1.149, 1.993] | 2.923 | 0.734 | 1.632 | 2.929 | 36977 | 31.4 | 196.5 |
| static | next | 25000 | 0 | 1.816 | 2.758 [2.572, 6.053] | 3.844 | 1.825 | 2.767 | 3.854 | 16614 | 209.4 | 353.6 |
| static | node | 25000 | 0 | 0.713 | 1.482 [1.303, 4.333] | 2.864 | 0.720 | 1.489 | 2.872 | 37390 | 65.9 | 146.3 |
| wave | blood | 25000 | 0 | 0.824 | 2.832 [1.224, 2.890] | 3.266 | 0.831 | 2.840 | 3.275 | 31627 | 30.0 | 191.5 |
| wave | next | 25000 | 0 | 1.736 | 2.973 [2.454, 3.460] | 3.599 | 1.745 | 2.982 | 3.638 | 17405 | 205.2 | 320.3 |
| wave | node | 25000 | 0 | 0.828 | 2.573 [1.434, 4.849] | 3.065 | 0.835 | 2.581 | 3.077 | 31624 | 62.5 | 141.6 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.012 | 0.007 | 0.007 | 0.012 | 0.029 |
| node | 1 | 0.001 | — | 0.005 | 0.006 | 0.010 | 0.023 |
| blood | 32 | 0.000 | 0.884 | 0.004 | 0.005 | 0.009 | 0.019 |
| node | 32 | 0.001 | — | 0.004 | 0.005 | 0.009 | 0.019 |
