# Listening Room · workers-12

**checked** · 2026-12-23T22:22:53.304Z · 100 base pages · 3 requested rounds · tuned standalone with 12 workers

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --engines=standalone --workers=12 --pages=100 --only=http --workloads=ssr,json,hit,miss --samples=2500 --warmup=192 --idle-ms=500 --rounds=3`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

**Exploratory run.** Small samples and fewer rounds cannot establish a performance lead.

## Standalone file

3433568 bytes · 1635740 bytes with gzip level 6 · SHA-256 f42d288e461b736fa9bf1a968522c7587aa4bc6d7b2066067ee4d6ad41b7f45b

| Component | Bytes |
| --- | --- |
| Reusable host | 2671752 |
| routes | 17044 |
| server | 334060 |
| licenses | 32934 |
| assets | 275151 |
| compressed | 76422 |

The host size includes its native libraries. Package metadata, framing and final signing also affect the executable size.

## Production build

Wall time includes strict type checking. Direct Node and Blood with Node use the same ordinary Bless build. These are setup timings only.

| Target | Stage | Samples | ms |
| --- | --- | --- | --- |
| standalone | clean | 1 | 1067.83 [1067.83, 1067.83] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| standalone | blue-hour | 1 | 27.97 [27.97, 27.97] | 85.90 [85.90, 85.90] | 91.13 [91.13, 91.13] | 34.60 [34.60, 34.60] | 73568 |
| standalone | index | 1 | 41.58 [41.58, 41.58] | 109.03 [109.03, 109.03] | 124.31 [124.31, 124.31] | 30.50 [30.50, 30.50] | 73565 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| standalone | 53.98 [51.55, 54.16] | 53.98 [51.55, 54.16] | 0.01 [0.01, 0.02] | 32 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | 1 | standalone | 0.263 / 0.361 / 0.796 | 0.271 / 0.374 / 0.810 | 3187 [2889, 3427] | 68.31 | 257.85 | 0 / 7500 | 0 | 0 |
| hit | 32 | standalone | 6.646 / 7.255 / 7.592 | 6.655 / 7.266 / 7.601 | 4764 [4638, 4780] | 55.28 | 226.66 | 0 / 7500 | 0 | 0 |
| json | 1 | standalone | 0.118 / 0.184 / 0.240 | 0.127 / 0.199 / 0.265 | 6983 [6945, 7370] | 68.31 | 98.13 | 0 / 7500 | 0 | 0 |
| json | 32 | standalone | 0.627 / 1.387 / 1.969 | 0.632 / 1.392 / 1.973 | 40779 [38342, 41475] | 68.31 | 82.34 | 0 / 7500 | 0 | 0 |
| miss | 1 | standalone | 0.351 / 0.449 / 0.873 | 0.359 / 0.464 / 0.898 | 2555 [2519, 2755] | 68.31 | 315.56 | 0 / 7500 | 0 | 0 |
| miss | 32 | standalone | 8.696 / 9.411 / 9.753 | 8.703 / 9.421 / 9.759 | 3678 [3595, 3698] | 55.64 | 287.58 | 0 / 7500 | 0 | 0 |
| ssr | 1 | standalone | 0.394 / 0.532 / 0.914 | 0.402 / 0.545 / 0.956 | 2289 [2076, 2302] | 68.31 | 349.20 | 0 / 7500 | 0 | 0 |
| ssr | 32 | standalone | 1.185 / 2.857 / 3.977 | 1.192 / 2.864 / 3.982 | 19825 [19275, 24297] | 68.27 | 332.92 | 0 / 7500 | 0 | 0 |

Recomputed 60000 timed requests in 24 blocks with 0 failures.
