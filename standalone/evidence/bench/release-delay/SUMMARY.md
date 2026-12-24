# Listening Room · release-delay

**checked** · 2026-12-24T05:58:50.021Z · 100 base pages · 5 requested rounds · extended fixture with delay

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Next 16.5.3 (internal React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --engines=node,blood,standalone,next --only=http --workloads=delay --delay-ms=10 --rounds=5 --samples=512 --warmup=64`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

**Exploratory run.** Small samples and fewer rounds cannot establish a performance lead.

Each p99 has fewer than ten samples in its upper tail.

## Standalone file

4308368 bytes · 2063566 bytes with gzip level 6 · SHA-256 7c80414f5462bfc0d59345d90c14cf81810d2b57a3c1b2a97ae5cd18f6cbedec

| Component | Bytes |
| --- | --- |
| Reusable host | 3480976 |
| routes | 17198 |
| server | 336542 |
| licenses | 93796 |
| assets | 275489 |
| compressed | 76425 |

The host size includes its native libraries. Package metadata, framing and final signing also affect the executable size.

## Production build

Wall time includes strict type checking. Direct Node and Blood with Node use the same ordinary Bless build. These are setup timings only.

| Target | Stage | Samples | ms |
| --- | --- | --- | --- |
| bless | clean | 1 | 1775.55 [1775.55, 1775.55] |
| standalone | clean | 1 | 2068.46 [2068.46, 2068.46] |
| next | clean | 1 | 5895.59 [5895.59, 5895.59] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 1 | 282.23 [282.23, 282.23] | 314.07 [314.07, 314.07] | 349.52 [349.52, 349.52] | 36.50 [36.50, 36.50] | 73566 |
| next | blue-hour | 1 | 182.71 [182.71, 182.71] | 390.99 [390.99, 390.99] | 427.72 [427.72, 427.72] | 50.50 [50.50, 50.50] | 140865 |
| node | blue-hour | 1 | 180.34 [180.34, 180.34] | 200.98 [200.98, 200.98] | 246.88 [246.88, 246.88] | 30.70 [30.70, 30.70] | 73566 |
| standalone | blue-hour | 1 | 34.49 [34.49, 34.49] | 55.96 [55.96, 55.96] | 80.39 [80.39, 80.39] | 23.00 [23.00, 23.00] | 73566 |
| blood | index | 1 | 218.45 [218.45, 218.45] | 305.57 [305.57, 305.57] | 315.52 [315.52, 315.52] | 50.90 [50.90, 50.90] | 73564 |
| next | index | 1 | 182.67 [182.67, 182.67] | 378.08 [378.08, 378.08] | 416.97 [416.97, 416.97] | 28.60 [28.60, 28.60] | 140865 |
| node | index | 1 | 156.28 [156.28, 156.28] | 188.45 [188.45, 188.45] | 231.92 [231.92, 231.92] | 23.40 [23.40, 23.40] | 73564 |
| standalone | index | 1 | 27.53 [27.53, 27.53] | 52.19 [52.19, 52.19] | 81.92 [81.92, 81.92] | 24.90 [24.90, 24.90] | 73564 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| node | 65.58 [64.91, 66.48] | 65.58 [64.91, 66.48] | 0.02 [0.02, 0.03] | 15 |
| blood | 114.83 [114.66, 115.69] | 114.88 [114.70, 115.69] | 0.12 [0.11, 0.16] | 38 |
| standalone | 13.34 [13.28, 13.36] | 13.34 [13.28, 13.36] | 0.01 [0.01, 0.02] | 10 |
| next | 80.66 [79.52, 81.66] | 102.98 [102.59, 103.53] | 3.01 [2.22, 9.45] | 15 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| delay | 1 | blood | 12.364 / 26.378 / 34.051 | 12.459 / 26.685 / 34.816 | 66 [63, 81] | 126.22 | 1157.35 | 0 / 2560 | 0 | 0 |
| delay | 1 | next | 15.457 / 24.570 / 30.707 | 15.579 / 24.642 / 30.800 | 60 [56, 76] | 171.23 | 3677.52 | 0 / 2560 | 0 | 0 |
| delay | 1 | node | 12.362 / 20.352 / 25.053 | 12.446 / 20.416 / 25.110 | 70 [70, 86] | 76.16 | 1069.35 | 0 / 2560 | 0 | 0 |
| delay | 1 | standalone | 11.681 / 17.188 / 24.918 | 11.750 / 17.333 / 25.080 | 80 [61, 82] | 14.66 | 601.96 | 0 / 2560 | 0 | 0 |
| delay | 32 | blood | 13.087 / 16.534 / 18.552 | 13.129 / 16.570 / 18.576 | 2283 [1868, 2499] | 134.52 | 374.57 | 0 / 2560 | 0 | 0 |
| delay | 32 | next | 51.682 / 67.996 / 82.302 | 51.709 / 68.019 / 82.466 | 607 [467, 723] | 208.06 | 2232.49 | 0 / 2560 | 0 | 0 |
| delay | 32 | node | 15.501 / 20.837 / 21.216 | 15.558 / 20.865 / 21.313 | 1943 [1896, 2656] | 83.61 | 326.47 | 0 / 2560 | 0 | 0 |
| delay | 32 | standalone | 20.870 / 27.663 / 29.860 | 20.894 / 27.686 / 29.868 | 1447 [1327, 1743] | 15.98 | 340.63 | 0 / 2560 | 0 | 0 |

## Matched rounds

Each ratio divides the first engine by the second in the same round. Higher throughput and lower latency, CPU and RSS are favorable. Pairs with request errors are excluded.

| Pair | Workload | Clients | Rounds | Throughput | Completion p95 | CPU | RSS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood/node | delay | 1 | 5 | 0.94 [0.87, 0.95] | 1.24 [1.19, 1.34] | 1.15 [1.04, 1.32] | 1.64 [1.61, 1.69] |
| blood/node | delay | 32 | 5 | 0.97 [0.93, 1.27] | 0.98 [0.64, 1.16] | 1.15 [1.00, 1.49] | 1.64 [1.59, 1.74] |
| standalone/node | delay | 1 | 5 | 1.13 [0.71, 1.18] | 0.76 [0.66, 2.28] | 0.61 [0.47, 1.19] | 0.19 [0.19, 0.20] |
| standalone/blood | delay | 1 | 5 | 1.22 [0.75, 1.29] | 0.63 [0.51, 1.84] | 0.52 [0.42, 0.90] | 0.12 [0.12, 0.12] |
| standalone/next | delay | 1 | 5 | 1.09 [0.97, 1.43] | 0.90 [0.48, 1.12] | 0.15 [0.11, 0.22] | 0.09 [0.06, 0.09] |
| standalone/node | delay | 32 | 5 | 0.70 [0.54, 0.81] | 1.48 [1.00, 2.01] | 1.04 [0.77, 2.17] | 0.19 [0.19, 0.21] |
| standalone/blood | delay | 32 | 5 | 0.64 [0.58, 0.81] | 1.67 [1.02, 2.05] | 0.87 [0.70, 1.64] | 0.12 [0.12, 0.12] |
| standalone/next | delay | 32 | 5 | 2.38 [1.84, 2.90] | 0.40 [0.24, 0.61] | 0.15 [0.12, 0.16] | 0.08 [0.06, 0.08] |

Recomputed 20480 timed requests in 40 blocks with 0 failures.
