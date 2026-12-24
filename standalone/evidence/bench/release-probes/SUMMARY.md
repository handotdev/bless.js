# Listening Room · release-probes

**checked** · 2026-12-24T05:54:34.087Z · 100 base pages · 10 requested rounds · extended fixture with pair-file, pair-api, pair-react

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --engines=node,blood,standalone --only=http --workloads=pair-file,pair-api,pair-react --rounds=10 --warmup=384 --samples=10000`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

## Standalone file

4307952 bytes · 2063701 bytes with gzip level 6 · SHA-256 ce5737c9eb5c3c904a0129bf977eea18b81de0d5e62c37b1dfa3f2e76339fdf5

| Component | Bytes |
| --- | --- |
| Reusable host | 3480976 |
| routes | 17194 |
| server | 336380 |
| licenses | 93796 |
| assets | 275241 |
| compressed | 76425 |

The host size includes its native libraries. Package metadata, framing and final signing also affect the executable size.

## Production build

Wall time includes strict type checking. Direct Node and Blood with Node use the same ordinary Bless build. These are setup timings only.

| Target | Stage | Samples | ms |
| --- | --- | --- | --- |
| bless | clean | 1 | 1635.60 [1635.60, 1635.60] |
| standalone | clean | 1 | 1595.74 [1595.74, 1595.74] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 1 | 229.00 [229.00, 229.00] | 252.33 [252.33, 252.33] | 299.59 [299.59, 299.59] | 35.20 [35.20, 35.20] | 73566 |
| node | blue-hour | 1 | 260.58 [260.58, 260.58] | 287.19 [287.19, 287.19] | 344.19 [344.19, 344.19] | 21.60 [21.60, 21.60] | 73566 |
| standalone | blue-hour | 1 | 25.01 [25.01, 25.01] | 77.46 [77.46, 77.46] | 111.16 [111.16, 111.16] | 25.50 [25.50, 25.50] | 73566 |
| blood | index | 1 | 203.00 [203.00, 203.00] | 233.16 [233.16, 233.16] | 263.29 [263.29, 263.29] | 40.60 [40.60, 40.60] | 73564 |
| node | index | 1 | 181.61 [181.61, 181.61] | 222.31 [222.31, 222.31] | 264.18 [264.18, 264.18] | 38.20 [38.20, 38.20] | 73564 |
| standalone | index | 1 | 22.05 [22.05, 22.05] | 33.19 [33.19, 33.19] | 80.26 [80.26, 80.26] | 34.50 [34.50, 34.50] | 73564 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| node | 65.58 [64.91, 66.53] | 65.58 [64.91, 66.53] | 0.02 [0.02, 0.04] | 15 |
| blood | 115.44 [114.50, 115.84] | 115.44 [114.50, 115.89] | 0.13 [0.09, 0.20] | 38 |
| standalone | 13.52 [13.48, 13.61] | 13.52 [13.48, 13.61] | 0.02 [0.01, 0.02] | 10 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| pair-api | 1 | blood | 0.082 / 0.649 / 1.518 | 0.089 / 0.675 / 1.567 | 4709 [2848, 9887] | 181.63 | 92.78 | 0 / 100000 | 0 | 0 |
| pair-api | 1 | node | 0.047 / 0.262 / 0.840 | 0.053 / 0.284 / 0.870 | 11033 [4439, 14956] | 130.04 | 48.30 | 0 / 100000 | 0 | 0 |
| pair-api | 1 | standalone | 0.092 / 0.701 / 1.450 | 0.099 / 0.736 / 1.488 | 4536 [3474, 10262] | 15.23 | 78.29 | 0 / 100000 | 0 | 0 |
| pair-api | 32 | blood | 0.881 / 3.194 / 9.856 | 0.887 / 3.204 / 9.870 | 22624 [11946, 37112] | 187.34 | 56.31 | 0 / 100000 | 0 | 0 |
| pair-api | 32 | node | 1.122 / 4.413 / 12.154 | 1.129 / 4.437 / 12.164 | 17630 [13927, 24300] | 127.66 | 42.09 | 0 / 100000 | 0 | 0 |
| pair-api | 32 | standalone | 1.194 / 2.857 / 5.497 | 1.201 / 2.867 / 5.516 | 22002 [13650, 28028] | 15.53 | 55.01 | 0 / 100000 | 0 | 0 |
| pair-file | 1 | blood | 0.025 / 0.052 / 0.209 | 0.030 / 0.059 / 0.248 | 21450 [13428, 26508] | 179.67 | 7.74 | 0 / 100000 | 0 | 0 |
| pair-file | 1 | node | 0.031 / 0.125 / 0.631 | 0.036 / 0.148 / 0.650 | 15392 [7704, 17475] | 124.03 | 24.48 | 0 / 100000 | 0 | 0 |
| pair-file | 1 | standalone | 0.026 / 0.057 / 0.197 | 0.031 / 0.066 / 0.241 | 24195 [12687, 25736] | 14.78 | 7.78 | 0 / 100000 | 0 | 0 |
| pair-file | 32 | blood | 0.622 / 1.765 / 3.621 | 0.626 / 1.775 / 3.631 | 38621 [25311, 47101] | 180.52 | 10.85 | 0 / 100000 | 0 | 0 |
| pair-file | 32 | node | 0.888 / 2.870 / 8.458 | 0.895 / 2.883 / 8.504 | 26038 [16807, 44950] | 125.05 | 27.38 | 0 / 100000 | 0 | 0 |
| pair-file | 32 | standalone | 0.618 / 2.030 / 7.257 | 0.622 / 2.043 / 7.264 | 31251 [25211, 48132] | 15.77 | 11.62 | 0 / 100000 | 0 | 0 |
| pair-react | 1 | blood | 0.088 / 0.695 / 1.508 | 0.096 / 0.736 / 1.543 | 4382 [3454, 9280] | 180.55 | 100.04 | 0 / 100000 | 0 | 0 |
| pair-react | 1 | node | 0.051 / 0.288 / 0.810 | 0.057 / 0.310 / 0.838 | 8863 [6505, 14889] | 129.76 | 63.85 | 0 / 100000 | 0 | 0 |
| pair-react | 1 | standalone | 0.188 / 0.726 / 1.443 | 0.201 / 0.766 / 1.484 | 3351 [2797, 7328] | 15.29 | 143.16 | 0 / 100000 | 0 | 0 |
| pair-react | 32 | blood | 1.087 / 3.968 / 13.420 | 1.094 / 3.979 / 13.428 | 19089 [10616, 38948] | 186.61 | 60.44 | 0 / 100000 | 0 | 0 |
| pair-react | 32 | node | 1.541 / 5.896 / 13.868 | 1.553 / 5.905 / 13.880 | 14863 [9163, 29952] | 127.61 | 55.39 | 0 / 100000 | 0 | 0 |
| pair-react | 32 | standalone | 2.370 / 7.975 / 16.293 | 2.380 / 7.993 / 16.303 | 9855 [6925, 13749] | 15.77 | 94.80 | 0 / 100000 | 0 | 0 |

## Matched rounds

Each ratio divides the first engine by the second in the same round. Higher throughput and lower latency, CPU and RSS are favorable. Pairs with request errors are excluded.

| Pair | Workload | Clients | Rounds | Throughput | Completion p95 | CPU | RSS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood/node | pair-file | 1 | 10 | 1.64 [0.84, 1.80] | 0.42 [0.23, 1.80] | 0.29 [0.19, 0.60] | 1.43 [1.19, 1.60] |
| blood/node | pair-api | 1 | 10 | 0.49 [0.25, 0.88] | 2.34 [1.23, 11.32] | 1.78 [1.20, 3.03] | 1.40 [1.33, 1.58] |
| blood/node | pair-react | 1 | 10 | 0.50 [0.28, 1.03] | 1.96 [0.54, 8.81] | 1.84 [1.16, 2.66] | 1.42 [1.20, 1.52] |
| blood/node | pair-file | 32 | 10 | 1.58 [0.64, 2.35] | 0.56 [0.31, 2.60] | 0.38 [0.22, 0.62] | 1.47 [1.38, 1.58] |
| blood/node | pair-api | 32 | 10 | 1.32 [0.54, 2.08] | 0.62 [0.28, 2.65] | 1.27 [1.01, 1.55] | 1.44 [1.30, 1.51] |
| blood/node | pair-react | 32 | 10 | 1.36 [0.58, 2.37] | 0.54 [0.30, 2.38] | 1.14 [0.81, 1.44] | 1.47 [1.34, 1.50] |
| standalone/node | pair-file | 1 | 10 | 1.49 [0.80, 3.34] | 0.53 [0.19, 1.09] | 0.31 [0.14, 0.49] | 0.13 [0.09, 0.19] |
| standalone/blood | pair-file | 1 | 10 | 0.96 [0.59, 1.92] | 1.24 [0.36, 2.63] | 1.08 [0.57, 1.32] | 0.09 [0.07, 0.12] |
| standalone/node | pair-api | 1 | 10 | 0.57 [0.31, 1.48] | 1.78 [0.30, 6.59] | 1.56 [0.58, 1.94] | 0.12 [0.10, 0.13] |
| standalone/blood | pair-api | 1 | 10 | 1.09 [0.35, 2.43] | 0.85 [0.16, 5.37] | 0.87 [0.39, 1.22] | 0.08 [0.08, 0.09] |
| standalone/node | pair-react | 1 | 10 | 0.45 [0.29, 0.75] | 1.88 [0.60, 3.83] | 2.24 [1.45, 3.52] | 0.12 [0.09, 0.13] |
| standalone/blood | pair-react | 1 | 10 | 0.84 [0.45, 1.63] | 1.03 [0.19, 2.64] | 1.24 [0.73, 1.78] | 0.09 [0.06, 0.09] |
| standalone/node | pair-file | 32 | 10 | 1.33 [0.94, 2.59] | 0.64 [0.29, 1.21] | 0.41 [0.28, 0.50] | 0.13 [0.08, 0.20] |
| standalone/blood | pair-file | 32 | 10 | 0.92 [0.54, 1.47] | 1.10 [0.42, 2.66] | 1.09 [0.63, 1.46] | 0.09 [0.06, 0.13] |
| standalone/node | pair-api | 32 | 10 | 1.16 [0.79, 1.36] | 0.58 [0.38, 1.17] | 1.20 [0.72, 1.53] | 0.13 [0.08, 0.14] |
| standalone/blood | pair-api | 32 | 10 | 0.84 [0.59, 2.35] | 1.00 [0.21, 2.02] | 1.04 [0.46, 1.17] | 0.08 [0.06, 0.09] |
| standalone/node | pair-react | 32 | 10 | 0.60 [0.37, 1.18] | 1.53 [0.40, 2.92] | 1.80 [0.97, 2.68] | 0.12 [0.09, 0.14] |
| standalone/blood | pair-react | 32 | 10 | 0.48 [0.20, 1.05] | 2.21 [0.35, 9.39] | 1.61 [0.79, 2.72] | 0.09 [0.06, 0.10] |

Recomputed 1800000 timed requests in 180 blocks with 0 failures.
