# Listening Room · workers-1

**checked** · 2026-12-23T22:21:40.343Z · 100 base pages · 3 requested rounds · tuned standalone with 1 workers

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --engines=standalone --workers=1 --pages=100 --only=http --workloads=ssr,json,hit,miss --samples=2500 --warmup=192 --idle-ms=500 --rounds=3`. Every run gets a new directory.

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
| standalone | clean | 1 | 1135.31 [1135.31, 1135.31] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| standalone | blue-hour | 1 | 19.72 [19.72, 19.72] | 71.94 [71.94, 71.94] | 74.21 [74.21, 74.21] | 25.70 [25.70, 25.70] | 73568 |
| standalone | index | 1 | 18.48 [18.48, 18.48] | 73.38 [73.38, 73.38] | 86.00 [86.00, 86.00] | 20.70 [20.70, 20.70] | 73565 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| standalone | 8.97 [8.91, 9.00] | 8.97 [8.91, 9.00] | 0.02 [0.01, 0.02] | 10 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | 1 | standalone | 0.254 / 0.339 / 0.714 | 0.261 / 0.350 / 0.723 | 3434 [3158, 3476] | 12.27 | 242.48 | 0 / 7500 | 0 | 0 |
| hit | 32 | standalone | 6.674 / 7.256 / 7.620 | 6.682 / 7.264 / 7.640 | 4774 [4747, 4836] | 11.48 | 223.13 | 0 / 7500 | 0 | 0 |
| json | 1 | standalone | 0.096 / 0.137 / 0.175 | 0.102 / 0.151 / 0.189 | 8532 [8474, 9465] | 12.27 | 75.49 | 0 / 7500 | 0 | 0 |
| json | 32 | standalone | 1.240 / 1.650 / 1.831 | 1.245 / 1.657 / 1.836 | 23835 [23622, 24893] | 12.27 | 52.56 | 0 / 7500 | 0 | 0 |
| miss | 1 | standalone | 0.328 / 0.439 / 0.856 | 0.337 / 0.452 / 0.865 | 2688 [2469, 2799] | 12.27 | 315.61 | 0 / 7500 | 0 | 0 |
| miss | 32 | standalone | 8.730 / 9.364 / 9.617 | 8.738 / 9.372 / 9.637 | 3657 [3643, 3776] | 12.22 | 287.91 | 0 / 7500 | 0 | 0 |
| ssr | 1 | standalone | 0.324 / 0.421 / 0.784 | 0.332 / 0.440 / 0.791 | 2718 [2609, 2887] | 12.27 | 280.86 | 0 / 7500 | 0 | 0 |
| ssr | 32 | standalone | 7.836 / 8.706 / 9.627 | 7.843 / 8.715 / 9.635 | 4051 [4011, 4052] | 12.27 | 262.86 | 0 / 7500 | 0 | 0 |

Recomputed 60000 timed requests in 24 blocks with 0 failures.
