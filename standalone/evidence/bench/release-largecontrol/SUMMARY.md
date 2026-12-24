# Listening Room · release-largecontrol

**checked** · 2026-12-24T06:19:24.668Z · 1000 base pages · 5 requested rounds · tuned standalone with 8 workers

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Next 16.5.3 (internal React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --engines=node,blood,standalone,next --pages=1000 --workers=8 --workloads=ssr,json --rounds=5 --warmup=384 --samples=10000`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

## Standalone file

5482336 bytes · 2214225 bytes with gzip level 6 · SHA-256 d5ddfd053ffe5066fa83cacec8dbf99717eb1b6bc4ffcb6f18e5170b56c1f7ed

| Component | Bytes |
| --- | --- |
| Reusable host | 3480976 |
| routes | 160156 |
| server | 1039638 |
| licenses | 93796 |
| assets | 577551 |
| compressed | 95500 |

The host size includes its native libraries. Package metadata, framing and final signing also affect the executable size.

## Production build

Wall time includes strict type checking. Direct Node and Blood with Node use the same ordinary Bless build.

| Target | Stage | Samples | ms |
| --- | --- | --- | --- |
| bless | clean | 5 | 3249.40 [1483.19, 4903.17] |
| bless | repeat | 5 | 2417.22 [1201.87, 4654.54] |
| bless | edit | 5 | 3059.05 [1467.70, 7096.14] |
| standalone | clean | 5 | 7865.19 [6084.21, 11658.34] |
| standalone | repeat | 5 | 6776.69 [5924.56, 10073.80] |
| standalone | edit | 5 | 7183.67 [5917.80, 11376.43] |
| next | clean | 5 | 20361.80 [18366.25, 35207.51] |
| next | repeat | 5 | 20674.78 [18363.40, 24132.82] |
| next | edit | 5 | 23839.15 [21307.56, 27410.41] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 5 | 1839.89 [1136.53, 2120.90] | 1882.56 [1173.72, 2202.57] | 1916.38 [1213.43, 2239.80] | 30.00 [26.60, 36.70] | 73566 |
| next | blue-hour | 5 | 383.06 [158.19, 562.60] | 2715.44 [1107.50, 3224.40] | 2784.93 [1148.69, 3291.12] | 47.40 [40.00, 49.40] | 141169 |
| node | blue-hour | 5 | 2068.45 [1591.32, 2187.91] | 2126.83 [1629.36, 2321.23] | 2170.15 [1677.58, 2364.96] | 29.00 [23.90, 36.70] | 73566 |
| standalone | blue-hour | 5 | 104.88 [86.27, 116.87] | 130.44 [109.34, 148.91] | 178.35 [150.78, 181.76] | 35.60 [26.90, 63.60] | 73566 |
| blood | index | 5 | 2103.93 [2045.56, 2247.16] | 2159.63 [2094.76, 2336.92] | 2203.00 [2127.34, 2375.75] | 38.80 [31.10, 50.70] | 73564 |
| next | index | 5 | 354.26 [307.71, 411.37] | 2466.10 [1817.81, 2822.34] | 2504.66 [1861.95, 2869.29] | 38.90 [31.80, 48.50] | 141169 |
| node | index | 5 | 2171.12 [1806.87, 2364.67] | 2312.50 [1892.79, 2467.55] | 2365.32 [1932.12, 2559.35] | 27.50 [22.70, 33.00] | 73564 |
| standalone | index | 5 | 104.91 [96.02, 199.86] | 128.17 [110.57, 222.74] | 175.74 [159.28, 257.95] | 28.50 [25.70, 31.70] | 73564 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| node | 78.88 [78.41, 80.89] | 78.88 [78.41, 79.41] | 0.02 [0.01, 0.04] | 15 |
| blood | 145.22 [140.86, 146.38] | 145.22 [140.83, 146.38] | 0.13 [0.09, 0.16] | 38 |
| standalone | 134.11 [125.81, 143.20] | 134.11 [125.81, 143.20] | 0.01 [0.01, 0.02] | 24 |
| next | 79.30 [78.88, 80.22] | 159.89 [136.53, 162.89] | 55.85 [45.15, 60.88] | 15 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| json | 1 | blood | 0.069 / 0.115 / 0.181 | 0.078 / 0.129 / 0.196 | 10879 [2156, 11645] | 197.08 | 75.62 | 0 / 50000 | 0 | 0 |
| json | 1 | next | 0.233 / 0.436 / 1.214 | 0.252 / 0.473 / 1.254 | 3296 [567, 3682] | 445.06 | 342.34 | 0 / 50000 | 0 | 0 |
| json | 1 | node | 0.057 / 0.115 / 0.300 | 0.067 / 0.129 / 0.325 | 11741 [4711, 12959] | 129.75 | 60.93 | 0 / 50000 | 0 | 0 |
| json | 1 | standalone | 0.216 / 0.483 / 1.382 | 0.238 / 0.531 / 1.431 | 3615 [2480, 8584] | 173.77 | 150.01 | 0 / 50000 | 0 | 0 |
| json | 32 | blood | 1.081 / 2.203 / 3.072 | 1.090 / 2.214 / 3.081 | 26831 [6928, 37383] | 196.48 | 70.48 | 0 / 50000 | 0 | 0 |
| json | 32 | next | 6.957 / 18.402 / 34.446 | 6.979 / 18.491 / 34.566 | 3461 [946, 5793] | 388.73 | 270.69 | 0 / 50000 | 0 | 0 |
| json | 32 | node | 0.918 / 2.555 / 3.739 | 0.927 / 2.564 / 3.747 | 23609 [10581, 37345] | 148.42 | 44.54 | 0 / 50000 | 0 | 0 |
| json | 32 | standalone | 0.756 / 1.539 / 2.097 | 0.763 / 1.548 / 2.104 | 34825 [7534, 38382] | 134.28 | 88.00 | 0 / 50000 | 0 | 0 |
| ssr | 1 | blood | 0.100 / 0.188 / 0.397 | 0.110 / 0.204 / 0.421 | 7289 [1510, 8997] | 187.09 | 120.37 | 0 / 50000 | 0 | 0 |
| ssr | 1 | next | 3.014 / 13.601 / 60.443 | 3.123 / 13.970 / 61.133 | 183 [143, 933] | 445.06 | 2795.77 | 0 / 50000 | 0 | 0 |
| ssr | 1 | node | 0.078 / 0.200 / 0.444 | 0.088 / 0.219 / 0.473 | 7343 [1593, 9274] | 117.31 | 93.90 | 0 / 50000 | 0 | 0 |
| ssr | 1 | standalone | 0.698 / 0.955 / 2.164 | 0.736 / 1.011 / 2.203 | 1373 [911, 2732] | 173.77 | 546.65 | 0 / 50000 | 0 | 0 |
| ssr | 32 | blood | 1.169 / 2.315 / 3.117 | 1.179 / 2.326 / 3.126 | 23907 [4382, 27039] | 216.17 | 71.04 | 0 / 50000 | 0 | 0 |
| ssr | 32 | next | 48.180 / 145.507 / 234.752 | 48.220 / 145.534 / 234.801 | 516 [333, 1419] | 460.42 | 1488.67 | 0 / 50000 | 0 | 0 |
| ssr | 32 | node | 1.336 / 2.593 / 4.414 | 1.344 / 2.613 / 4.429 | 20524 [6781, 24184] | 143.39 | 64.08 | 0 / 50000 | 0 | 0 |
| ssr | 32 | standalone | 1.162 / 3.091 / 4.694 | 1.172 / 3.103 / 4.703 | 22002 [3897, 28095] | 173.77 | 315.56 | 0 / 50000 | 0 | 0 |

## Matched rounds

Each ratio divides the first engine by the second in the same round. Higher throughput and lower latency, CPU and RSS are favorable. Pairs with request errors are excluded.

| Pair | Workload | Clients | Rounds | Throughput | Completion p95 | CPU | RSS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood/node | ssr | 1 | 5 | 0.95 [0.34, 1.04] | 1.02 [0.78, 2.26] | 1.21 [1.07, 2.48] | 1.57 [1.25, 1.61] |
| blood/node | json | 1 | 5 | 0.85 [0.42, 0.99] | 1.27 [0.93, 2.22] | 1.21 [1.06, 2.23] | 1.48 [1.30, 1.57] |
| blood/node | ssr | 32 | 5 | 1.09 [0.49, 1.16] | 0.92 [0.85, 3.79] | 1.31 [1.11, 1.43] | 1.51 [1.23, 1.51] |
| blood/node | json | 32 | 5 | 1.00 [0.56, 1.14] | 1.02 [0.86, 2.37] | 1.35 [1.16, 1.58] | 1.51 [1.24, 1.62] |
| standalone/node | ssr | 1 | 5 | 0.29 [0.12, 0.64] | 3.09 [1.35, 5.60] | 3.02 [2.67, 9.16] | 1.28 [0.56, 1.63] |
| standalone/blood | ssr | 1 | 5 | 0.37 [0.15, 0.68] | 2.30 [1.33, 7.15] | 2.56 [2.22, 7.20] | 0.82 [0.45, 1.02] |
| standalone/next | ssr | 1 | 5 | 5.60 [2.73, 9.57] | 0.12 [0.04, 0.27] | 0.23 [0.20, 0.27] | 0.42 [0.21, 0.44] |
| standalone/node | json | 1 | 5 | 0.56 [0.30, 0.72] | 1.56 [1.15, 4.16] | 1.89 [1.15, 3.05] | 1.11 [0.62, 1.51] |
| standalone/blood | json | 1 | 5 | 0.75 [0.31, 1.23] | 1.14 [0.68, 4.49] | 1.07 [0.85, 2.88] | 0.75 [0.47, 0.97] |
| standalone/next | json | 1 | 5 | 2.60 [0.67, 4.69] | 0.31 [0.20, 2.14] | 0.23 [0.20, 0.55] | 0.36 [0.22, 0.43] |
| standalone/node | ssr | 32 | 5 | 1.07 [0.44, 1.16] | 1.19 [0.97, 4.61] | 5.29 [4.15, 6.19] | 1.20 [0.83, 1.32] |
| standalone/blood | ssr | 32 | 5 | 0.92 [0.83, 1.11] | 1.22 [1.05, 1.44] | 4.44 [3.18, 5.15] | 0.80 [0.68, 0.88] |
| standalone/next | ssr | 32 | 5 | 19.80 [11.70, 42.64] | 0.09 [0.02, 0.26] | 0.23 [0.21, 0.33] | 0.36 [0.30, 0.41] |
| standalone/node | json | 32 | 5 | 1.10 [0.61, 1.48] | 0.93 [0.60, 1.19] | 2.14 [1.21, 2.60] | 1.09 [0.73, 1.29] |
| standalone/blood | json | 32 | 5 | 1.09 [0.97, 1.79] | 0.70 [0.48, 1.06] | 1.35 [0.79, 1.92] | 0.78 [0.59, 0.85] |
| standalone/next | json | 32 | 5 | 6.63 [3.90, 13.92] | 0.19 [0.06, 0.48] | 0.34 [0.20, 0.36] | 0.37 [0.28, 0.41] |

Recomputed 800000 timed requests in 80 blocks with 0 failures.
