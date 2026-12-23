# Bless benchmark · all-harness

**checked** · 2026-12-23T07:21:47.101Z · 5 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Next 16.5.3 (bundled React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --quick`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

**Exploratory.** This run does not cover every full-comparison gate.

## Development

Milliseconds from process launch to a checked HTML response and to a working button on that same request. The edit column pools state-preserving saves through the next paint opportunity.

| Engine | Starts | HTML | Interactive | Edits | Edit ms |
| --- | --- | --- | --- | --- | --- |
| blood | 1 | 668.57 [668.57, 668.57] | 878.21 [878.21, 878.21] | 2 | 55.41 [50.06, 60.76] |
| next | 1 | 1919.19 [1919.19, 1919.19] | 2017.15 [2017.15, 2017.15] | 2 | 42.52 [39.03, 46.00] |
| node | 1 | 228.49 [228.49, 228.49] | 284.12 [284.12, 284.12] | 2 | 51.12 [41.17, 61.07] |

## Build

Wall-clock seconds including strict type checks. Both Bless engines use this same output.

| Framework | Build | Trials | Seconds |
| --- | --- | --- | --- |
| bless | warm | 1 | 0.516 [0.516, 0.516] |
| bless | clean | 1 | 0.583 [0.583, 0.583] |
| next | warm | 1 | 2.356 [2.356, 2.356] |
| next | clean | 1 | 2.589 [2.589, 2.589] |

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 1 | 73228 | 0 | 172 | 405 | 24.30 [24.30, 24.30] | 65.22 [65.22, 65.22] |
| next | blue-hour | 1 | 140860 | 1801 | 0 | 787 | 41.70 [41.70, 41.70] | 55.92 [55.92, 55.92] |
| node | blue-hour | 1 | 73228 | 0 | 172 | 403 | 28.90 [28.90, 28.90] | 66.51 [66.51, 66.51] |
| blood | index | 1 | 73225 | 0 | 175 | 418 | 25.80 [25.80, 25.80] | 83.84 [83.84, 83.84] |
| next | index | 1 | 140860 | 1709 | 0 | 966 | 44.40 [44.40, 44.40] | 103.79 [103.79, 103.79] |
| node | index | 1 | 73225 | 0 | 175 | 420 | 27.10 [27.10, 27.10] | 70.29 [70.29, 70.29] |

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
| hit | blood | 64 | 0 | 0.168 | 0.373 [0.373, 0.373]* | 0.635* | 0.184 | 0.396* | 0.653* | 4298 | 110.8 | 129.4 |
| hit | next | 64 | 0 | 1.813 | 2.355 [2.355, 2.355]* | 3.047* | 1.871 | 2.420* | 3.127* | 502 | 133.8 | 156.2 |
| hit | node | 64 | 0 | 0.134 | 0.243 [0.243, 0.243]* | 0.334* | 0.149 | 0.262* | 0.359* | 5527 | 104.6 | 81.8 |
| json | blood | 64 | 0 | 0.243 | 0.498 [0.498, 0.498]* | 0.750* | 0.268 | 0.515* | 0.821* | 3161 | 164.7 | 124.1 |
| json | next | 64 | 0 | 0.490 | 0.794 [0.794, 0.794]* | 1.066* | 0.515 | 0.845* | 1.095* | 1721 | 122.1 | 143.9 |
| json | node | 64 | 0 | 0.212 | 0.472 [0.472, 0.472]* | 0.914* | 0.235 | 0.515* | 0.930* | 3537 | 212.2 | 77.1 |
| miss | blood | 64 | 0 | 0.188 | 0.333 [0.333, 0.333]* | 0.820* | 0.203 | 0.359* | 0.843* | 3984 | 96.3 | 132.7 |
| miss | next | 64 | 0 | 1.957 | 2.723 [2.723, 2.723]* | 3.025* | 2.011 | 2.780* | 3.075* | 475 | 139.3 | 157.0 |
| miss | node | 64 | 0 | 0.150 | 0.260 [0.260, 0.260]* | 0.397* | 0.169 | 0.277* | 0.433* | 5051 | 127.0 | 83.6 |
| ssr | blood | 64 | 0 | 0.258 | 0.455 [0.455, 0.455]* | 0.832* | 0.283 | 0.478* | 0.896* | 2923 | 123.4 | 120.4 |
| ssr | next | 64 | 0 | 1.760 | 2.388 [2.388, 2.388]* | 2.951* | 1.791 | 2.449* | 3.022* | 526 | 142.4 | 139.0 |
| ssr | node | 64 | 0 | 0.216 | 0.359 [0.359, 0.359]* | 0.625* | 0.232 | 0.374* | 0.643* | 3722 | 128.5 | 72.3 |
| static | blood | 64 | 0 | 0.062 | 0.090 [0.090, 0.090]* | 0.276* | 0.071 | 0.108* | 0.295* | 10976 | 13.1 | 124.1 |
| static | next | 64 | 0 | 0.222 | 0.295 [0.295, 0.295]* | 0.636* | 0.233 | 0.313* | 0.664* | 3844 | 140.6 | 144.2 |
| static | node | 64 | 0 | 0.092 | 0.167 [0.167, 0.167]* | 0.462* | 0.106 | 0.185* | 0.472* | 7460 | 45.2 | 77.1 |
| wave | blood | 64 | 0 | 0.035 | 0.113 [0.113, 0.113]* | 0.186* | 0.044 | 0.129* | 0.198* | 15225 | 13.5 | 124.2 |
| wave | next | 64 | 0 | 0.223 | 0.352 [0.352, 0.352]* | 0.757* | 0.237 | 0.374* | 0.799* | 3737 | 111.8 | 146.6 |
| wave | node | 64 | 0 | 0.077 | 0.129 [0.129, 0.129]* | 0.213* | 0.089 | 0.146* | 0.255* | 8973 | 88.0 | 77.2 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 64 | 0 | 1.663 | 2.386 [2.386, 2.386]* | 3.649* | 1.673 | 2.395* | 3.659* | 14261 | 194.1 | 139.0 |
| hit | next | 64 | 0 | 34.730 | 36.611 [36.611, 36.611]* | 36.931* | 34.755 | 36.635* | 36.946* | 888 | 167.6 | 196.1 |
| hit | node | 64 | 0 | 1.742 | 2.931 [2.931, 2.931]* | 3.772* | 1.748 | 2.938* | 3.779* | 12867 | 91.4 | 87.7 |
| json | blood | 64 | 0 | 3.218 | 4.295 [4.295, 4.295]* | 7.623* | 3.229 | 4.304* | 7.633* | 7401 | 160.1 | 137.1 |
| json | next | 64 | 0 | 9.257 | 12.023 [12.023, 12.023]* | 20.781* | 9.282 | 12.109* | 20.799* | 2714 | 145.7 | 178.4 |
| json | node | 64 | 0 | 2.972 | 3.885 [3.885, 3.885]* | 6.419* | 2.985 | 3.898* | 6.434* | 8753 | 197.2 | 86.1 |
| miss | blood | 64 | 0 | 2.934 | 3.849 [3.849, 3.849]* | 6.068* | 2.945 | 3.859* | 6.078* | 8520 | 184.4 | 142.7 |
| miss | next | 64 | 0 | 34.897 | 36.697 [36.697, 36.697]* | 53.083* | 34.924 | 36.721* | 53.166* | 879 | 191.1 | 214.5 |
| miss | node | 64 | 0 | 3.038 | 3.755 [3.755, 3.755]* | 6.227* | 3.052 | 3.765* | 6.234* | 9284 | 216.4 | 89.6 |
| ssr | blood | 64 | 0 | 1.833 | 2.706 [2.706, 2.706]* | 4.087* | 1.843 | 2.717* | 4.097* | 12473 | 145.8 | 136.0 |
| ssr | next | 64 | 0 | 35.958 | 36.530 [36.530, 36.530]* | 37.036* | 35.999 | 36.574* | 37.110* | 877 | 149.9 | 173.7 |
| ssr | node | 64 | 0 | 1.997 | 2.715 [2.715, 2.715]* | 4.018* | 2.016 | 2.723* | 4.025* | 12246 | 207.0 | 84.0 |
| static | blood | 64 | 0 | 0.850 | 1.337 [1.337, 1.337]* | 1.418* | 0.856 | 1.344* | 1.425* | 29685 | 21.2 | 138.0 |
| static | next | 64 | 0 | 2.697 | 3.125 [3.125, 3.125]* | 3.231* | 2.704 | 3.131* | 3.239* | 10410 | 155.7 | 178.5 |
| static | node | 64 | 0 | 0.700 | 1.165 [1.165, 1.165]* | 1.459* | 0.707 | 1.172* | 1.466* | 34229 | 170.8 | 86.1 |
| wave | blood | 64 | 0 | 0.908 | 1.358 [1.358, 1.358]* | 1.448* | 0.916 | 1.367* | 1.456* | 27554 | 20.6 | 138.5 |
| wave | next | 64 | 0 | 2.484 | 4.591 [4.591, 4.591]* | 4.653* | 2.491 | 4.597* | 4.659* | 8745 | 231.9 | 179.8 |
| wave | node | 64 | 0 | 0.751 | 1.260 [1.260, 1.260]* | 1.323* | 0.759 | 1.267* | 1.329* | 30968 | 73.8 | 86.1 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.001 | 0.023 | 0.027 | 0.014 | 0.042 | 0.096 |
| node | 1 | 0.004 | — | 0.025 | 0.012 | 0.039 | 0.086 |
| blood | 32 | 0.000 | 1.725 | 0.010 | 0.006 | 0.013 | 0.034 |
| node | 32 | 0.002 | — | 0.011 | 0.006 | 0.013 | 0.033 |
