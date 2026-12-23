# Bless benchmark · alpha-1-r3

**checked** · 2026-12-23T19:25:07.695Z · 100 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · Battery Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Next 16.5.3 (bundled React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --samples=5000 --warmup=512`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

## Development

Milliseconds from process launch to a checked HTML response and to a working button on that same request. The edit column pools state-preserving saves through the next paint opportunity.

| Engine | Starts | HTML | Interactive | Edits | Edit ms |
| --- | --- | --- | --- | --- | --- |
| blood | 5 | 463.20 [285.05, 686.26] | 507.95 [327.48, 730.97] | 25 | 59.72 [44.02, 93.48] |
| next | 5 | 1352.74 [1284.26, 1758.81] | 1442.40 [1389.77, 1864.61] | 25 | 43.60 [35.97, 59.24] |
| node | 5 | 291.08 [282.95, 502.90] | 340.17 [318.81, 552.82] | 25 | 60.92 [57.46, 92.13] |

## Build

Wall-clock seconds including strict type checks. Both Bless engines use this same output.

| Framework | Build | Trials | Seconds |
| --- | --- | --- | --- |
| bless | warm | 5 | 0.551 [0.538, 2.539] |
| bless | clean | 5 | 0.648 [0.631, 1.178] |
| next | warm | 5 | 3.053 [2.441, 3.118] |
| next | clean | 5 | 3.616 [2.834, 5.130] |

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 5 | 73567 | 0 | 172 | 403 | 23.50 [20.60, 38.80] | 71.13 [59.54, 93.01] |
| next | blue-hour | 5 | 140865 | 1798 | 0 | 786 | 34.40 [30.40, 35.00] | 53.58 [46.54, 113.61] |
| node | blue-hour | 5 | 73567 | 0 | 172 | 403 | 28.40 [22.60, 37.10] | 67.36 [59.68, 70.39] |
| blood | index | 5 | 73564 | 0 | 175 | 420 | 29.00 [26.20, 42.90] | 67.25 [48.81, 114.77] |
| next | index | 5 | 140865 | 1705 | 0 | 966 | 39.10 [37.30, 43.40] | 95.88 [55.62, 106.32] |
| node | index | 5 | 73564 | 0 | 175 | 420 | 35.80 [25.20, 41.20] | 62.68 [59.28, 74.95] |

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
| blood | blue-hour | 75074 | 258 | 575 |
| next | blue-hour | 143498 | 0 | 786 |
| node | blue-hour | 75073 | 258 | 575 |
| blood | index | 75067 | 258 | 595 |
| next | index | 143417 | 0 | 966 |
| node | index | 75067 | 258 | 595 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 25000 | 0 | 0.090 | 0.158 [0.116, 0.232] | 0.384 | 0.101 | 0.175 | 0.400 | 7953 | 80.5 | 175.7 |
| hit | next | 25000 | 0 | 1.402 | 2.342 [1.733, 2.908] | 2.994 | 1.445 | 2.410 | 3.059 | 639 | 102.3 | 285.3 |
| hit | node | 25000 | 0 | 0.074 | 0.140 [0.125, 0.261] | 0.399 | 0.085 | 0.156 | 0.411 | 8777 | 80.9 | 122.5 |
| json | blood | 25000 | 0 | 0.073 | 0.136 [0.115, 0.159] | 0.317 | 0.084 | 0.152 | 0.354 | 9223 | 83.2 | 189.6 |
| json | next | 25000 | 0 | 0.221 | 0.403 [0.341, 0.684] | 1.093 | 0.238 | 0.435 | 1.123 | 3453 | 112.7 | 287.7 |
| json | node | 25000 | 0 | 0.063 | 0.120 [0.086, 0.141] | 0.190 | 0.073 | 0.135 | 0.209 | 10136 | 78.6 | 140.6 |
| miss | blood | 25000 | 0 | 0.095 | 0.162 [0.132, 0.213] | 0.496 | 0.106 | 0.176 | 0.510 | 7388 | 72.5 | 186.9 |
| miss | next | 25000 | 0 | 1.526 | 2.702 [2.601, 3.274] | 4.662 | 1.580 | 2.773 | 4.799 | 571 | 110.5 | 279.8 |
| miss | node | 25000 | 0 | 0.083 | 0.165 [0.113, 0.202] | 0.525 | 0.094 | 0.183 | 0.553 | 7647 | 72.5 | 129.7 |
| ssr | blood | 25000 | 0 | 0.087 | 0.145 [0.117, 0.267] | 0.441 | 0.098 | 0.162 | 0.463 | 8145 | 67.0 | 179.7 |
| ssr | next | 25000 | 0 | 1.051 | 2.034 [1.956, 2.400] | 2.733 | 1.084 | 2.095 | 2.813 | 808 | 99.5 | 274.4 |
| ssr | node | 25000 | 0 | 0.083 | 0.153 [0.129, 0.196] | 0.422 | 0.095 | 0.170 | 0.445 | 8078 | 62.0 | 131.3 |
| static | blood | 25000 | 0 | 0.029 | 0.053 [0.043, 0.060] | 0.070 | 0.038 | 0.065 | 0.088 | 20595 | 19.0 | 189.6 |
| static | next | 25000 | 0 | 0.131 | 0.204 [0.187, 0.272] | 0.366 | 0.142 | 0.221 | 0.384 | 6120 | 98.7 | 291.7 |
| static | node | 25000 | 0 | 0.045 | 0.078 [0.073, 0.086] | 0.124 | 0.055 | 0.091 | 0.140 | 15042 | 39.6 | 141.3 |
| wave | blood | 25000 | 0 | 0.032 | 0.055 [0.045, 0.113] | 0.088 | 0.041 | 0.067 | 0.106 | 19088 | 18.6 | 189.6 |
| wave | next | 25000 | 0 | 0.125 | 0.234 [0.199, 0.338] | 0.351 | 0.136 | 0.248 | 0.374 | 5578 | 85.4 | 294.4 |
| wave | node | 25000 | 0 | 0.044 | 0.074 [0.068, 0.084] | 0.117 | 0.053 | 0.088 | 0.134 | 14876 | 37.1 | 140.6 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 25000 | 0 | 1.020 | 2.771 [1.858, 3.293] | 3.886 | 1.029 | 2.789 | 3.894 | 25751 | 142.8 | 200.1 |
| hit | next | 25000 | 0 | 25.868 | 31.756 [27.883, 35.485] | 38.304 | 25.888 | 31.784 | 38.321 | 1194 | 123.6 | 324.4 |
| hit | node | 25000 | 0 | 1.033 | 2.941 [2.030, 3.254] | 3.752 | 1.041 | 2.948 | 3.761 | 24303 | 111.8 | 146.5 |
| json | blood | 25000 | 0 | 0.811 | 2.144 [1.661, 2.932] | 3.542 | 0.820 | 2.154 | 3.549 | 31950 | 150.8 | 200.1 |
| json | next | 25000 | 0 | 6.037 | 10.212 [7.530, 17.264] | 14.693 | 6.061 | 10.236 | 14.706 | 4942 | 128.6 | 440.6 |
| json | node | 25000 | 0 | 0.858 | 2.299 [1.575, 3.045] | 3.289 | 0.866 | 2.312 | 3.296 | 30168 | 110.0 | 149.2 |
| miss | blood | 25000 | 0 | 1.155 | 3.058 [2.417, 3.575] | 4.155 | 1.166 | 3.068 | 4.164 | 20872 | 142.1 | 223.5 |
| miss | next | 25000 | 0 | 28.615 | 35.968 [33.559, 43.687] | 45.948 | 28.647 | 36.003 | 45.964 | 1087 | 147.2 | 549.7 |
| miss | node | 25000 | 0 | 1.286 | 3.235 [2.551, 4.511] | 4.970 | 1.296 | 3.246 | 4.979 | 17940 | 125.6 | 169.9 |
| ssr | blood | 25000 | 0 | 1.070 | 2.611 [2.272, 3.885] | 3.566 | 1.079 | 2.621 | 3.575 | 24163 | 151.9 | 203.6 |
| ssr | next | 25000 | 0 | 24.992 | 29.941 [28.282, 31.062] | 36.194 | 25.013 | 29.973 | 36.211 | 1274 | 123.5 | 550.0 |
| ssr | node | 25000 | 0 | 1.139 | 3.027 [2.113, 4.729] | 3.685 | 1.148 | 3.042 | 3.695 | 23057 | 102.7 | 150.0 |
| static | blood | 25000 | 0 | 0.725 | 1.464 [1.372, 3.246] | 2.413 | 0.732 | 1.471 | 2.420 | 37553 | 31.7 | 196.4 |
| static | next | 25000 | 0 | 1.871 | 3.180 [2.564, 7.999] | 4.816 | 1.880 | 3.192 | 4.822 | 15375 | 202.6 | 331.9 |
| static | node | 25000 | 0 | 0.736 | 1.674 [1.457, 1.843] | 2.576 | 0.743 | 1.683 | 2.584 | 35444 | 70.1 | 138.4 |
| wave | blood | 25000 | 0 | 0.813 | 2.029 [1.310, 3.017] | 2.917 | 0.819 | 2.039 | 2.925 | 31807 | 29.1 | 189.2 |
| wave | next | 25000 | 0 | 1.888 | 3.215 [2.555, 5.191] | 3.701 | 1.899 | 3.226 | 3.712 | 15328 | 189.6 | 288.4 |
| wave | node | 25000 | 0 | 0.843 | 2.110 [1.656, 2.644] | 2.895 | 0.851 | 2.117 | 2.912 | 31632 | 62.5 | 138.5 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.010 | 0.006 | 0.006 | 0.010 | 0.025 |
| node | 1 | 0.002 | — | 0.006 | 0.007 | 0.011 | 0.028 |
| blood | 32 | 0.000 | 0.856 | 0.004 | 0.005 | 0.009 | 0.019 |
| node | 32 | 0.001 | — | 0.004 | 0.005 | 0.008 | 0.019 |
