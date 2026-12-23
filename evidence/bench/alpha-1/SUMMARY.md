# Bless benchmark · alpha-1

**checked** · 2026-12-23T09:51:30.834Z · 100 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Next 16.5.3 (bundled React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --samples=5000 --warmup=512`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

## Development

Milliseconds from process launch to a checked HTML response and to a working button on that same request. The edit column pools state-preserving saves through the next paint opportunity.

| Engine | Starts | HTML | Interactive | Edits | Edit ms |
| --- | --- | --- | --- | --- | --- |
| blood | 5 | 424.70 [253.71, 575.75] | 474.75 [301.07, 618.49] | 25 | 58.76 [41.35, 76.27] |
| next | 5 | 1284.07 [1194.37, 3244.05] | 1383.38 [1287.55, 3344.05] | 25 | 43.74 [38.74, 76.74] |
| node | 5 | 266.70 [259.14, 424.76] | 320.47 [307.47, 478.01] | 25 | 59.56 [42.38, 86.53] |

## Build

Wall-clock seconds including strict type checks. Both Bless engines use this same output.

| Framework | Build | Trials | Seconds |
| --- | --- | --- | --- |
| bless | warm | 5 | 0.973 [0.506, 1.019] |
| bless | clean | 5 | 1.112 [0.618, 2.916] |
| next | warm | 5 | 2.593 [2.119, 2.763] |
| next | clean | 5 | 3.610 [3.495, 5.987] |

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 5 | 73567 | 0 | 172 | 403 | 38.90 [33.70, 40.50] | 53.88 [50.75, 71.99] |
| next | blue-hour | 5 | 140865 | 1797 | 0 | 786 | 42.10 [37.50, 46.20] | 51.71 [50.84, 122.85] |
| node | blue-hour | 5 | 73567 | 0 | 172 | 403 | 34.00 [23.00, 44.10] | 53.36 [44.10, 69.30] |
| blood | index | 5 | 73564 | 0 | 175 | 421 | 36.40 [19.50, 40.70] | 65.02 [52.09, 72.16] |
| next | index | 5 | 140865 | 1705 | 0 | 965 | 40.00 [29.00, 52.70] | 107.22 [49.37, 120.93] |
| node | index | 5 | 73564 | 0 | 175 | 421 | 35.80 [32.60, 39.50] | 60.48 [49.61, 63.84] |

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
| next | blue-hour | 143497 | 0 | 786 |
| node | blue-hour | 75073 | 258 | 575 |
| blood | index | 75067 | 258 | 596 |
| next | index | 143416 | 0 | 965 |
| node | index | 75066 | 258 | 596 |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 25000 | 0 | 0.069 | 0.126 [0.107, 0.163] | 0.278 | 0.077 | 0.138 | 0.287 | 9477 | 84.9 | 178.0 |
| hit | next | 25000 | 0 | 0.715 | 1.298 [1.223, 1.400] | 1.708 | 0.730 | 1.321 | 1.740 | 1159 | 109.1 | 285.9 |
| hit | node | 25000 | 0 | 0.054 | 0.104 [0.085, 0.120] | 0.238 | 0.063 | 0.115 | 0.258 | 11716 | 87.4 | 120.9 |
| json | blood | 25000 | 0 | 0.053 | 0.101 [0.083, 0.156] | 0.371 | 0.061 | 0.111 | 0.402 | 12523 | 88.5 | 189.2 |
| json | next | 25000 | 0 | 0.196 | 0.308 [0.224, 0.372] | 0.797 | 0.210 | 0.335 | 0.814 | 4197 | 119.8 | 309.7 |
| json | node | 25000 | 0 | 0.046 | 0.073 [0.053, 0.139] | 0.130 | 0.053 | 0.085 | 0.145 | 15138 | 81.7 | 140.2 |
| miss | blood | 25000 | 0 | 0.073 | 0.130 [0.103, 0.156] | 0.422 | 0.082 | 0.144 | 0.431 | 9198 | 72.8 | 193.4 |
| miss | next | 25000 | 0 | 0.861 | 1.651 [1.368, 1.820] | 2.421 | 0.886 | 1.688 | 2.526 | 951 | 118.1 | 300.4 |
| miss | node | 25000 | 0 | 0.064 | 0.110 [0.095, 0.120] | 0.379 | 0.073 | 0.123 | 0.390 | 10409 | 70.2 | 129.8 |
| ssr | blood | 25000 | 0 | 0.071 | 0.145 [0.082, 0.256] | 0.434 | 0.080 | 0.161 | 0.452 | 9103 | 70.9 | 178.4 |
| ssr | next | 25000 | 0 | 0.802 | 1.609 [1.232, 1.739] | 2.221 | 0.826 | 1.646 | 2.256 | 1047 | 100.1 | 293.8 |
| ssr | node | 25000 | 0 | 0.057 | 0.096 [0.076, 0.386] | 0.348 | 0.065 | 0.107 | 0.361 | 11093 | 66.4 | 130.9 |
| static | blood | 25000 | 0 | 0.025 | 0.031 [0.030, 0.071] | 0.048 | 0.032 | 0.039 | 0.057 | 26130 | 18.4 | 189.2 |
| static | next | 25000 | 0 | 0.106 | 0.129 [0.122, 0.175] | 0.235 | 0.116 | 0.140 | 0.245 | 7983 | 101.2 | 310.0 |
| static | node | 25000 | 0 | 0.031 | 0.055 [0.041, 0.119] | 0.078 | 0.038 | 0.067 | 0.091 | 21108 | 40.8 | 140.8 |
| wave | blood | 25000 | 0 | 0.025 | 0.045 [0.034, 0.052] | 0.057 | 0.032 | 0.054 | 0.072 | 23045 | 17.8 | 188.5 |
| wave | next | 25000 | 0 | 0.107 | 0.125 [0.119, 0.466] | 0.221 | 0.117 | 0.135 | 0.239 | 7740 | 87.8 | 313.1 |
| wave | node | 25000 | 0 | 0.033 | 0.058 [0.046, 0.097] | 0.074 | 0.041 | 0.069 | 0.086 | 18888 | 37.6 | 140.6 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | blood | 25000 | 0 | 0.895 | 2.625 [1.716, 3.467] | 3.139 | 0.903 | 2.633 | 3.151 | 28883 | 141.4 | 204.1 |
| hit | next | 25000 | 0 | 21.010 | 24.484 [22.765, 31.449] | 33.242 | 21.030 | 24.509 | 33.292 | 1507 | 124.5 | 333.1 |
| hit | node | 25000 | 0 | 1.071 | 2.824 [2.073, 2.937] | 3.219 | 1.078 | 2.848 | 3.226 | 25022 | 114.5 | 148.0 |
| json | blood | 25000 | 0 | 0.744 | 2.128 [1.407, 3.048] | 3.400 | 0.751 | 2.135 | 3.410 | 34322 | 151.1 | 203.7 |
| json | next | 25000 | 0 | 5.275 | 7.773 [6.875, 10.180] | 11.710 | 5.290 | 7.782 | 11.728 | 5865 | 133.2 | 429.3 |
| json | node | 25000 | 0 | 0.786 | 2.070 [1.506, 2.403] | 2.883 | 0.792 | 2.078 | 2.891 | 34133 | 109.1 | 148.4 |
| miss | blood | 25000 | 0 | 1.119 | 2.756 [2.173, 3.713] | 3.055 | 1.127 | 2.768 | 3.063 | 24403 | 142.1 | 224.7 |
| miss | next | 25000 | 0 | 23.530 | 31.139 [26.918, 32.989] | 40.443 | 23.551 | 31.203 | 40.454 | 1299 | 152.0 | 524.7 |
| miss | node | 25000 | 0 | 1.336 | 3.061 [2.759, 3.515] | 4.469 | 1.345 | 3.068 | 4.477 | 19611 | 120.2 | 171.5 |
| ssr | blood | 25000 | 0 | 1.009 | 2.571 [2.120, 2.778] | 3.232 | 1.016 | 2.580 | 3.239 | 26073 | 147.5 | 203.8 |
| ssr | next | 25000 | 0 | 19.911 | 24.425 [20.772, 25.176] | 28.539 | 19.926 | 24.439 | 28.556 | 1595 | 122.8 | 623.0 |
| ssr | node | 25000 | 0 | 1.133 | 2.735 [2.157, 2.923] | 3.557 | 1.141 | 2.742 | 3.565 | 23814 | 105.9 | 147.9 |
| static | blood | 25000 | 0 | 0.674 | 1.330 [0.938, 1.469] | 2.139 | 0.680 | 1.337 | 2.147 | 43850 | 29.9 | 203.8 |
| static | next | 25000 | 0 | 1.662 | 2.816 [2.051, 3.364] | 3.620 | 1.670 | 2.825 | 3.627 | 17107 | 201.2 | 333.4 |
| static | node | 25000 | 0 | 0.715 | 1.423 [1.232, 1.857] | 2.397 | 0.722 | 1.432 | 2.404 | 39450 | 69.3 | 139.3 |
| wave | blood | 25000 | 0 | 0.768 | 1.992 [1.113, 2.188] | 2.789 | 0.775 | 1.998 | 2.804 | 35999 | 28.7 | 190.7 |
| wave | next | 25000 | 0 | 1.572 | 2.620 [2.337, 3.176] | 3.059 | 1.580 | 2.628 | 3.067 | 18706 | 199.3 | 309.8 |
| wave | node | 25000 | 0 | 0.785 | 2.090 [1.554, 2.527] | 2.460 | 0.792 | 2.098 | 2.467 | 34036 | 64.7 | 139.4 |

## Dynamic response timing

Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.

| Engine | Concurrency | Routing | Ingress | Modules | Load | Render | Handler |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | 1 | 0.000 | 0.008 | 0.004 | 0.005 | 0.009 | 0.021 |
| node | 1 | 0.001 | — | 0.004 | 0.005 | 0.009 | 0.021 |
| blood | 32 | 0.000 | 0.867 | 0.004 | 0.005 | 0.009 | 0.019 |
| node | 32 | 0.001 | — | 0.004 | 0.005 | 0.009 | 0.019 |
