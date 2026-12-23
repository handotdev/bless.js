# Bless benchmark · alpha-1-r2

**checked** · 2026-12-23T10:42:48.030Z · 100 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Next 16.5.3 (bundled React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --samples=5000 --warmup=512`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

## Development

Milliseconds from process launch to a checked HTML response and to a working button on that same request. The edit column pools state-preserving saves through the next paint opportunity.

| Engine | Starts | HTML | Interactive | Edits | Edit ms |
| --- | --- | --- | --- | --- | --- |
| blood | 5 | 422.59 [245.51, 659.89] | 467.28 [297.76, 711.83] | 25 | 72.88 [57.46, 78.82] |
| next | 5 | 1220.73 [1137.90, 3053.39] | 1312.53 [1231.32, 3148.78] | 25 | 43.29 [38.62, 61.55] |
| node | 5 | 246.11 [237.28, 404.09] | 297.83 [284.24, 460.48] | 25 | 60.57 [56.12, 77.30] |

## Build

Wall-clock seconds including strict type checks. Both Bless engines use this same output.

| Framework | Build | Trials | Seconds |
| --- | --- | --- | --- |
| bless | warm | 5 | 0.514 [0.487, 0.984] |
| bless | clean | 5 | 1.075 [0.575, 1.092] |
| next | warm | 5 | 2.613 [2.514, 2.867] |
| next | clean | 5 | 3.283 [2.802, 3.423] |

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 5 | 73567 | 0 | 172 | 403 | 35.60 [23.10, 42.70] | 54.34 [51.31, 68.15] |
| next | blue-hour | 5 | 140865 | 1800 | 0 | 789 | 38.20 [35.40, 41.70] | 50.32 [46.61, 118.63] |
| node | blue-hour | 5 | 73567 | 0 | 172 | 403 | 37.30 [31.00, 37.50] | 55.14 [48.04, 64.57] |
| blood | index | 5 | 73564 | 0 | 175 | 421 | 38.20 [34.10, 43.90] | 54.73 [52.51, 61.89] |
| next | index | 5 | 140865 | 1705 | 0 | 968 | 41.70 [29.00, 53.00] | 110.54 [43.97, 119.21] |
| node | index | 5 | 73564 | 0 | 175 | 421 | 37.70 [32.30, 38.90] | 58.66 [51.41, 69.01] |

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
| next | blue-hour | 143500 | 0 | 789 |
| node | blue-hour | 75073 | 258 | 575 |
| blood | index | 75066 | 258 | 596 |
| next | index | 143418 | 0 | 968 |
| node | index | 75066 | 258 | 596 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 25000 | 0 | 0.077 | 0.102 [0.088, 0.124] | 0.246 | 0.087 | 0.113 | 0.259 | 9930 | 83.2 | 178.4 |
| hit | next | 25000 | 0 | 0.678 | 1.127 [1.084, 1.342] | 1.415 | 0.690 | 1.144 | 1.435 | 1308 | 106.1 | 284.0 |
| hit | node | 25000 | 0 | 0.060 | 0.077 [0.067, 0.107] | 0.209 | 0.069 | 0.087 | 0.220 | 12148 | 80.5 | 122.2 |
| json | blood | 25000 | 0 | 0.062 | 0.082 [0.069, 0.092] | 0.155 | 0.072 | 0.092 | 0.166 | 12514 | 84.7 | 189.9 |
| json | next | 25000 | 0 | 0.185 | 0.293 [0.196, 0.328] | 0.610 | 0.200 | 0.312 | 0.635 | 4342 | 118.4 | 309.5 |
| json | node | 25000 | 0 | 0.055 | 0.073 [0.057, 0.081] | 0.119 | 0.063 | 0.084 | 0.131 | 14237 | 83.7 | 139.7 |
| miss | blood | 25000 | 0 | 0.077 | 0.101 [0.095, 0.112] | 0.331 | 0.087 | 0.112 | 0.341 | 9375 | 71.8 | 186.5 |
| miss | next | 25000 | 0 | 0.756 | 1.331 [1.317, 1.436] | 1.845 | 0.769 | 1.353 | 1.875 | 1104 | 119.2 | 299.4 |
| miss | node | 25000 | 0 | 0.066 | 0.081 [0.079, 0.093] | 0.310 | 0.075 | 0.091 | 0.320 | 11004 | 69.4 | 124.4 |
| ssr | blood | 25000 | 0 | 0.074 | 0.093 [0.091, 0.169] | 0.272 | 0.083 | 0.103 | 0.291 | 10176 | 66.0 | 180.0 |
| ssr | next | 25000 | 0 | 0.642 | 1.107 [1.086, 1.285] | 1.480 | 0.655 | 1.126 | 1.499 | 1355 | 101.1 | 296.3 |
| ssr | node | 25000 | 0 | 0.059 | 0.073 [0.071, 0.119] | 0.212 | 0.068 | 0.083 | 0.221 | 11584 | 63.6 | 129.8 |
| static | blood | 25000 | 0 | 0.026 | 0.034 [0.031, 0.037] | 0.038 | 0.034 | 0.042 | 0.048 | 25199 | 17.9 | 189.9 |
| static | next | 25000 | 0 | 0.107 | 0.133 [0.115, 0.143] | 0.225 | 0.117 | 0.144 | 0.247 | 7777 | 98.4 | 309.6 |
| static | node | 25000 | 0 | 0.041 | 0.044 [0.044, 0.047] | 0.049 | 0.050 | 0.053 | 0.058 | 17705 | 37.9 | 140.6 |
| wave | blood | 25000 | 0 | 0.027 | 0.037 [0.035, 0.039] | 0.040 | 0.035 | 0.045 | 0.049 | 22216 | 17.3 | 187.1 |
| wave | next | 25000 | 0 | 0.105 | 0.119 [0.114, 0.146] | 0.164 | 0.115 | 0.129 | 0.176 | 7853 | 85.7 | 302.1 |
| wave | node | 25000 | 0 | 0.043 | 0.046 [0.045, 0.056] | 0.053 | 0.051 | 0.055 | 0.064 | 16944 | 35.5 | 140.6 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 25000 | 0 | 0.950 | 2.542 [1.705, 2.823] | 2.922 | 0.958 | 2.549 | 2.931 | 28342 | 142.1 | 202.8 |
| hit | next | 25000 | 0 | 18.909 | 21.806 [20.296, 25.806] | 28.659 | 18.924 | 21.817 | 28.683 | 1664 | 126.2 | 347.5 |
| hit | node | 25000 | 0 | 0.955 | 2.427 [1.752, 2.608] | 3.079 | 0.962 | 2.434 | 3.086 | 28282 | 113.1 | 153.2 |
| json | blood | 25000 | 0 | 0.778 | 1.815 [1.278, 2.175] | 2.820 | 0.786 | 1.822 | 2.829 | 33754 | 151.1 | 200.2 |
| json | next | 25000 | 0 | 4.488 | 6.443 [5.479, 9.878] | 9.313 | 4.500 | 6.463 | 9.324 | 6828 | 130.7 | 519.8 |
| json | node | 25000 | 0 | 0.710 | 1.418 [1.254, 2.242] | 2.492 | 0.717 | 1.425 | 2.499 | 39566 | 108.7 | 173.6 |
| miss | blood | 25000 | 0 | 1.161 | 2.764 [2.230, 2.796] | 3.402 | 1.169 | 2.773 | 3.412 | 23402 | 134.8 | 226.8 |
| miss | next | 25000 | 0 | 21.916 | 25.353 [24.174, 25.761] | 31.485 | 21.932 | 25.369 | 31.503 | 1435 | 151.3 | 521.2 |
| miss | node | 25000 | 0 | 1.194 | 2.736 [2.192, 3.347] | 4.615 | 1.203 | 2.745 | 4.626 | 21709 | 126.0 | 170.5 |
| ssr | blood | 25000 | 0 | 1.033 | 2.357 [1.922, 2.823] | 2.914 | 1.042 | 2.364 | 2.922 | 26375 | 147.2 | 200.7 |
| ssr | next | 25000 | 0 | 19.220 | 21.838 [19.532, 23.016] | 27.294 | 19.239 | 21.860 | 27.303 | 1662 | 119.0 | 541.0 |
| ssr | node | 25000 | 0 | 1.063 | 2.449 [1.717, 2.673] | 2.760 | 1.071 | 2.457 | 2.767 | 26314 | 106.9 | 164.3 |
| static | blood | 25000 | 0 | 0.673 | 1.319 [0.925, 1.410] | 1.995 | 0.680 | 1.329 | 2.002 | 42664 | 30.3 | 195.0 |
| static | next | 25000 | 0 | 1.495 | 2.343 [1.967, 2.757] | 3.361 | 1.503 | 2.353 | 3.369 | 19587 | 203.6 | 338.3 |
| static | node | 25000 | 0 | 0.668 | 1.330 [1.214, 1.361] | 1.768 | 0.675 | 1.336 | 1.775 | 43115 | 68.8 | 144.1 |
| wave | blood | 25000 | 0 | 0.789 | 1.665 [1.056, 2.473] | 2.069 | 0.797 | 1.671 | 2.077 | 37248 | 27.7 | 191.4 |
| wave | next | 25000 | 0 | 1.514 | 2.238 [1.928, 3.268] | 2.649 | 1.522 | 2.247 | 2.658 | 20160 | 191.5 | 309.7 |
| wave | node | 25000 | 0 | 0.735 | 1.622 [1.064, 1.938] | 2.082 | 0.742 | 1.629 | 2.090 | 37608 | 64.2 | 140.4 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.008 | 0.005 | 0.005 | 0.009 | 0.021 |
| node | 1 | 0.002 | — | 0.005 | 0.005 | 0.009 | 0.021 |
| blood | 32 | 0.000 | 0.953 | 0.004 | 0.005 | 0.009 | 0.021 |
| node | 32 | 0.001 | — | 0.004 | 0.005 | 0.009 | 0.020 |
