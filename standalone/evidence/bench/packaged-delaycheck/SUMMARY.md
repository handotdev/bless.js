# Listening Room · packaged-delaycheck

**checked** · 2026-12-24T01:45:34.371Z · 5 base pages · 1 requested rounds · extended fixture with delay

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Next 16.5.3 (internal React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --engines=node,blood,standalone,next --quick --workloads=delay`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

**Exploratory run.** Small samples and fewer rounds cannot establish a performance lead.

Each p99 has fewer than ten samples in its upper tail.

## Standalone file

4184384 bytes · 2044628 bytes with gzip level 6 · SHA-256 1f847d169526218dc7b406e2ee99d47ac9447ae6993a7275b9f3fdb7d462d0af

| Component | Bytes |
| --- | --- |
| Reusable host | 3480976 |
| routes | 2042 |
| server | 262602 |
| licenses | 93796 |
| assets | 243505 |
| compressed | 74264 |

The host size includes its native libraries. Package metadata, framing and final signing also affect the executable size.

## Production build

Wall time includes strict type checking. Direct Node and Blood with Node use the same ordinary Bless build.

| Target | Stage | Samples | ms |
| --- | --- | --- | --- |
| bless | clean | 1 | 2531.84 [2531.84, 2531.84] |
| bless | repeat | 1 | 1947.81 [1947.81, 1947.81] |
| bless | edit | 1 | 2319.32 [2319.32, 2319.32] |
| standalone | clean | 1 | 2294.40 [2294.40, 2294.40] |
| standalone | repeat | 1 | 1787.75 [1787.75, 1787.75] |
| standalone | edit | 1 | 1215.22 [1215.22, 1215.22] |
| next | clean | 1 | 8547.57 [8547.57, 8547.57] |
| next | repeat | 1 | 4213.14 [4213.14, 4213.14] |
| next | edit | 1 | 5779.80 [5779.80, 5779.80] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 1 | 150.17 [150.17, 150.17] | 233.16 [233.16, 233.16] | 283.13 [283.13, 283.13] | 32.90 [32.90, 32.90] | 73566 |
| next | blue-hour | 1 | 259.73 [259.73, 259.73] | 676.56 [676.56, 676.56] | 728.70 [728.70, 728.70] | 51.00 [51.00, 51.00] | 140860 |
| node | blue-hour | 1 | 107.02 [107.02, 107.02] | 147.86 [147.86, 147.86] | 194.61 [194.61, 194.61] | 32.80 [32.80, 32.80] | 73566 |
| standalone | blue-hour | 1 | 22.00 [22.00, 22.00] | 33.34 [33.34, 33.34] | 85.03 [85.03, 85.03] | 31.20 [31.20, 31.20] | 73566 |
| blood | index | 1 | 151.77 [151.77, 151.77] | 186.96 [186.96, 186.96] | 216.67 [216.67, 216.67] | 35.90 [35.90, 35.90] | 73564 |
| next | index | 1 | 265.29 [265.29, 265.29] | 674.63 [674.63, 674.63] | 713.55 [713.55, 713.55] | 47.80 [47.80, 47.80] | 140860 |
| node | index | 1 | 88.44 [88.44, 88.44] | 121.66 [121.66, 121.66] | 178.31 [178.31, 178.31] | 32.80 [32.80, 32.80] | 73564 |
| standalone | index | 1 | 26.19 [26.19, 26.19] | 53.27 [53.27, 53.27] | 95.65 [95.65, 95.65] | 33.30 [33.30, 33.30] | 73564 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| node | 63.69 [63.69, 63.69] | 63.69 [63.69, 63.69] | 0.00 [0.00, 0.00] | 15 |
| blood | 112.31 [112.31, 112.31] | 112.31 [112.31, 112.31] | 0.15 [0.15, 0.15] | 38 |
| standalone | 11.70 [11.70, 11.70] | 11.70 [11.70, 11.70] | 0.01 [0.01, 0.01] | 10 |
| next | 79.39 [79.39, 79.39] | 92.63 [92.63, 92.63] | 34.97 [34.97, 34.97] | 15 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| delay | 1 | blood | 12.338 / 21.370 / 23.674 | 12.457 / 22.574 / 38.796 | 73 [73, 73] | 122.09 | 1569.48 | 0 / 64 | 0 | 0 |
| delay | 1 | next | 15.997 / 20.205 / 52.871 | 16.155 / 20.355 / 52.956 | 57 [57, 57] | 137.86 | 5921.59 | 0 / 64 | 0 | 0 |
| delay | 1 | node | 12.229 / 14.175 / 15.486 | 12.419 / 14.420 / 15.598 | 79 [79, 79] | 71.77 | 1479.45 | 0 / 64 | 0 | 0 |
| delay | 1 | standalone | 12.209 / 12.965 / 13.485 | 12.382 / 13.166 / 13.596 | 80 [80, 80] | 12.97 | 815.40 | 0 / 64 | 0 | 0 |
| delay | 32 | blood | 16.466 / 19.812 / 20.075 | 16.584 / 19.875 / 20.089 | 1796 [1796, 1796] | 125.95 | 384.28 | 0 / 64 | 0 | 0 |
| delay | 32 | next | 169.260 / 274.431 / 275.708 | 169.343 / 274.523 / 275.735 | 167 [167, 167] | 159.25 | 3029.36 | 0 / 64 | 0 | 0 |
| delay | 32 | node | 15.540 / 18.496 / 19.279 | 15.698 / 18.852 / 19.401 | 1806 [1806, 1806] | 73.94 | 310.25 | 0 / 64 | 0 | 0 |
| delay | 32 | standalone | 18.119 / 18.742 / 19.077 | 18.140 / 18.753 / 19.168 | 1680 [1680, 1680] | 13.84 | 273.52 | 0 / 64 | 0 | 0 |

## Matched rounds

Each ratio divides the first engine by the second in the same round. Higher throughput and lower latency, CPU and RSS are favorable. Pairs with request errors are excluded.

| Pair | Workload | Clients | Rounds | Throughput | Completion p95 | CPU | RSS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood/node | delay | 1 | 1 | 0.93 [0.93, 0.93] | 1.57 [1.57, 1.57] | 1.06 [1.06, 1.06] | 1.70 [1.70, 1.70] |
| blood/node | delay | 32 | 1 | 0.99 [0.99, 0.99] | 1.05 [1.05, 1.05] | 1.24 [1.24, 1.24] | 1.70 [1.70, 1.70] |
| standalone/node | delay | 1 | 1 | 1.02 [1.02, 1.02] | 0.91 [0.91, 0.91] | 0.55 [0.55, 0.55] | 0.18 [0.18, 0.18] |
| standalone/blood | delay | 1 | 1 | 1.09 [1.09, 1.09] | 0.58 [0.58, 0.58] | 0.52 [0.52, 0.52] | 0.11 [0.11, 0.11] |
| standalone/next | delay | 1 | 1 | 1.40 [1.40, 1.40] | 0.65 [0.65, 0.65] | 0.14 [0.14, 0.14] | 0.09 [0.09, 0.09] |
| standalone/node | delay | 32 | 1 | 0.93 [0.93, 0.93] | 0.99 [0.99, 0.99] | 0.88 [0.88, 0.88] | 0.19 [0.19, 0.19] |
| standalone/blood | delay | 32 | 1 | 0.94 [0.94, 0.94] | 0.94 [0.94, 0.94] | 0.71 [0.71, 0.71] | 0.11 [0.11, 0.11] |
| standalone/next | delay | 32 | 1 | 10.04 [10.04, 10.04] | 0.07 [0.07, 0.07] | 0.09 [0.09, 0.09] | 0.09 [0.09, 0.09] |

Recomputed 512 timed requests in 8 blocks with 0 failures.
