# Listening Room · packaged-quick

**checked** · 2026-12-24T01:35:59.500Z · 5 base pages · 1 requested rounds · extended fixture with pair-file, pair-api, pair-react

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --engines=node,blood,standalone --quick --workloads=ssr,json --probes`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

**Exploratory run.** Small samples and fewer rounds cannot establish a performance lead.

Each p99 has fewer than ten samples in its upper tail.

## Standalone file

4183968 bytes · 2044705 bytes with gzip level 6 · SHA-256 3063e9002d513cd684c498dce18e2957c73b326005d3431709f30bb9c7e77b3d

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
| bless | clean | 1 | 2002.09 [2002.09, 2002.09] |
| bless | repeat | 1 | 921.66 [921.66, 921.66] |
| bless | edit | 1 | 875.65 [875.65, 875.65] |
| standalone | clean | 1 | 1131.81 [1131.81, 1131.81] |
| standalone | repeat | 1 | 879.73 [879.73, 879.73] |
| standalone | edit | 1 | 1057.70 [1057.70, 1057.70] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 1 | 169.78 [169.78, 169.78] | 229.14 [229.14, 229.14] | 329.40 [329.40, 329.40] | 36.60 [36.60, 36.60] | 73566 |
| node | blue-hour | 1 | 82.02 [82.02, 82.02] | 142.41 [142.41, 142.41] | 160.22 [160.22, 160.22] | 29.30 [29.30, 29.30] | 73566 |
| standalone | blue-hour | 1 | 25.12 [25.12, 25.12] | 63.66 [63.66, 63.66] | 110.61 [110.61, 110.61] | 51.00 [51.00, 51.00] | 73566 |
| blood | index | 1 | 214.64 [214.64, 214.64] | 288.89 [288.89, 288.89] | 303.99 [303.99, 303.99] | 36.10 [36.10, 36.10] | 73564 |
| node | index | 1 | 120.55 [120.55, 120.55] | 187.80 [187.80, 187.80] | 239.44 [239.44, 239.44] | 24.00 [24.00, 24.00] | 73564 |
| standalone | index | 1 | 23.04 [23.04, 23.04] | 244.66 [244.66, 244.66] | 259.75 [259.75, 259.75] | 25.10 [25.10, 25.10] | 73564 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| node | 63.44 [63.44, 63.44] | 63.44 [63.44, 63.44] | 0.00 [0.00, 0.00] | 15 |
| blood | 112.41 [112.41, 112.41] | 112.41 [112.41, 112.41] | 0.04 [0.04, 0.04] | 38 |
| standalone | 11.73 [11.73, 11.73] | 11.73 [11.73, 11.73] | 0.02 [0.02, 0.02] | 10 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| json | 1 | blood | 0.768 / 1.568 / 2.047 | 0.860 / 1.686 / 2.262 | 990 [990, 990] | 123.75 | 599.23 | 0 / 64 | 0 | 0 |
| json | 1 | node | 0.621 / 1.968 / 44.552 | 0.751 / 2.185 / 44.715 | 606 [606, 606] | 72.94 | 499.67 | 0 / 64 | 0 | 0 |
| json | 1 | standalone | 0.453 / 0.936 / 2.762 | 0.542 / 1.026 / 2.805 | 1523 [1523, 1523] | 12.72 | 206.74 | 0 / 64 | 0 | 0 |
| json | 32 | blood | 2.021 / 3.468 / 3.475 | 2.033 / 3.478 / 3.485 | 11138 [11138, 11138] | 129.59 | 182.04 | 0 / 64 | 0 | 0 |
| json | 32 | node | 3.759 / 7.345 / 8.076 | 3.770 / 7.370 / 8.486 | 5377 [5377, 5377] | 75.88 | 135.44 | 0 / 64 | 0 | 0 |
| json | 32 | standalone | 1.493 / 2.073 / 2.167 | 1.503 / 2.081 / 2.175 | 14959 [14959, 14959] | 13.95 | 53.01 | 0 / 64 | 0 | 0 |
| pair-api | 1 | blood | 0.908 / 3.727 / 14.182 | 1.055 / 3.867 / 14.336 | 574 [574, 574] | 124.33 | 690.95 | 0 / 64 | 0 | 0 |
| pair-api | 1 | node | 0.921 / 6.740 / 11.162 | 0.998 / 6.825 / 11.262 | 555 [555, 555] | 73.84 | 722.81 | 0 / 64 | 0 | 0 |
| pair-api | 1 | standalone | 0.468 / 1.185 / 1.415 | 0.527 / 1.408 / 3.043 | 1425 [1425, 1425] | 12.72 | 178.02 | 0 / 64 | 0 | 0 |
| pair-api | 32 | blood | 2.406 / 4.191 / 4.233 | 2.415 / 4.216 / 4.245 | 9737 [9737, 9737] | 130.95 | 103.71 | 0 / 64 | 0 | 0 |
| pair-api | 32 | node | 2.299 / 3.245 / 4.103 | 2.321 / 3.256 / 4.115 | 10688 [10688, 10688] | 76.17 | 95.41 | 0 / 64 | 0 | 0 |
| pair-api | 32 | standalone | 2.911 / 5.746 / 5.782 | 2.927 / 5.754 / 5.790 | 8994 [8994, 8994] | 14.00 | 57.89 | 0 / 64 | 0 | 0 |
| pair-file | 1 | blood | 0.111 / 0.640 / 1.880 | 0.142 / 0.687 / 1.930 | 3615 [3615, 3615] | 123.78 | 27.23 | 0 / 64 | 0 | 0 |
| pair-file | 1 | node | 0.386 / 0.847 / 1.149 | 0.509 / 1.054 / 1.417 | 1623 [1623, 1623] | 73.33 | 260.28 | 0 / 64 | 0 | 0 |
| pair-file | 1 | standalone | 0.112 / 0.641 / 0.920 | 0.150 / 0.668 / 0.944 | 4097 [4097, 4097] | 12.72 | 20.59 | 0 / 64 | 0 | 0 |
| pair-file | 32 | blood | 2.107 / 4.241 / 4.638 | 2.116 / 4.251 / 4.652 | 11279 [11279, 11279] | 129.63 | 11.83 | 0 / 64 | 0 | 0 |
| pair-file | 32 | node | 3.490 / 6.119 / 6.335 | 3.514 / 6.129 / 6.404 | 6493 [6493, 6493] | 76.05 | 139.80 | 0 / 64 | 0 | 0 |
| pair-file | 32 | standalone | 1.168 / 2.297 / 2.832 | 1.177 / 2.308 / 2.839 | 20721 [20721, 20721] | 14.00 | 9.55 | 0 / 64 | 0 | 0 |
| pair-react | 1 | blood | 0.869 / 1.874 / 19.863 | 0.956 / 1.944 / 19.966 | 722 [722, 722] | 124.98 | 568.04 | 0 / 64 | 0 | 0 |
| pair-react | 1 | node | 0.722 / 1.881 / 2.516 | 0.817 / 2.012 / 3.209 | 936 [936, 936] | 74.06 | 621.34 | 0 / 64 | 0 | 0 |
| pair-react | 1 | standalone | 0.581 / 1.940 / 3.758 | 0.651 / 2.010 / 3.841 | 1082 [1082, 1082] | 13.14 | 247.82 | 0 / 64 | 0 | 0 |
| pair-react | 32 | blood | 3.534 / 9.977 / 10.040 | 3.550 / 9.988 / 10.057 | 4616 [4616, 4616] | 131.30 | 223.03 | 0 / 64 | 0 | 0 |
| pair-react | 32 | node | 2.831 / 4.007 / 5.162 | 2.852 / 4.104 / 5.183 | 7402 [7402, 7402] | 76.86 | 107.14 | 0 / 64 | 0 | 0 |
| pair-react | 32 | standalone | 2.191 / 4.124 / 4.195 | 2.198 / 4.130 / 4.202 | 11372 [11372, 11372] | 14.69 | 82.57 | 0 / 64 | 0 | 0 |
| ssr | 1 | blood | 0.778 / 1.588 / 51.381 | 0.838 / 1.685 / 51.514 | 569 [569, 569] | 122.66 | 785.72 | 0 / 64 | 0 | 0 |
| ssr | 1 | node | 0.416 / 1.353 / 1.453 | 0.500 / 1.501 / 1.683 | 1416 [1416, 1416] | 71.89 | 544.77 | 0 / 64 | 0 | 0 |
| ssr | 1 | standalone | 0.924 / 1.422 / 1.999 | 1.004 / 1.591 / 2.032 | 870 [870, 870] | 12.70 | 580.44 | 0 / 64 | 0 | 0 |
| ssr | 32 | blood | 4.660 / 5.898 / 6.258 | 4.674 / 5.910 / 6.277 | 5790 [5790, 5790] | 128.27 | 203.15 | 0 / 64 | 0 | 0 |
| ssr | 32 | node | 2.603 / 5.836 / 5.962 | 2.621 / 5.847 / 5.973 | 7217 [7217, 7217] | 75.69 | 225.96 | 0 / 64 | 0 | 0 |
| ssr | 32 | standalone | 7.361 / 8.241 / 8.523 | 7.418 / 8.302 / 8.590 | 3807 [3807, 3807] | 13.92 | 272.27 | 0 / 64 | 0 | 0 |

## Matched rounds

Each ratio divides the first engine by the second in the same round. Higher throughput and lower latency, CPU and RSS are favorable. Pairs with request errors are excluded.

| Pair | Workload | Clients | Rounds | Throughput | Completion p95 | CPU | RSS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood/node | ssr | 1 | 1 | 0.40 [0.40, 0.40] | 1.12 [1.12, 1.12] | 1.44 [1.44, 1.44] | 1.71 [1.71, 1.71] |
| blood/node | json | 1 | 1 | 1.64 [1.64, 1.64] | 0.77 [0.77, 0.77] | 1.20 [1.20, 1.20] | 1.70 [1.70, 1.70] |
| blood/node | pair-file | 1 | 1 | 2.23 [2.23, 2.23] | 0.65 [0.65, 0.65] | 0.10 [0.10, 0.10] | 1.69 [1.69, 1.69] |
| blood/node | pair-api | 1 | 1 | 1.03 [1.03, 1.03] | 0.57 [0.57, 0.57] | 0.96 [0.96, 0.96] | 1.68 [1.68, 1.68] |
| blood/node | pair-react | 1 | 1 | 0.77 [0.77, 0.77] | 0.97 [0.97, 0.97] | 0.91 [0.91, 0.91] | 1.69 [1.69, 1.69] |
| blood/node | ssr | 32 | 1 | 0.80 [0.80, 0.80] | 1.01 [1.01, 1.01] | 0.90 [0.90, 0.90] | 1.69 [1.69, 1.69] |
| blood/node | json | 32 | 1 | 2.07 [2.07, 2.07] | 0.47 [0.47, 0.47] | 1.34 [1.34, 1.34] | 1.71 [1.71, 1.71] |
| blood/node | pair-file | 32 | 1 | 1.74 [1.74, 1.74] | 0.69 [0.69, 0.69] | 0.08 [0.08, 0.08] | 1.70 [1.70, 1.70] |
| blood/node | pair-api | 32 | 1 | 0.91 [0.91, 0.91] | 1.29 [1.29, 1.29] | 1.09 [1.09, 1.09] | 1.72 [1.72, 1.72] |
| blood/node | pair-react | 32 | 1 | 0.62 [0.62, 0.62] | 2.43 [2.43, 2.43] | 2.08 [2.08, 2.08] | 1.71 [1.71, 1.71] |
| standalone/node | ssr | 1 | 1 | 0.61 [0.61, 0.61] | 1.06 [1.06, 1.06] | 1.07 [1.07, 1.07] | 0.18 [0.18, 0.18] |
| standalone/blood | ssr | 1 | 1 | 1.53 [1.53, 1.53] | 0.94 [0.94, 0.94] | 0.74 [0.74, 0.74] | 0.10 [0.10, 0.10] |
| standalone/node | json | 1 | 1 | 2.51 [2.51, 2.51] | 0.47 [0.47, 0.47] | 0.41 [0.41, 0.41] | 0.17 [0.17, 0.17] |
| standalone/blood | json | 1 | 1 | 1.54 [1.54, 1.54] | 0.61 [0.61, 0.61] | 0.35 [0.35, 0.35] | 0.10 [0.10, 0.10] |
| standalone/node | pair-file | 1 | 1 | 2.53 [2.53, 2.53] | 0.63 [0.63, 0.63] | 0.08 [0.08, 0.08] | 0.17 [0.17, 0.17] |
| standalone/blood | pair-file | 1 | 1 | 1.13 [1.13, 1.13] | 0.97 [0.97, 0.97] | 0.76 [0.76, 0.76] | 0.10 [0.10, 0.10] |
| standalone/node | pair-api | 1 | 1 | 2.57 [2.57, 2.57] | 0.21 [0.21, 0.21] | 0.25 [0.25, 0.25] | 0.17 [0.17, 0.17] |
| standalone/blood | pair-api | 1 | 1 | 2.48 [2.48, 2.48] | 0.36 [0.36, 0.36] | 0.26 [0.26, 0.26] | 0.10 [0.10, 0.10] |
| standalone/node | pair-react | 1 | 1 | 1.16 [1.16, 1.16] | 1.00 [1.00, 1.00] | 0.40 [0.40, 0.40] | 0.18 [0.18, 0.18] |
| standalone/blood | pair-react | 1 | 1 | 1.50 [1.50, 1.50] | 1.03 [1.03, 1.03] | 0.44 [0.44, 0.44] | 0.11 [0.11, 0.11] |
| standalone/node | ssr | 32 | 1 | 0.53 [0.53, 0.53] | 1.42 [1.42, 1.42] | 1.20 [1.20, 1.20] | 0.18 [0.18, 0.18] |
| standalone/blood | ssr | 32 | 1 | 0.66 [0.66, 0.66] | 1.40 [1.40, 1.40] | 1.34 [1.34, 1.34] | 0.11 [0.11, 0.11] |
| standalone/node | json | 32 | 1 | 2.78 [2.78, 2.78] | 0.28 [0.28, 0.28] | 0.39 [0.39, 0.39] | 0.18 [0.18, 0.18] |
| standalone/blood | json | 32 | 1 | 1.34 [1.34, 1.34] | 0.60 [0.60, 0.60] | 0.29 [0.29, 0.29] | 0.11 [0.11, 0.11] |
| standalone/node | pair-file | 32 | 1 | 3.19 [3.19, 3.19] | 0.38 [0.38, 0.38] | 0.07 [0.07, 0.07] | 0.18 [0.18, 0.18] |
| standalone/blood | pair-file | 32 | 1 | 1.84 [1.84, 1.84] | 0.54 [0.54, 0.54] | 0.81 [0.81, 0.81] | 0.11 [0.11, 0.11] |
| standalone/node | pair-api | 32 | 1 | 0.84 [0.84, 0.84] | 1.77 [1.77, 1.77] | 0.61 [0.61, 0.61] | 0.18 [0.18, 0.18] |
| standalone/blood | pair-api | 32 | 1 | 0.92 [0.92, 0.92] | 1.36 [1.36, 1.36] | 0.56 [0.56, 0.56] | 0.11 [0.11, 0.11] |
| standalone/node | pair-react | 32 | 1 | 1.54 [1.54, 1.54] | 1.01 [1.01, 1.01] | 0.77 [0.77, 0.77] | 0.19 [0.19, 0.19] |
| standalone/blood | pair-react | 32 | 1 | 2.46 [2.46, 2.46] | 0.41 [0.41, 0.41] | 0.37 [0.37, 0.37] | 0.11 [0.11, 0.11] |

Recomputed 1920 timed requests in 30 blocks with 0 failures.
