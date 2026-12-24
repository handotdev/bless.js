# Listening Room · release-scale

**checked** · 2026-12-24T06:13:31.125Z · 1000 base pages · 6 requested rounds

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --engines=node,blood,standalone --pages=1000 --workloads=ssr,json --rounds=6 --warmup=384 --samples=10000`. Every run gets a new directory.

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
| bless | clean | 6 | 1444.94 [1188.63, 2022.39] |
| bless | repeat | 6 | 1409.71 [1211.96, 1491.48] |
| bless | edit | 6 | 1734.32 [1620.66, 1853.69] |
| standalone | clean | 6 | 6299.29 [5842.71, 6902.80] |
| standalone | repeat | 6 | 6057.59 [5522.05, 6560.65] |
| standalone | edit | 6 | 6550.49 [5984.44, 7223.77] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 6 | 1227.35 [1015.58, 1540.88] | 1261.47 [1039.32, 1597.73] | 1300.21 [1079.37, 1628.62] | 30.35 [25.70, 40.90] | 73566 |
| node | blue-hour | 6 | 1186.79 [1022.77, 1886.65] | 1219.70 [1046.25, 1919.49] | 1255.51 [1091.19, 1949.59] | 35.65 [22.50, 44.60] | 73566 |
| standalone | blue-hour | 6 | 49.10 [46.16, 59.12] | 64.40 [57.93, 90.12] | 103.81 [97.41, 136.43] | 31.40 [21.30, 40.40] | 73566 |
| blood | index | 6 | 1160.25 [1053.56, 1851.87] | 1194.93 [1083.26, 1885.43] | 1225.20 [1114.63, 1917.11] | 27.05 [24.40, 41.70] | 73564 |
| node | index | 6 | 1123.47 [980.93, 1972.76] | 1179.36 [1001.13, 2012.63] | 1203.94 [1043.00, 2044.43] | 27.65 [24.90, 33.40] | 73564 |
| standalone | index | 6 | 49.80 [46.67, 72.51] | 64.48 [56.36, 100.38] | 106.61 [97.12, 143.16] | 24.75 [22.50, 36.30] | 73564 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| node | 77.63 [76.17, 79.27] | 77.63 [76.17, 79.27] | 0.03 [0.01, 0.05] | 15 |
| blood | 144.12 [143.36, 145.27] | 144.12 [143.36, 145.27] | 0.12 [0.09, 0.14] | 38 |
| standalone | 27.01 [26.80, 27.69] | 27.01 [26.80, 27.69] | 0.02 [0.01, 0.03] | 10 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| json | 1 | blood | 0.068 / 0.110 / 0.184 | 0.077 / 0.123 / 0.203 | 11053 [6260, 11863] | 213.46 | 67.39 | 0 / 60000 | 0 | 0 |
| json | 1 | node | 0.055 / 0.077 / 0.135 | 0.065 / 0.089 / 0.153 | 13729 [9698, 14715] | 146.72 | 47.60 | 0 / 60000 | 0 | 0 |
| json | 1 | standalone | 0.092 / 0.111 / 0.143 | 0.101 / 0.122 / 0.160 | 9210 [8576, 9627] | 33.38 | 68.59 | 0 / 60000 | 0 | 0 |
| json | 32 | blood | 0.897 / 2.233 / 3.175 | 0.905 / 2.244 / 3.184 | 27766 [26389, 38130] | 208.19 | 61.78 | 0 / 60000 | 0 | 0 |
| json | 32 | node | 0.935 / 1.881 / 2.716 | 0.943 / 1.890 / 2.737 | 30010 [25423, 40020] | 135.33 | 45.51 | 0 / 60000 | 0 | 0 |
| json | 32 | standalone | 1.241 / 1.563 / 1.741 | 1.249 / 1.572 / 1.749 | 24531 [23992, 24876] | 30.66 | 51.83 | 0 / 60000 | 0 | 0 |
| ssr | 1 | blood | 0.088 / 0.162 / 0.402 | 0.099 / 0.176 / 0.421 | 8106 [6050, 9567] | 212.71 | 99.54 | 0 / 60000 | 0 | 0 |
| ssr | 1 | node | 0.073 / 0.125 / 0.310 | 0.083 / 0.138 / 0.321 | 9537 [4760, 10551] | 139.59 | 78.81 | 0 / 60000 | 0 | 0 |
| ssr | 1 | standalone | 0.278 / 0.366 / 0.489 | 0.287 / 0.382 / 0.512 | 3089 [2698, 3237] | 33.37 | 261.92 | 0 / 60000 | 0 | 0 |
| ssr | 32 | blood | 1.129 / 2.200 / 3.379 | 1.137 / 2.208 / 3.388 | 24966 [23452, 26949] | 213.13 | 65.80 | 0 / 60000 | 0 | 0 |
| ssr | 32 | node | 1.240 / 2.117 / 2.732 | 1.247 / 2.125 / 2.742 | 23599 [20920, 25893] | 142.66 | 54.05 | 0 / 60000 | 0 | 0 |
| ssr | 32 | standalone | 7.103 / 8.421 / 8.863 | 7.112 / 8.431 / 8.874 | 4386 [4292, 4402] | 33.80 | 241.54 | 0 / 60000 | 0 | 0 |

## Matched rounds

Each ratio divides the first engine by the second in the same round. Higher throughput and lower latency, CPU and RSS are favorable. Pairs with request errors are excluded.

| Pair | Workload | Clients | Rounds | Throughput | Completion p95 | CPU | RSS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood/node | ssr | 1 | 6 | 0.90 [0.57, 1.29] | 1.08 [0.60, 3.17] | 1.16 [0.93, 1.61] | 1.55 [1.47, 1.59] |
| blood/node | json | 1 | 6 | 0.78 [0.52, 0.86] | 1.46 [1.10, 3.80] | 1.37 [1.23, 1.72] | 1.48 [1.40, 1.51] |
| blood/node | ssr | 32 | 6 | 1.06 [1.00, 1.12] | 0.99 [0.89, 1.15] | 1.24 [1.14, 1.31] | 1.50 [1.28, 1.53] |
| blood/node | json | 32 | 6 | 0.98 [0.81, 1.05] | 1.06 [1.02, 1.82] | 1.32 [1.21, 1.58] | 1.55 [1.27, 1.63] |
| standalone/node | ssr | 1 | 6 | 0.31 [0.30, 0.57] | 2.77 [1.32, 4.86] | 3.49 [2.14, 4.33] | 0.24 [0.21, 0.28] |
| standalone/blood | ssr | 1 | 6 | 0.38 [0.34, 0.53] | 2.40 [1.08, 4.40] | 2.67 [2.18, 3.77] | 0.16 [0.14, 0.18] |
| standalone/node | json | 1 | 6 | 0.68 [0.58, 0.89] | 1.35 [0.92, 1.83] | 1.47 [1.00, 2.06] | 0.23 [0.21, 0.26] |
| standalone/blood | json | 1 | 6 | 0.84 [0.75, 1.38] | 1.00 [0.33, 1.23] | 1.01 [0.70, 1.40] | 0.16 [0.14, 0.17] |
| standalone/node | ssr | 32 | 6 | 0.19 [0.17, 0.21] | 3.95 [3.27, 4.15] | 4.57 [4.20, 5.56] | 0.24 [0.21, 0.24] |
| standalone/blood | ssr | 32 | 6 | 0.18 [0.16, 0.19] | 3.86 [3.42, 4.20] | 3.73 [3.34, 4.48] | 0.16 [0.15, 0.16] |
| standalone/node | json | 32 | 6 | 0.81 [0.62, 0.96] | 0.87 [0.68, 1.16] | 1.27 [0.81, 1.91] | 0.23 [0.19, 0.24] |
| standalone/blood | json | 32 | 6 | 0.88 [0.65, 0.93] | 0.74 [0.51, 1.06] | 0.89 [0.67, 1.37] | 0.15 [0.14, 0.15] |

Recomputed 720000 timed requests in 72 blocks with 0 failures.
