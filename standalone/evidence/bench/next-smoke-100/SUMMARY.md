# Listening Room · next-smoke-100

**checked** · 2026-12-23T22:16:41.051Z · 100 base pages · 1 requested rounds

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Next 16.5.3 (internal React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --quick --pages=100 --engines=next --only=http --workloads=ssr,json,hit,miss,static,wave`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

**Exploratory run.** Small samples and fewer rounds cannot establish a performance lead.

Each p99 has fewer than ten samples in its upper tail.

## Production build

Wall time includes strict type checking. Direct Node and Blood with Node use the same ordinary Bless build. These are setup timings only.

| Target | Stage | Samples | ms |
| --- | --- | --- | --- |
| next | clean | 1 | 4978.24 [4978.24, 4978.24] |

## Cold process and browser

The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.

| Engine | Entry | Starts | Ready | HTML | Click | Navigation | JS gzip B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| next | blue-hour | 1 | 134.85 [134.85, 134.85] | 316.26 [316.26, 316.26] | 348.71 [348.71, 348.71] | 45.70 [45.70, 45.70] | 140865 |
| next | index | 1 | 136.35 [136.35, 136.35] | 321.50 [321.50, 321.50] | 345.48 [345.48, 345.48] | 35.90 [35.90, 35.90] | 140865 |

## Process tree

| Engine | Startup MiB | Idle MiB | Idle CPU % | Idle FDs |
| --- | --- | --- | --- | --- |
| next | 102.92 [102.92, 102.92] | 102.92 [102.92, 102.92] | 0.00 [0.00, 0.00] | 15 |

## Warm production HTTP

Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.

| Workload | Clients | Engine | First byte | Complete | OK/s | RSS MiB | CPU µs | Failures / total | Timeouts | Disconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | 1 | next | 1.988 / 3.162 / 3.260 | 2.068 / 3.255 / 3.378 | 448 [448, 448] | 155.30 | 2884.23 | 0 / 64 | 0 | 0 |
| hit | 32 | next | 33.985 / 34.913 / 35.198 | 34.005 / 34.935 / 35.218 | 921 [921, 921] | 204.95 | 1822.30 | 0 / 64 | 0 | 0 |
| json | 1 | next | 0.425 / 0.692 / 1.443 | 0.455 / 0.755 / 1.498 | 1869 [1869, 1869] | 148.86 | 707.69 | 0 / 64 | 0 | 0 |
| json | 32 | next | 9.533 / 12.620 / 21.238 | 9.541 / 12.642 / 21.247 | 2767 [2767, 2767] | 188.34 | 554.82 | 0 / 64 | 0 | 0 |
| miss | 1 | next | 2.138 / 3.545 / 3.897 | 2.219 / 3.631 / 3.990 | 424 [424, 424] | 158.22 | 3087.76 | 0 / 64 | 0 | 0 |
| miss | 32 | next | 36.222 / 54.090 / 54.481 | 36.234 / 54.145 / 54.499 | 851 [851, 851] | 224.98 | 2360.77 | 0 / 64 | 0 | 0 |
| ssr | 1 | next | 1.767 / 2.741 / 3.597 | 1.862 / 2.841 / 3.757 | 498 [498, 498] | 143.88 | 2745.53 | 0 / 64 | 0 | 0 |
| ssr | 32 | next | 32.321 / 33.241 / 33.867 | 32.337 / 33.261 / 33.929 | 971 [971, 971] | 183.75 | 1688.53 | 0 / 64 | 0 | 0 |
| static | 1 | next | 0.218 / 0.312 / 0.793 | 0.237 / 0.332 / 0.808 | 3749 [3749, 3749] | 159.88 | 263.74 | 0 / 64 | 0 | 0 |
| static | 32 | next | 2.431 / 3.646 / 3.725 | 2.442 / 3.654 / 3.735 | 11087 [11087, 11087] | 226.36 | 176.39 | 0 / 64 | 0 | 0 |
| wave | 1 | next | 0.243 / 0.447 / 1.248 | 0.259 / 0.471 / 1.278 | 3117 [3117, 3117] | 161.27 | 268.09 | 0 / 64 | 0 | 0 |
| wave | 32 | next | 2.302 / 3.050 / 3.151 | 2.313 / 3.060 / 3.164 | 11408 [11408, 11408] | 226.48 | 212.09 | 0 / 64 | 0 | 0 |

Recomputed 768 timed requests in 12 blocks with 0 failures.
