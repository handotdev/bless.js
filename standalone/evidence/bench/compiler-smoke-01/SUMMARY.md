# Listening Room · compiler-smoke-01

**incomplete** · 2026-12-23T22:04:50.132Z · 5 base pages · 1 requested rounds · extended fixture with delay, pair-file, pair-api, pair-react

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0 · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --quick --only=http --engines=node,blood,standalone --workloads=ssr,delay,hit,miss,static,wave,json --probes --concurrency=1,2 --samples=2 --warmup=2`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

**This run stopped early.** blood · Missing or incorrect Blood process role

**Exploratory run.** Small samples and fewer rounds cannot establish a performance lead.

Each p99 has fewer than ten samples in its upper tail.

## Standalone file

3295168 bytes · 1612493 bytes with gzip level 6 · SHA-256 e8fcfd99ce929b658191a5e139c01dd696ea98e863d47d683098e43db2d21967

| Component | Bytes |
| --- | --- |
| Reusable host | 2655232 |
| routes | 2198 |
| server | 261520 |
| licenses | 32934 |
| assets | 243595 |
| compressed | 74264 |

The host size includes its native libraries. Package metadata, framing and final signing also affect the executable size.

## Production build

Wall time includes strict type checking. Direct Node and Blood with Node use the same ordinary Bless build. These are setup timings only.

| Target | Stage | Samples | ms |
| --- | --- | --- | --- |
| bless | clean | 1 | 825.90 [825.90, 825.90] |
| standalone | clean | 1 | 862.00 [862.00, 862.00] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 1 | 276.68 [276.68, 276.68] | 336.35 [336.35, 336.35] | 352.47 [352.47, 352.47] | 26.30 [26.30, 26.30] | 73568 |
| node | blue-hour | 1 | 70.97 [70.97, 70.97] | 118.86 [118.86, 118.86] | 134.95 [134.95, 134.95] | 34.70 [34.70, 34.70] | 73568 |
| standalone | blue-hour | 1 | 16.65 [16.65, 16.65] | 84.58 [84.58, 84.58] | 125.00 [125.00, 125.00] | 25.60 [25.60, 25.60] | 73568 |
| blood | index | 1 | 131.79 [131.79, 131.79] | 185.47 [185.47, 185.47] | 202.64 [202.64, 202.64] | 38.10 [38.10, 38.10] | 73565 |
| node | index | 1 | 83.42 [83.42, 83.42] | 168.08 [168.08, 168.08] | 185.98 [185.98, 185.98] | 40.00 [40.00, 40.00] | 73565 |
| standalone | index | 1 | 15.75 [15.75, 15.75] | 38.82 [38.82, 38.82] | 79.49 [79.49, 79.49] | 21.00 [21.00, 21.00] | 73565 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| node | 63.80 [63.80, 63.80] | 63.80 [63.80, 63.80] | 0.00 [0.00, 0.00] | 15 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| delay | 1 | node | 12.352 / 12.553 / 12.553 | 12.564 / 12.658 / 12.658 | 78 [78, 78] | 68.08 | 1400.95 | 0 / 2 | 0 | 0 |
| delay | 2 | node | 12.235 / 12.290 / 12.290 | 12.348 / 12.349 / 12.349 | 158 [158, 158] | 71.03 | 807.98 | 0 / 2 | 0 | 0 |
| hit | 1 | node | 1.040 / 1.775 / 1.775 | 1.170 / 2.168 / 2.168 | 553 [553, 553] | 68.53 | 963.88 | 0 / 2 | 0 | 0 |
| hit | 2 | node | 0.890 / 0.960 / 0.960 | 0.990 / 0.997 / 0.997 | 1721 [1721, 1721] | 71.05 | 403.94 | 0 / 2 | 0 | 0 |
| json | 1 | node | 0.472 / 0.902 / 0.902 | 0.581 / 1.006 / 1.006 | 1164 [1164, 1164] | 69.45 | 507.05 | 0 / 2 | 0 | 0 |
| json | 2 | node | 0.630 / 0.750 / 0.750 | 0.704 / 0.820 / 0.820 | 2062 [2062, 2062] | 71.11 | 743.29 | 0 / 2 | 0 | 0 |
| miss | 1 | node | 0.430 / 0.668 / 0.668 | 0.480 / 0.734 / 0.734 | 1512 [1512, 1512] | 68.59 | 460.36 | 0 / 2 | 0 | 0 |
| miss | 2 | node | 1.264 / 1.567 / 1.567 | 1.354 / 1.610 / 1.610 | 1108 [1108, 1108] | 71.06 | 693.33 | 0 / 2 | 0 | 0 |
| pair-api | 1 | node | 0.493 / 0.607 / 0.607 | 0.574 / 0.736 / 0.736 | 1422 [1422, 1422] | 69.81 | 485.13 | 0 / 2 | 0 | 0 |
| pair-api | 2 | node | 0.902 / 1.034 / 1.034 | 1.039 / 1.076 / 1.076 | 1619 [1619, 1619] | 71.36 | 456.46 | 0 / 2 | 0 | 0 |
| pair-file | 1 | node | 0.194 / 0.542 / 0.542 | 0.286 / 0.633 / 0.633 | 1821 [1821, 1821] | 69.55 | 214.78 | 0 / 2 | 0 | 0 |
| pair-file | 2 | node | 0.404 / 0.457 / 0.457 | 0.480 / 0.553 / 0.553 | 2835 [2835, 2835] | 71.13 | 175.03 | 0 / 2 | 0 | 0 |
| pair-react | 1 | node | 0.345 / 0.534 / 0.534 | 0.412 / 0.643 / 0.643 | 1778 [1778, 1778] | 70.27 | 346.75 | 0 / 2 | 0 | 0 |
| pair-react | 2 | node | 0.821 / 0.986 / 0.986 | 0.947 / 1.075 / 1.075 | 1683 [1683, 1683] | 71.58 | 438.39 | 0 / 2 | 0 | 0 |
| ssr | 1 | node | 0.934 / 1.727 / 1.727 | 1.004 / 1.827 / 1.827 | 656 [656, 656] | 67.88 | 1585.02 | 0 / 2 | 0 | 0 |
| ssr | 2 | node | 0.904 / 1.086 / 1.086 | 1.012 / 1.146 / 1.146 | 1552 [1552, 1552] | 70.63 | 482.23 | 0 / 2 | 0 | 0 |
| static | 1 | node | 0.688 / 0.693 / 0.693 | 0.764 / 0.835 / 0.835 | 1128 [1128, 1128] | 68.67 | 649.82 | 0 / 2 | 0 | 0 |
| static | 2 | node | 0.578 / 0.608 / 0.608 | 0.607 / 0.696 / 0.696 | 2446 [2446, 2446] | 71.06 | 188.83 | 0 / 2 | 0 | 0 |
| wave | 1 | node | 0.125 / 0.478 / 0.478 | 0.168 / 0.573 / 0.573 | 2339 [2339, 2339] | 68.69 | 168.88 | 0 / 2 | 0 | 0 |
| wave | 2 | node | 0.661 / 0.741 / 0.741 | 0.799 / 0.799 / 0.799 | 1922 [1922, 1922] | 71.06 | 258.63 | 0 / 2 | 0 | 0 |
