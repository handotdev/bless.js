# Listening Room · verify-quick

**checked** · 2026-12-23T23:41:10.986Z · 5 base pages · 1 requested rounds · extended fixture with pair-file, pair-api, pair-react

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --engines=node,blood,standalone --quick --workloads=ssr,json --probes`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

**Exploratory run.** Small samples and fewer rounds cannot establish a performance lead.

Each p99 has fewer than ten samples in its upper tail.

## Standalone file

4183968 bytes · 2044473 bytes with gzip level 6 · SHA-256 31910336afde4bdb400654c7ba1f38bd346e8846d545cbe3614b392f18915e71

| Component | Bytes |
| --- | --- |
| Reusable host | 3480976 |
| routes | 2038 |
| server | 262436 |
| licenses | 93796 |
| assets | 243257 |
| compressed | 74264 |

The host size includes its native libraries. Package metadata, framing and final signing also affect the executable size.

## Production build

Wall time includes strict type checking. Direct Node and Blood with Node use the same ordinary Bless build.

| Target | Stage | Samples | ms |
| --- | --- | --- | --- |
| bless | clean | 1 | 758.88 [758.88, 758.88] |
| bless | repeat | 1 | 495.66 [495.66, 495.66] |
| bless | edit | 1 | 584.91 [584.91, 584.91] |
| standalone | clean | 1 | 879.01 [879.01, 879.01] |
| standalone | repeat | 1 | 784.35 [784.35, 784.35] |
| standalone | edit | 1 | 873.08 [873.08, 873.08] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 1 | 121.17 [121.17, 121.17] | 174.50 [174.50, 174.50] | 197.23 [197.23, 197.23] | 35.60 [35.60, 35.60] | 73568 |
| node | blue-hour | 1 | 82.29 [82.29, 82.29] | 143.67 [143.67, 143.67] | 184.80 [184.80, 184.80] | 29.50 [29.50, 29.50] | 73568 |
| standalone | blue-hour | 1 | 23.74 [23.74, 23.74] | 65.75 [65.75, 65.75] | 114.01 [114.01, 114.01] | 31.10 [31.10, 31.10] | 73568 |
| blood | index | 1 | 117.14 [117.14, 117.14] | 146.66 [146.66, 146.66] | 184.86 [184.86, 184.86] | 35.80 [35.80, 35.80] | 73565 |
| node | index | 1 | 86.69 [86.69, 86.69] | 122.77 [122.77, 122.77] | 161.22 [161.22, 161.22] | 25.60 [25.60, 25.60] | 73565 |
| standalone | index | 1 | 21.81 [21.81, 21.81] | 50.33 [50.33, 50.33] | 81.03 [81.03, 81.03] | 27.30 [27.30, 27.30] | 73565 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| node | 63.02 [63.02, 63.02] | 63.02 [63.02, 63.02] | 0.00 [0.00, 0.00] | 15 |
| blood | 111.92 [111.92, 111.92] | 111.92 [111.92, 111.92] | 0.05 [0.05, 0.05] | 38 |
| standalone | 11.98 [11.98, 11.98] | 11.98 [11.98, 11.98] | 0.01 [0.01, 0.01] | 10 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| json | 1 | blood | 0.234 / 0.451 / 0.611 | 0.258 / 0.496 / 0.625 | 3246 [3246, 3246] | 123.19 | 304.32 | 0 / 64 | 0 | 0 |
| json | 1 | node | 0.201 / 0.440 / 0.861 | 0.233 / 0.482 / 0.942 | 3531 [3531, 3531] | 72.61 | 253.50 | 0 / 64 | 0 | 0 |
| json | 1 | standalone | 0.167 / 0.453 / 0.707 | 0.197 / 0.503 / 0.739 | 3652 [3652, 3652] | 12.97 | 126.98 | 0 / 64 | 0 | 0 |
| json | 32 | blood | 1.631 / 3.600 / 3.777 | 1.654 / 3.616 / 3.792 | 13843 [13843, 13843] | 129.36 | 182.04 | 0 / 64 | 0 | 0 |
| json | 32 | node | 1.393 / 2.657 / 2.682 | 1.408 / 2.667 / 2.691 | 15643 [15643, 15643] | 76.00 | 92.29 | 0 / 64 | 0 | 0 |
| json | 32 | standalone | 2.744 / 4.950 / 5.001 | 2.793 / 4.958 / 5.009 | 8385 [8385, 8385] | 14.36 | 90.01 | 0 / 64 | 0 | 0 |
| pair-api | 1 | blood | 0.262 / 0.781 / 1.117 | 0.293 / 1.000 / 1.230 | 2385 [2385, 2385] | 123.86 | 320.79 | 0 / 64 | 0 | 0 |
| pair-api | 1 | node | 0.253 / 0.830 / 2.089 | 0.295 / 0.960 / 2.152 | 2230 [2230, 2230] | 73.42 | 318.56 | 0 / 64 | 0 | 0 |
| pair-api | 1 | standalone | 0.159 / 1.028 / 3.268 | 0.186 / 1.311 / 3.893 | 2241 [2241, 2241] | 12.98 | 135.96 | 0 / 64 | 0 | 0 |
| pair-api | 32 | blood | 2.140 / 2.682 / 2.806 | 2.153 / 2.693 / 2.816 | 12206 [12206, 12206] | 130.02 | 96.00 | 0 / 64 | 0 | 0 |
| pair-api | 32 | node | 1.441 / 3.553 / 4.074 | 1.454 / 3.567 / 4.087 | 12864 [12864, 12864] | 76.28 | 96.94 | 0 / 64 | 0 | 0 |
| pair-api | 32 | standalone | 3.123 / 6.072 / 6.248 | 3.205 / 6.081 / 6.257 | 8734 [8734, 8734] | 15.22 | 94.93 | 0 / 64 | 0 | 0 |
| pair-file | 1 | blood | 0.049 / 0.092 / 0.163 | 0.068 / 0.120 / 0.204 | 11880 [11880, 11880] | 123.19 | 11.54 | 0 / 64 | 0 | 0 |
| pair-file | 1 | node | 0.098 / 0.197 / 0.398 | 0.125 / 0.249 / 0.456 | 6652 [6652, 6652] | 73.02 | 83.47 | 0 / 64 | 0 | 0 |
| pair-file | 1 | standalone | 0.063 / 0.291 / 0.667 | 0.087 / 0.310 / 0.710 | 6972 [6972, 6972] | 12.97 | 14.58 | 0 / 64 | 0 | 0 |
| pair-file | 32 | blood | 1.032 / 1.938 / 2.514 | 1.072 / 1.947 / 2.522 | 22569 [22569, 22569] | 129.42 | 7.34 | 0 / 64 | 0 | 0 |
| pair-file | 32 | node | 1.246 / 2.550 / 2.581 | 1.265 / 2.560 / 2.590 | 17971 [17971, 17971] | 76.13 | 96.05 | 0 / 64 | 0 | 0 |
| pair-file | 32 | standalone | 0.788 / 2.713 / 3.257 | 0.837 / 2.750 / 3.310 | 14615 [14615, 14615] | 15.22 | 8.10 | 0 / 64 | 0 | 0 |
| pair-react | 1 | blood | 0.200 / 0.695 / 1.924 | 0.231 / 0.757 / 2.017 | 2871 [2871, 2871] | 124.14 | 290.32 | 0 / 64 | 0 | 0 |
| pair-react | 1 | node | 0.257 / 0.502 / 0.702 | 0.293 / 0.608 / 0.780 | 2775 [2775, 2775] | 73.75 | 274.62 | 0 / 64 | 0 | 0 |
| pair-react | 1 | standalone | 0.236 / 0.763 / 2.927 | 0.277 / 0.906 / 3.006 | 2196 [2196, 2196] | 13.41 | 198.62 | 0 / 64 | 0 | 0 |
| pair-react | 32 | blood | 1.576 / 3.297 / 3.319 | 1.587 / 3.306 / 3.328 | 14064 [14064, 14064] | 130.31 | 147.67 | 0 / 64 | 0 | 0 |
| pair-react | 32 | node | 1.769 / 2.491 / 3.801 | 1.784 / 2.501 / 3.811 | 12931 [12931, 12931] | 76.59 | 78.20 | 0 / 64 | 0 | 0 |
| pair-react | 32 | standalone | 2.007 / 2.408 / 2.609 | 2.015 / 2.427 / 2.621 | 13440 [13440, 13440] | 15.25 | 82.99 | 0 / 64 | 0 | 0 |
| ssr | 1 | blood | 0.257 / 0.505 / 0.972 | 0.287 / 0.557 / 1.154 | 2903 [2903, 2903] | 122.05 | 432.25 | 0 / 64 | 0 | 0 |
| ssr | 1 | node | 0.296 / 0.489 / 0.931 | 0.343 / 0.548 / 0.995 | 2456 [2456, 2456] | 71.55 | 428.61 | 0 / 64 | 0 | 0 |
| ssr | 1 | standalone | 0.395 / 0.790 / 1.024 | 0.424 / 0.841 / 2.155 | 1816 [1816, 1816] | 12.95 | 355.10 | 0 / 64 | 0 | 0 |
| ssr | 32 | blood | 3.399 / 4.313 / 6.970 | 3.419 / 4.334 / 6.982 | 8005 [8005, 8005] | 127.56 | 204.19 | 0 / 64 | 0 | 0 |
| ssr | 32 | node | 3.349 / 3.758 / 6.316 | 3.381 / 3.844 / 6.355 | 8339 [8339, 8339] | 75.83 | 202.24 | 0 / 64 | 0 | 0 |
| ssr | 32 | standalone | 7.444 / 8.571 / 8.962 | 7.460 / 8.611 / 8.985 | 3756 [3756, 3756] | 14.22 | 265.56 | 0 / 64 | 0 | 0 |

## Matched rounds

Each ratio divides the first engine by the second in the same round. Higher throughput and lower latency, CPU and RSS are favorable. Pairs with request errors are excluded.

| Pair | Workload | Clients | Rounds | Throughput | Completion p95 | CPU | RSS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood/node | ssr | 1 | 1 | 1.18 [1.18, 1.18] | 1.02 [1.02, 1.02] | 1.01 [1.01, 1.01] | 1.71 [1.71, 1.71] |
| blood/node | json | 1 | 1 | 0.92 [0.92, 0.92] | 1.03 [1.03, 1.03] | 1.20 [1.20, 1.20] | 1.70 [1.70, 1.70] |
| blood/node | pair-file | 1 | 1 | 1.79 [1.79, 1.79] | 0.48 [0.48, 0.48] | 0.14 [0.14, 0.14] | 1.69 [1.69, 1.69] |
| blood/node | pair-api | 1 | 1 | 1.07 [1.07, 1.07] | 1.04 [1.04, 1.04] | 1.01 [1.01, 1.01] | 1.69 [1.69, 1.69] |
| blood/node | pair-react | 1 | 1 | 1.03 [1.03, 1.03] | 1.24 [1.24, 1.24] | 1.06 [1.06, 1.06] | 1.68 [1.68, 1.68] |
| blood/node | ssr | 32 | 1 | 0.96 [0.96, 0.96] | 1.13 [1.13, 1.13] | 1.01 [1.01, 1.01] | 1.68 [1.68, 1.68] |
| blood/node | json | 32 | 1 | 0.88 [0.88, 0.88] | 1.36 [1.36, 1.36] | 1.97 [1.97, 1.97] | 1.70 [1.70, 1.70] |
| blood/node | pair-file | 32 | 1 | 1.26 [1.26, 1.26] | 0.76 [0.76, 0.76] | 0.08 [0.08, 0.08] | 1.70 [1.70, 1.70] |
| blood/node | pair-api | 32 | 1 | 0.95 [0.95, 0.95] | 0.75 [0.75, 0.75] | 0.99 [0.99, 0.99] | 1.70 [1.70, 1.70] |
| blood/node | pair-react | 32 | 1 | 1.09 [1.09, 1.09] | 1.32 [1.32, 1.32] | 1.89 [1.89, 1.89] | 1.70 [1.70, 1.70] |
| standalone/node | ssr | 1 | 1 | 0.74 [0.74, 0.74] | 1.53 [1.53, 1.53] | 0.83 [0.83, 0.83] | 0.18 [0.18, 0.18] |
| standalone/blood | ssr | 1 | 1 | 0.63 [0.63, 0.63] | 1.51 [1.51, 1.51] | 0.82 [0.82, 0.82] | 0.11 [0.11, 0.11] |
| standalone/node | json | 1 | 1 | 1.03 [1.03, 1.03] | 1.04 [1.04, 1.04] | 0.50 [0.50, 0.50] | 0.18 [0.18, 0.18] |
| standalone/blood | json | 1 | 1 | 1.13 [1.13, 1.13] | 1.01 [1.01, 1.01] | 0.42 [0.42, 0.42] | 0.11 [0.11, 0.11] |
| standalone/node | pair-file | 1 | 1 | 1.05 [1.05, 1.05] | 1.24 [1.24, 1.24] | 0.17 [0.17, 0.17] | 0.18 [0.18, 0.18] |
| standalone/blood | pair-file | 1 | 1 | 0.59 [0.59, 0.59] | 2.58 [2.58, 2.58] | 1.26 [1.26, 1.26] | 0.11 [0.11, 0.11] |
| standalone/node | pair-api | 1 | 1 | 1.00 [1.00, 1.00] | 1.37 [1.37, 1.37] | 0.43 [0.43, 0.43] | 0.18 [0.18, 0.18] |
| standalone/blood | pair-api | 1 | 1 | 0.94 [0.94, 0.94] | 1.31 [1.31, 1.31] | 0.42 [0.42, 0.42] | 0.10 [0.10, 0.10] |
| standalone/node | pair-react | 1 | 1 | 0.79 [0.79, 0.79] | 1.49 [1.49, 1.49] | 0.72 [0.72, 0.72] | 0.18 [0.18, 0.18] |
| standalone/blood | pair-react | 1 | 1 | 0.76 [0.76, 0.76] | 1.20 [1.20, 1.20] | 0.68 [0.68, 0.68] | 0.11 [0.11, 0.11] |
| standalone/node | ssr | 32 | 1 | 0.45 [0.45, 0.45] | 2.24 [2.24, 2.24] | 1.31 [1.31, 1.31] | 0.19 [0.19, 0.19] |
| standalone/blood | ssr | 32 | 1 | 0.47 [0.47, 0.47] | 1.99 [1.99, 1.99] | 1.30 [1.30, 1.30] | 0.11 [0.11, 0.11] |
| standalone/node | json | 32 | 1 | 0.54 [0.54, 0.54] | 1.86 [1.86, 1.86] | 0.98 [0.98, 0.98] | 0.19 [0.19, 0.19] |
| standalone/blood | json | 32 | 1 | 0.61 [0.61, 0.61] | 1.37 [1.37, 1.37] | 0.49 [0.49, 0.49] | 0.11 [0.11, 0.11] |
| standalone/node | pair-file | 32 | 1 | 0.81 [0.81, 0.81] | 1.07 [1.07, 1.07] | 0.08 [0.08, 0.08] | 0.20 [0.20, 0.20] |
| standalone/blood | pair-file | 32 | 1 | 0.65 [0.65, 0.65] | 1.41 [1.41, 1.41] | 1.10 [1.10, 1.10] | 0.12 [0.12, 0.12] |
| standalone/node | pair-api | 32 | 1 | 0.68 [0.68, 0.68] | 1.70 [1.70, 1.70] | 0.98 [0.98, 0.98] | 0.20 [0.20, 0.20] |
| standalone/blood | pair-api | 32 | 1 | 0.72 [0.72, 0.72] | 2.26 [2.26, 2.26] | 0.99 [0.99, 0.99] | 0.12 [0.12, 0.12] |
| standalone/node | pair-react | 32 | 1 | 1.04 [1.04, 1.04] | 0.97 [0.97, 0.97] | 1.06 [1.06, 1.06] | 0.20 [0.20, 0.20] |
| standalone/blood | pair-react | 32 | 1 | 0.96 [0.96, 0.96] | 0.73 [0.73, 0.73] | 0.56 [0.56, 0.56] | 0.12 [0.12, 0.12] |

Recomputed 1920 timed requests in 30 blocks with 0 failures.
