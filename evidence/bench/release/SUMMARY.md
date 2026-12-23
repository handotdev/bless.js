# Bless benchmark · release

**checked** · 2026-12-23T08:52:34.826Z · 100 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Next 16.5.3 (bundled React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --samples=5000 --warmup=512`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

## Development

Milliseconds from process launch to a checked HTML response and to a working button on that same request. The edit column pools state-preserving saves through the next paint opportunity.

| Engine | Starts | HTML | Interactive | Edits | Edit ms |
| --- | --- | --- | --- | --- | --- |
| blood | 5 | 430.87 [282.54, 1257.91] | 478.00 [332.04, 1300.63] | 25 | 59.78 [41.33, 92.91] |
| next | 5 | 1299.30 [1213.52, 2989.26] | 1394.86 [1310.15, 3092.46] | 25 | 43.53 [24.44, 60.45] |
| node | 5 | 266.57 [263.97, 427.80] | 321.82 [314.42, 485.82] | 25 | 61.41 [52.30, 91.72] |

## Build

Wall-clock seconds including strict type checks. Both Bless engines use this same output.

| Framework | Build | Trials | Seconds |
| --- | --- | --- | --- |
| bless | warm | 5 | 0.839 [0.521, 1.052] |
| bless | clean | 5 | 1.128 [0.626, 1.161] |
| next | warm | 5 | 2.662 [2.447, 3.131] |
| next | clean | 5 | 3.272 [3.096, 3.704] |

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 5 | 73558 | 0 | 172 | 404 | 26.40 [22.20, 39.20] | 56.59 [44.98, 79.90] |
| next | blue-hour | 5 | 140865 | 1797 | 0 | 788 | 40.30 [29.70, 50.50] | 49.18 [44.08, 116.96] |
| node | blue-hour | 5 | 73558 | 0 | 172 | 404 | 37.20 [28.10, 38.10] | 64.26 [46.84, 69.13] |
| blood | index | 5 | 73555 | 0 | 175 | 421 | 30.20 [27.10, 39.00] | 56.46 [50.20, 67.21] |
| next | index | 5 | 140865 | 1707 | 0 | 965 | 42.20 [28.20, 45.60] | 111.48 [55.53, 114.22] |
| node | index | 5 | 73555 | 0 | 175 | 420 | 34.50 [28.10, 37.80] | 65.05 [52.62, 75.45] |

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
| blood | blue-hour | 75064 | 258 | 576 |
| next | blue-hour | 143499 | 0 | 788 |
| node | blue-hour | 75065 | 258 | 576 |
| blood | index | 75058 | 258 | 596 |
| next | index | 143419 | 0 | 965 |
| node | index | 75059 | 258 | 595 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 25000 | 0 | 0.082 | 0.151 [0.106, 0.188] | 0.341 | 0.092 | 0.166 | 0.356 | 8628 | 82.0 | 178.4 |
| hit | next | 25000 | 0 | 0.943 | 1.670 [1.495, 2.591] | 2.516 | 0.964 | 1.706 | 2.576 | 933 | 104.3 | 282.1 |
| hit | node | 25000 | 0 | 0.067 | 0.119 [0.079, 0.299] | 0.248 | 0.077 | 0.134 | 0.274 | 10353 | 79.2 | 125.1 |
| json | blood | 25000 | 0 | 0.063 | 0.108 [0.081, 0.130] | 0.172 | 0.072 | 0.121 | 0.185 | 11267 | 85.9 | 188.3 |
| json | next | 25000 | 0 | 0.210 | 0.322 [0.263, 0.892] | 0.906 | 0.226 | 0.357 | 0.926 | 3854 | 115.2 | 313.0 |
| json | node | 25000 | 0 | 0.060 | 0.110 [0.062, 0.181] | 0.176 | 0.070 | 0.124 | 0.186 | 11895 | 78.6 | 141.7 |
| miss | blood | 25000 | 0 | 0.084 | 0.159 [0.109, 0.186] | 0.435 | 0.093 | 0.171 | 0.445 | 8123 | 73.5 | 191.5 |
| miss | next | 25000 | 0 | 1.003 | 1.839 [1.707, 3.074] | 2.595 | 1.030 | 1.886 | 2.640 | 850 | 114.2 | 299.2 |
| miss | node | 25000 | 0 | 0.075 | 0.131 [0.087, 0.219] | 0.432 | 0.085 | 0.145 | 0.442 | 9163 | 69.3 | 136.6 |
| ssr | blood | 25000 | 0 | 0.076 | 0.124 [0.098, 0.251] | 0.354 | 0.085 | 0.137 | 0.369 | 9209 | 69.8 | 178.6 |
| ssr | next | 25000 | 0 | 0.841 | 1.621 [1.436, 2.934] | 2.107 | 0.866 | 1.648 | 2.152 | 1016 | 99.5 | 298.5 |
| ssr | node | 25000 | 0 | 0.074 | 0.160 [0.080, 0.202] | 0.356 | 0.085 | 0.177 | 0.369 | 8563 | 58.6 | 132.2 |
| static | blood | 25000 | 0 | 0.026 | 0.046 [0.038, 0.050] | 0.061 | 0.033 | 0.056 | 0.074 | 23358 | 18.9 | 188.3 |
| static | next | 25000 | 0 | 0.110 | 0.160 [0.149, 0.610] | 0.274 | 0.119 | 0.173 | 0.288 | 7543 | 96.5 | 313.1 |
| static | node | 25000 | 0 | 0.040 | 0.063 [0.050, 0.078] | 0.091 | 0.049 | 0.073 | 0.108 | 17885 | 42.6 | 142.3 |
| wave | blood | 25000 | 0 | 0.030 | 0.047 [0.043, 0.061] | 0.067 | 0.038 | 0.058 | 0.082 | 19885 | 18.4 | 188.4 |
| wave | next | 25000 | 0 | 0.117 | 0.168 [0.144, 0.490] | 0.320 | 0.127 | 0.181 | 0.341 | 6959 | 84.9 | 295.5 |
| wave | node | 25000 | 0 | 0.044 | 0.066 [0.053, 0.101] | 0.097 | 0.053 | 0.079 | 0.117 | 15806 | 37.3 | 140.4 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 25000 | 0 | 1.024 | 2.757 [2.241, 2.933] | 3.437 | 1.033 | 2.765 | 3.444 | 27034 | 143.5 | 202.2 |
| hit | next | 25000 | 0 | 25.049 | 30.808 [23.648, 50.999] | 35.262 | 25.074 | 30.825 | 35.280 | 1254 | 125.8 | 329.1 |
| hit | node | 25000 | 0 | 1.064 | 2.795 [2.158, 3.049] | 3.670 | 1.073 | 2.805 | 3.690 | 24469 | 108.9 | 153.7 |
| json | blood | 25000 | 0 | 0.740 | 1.721 [1.557, 2.392] | 3.176 | 0.747 | 1.735 | 3.184 | 33807 | 149.7 | 201.2 |
| json | next | 25000 | 0 | 6.773 | 9.682 [6.519, 13.038] | 14.006 | 6.788 | 9.701 | 14.019 | 4513 | 130.2 | 475.7 |
| json | node | 25000 | 0 | 0.811 | 2.134 [1.509, 2.407] | 3.133 | 0.818 | 2.141 | 3.140 | 31571 | 109.7 | 147.3 |
| miss | blood | 25000 | 0 | 1.133 | 2.773 [2.588, 3.019] | 3.823 | 1.143 | 2.786 | 3.833 | 22043 | 137.2 | 226.1 |
| miss | next | 25000 | 0 | 25.806 | 29.881 [28.160, 96.654] | 41.971 | 25.825 | 29.895 | 41.988 | 1212 | 149.1 | 496.4 |
| miss | node | 25000 | 0 | 1.293 | 2.788 [2.458, 3.868] | 4.571 | 1.302 | 2.800 | 4.579 | 20361 | 120.9 | 174.7 |
| ssr | blood | 25000 | 0 | 1.030 | 2.457 [2.215, 3.281] | 3.205 | 1.038 | 2.464 | 3.213 | 25128 | 150.2 | 200.4 |
| ssr | next | 25000 | 0 | 23.135 | 27.066 [23.745, 86.788] | 33.675 | 23.163 | 27.084 | 33.685 | 1359 | 121.5 | 569.3 |
| ssr | node | 25000 | 0 | 1.130 | 2.498 [2.116, 3.280] | 2.994 | 1.138 | 2.505 | 3.007 | 24041 | 104.1 | 151.0 |
| static | blood | 25000 | 0 | 0.692 | 1.407 [1.377, 1.679] | 2.344 | 0.698 | 1.413 | 2.352 | 38715 | 31.8 | 201.3 |
| static | next | 25000 | 0 | 1.760 | 2.833 [2.168, 4.932] | 4.153 | 1.768 | 2.841 | 4.161 | 16394 | 205.3 | 353.6 |
| static | node | 25000 | 0 | 0.710 | 1.431 [1.357, 1.521] | 2.550 | 0.717 | 1.438 | 2.559 | 38636 | 68.3 | 145.5 |
| wave | blood | 25000 | 0 | 0.787 | 1.887 [1.439, 2.720] | 2.130 | 0.794 | 1.895 | 2.136 | 35680 | 28.4 | 189.6 |
| wave | next | 25000 | 0 | 1.624 | 2.513 [2.189, 5.646] | 3.264 | 1.632 | 2.522 | 3.272 | 18794 | 193.6 | 313.2 |
| wave | node | 25000 | 0 | 0.792 | 1.823 [1.419, 2.723] | 2.546 | 0.799 | 1.831 | 2.554 | 34887 | 62.4 | 142.4 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.008 | 0.005 | 0.006 | 0.010 | 0.024 |
| node | 1 | 0.002 | — | 0.005 | 0.006 | 0.010 | 0.026 |
| blood | 32 | 0.000 | 0.858 | 0.004 | 0.005 | 0.008 | 0.019 |
| node | 32 | 0.001 | — | 0.004 | 0.005 | 0.008 | 0.019 |
