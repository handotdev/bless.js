# Listening Room · workers-8-shared

**checked** · 2026-12-23T22:29:37.840Z · 100 base pages · 3 requested rounds · tuned standalone with 8 workers

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --engines=standalone --workers=8 --pages=100 --only=http --workloads=ssr,json,hit,miss --samples=2500 --warmup=192 --idle-ms=500 --rounds=3`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

**Exploratory run.** Small samples and fewer rounds cannot establish a performance lead.

## Standalone file

3434640 bytes · 1635060 bytes with gzip level 6 · SHA-256 a54c410c1091905e4b7e8ffbd0b082952465367e8b17fc0026094cb7ab3ef7b1

| Component | Bytes |
| --- | --- |
| Reusable host | 2671752 |
| routes | 17037 |
| server | 335139 |
| licenses | 32934 |
| assets | 275151 |
| compressed | 76422 |

The host size includes its native libraries. Package metadata, framing and final signing also affect the executable size.

## Production build

Wall time includes strict type checking. Direct Node and Blood with Node use the same ordinary Bless build. These are setup timings only.

| Target | Stage | Samples | ms |
| --- | --- | --- | --- |
| standalone | clean | 1 | 1107.61 [1107.61, 1107.61] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| standalone | blue-hour | 1 | 23.28 [23.28, 23.28] | 38.51 [38.51, 38.51] | 88.09 [88.09, 88.09] | 32.20 [32.20, 32.20] | 73568 |
| standalone | index | 1 | 23.57 [23.57, 23.57] | 66.06 [66.06, 66.06] | 82.70 [82.70, 82.70] | 32.80 [32.80, 32.80] | 73565 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| standalone | 40.06 [39.97, 40.47] | 40.06 [39.97, 40.47] | 0.01 [0.01, 0.02] | 24 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | 1 | standalone | 0.292 / 0.426 / 0.738 | 0.300 / 0.439 / 0.749 | 3024 [2873, 3047] | 50.91 | 282.90 | 0 / 7500 | 0 | 0 |
| hit | 32 | standalone | 0.983 / 2.025 / 2.460 | 0.988 / 2.032 / 2.465 | 28748 [28303, 30786] | 50.09 | 252.72 | 0 / 7500 | 0 | 0 |
| json | 1 | standalone | 0.097 / 0.139 / 0.177 | 0.103 / 0.148 / 0.185 | 8735 [8395, 9425] | 50.91 | 78.18 | 0 / 7500 | 0 | 0 |
| json | 32 | standalone | 0.608 / 1.303 / 1.572 | 0.613 / 1.307 / 1.577 | 42048 [41664, 45084] | 50.03 | 76.98 | 0 / 7500 | 0 | 0 |
| miss | 1 | standalone | 0.377 / 0.518 / 0.878 | 0.385 / 0.533 / 0.901 | 2377 [2265, 2469] | 50.92 | 358.52 | 0 / 7500 | 0 | 0 |
| miss | 32 | standalone | 1.215 / 2.448 / 3.042 | 1.222 / 2.460 / 3.048 | 23446 [22510, 24138] | 50.75 | 326.31 | 0 / 7500 | 0 | 0 |
| ssr | 1 | standalone | 0.359 / 0.516 / 0.776 | 0.369 / 0.537 / 0.795 | 2480 [2291, 2625] | 50.92 | 334.16 | 0 / 7500 | 0 | 0 |
| ssr | 32 | standalone | 1.107 / 2.190 / 2.886 | 1.113 / 2.195 / 2.890 | 26000 [25662, 26278] | 50.91 | 293.78 | 0 / 7500 | 0 | 0 |

Recomputed 60000 timed requests in 24 blocks with 0 failures.
