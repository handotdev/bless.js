# Listening Room · pack-graph-1000

**checked** · 2026-12-24T01:43:23.221Z · 1000 base pages · 1 requested rounds

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --only=check --workloads=ssr,json --pages=1000 --rounds=1`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

**Exploratory run.** Small samples and fewer rounds cannot establish a performance lead.

## Standalone file

5482336 bytes · 2214225 bytes with gzip level 6 · SHA-256 d5ddfd053ffe5066fa83cacec8dbf99717eb1b6bc4ffcb6f18e5170b56c1f7ed

| Component | Bytes |
| --- | --- |
| Reusable host | 3480976 |
| routes | 160156 |
| server | 1039638 |
| licenses | 93796 |
| assets | 577551 |
| compressed | 95500 |

The host size includes its native libraries. Package metadata, framing and final signing also affect the executable size.

## Production build

Wall time includes strict type checking. Direct Node and Blood with Node use the same ordinary Bless build. These are setup timings only.

| Target | Stage | Samples | ms |
| --- | --- | --- | --- |
| bless | clean | 1 | 5530.30 [5530.30, 5530.30] |
| standalone | clean | 1 | 9585.10 [9585.10, 9585.10] |

Recomputed 0 timed requests in 0 blocks with 0 failures.
