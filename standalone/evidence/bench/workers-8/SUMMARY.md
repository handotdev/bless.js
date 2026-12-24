# Listening Room · workers-8

**checked** · 2026-12-23T22:22:29.754Z · 100 base pages · 3 requested rounds · tuned standalone with 8 workers

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --engines=standalone --workers=8 --pages=100 --only=http --workloads=ssr,json,hit,miss --samples=2500 --warmup=192 --idle-ms=500 --rounds=3`. Every run gets a new directory.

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
| standalone | clean | 1 | 1176.26 [1176.26, 1176.26] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| standalone | blue-hour | 1 | 22.15 [22.15, 22.15] | 65.46 [65.46, 65.46] | 70.65 [70.65, 70.65] | 34.70 [34.70, 34.70] | 73568 |
| standalone | index | 1 | 50.28 [50.28, 50.28] | 95.18 [95.18, 95.18] | 132.73 [132.73, 132.73] | 25.60 [25.60, 25.60] | 73565 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| standalone | 40.33 [39.38, 40.38] | 40.33 [39.38, 40.38] | 0.02 [0.01, 0.02] | 24 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | 1 | standalone | 0.262 / 0.360 / 0.716 | 0.272 / 0.378 / 0.730 | 3285 [3029, 3359] | 50.17 | 250.44 | 0 / 7500 | 0 | 0 |
| hit | 32 | standalone | 6.618 / 7.315 / 7.819 | 6.626 / 7.329 / 7.840 | 4779 [4756, 4829] | 41.98 | 225.00 | 0 / 7500 | 0 | 0 |
| json | 1 | standalone | 0.100 / 0.145 / 0.177 | 0.109 / 0.159 / 0.195 | 8170 [8148, 8392] | 50.17 | 81.51 | 0 / 7500 | 0 | 0 |
| json | 32 | standalone | 0.737 / 1.554 / 1.974 | 0.744 / 1.562 / 1.983 | 34321 [34066, 36623] | 50.17 | 77.97 | 0 / 7500 | 0 | 0 |
| miss | 1 | standalone | 0.329 / 0.416 / 0.853 | 0.340 / 0.430 / 0.869 | 2706 [2630, 2768] | 50.17 | 313.71 | 0 / 7500 | 0 | 0 |
| miss | 32 | standalone | 8.646 / 9.432 / 9.817 | 8.656 / 9.442 / 9.829 | 3639 [3627, 3694] | 42.41 | 289.56 | 0 / 7500 | 0 | 0 |
| ssr | 1 | standalone | 0.366 / 0.479 / 0.856 | 0.376 / 0.498 / 0.875 | 2434 [2414, 2451] | 50.17 | 332.04 | 0 / 7500 | 0 | 0 |
| ssr | 32 | standalone | 1.144 / 2.212 / 2.987 | 1.155 / 2.226 / 3.002 | 25353 [23596, 27838] | 50.17 | 292.79 | 0 / 7500 | 0 | 0 |

Recomputed 60000 timed requests in 24 blocks with 0 failures.
