# Bless benchmark · alpha-1-r3-repeat

**checked** · 2026-12-23T19:36:32.207Z · 100 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · Battery Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Next 16.5.3 (bundled React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --samples=5000 --warmup=512`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

## Development

Milliseconds from process launch to a checked HTML response and to a working button on that same request. The edit column pools state-preserving saves through the next paint opportunity.

| Engine | Starts | HTML | Interactive | Edits | Edit ms |
| --- | --- | --- | --- | --- | --- |
| blood | 5 | 384.17 [298.53, 490.84] | 435.68 [354.16, 531.24] | 25 | 60.30 [44.26, 71.73] |
| next | 5 | 1427.09 [1327.77, 1948.59] | 1526.69 [1424.00, 2033.45] | 25 | 43.17 [28.39, 62.50] |
| node | 5 | 286.21 [279.77, 494.17] | 340.24 [325.38, 544.56] | 25 | 60.37 [43.36, 71.80] |

## Build

Wall-clock seconds including strict type checks. Both Bless engines use this same output.

| Framework | Build | Trials | Seconds |
| --- | --- | --- | --- |
| bless | warm | 5 | 0.623 [0.607, 0.950] |
| bless | clean | 5 | 1.184 [0.765, 1.300] |
| next | warm | 5 | 3.517 [3.283, 3.651] |
| next | clean | 5 | 3.734 [3.664, 3.978] |

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 5 | 73567 | 0 | 172 | 403 | 34.30 [29.30, 40.90] | 68.97 [61.69, 70.61] |
| next | blue-hour | 5 | 140865 | 1799 | 0 | 785 | 33.70 [29.80, 46.60] | 66.79 [50.68, 212.21] |
| node | blue-hour | 5 | 73567 | 0 | 172 | 403 | 35.70 [31.90, 38.90] | 63.56 [58.91, 148.00] |
| blood | index | 5 | 73564 | 0 | 175 | 420 | 29.70 [23.80, 34.70] | 73.01 [59.93, 110.03] |
| next | index | 5 | 140865 | 1705 | 0 | 965 | 40.40 [31.50, 44.30] | 104.33 [49.06, 118.78] |
| node | index | 5 | 73564 | 0 | 175 | 420 | 31.10 [26.70, 42.70] | 64.73 [53.20, 72.85] |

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
| next | blue-hour | 143498 | 0 | 785 |
| node | blue-hour | 75073 | 258 | 575 |
| blood | index | 75066 | 258 | 595 |
| next | index | 143416 | 0 | 965 |
| node | index | 75066 | 258 | 595 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 25000 | 0 | 0.084 | 0.145 [0.130, 0.271] | 0.403 | 0.094 | 0.161 | 0.412 | 8542 | 82.4 | 176.7 |
| hit | next | 25000 | 0 | 1.195 | 2.254 [1.803, 2.466] | 2.991 | 1.225 | 2.320 | 3.094 | 728 | 102.2 | 285.2 |
| hit | node | 25000 | 0 | 0.074 | 0.140 [0.119, 0.182] | 0.409 | 0.086 | 0.158 | 0.422 | 8895 | 81.3 | 120.2 |
| json | blood | 25000 | 0 | 0.083 | 0.144 [0.109, 0.209] | 0.459 | 0.093 | 0.159 | 0.529 | 8593 | 76.9 | 189.6 |
| json | next | 25000 | 0 | 0.231 | 0.418 [0.350, 0.617] | 1.147 | 0.250 | 0.452 | 1.183 | 3406 | 113.7 | 305.8 |
| json | node | 25000 | 0 | 0.060 | 0.116 [0.097, 0.336] | 0.200 | 0.071 | 0.133 | 0.226 | 11063 | 71.9 | 141.3 |
| miss | blood | 25000 | 0 | 0.093 | 0.158 [0.143, 0.207] | 0.515 | 0.103 | 0.175 | 0.527 | 7750 | 74.0 | 184.1 |
| miss | next | 25000 | 0 | 1.380 | 2.443 [2.175, 2.713] | 3.488 | 1.422 | 2.505 | 3.568 | 624 | 115.7 | 298.5 |
| miss | node | 25000 | 0 | 0.077 | 0.138 [0.136, 0.160] | 0.477 | 0.088 | 0.152 | 0.495 | 8601 | 73.4 | 129.4 |
| ssr | blood | 25000 | 0 | 0.091 | 0.152 [0.137, 0.312] | 0.445 | 0.102 | 0.170 | 0.457 | 7789 | 66.4 | 179.9 |
| ssr | next | 25000 | 0 | 1.187 | 2.091 [1.991, 2.408] | 2.787 | 1.226 | 2.151 | 2.853 | 739 | 98.8 | 294.0 |
| ssr | node | 25000 | 0 | 0.075 | 0.134 [0.116, 0.864] | 0.398 | 0.085 | 0.150 | 0.409 | 9014 | 57.7 | 130.2 |
| static | blood | 25000 | 0 | 0.030 | 0.050 [0.048, 0.051] | 0.066 | 0.038 | 0.061 | 0.081 | 21566 | 19.0 | 189.6 |
| static | next | 25000 | 0 | 0.127 | 0.200 [0.170, 0.223] | 0.315 | 0.139 | 0.214 | 0.331 | 6354 | 102.4 | 305.8 |
| static | node | 25000 | 0 | 0.042 | 0.065 [0.063, 0.070] | 0.087 | 0.051 | 0.078 | 0.104 | 16529 | 39.4 | 142.0 |
| wave | blood | 25000 | 0 | 0.032 | 0.059 [0.055, 0.083] | 0.095 | 0.041 | 0.071 | 0.111 | 18509 | 18.8 | 189.6 |
| wave | next | 25000 | 0 | 0.118 | 0.192 [0.176, 0.216] | 0.382 | 0.129 | 0.206 | 0.410 | 6590 | 87.4 | 295.3 |
| wave | node | 25000 | 0 | 0.044 | 0.076 [0.069, 0.133] | 0.123 | 0.054 | 0.091 | 0.148 | 14742 | 37.2 | 142.0 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 25000 | 0 | 1.047 | 2.807 [2.721, 3.309] | 4.062 | 1.055 | 2.814 | 4.072 | 23643 | 142.1 | 204.3 |
| hit | next | 25000 | 0 | 25.523 | 31.156 [27.170, 34.474] | 34.335 | 25.546 | 31.176 | 34.356 | 1228 | 124.1 | 328.5 |
| hit | node | 25000 | 0 | 1.180 | 3.020 [2.098, 5.917] | 3.979 | 1.190 | 3.031 | 3.987 | 20700 | 104.3 | 144.5 |
| json | blood | 25000 | 0 | 0.852 | 2.429 [1.645, 2.909] | 3.461 | 0.860 | 2.446 | 3.468 | 30690 | 152.7 | 201.7 |
| json | next | 25000 | 0 | 5.689 | 10.449 [8.465, 12.222] | 13.761 | 5.710 | 10.495 | 13.835 | 5243 | 129.9 | 454.8 |
| json | node | 25000 | 0 | 0.904 | 2.266 [1.630, 3.354] | 3.573 | 0.911 | 2.274 | 3.580 | 29092 | 104.0 | 145.1 |
| miss | blood | 25000 | 0 | 1.189 | 3.118 [2.937, 3.534] | 5.033 | 1.199 | 3.126 | 5.041 | 20493 | 151.5 | 225.1 |
| miss | next | 25000 | 0 | 27.100 | 34.328 [31.407, 35.062] | 40.713 | 27.133 | 34.355 | 40.730 | 1131 | 148.9 | 454.1 |
| miss | node | 25000 | 0 | 1.329 | 3.185 [2.670, 6.691] | 4.754 | 1.337 | 3.195 | 4.763 | 18887 | 112.3 | 164.8 |
| ssr | blood | 25000 | 0 | 1.032 | 2.838 [2.282, 3.269] | 4.043 | 1.040 | 2.848 | 4.051 | 24128 | 149.6 | 203.7 |
| ssr | next | 25000 | 0 | 25.144 | 30.017 [29.043, 33.660] | 40.081 | 25.165 | 30.053 | 40.101 | 1255 | 120.5 | 578.2 |
| ssr | node | 25000 | 0 | 1.219 | 2.992 [2.132, 7.227] | 4.007 | 1.228 | 3.002 | 4.052 | 21580 | 107.4 | 147.1 |
| static | blood | 25000 | 0 | 0.715 | 1.488 [1.388, 1.525] | 2.668 | 0.722 | 1.495 | 2.675 | 37044 | 32.9 | 194.7 |
| static | next | 25000 | 0 | 1.836 | 3.295 [2.542, 3.839] | 4.240 | 1.846 | 3.303 | 4.259 | 15144 | 212.7 | 354.0 |
| static | node | 25000 | 0 | 0.728 | 1.543 [1.380, 2.034] | 2.905 | 0.735 | 1.551 | 2.912 | 36715 | 68.3 | 143.4 |
| wave | blood | 25000 | 0 | 0.822 | 2.215 [1.303, 2.912] | 3.543 | 0.828 | 2.222 | 3.564 | 31878 | 29.9 | 190.8 |
| wave | next | 25000 | 0 | 1.811 | 3.066 [2.627, 3.892] | 3.824 | 1.821 | 3.076 | 3.832 | 16343 | 196.4 | 305.9 |
| wave | node | 25000 | 0 | 0.842 | 2.060 [1.625, 3.047] | 2.767 | 0.849 | 2.070 | 2.775 | 32971 | 62.7 | 141.2 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.011 | 0.006 | 0.007 | 0.010 | 0.027 |
| node | 1 | 0.002 | — | 0.005 | 0.006 | 0.010 | 0.025 |
| blood | 32 | 0.000 | 0.840 | 0.004 | 0.005 | 0.008 | 0.019 |
| node | 32 | 0.001 | — | 0.004 | 0.005 | 0.009 | 0.020 |
