# Listening Room · pack-graph-01

**checked** · 2026-12-24T01:34:13.411Z · 100 base pages · 1 requested rounds

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --only=check --pages=100 --rounds=1`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

**Exploratory run.** Small samples and fewer rounds cannot establish a performance lead.

## Standalone file

4307040 bytes · 2063382 bytes with gzip level 6 · SHA-256 c0ebef0d285bfa41bfa8ce57711f604df3879c4773e152c8d9516c1694b66876

| Component | Bytes |
| --- | --- |
| Reusable host | 3480976 |
| routes | 17037 |
| server | 335714 |
| licenses | 93796 |
| assets | 275151 |
| compressed | 76425 |

The host size includes its native libraries. Package metadata, framing and final signing also affect the executable size.

## Production build

Wall time includes strict type checking. Direct Node and Blood with Node use the same ordinary Bless build. These are setup timings only.

| Target | Stage | Samples | ms |
| --- | --- | --- | --- |
| bless | clean | 1 | 2685.99 [2685.99, 2685.99] |
| standalone | clean | 1 | 2618.83 [2618.83, 2618.83] |

Recomputed 0 timed requests in 0 blocks with 0 failures.
