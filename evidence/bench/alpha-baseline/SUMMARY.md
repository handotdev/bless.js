# Bless benchmark · alpha-baseline

**checked** · 2026-12-23T07:33:26.002Z · 100 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Next 16.5.3 (bundled React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

## Development

Milliseconds from process launch to a checked HTML response and to a working button on that same request. The edit column pools state-preserving saves through the next paint opportunity.

| Engine | Starts | HTML | Interactive | Edits | Edit ms |
| --- | --- | --- | --- | --- | --- |
| blood | 5 | 532.10 [440.48, 755.11] | 586.40 [512.80, 802.88] | 25 | 134.77 [110.45, 227.39] |
| next | 5 | 2425.10 [1850.73, 4496.60] | 2560.02 [1979.37, 4604.09] | 25 | 43.95 [26.59, 59.66] |
| node | 5 | 741.03 [420.02, 885.19] | 807.95 [481.31, 950.60] | 25 | 143.40 [118.32, 179.65] |

## Build

Wall-clock seconds including strict type checks. Both Bless engines use this same output.

| Framework | Build | Trials | Seconds |
| --- | --- | --- | --- |
| bless | warm | 5 | 1.090 [0.647, 1.220] |
| bless | clean | 5 | 1.314 [1.280, 1.798] |
| next | warm | 5 | 3.420 [2.698, 4.102] |
| next | clean | 5 | 5.393 [3.648, 5.718] |

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 5 | 73280 | 0 | 172 | 404 | 33.20 [22.10, 37.30] | 67.18 [56.10, 124.51] |
| next | blue-hour | 5 | 140865 | 1799 | 0 | 788 | 33.30 [33.10, 42.60] | 59.84 [53.00, 112.91] |
| node | blue-hour | 5 | 73280 | 0 | 172 | 405 | 36.10 [27.90, 37.10] | 72.96 [51.60, 273.83] |
| blood | index | 5 | 73277 | 0 | 175 | 420 | 32.00 [23.20, 35.00] | 64.48 [50.92, 77.49] |
| next | index | 5 | 140865 | 1708 | 0 | 966 | 35.70 [33.90, 77.10] | 95.26 [53.51, 345.12] |
| node | index | 5 | 73277 | 0 | 175 | 420 | 34.10 [25.60, 36.60] | 70.72 [51.37, 131.27] |

Initial external JavaScript requested only by that page, compared with the other direct load in the same production build. Shared scripts are excluded.

| Engine | Initial page | Page-specific gzip B |
| --- | --- | --- |
| blood | blue-hour | 175 |
| next | blue-hour | 0 |
| node | blue-hour | 175 |
| blood | index | 172 |
| next | index | 0 |
| node | index | 172 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 5000 | 0 | 0.100 | 0.274 [0.152, 0.532] | 0.492 | 0.110 | 0.293 | 0.512 | 5340 | 101.8 | 174.5 |
| hit | next | 5000 | 0 | 1.548 | 2.498 [2.160, 2.740] | 3.288 | 1.596 | 2.544 | 3.356 | 586 | 118.4 | 260.6 |
| hit | node | 5000 | 0 | 0.079 | 0.151 [0.127, 0.241] | 0.295 | 0.090 | 0.167 | 0.307 | 8669 | 95.2 | 123.3 |
| json | blood | 5000 | 0 | 0.118 | 0.228 [0.142, 0.561] | 1.054 | 0.131 | 0.253 | 1.074 | 5917 | 126.9 | 177.9 |
| json | next | 5000 | 0 | 0.288 | 0.506 [0.436, 0.558] | 1.045 | 0.308 | 0.525 | 1.066 | 2806 | 128.6 | 276.7 |
| json | node | 5000 | 0 | 0.122 | 0.260 [0.164, 0.313] | 0.771 | 0.141 | 0.291 | 0.842 | 5270 | 156.9 | 123.4 |
| miss | blood | 5000 | 0 | 0.103 | 0.190 [0.145, 0.249] | 0.485 | 0.113 | 0.202 | 0.498 | 6960 | 111.9 | 176.4 |
| miss | next | 5000 | 0 | 1.690 | 2.673 [2.536, 2.962] | 3.780 | 1.740 | 2.724 | 3.870 | 531 | 118.5 | 277.2 |
| miss | node | 5000 | 0 | 0.084 | 0.202 [0.138, 0.267] | 0.457 | 0.094 | 0.215 | 0.468 | 7467 | 106.8 | 126.1 |
| ssr | blood | 5000 | 0 | 0.091 | 0.162 [0.133, 0.435] | 0.372 | 0.100 | 0.176 | 0.387 | 8158 | 86.2 | 154.6 |
| ssr | next | 5000 | 0 | 1.253 | 2.103 [1.977, 2.613] | 2.644 | 1.289 | 2.159 | 2.713 | 710 | 114.1 | 275.4 |
| ssr | node | 5000 | 0 | 0.083 | 0.147 [0.110, 0.223] | 0.340 | 0.094 | 0.160 | 0.359 | 8349 | 89.5 | 102.7 |
| static | blood | 5000 | 0 | 0.025 | 0.048 [0.037, 0.057] | 0.060 | 0.032 | 0.058 | 0.073 | 24950 | 20.6 | 177.9 |
| static | next | 5000 | 0 | 0.126 | 0.207 [0.176, 0.319] | 0.271 | 0.138 | 0.223 | 0.283 | 6314 | 121.0 | 276.9 |
| static | node | 5000 | 0 | 0.035 | 0.070 [0.067, 0.076] | 0.095 | 0.043 | 0.082 | 0.109 | 17780 | 69.4 | 123.4 |
| wave | blood | 5000 | 0 | 0.030 | 0.070 [0.043, 0.085] | 0.134 | 0.038 | 0.086 | 0.160 | 17594 | 17.9 | 178.0 |
| wave | next | 5000 | 0 | 0.137 | 0.235 [0.212, 0.265] | 0.442 | 0.149 | 0.254 | 0.456 | 5745 | 113.9 | 271.7 |
| wave | node | 5000 | 0 | 0.045 | 0.073 [0.067, 0.097] | 0.116 | 0.056 | 0.086 | 0.126 | 14960 | 50.5 | 123.3 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 5000 | 0 | 1.142 | 2.427 [1.965, 4.113] | 3.258 | 1.151 | 2.436 | 3.265 | 22631 | 230.6 | 185.6 |
| hit | next | 5000 | 0 | 29.246 | 35.947 [29.629, 46.258] | 36.887 | 29.269 | 35.971 | 36.905 | 982 | 152.5 | 285.1 |
| hit | node | 5000 | 0 | 1.512 | 2.750 [2.203, 3.584] | 3.437 | 1.521 | 2.757 | 3.451 | 20036 | 189.5 | 128.0 |
| json | blood | 5000 | 0 | 2.134 | 5.859 [4.887, 7.862] | 7.148 | 2.141 | 5.874 | 7.156 | 11559 | 198.6 | 198.3 |
| json | next | 5000 | 0 | 8.505 | 11.030 [8.847, 15.820] | 18.220 | 8.521 | 11.046 | 18.270 | 3505 | 129.8 | 348.7 |
| json | node | 5000 | 0 | 2.279 | 6.338 [5.173, 7.494] | 8.105 | 2.294 | 6.351 | 8.114 | 10997 | 175.8 | 145.2 |
| miss | blood | 5000 | 0 | 1.301 | 3.311 [2.413, 3.390] | 4.152 | 1.309 | 3.321 | 4.161 | 18940 | 182.3 | 186.4 |
| miss | next | 5000 | 0 | 32.839 | 38.484 [36.413, 103.644] | 49.747 | 32.864 | 38.495 | 49.764 | 961 | 155.3 | 315.4 |
| miss | node | 5000 | 0 | 1.472 | 3.522 [2.576, 4.027] | 4.550 | 1.483 | 3.530 | 4.558 | 18043 | 150.8 | 129.4 |
| ssr | blood | 5000 | 0 | 1.248 | 2.390 [2.136, 2.682] | 3.228 | 1.258 | 2.400 | 3.236 | 21617 | 187.0 | 185.7 |
| ssr | next | 5000 | 0 | 27.209 | 31.637 [29.213, 54.181] | 42.415 | 27.241 | 31.649 | 42.431 | 1141 | 132.2 | 338.6 |
| ssr | node | 5000 | 0 | 1.334 | 2.650 [2.180, 3.194] | 3.367 | 1.342 | 2.659 | 3.382 | 20074 | 165.3 | 131.1 |
| static | blood | 5000 | 0 | 0.732 | 1.359 [1.239, 1.485] | 1.626 | 0.738 | 1.368 | 1.633 | 39032 | 32.6 | 198.4 |
| static | next | 5000 | 0 | 2.113 | 3.325 [2.534, 3.922] | 4.095 | 2.121 | 3.333 | 4.102 | 14422 | 220.8 | 299.0 |
| static | node | 5000 | 0 | 0.742 | 1.648 [1.461, 1.699] | 1.758 | 0.749 | 1.656 | 1.765 | 36675 | 89.9 | 143.6 |
| wave | blood | 5000 | 0 | 0.813 | 1.909 [1.584, 2.007] | 2.819 | 0.820 | 1.921 | 2.827 | 29969 | 27.3 | 180.1 |
| wave | next | 5000 | 0 | 2.135 | 3.307 [3.123, 3.883] | 3.804 | 2.147 | 3.317 | 3.982 | 13529 | 238.7 | 277.1 |
| wave | node | 5000 | 0 | 0.890 | 2.154 [1.605, 2.569] | 2.403 | 0.898 | 2.174 | 2.410 | 28812 | 88.6 | 123.7 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.010 | 0.006 | 0.007 | 0.014 | 0.032 |
| node | 1 | 0.002 | — | 0.006 | 0.007 | 0.014 | 0.033 |
| blood | 32 | 0.000 | 1.153 | 0.004 | 0.005 | 0.010 | 0.022 |
| node | 32 | 0.001 | — | 0.004 | 0.005 | 0.010 | 0.022 |
