# Listening Room · workers-4

**checked** · 2026-12-23T22:22:04.953Z · 100 base pages · 3 requested rounds · tuned standalone with 4 workers

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --engines=standalone --workers=4 --pages=100 --only=http --workloads=ssr,json,hit,miss --samples=2500 --warmup=192 --idle-ms=500 --rounds=3`. Every run gets a new directory.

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
| standalone | clean | 1 | 1096.42 [1096.42, 1096.42] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| standalone | blue-hour | 1 | 20.11 [20.11, 20.11] | 39.44 [39.44, 39.44] | 79.83 [79.83, 79.83] | 32.30 [32.30, 32.30] | 73568 |
| standalone | index | 1 | 20.41 [20.41, 20.41] | 84.82 [84.82, 84.82] | 115.02 [115.02, 115.02] | 27.70 [27.70, 27.70] | 73565 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| standalone | 22.83 [22.80, 22.98] | 22.83 [22.80, 22.98] | 0.02 [0.01, 0.02] | 16 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | 1 | standalone | 0.261 / 0.358 / 0.732 | 0.269 / 0.371 / 0.742 | 3328 [3318, 3354] | 28.09 | 248.60 | 0 / 7500 | 0 | 0 |
| hit | 32 | standalone | 6.747 / 7.387 / 7.864 | 6.754 / 7.396 / 7.870 | 4689 [4686, 4731] | 24.97 | 227.75 | 0 / 7500 | 0 | 0 |
| json | 1 | standalone | 0.102 / 0.160 / 0.203 | 0.111 / 0.175 / 0.223 | 7820 [7344, 8813] | 28.09 | 82.71 | 0 / 7500 | 0 | 0 |
| json | 32 | standalone | 0.601 / 1.227 / 1.671 | 0.605 / 1.233 / 1.675 | 42827 [37412, 44465] | 28.09 | 77.26 | 0 / 7500 | 0 | 0 |
| miss | 1 | standalone | 0.340 / 0.443 / 0.879 | 0.348 / 0.459 / 0.898 | 2629 [2376, 2770] | 28.09 | 312.26 | 0 / 7500 | 0 | 0 |
| miss | 32 | standalone | 8.812 / 9.602 / 11.395 | 8.819 / 9.611 / 11.412 | 3605 [3524, 3626] | 25.42 | 293.15 | 0 / 7500 | 0 | 0 |
| ssr | 1 | standalone | 0.350 / 0.500 / 0.898 | 0.359 / 0.526 / 0.905 | 2487 [2354, 2529] | 28.09 | 321.13 | 0 / 7500 | 0 | 0 |
| ssr | 32 | standalone | 1.947 / 3.550 / 3.863 | 1.954 / 3.557 / 3.869 | 15541 [14955, 15613] | 28.52 | 268.37 | 0 / 7500 | 0 | 0 |

Recomputed 60000 timed requests in 24 blocks with 0 failures.
