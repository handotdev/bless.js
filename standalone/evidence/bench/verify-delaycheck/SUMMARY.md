# Listening Room · verify-delaycheck

**checked** · 2026-12-23T23:41:29.560Z · 5 base pages · 1 requested rounds · extended fixture with delay

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Next 16.5.3 (internal React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --engines=node,blood,standalone,next --quick --workloads=delay`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

**Exploratory run.** Small samples and fewer rounds cannot establish a performance lead.

Each p99 has fewer than ten samples in its upper tail.

## Standalone file

4184384 bytes · 2044408 bytes with gzip level 6 · SHA-256 d3b2e255f08813c4d9d363a17c375db0319de7871e8f7fc5f0f0678b827dbf57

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
| bless | clean | 1 | 933.67 [933.67, 933.67] |
| bless | repeat | 1 | 553.97 [553.97, 553.97] |
| bless | edit | 1 | 635.78 [635.78, 635.78] |
| standalone | clean | 1 | 1118.86 [1118.86, 1118.86] |
| standalone | repeat | 1 | 1184.14 [1184.14, 1184.14] |
| standalone | edit | 1 | 1442.94 [1442.94, 1442.94] |
| next | clean | 1 | 8374.80 [8374.80, 8374.80] |
| next | repeat | 1 | 2501.31 [2501.31, 2501.31] |
| next | edit | 1 | 3260.18 [3260.18, 3260.18] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 1 | 307.98 [307.98, 307.98] | 364.94 [364.94, 364.94] | 431.39 [431.39, 431.39] | 23.80 [23.80, 23.80] | 73568 |
| next | blue-hour | 1 | 356.45 [356.45, 356.45] | 770.05 [770.05, 770.05] | 825.37 [825.37, 825.37] | 42.80 [42.80, 42.80] | 140860 |
| node | blue-hour | 1 | 101.81 [101.81, 101.81] | 138.28 [138.28, 138.28] | 173.58 [173.58, 173.58] | 32.30 [32.30, 32.30] | 73568 |
| standalone | blue-hour | 1 | 45.61 [45.61, 45.61] | 80.40 [80.40, 80.40] | 121.28 [121.28, 121.28] | 30.30 [30.30, 30.30] | 73568 |
| blood | index | 1 | 232.93 [232.93, 232.93] | 370.50 [370.50, 370.50] | 421.24 [421.24, 421.24] | 28.80 [28.80, 28.80] | 73565 |
| next | index | 1 | 476.74 [476.74, 476.74] | 890.06 [890.06, 890.06] | 930.11 [930.11, 930.11] | 85.70 [85.70, 85.70] | 140860 |
| node | index | 1 | 150.93 [150.93, 150.93] | 193.08 [193.08, 193.08] | 232.67 [232.67, 232.67] | 28.70 [28.70, 28.70] | 73565 |
| standalone | index | 1 | 31.90 [31.90, 31.90] | 94.11 [94.11, 94.11] | 127.11 [127.11, 127.11] | 25.20 [25.20, 25.20] | 73565 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| node | 64.14 [64.14, 64.14] | 64.14 [64.14, 64.14] | 0.00 [0.00, 0.00] | 15 |
| blood | 112.98 [112.98, 112.98] | 112.98 [112.98, 112.98] | 0.08 [0.08, 0.08] | 38 |
| standalone | 12.06 [12.06, 12.06] | 12.06 [12.06, 12.06] | 0.01 [0.01, 0.01] | 10 |
| next | 80.02 [80.02, 80.02] | 91.42 [91.42, 91.42] | 0.00 [0.00, 0.00] | 15 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| delay | 1 | blood | 11.885 / 13.671 / 23.508 | 11.994 / 13.753 / 23.634 | 80 [80, 80] | 121.73 | 1196.26 | 0 / 64 | 0 | 0 |
| delay | 1 | next | 13.660 / 14.652 / 16.325 | 13.794 / 14.813 / 16.474 | 72 [72, 72] | 137.02 | 4485.41 | 0 / 64 | 0 | 0 |
| delay | 1 | node | 11.997 / 27.045 / 54.806 | 12.148 / 27.143 / 54.931 | 71 [71, 71] | 72.31 | 1222.58 | 0 / 64 | 0 | 0 |
| delay | 1 | standalone | 11.606 / 12.000 / 13.977 | 11.708 / 12.157 / 14.148 | 85 [85, 85] | 13.25 | 597.14 | 0 / 64 | 0 | 0 |
| delay | 32 | blood | 13.974 / 21.643 / 21.813 | 14.050 / 21.673 / 21.830 | 1752 [1752, 1752] | 125.38 | 327.50 | 0 / 64 | 0 | 0 |
| delay | 32 | next | 46.044 / 66.773 / 67.131 | 46.095 / 66.791 / 67.149 | 633 [633, 633] | 158.52 | 2707.36 | 0 / 64 | 0 | 0 |
| delay | 32 | node | 14.499 / 18.302 / 18.458 | 14.618 / 18.320 / 18.475 | 1851 [1851, 1851] | 74.20 | 313.58 | 0 / 64 | 0 | 0 |
| delay | 32 | standalone | 17.854 / 18.236 / 18.317 | 17.896 / 18.293 / 18.351 | 1739 [1739, 1739] | 14.20 | 285.93 | 0 / 64 | 0 | 0 |

## Matched rounds

Each ratio divides the first engine by the second in the same round. Higher throughput and lower latency, CPU and RSS are favorable. Pairs with request errors are excluded.

| Pair | Workload | Clients | Rounds | Throughput | Completion p95 | CPU | RSS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood/node | delay | 1 | 1 | 1.13 [1.13, 1.13] | 0.51 [0.51, 0.51] | 0.98 [0.98, 0.98] | 1.68 [1.68, 1.68] |
| blood/node | delay | 32 | 1 | 0.95 [0.95, 0.95] | 1.18 [1.18, 1.18] | 1.04 [1.04, 1.04] | 1.69 [1.69, 1.69] |
| standalone/node | delay | 1 | 1 | 1.21 [1.21, 1.21] | 0.45 [0.45, 0.45] | 0.49 [0.49, 0.49] | 0.18 [0.18, 0.18] |
| standalone/blood | delay | 1 | 1 | 1.07 [1.07, 1.07] | 0.88 [0.88, 0.88] | 0.50 [0.50, 0.50] | 0.11 [0.11, 0.11] |
| standalone/next | delay | 1 | 1 | 1.19 [1.19, 1.19] | 0.82 [0.82, 0.82] | 0.13 [0.13, 0.13] | 0.10 [0.10, 0.10] |
| standalone/node | delay | 32 | 1 | 0.94 [0.94, 0.94] | 1.00 [1.00, 1.00] | 0.91 [0.91, 0.91] | 0.19 [0.19, 0.19] |
| standalone/blood | delay | 32 | 1 | 0.99 [0.99, 0.99] | 0.84 [0.84, 0.84] | 0.87 [0.87, 0.87] | 0.11 [0.11, 0.11] |
| standalone/next | delay | 32 | 1 | 2.75 [2.75, 2.75] | 0.27 [0.27, 0.27] | 0.11 [0.11, 0.11] | 0.09 [0.09, 0.09] |

Recomputed 512 timed requests in 8 blocks with 0 failures.
