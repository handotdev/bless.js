# Listening Room · compiler-save-01

**checked** · 2026-12-23T22:06:30.753Z · 5 base pages · 1 requested rounds

Apple M4 Pro · 14 logical CPUs · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · Blood 0.0.19 · QuickJS-NG 0.18.0

[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)

Repeat using `node standalone/bench/run.mjs --quick --only=build --engines=standalone`. Every run gets a new directory.

Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.

**Exploratory run.** Small samples and fewer rounds cannot establish a performance lead.

## Standalone file

3292912 bytes · 1612219 bytes with gzip level 6 · SHA-256 eca4a4825964c19af5e5450598f5d0d468b1d92c62cac3b1e388c4ec9344180f

| Component | Bytes |
| --- | --- |
| Reusable host | 2655232 |
| routes | 1882 |
| server | 260010 |
| licenses | 32934 |
| assets | 243167 |
| compressed | 74264 |

The host size includes its native libraries. Package metadata, framing and final signing also affect the executable size.

## Production build

Wall time includes strict type checking. Direct Node and Blood with Node use the same ordinary Bless build.

| Target | Stage | Samples | ms |
| --- | --- | --- | --- |
| standalone | clean | 1 | 981.37 [981.37, 981.37] |
| standalone | repeat | 1 | 750.17 [750.17, 750.17] |
| standalone | edit | 1 | 952.28 [952.28, 952.28] |

Recomputed 0 timed requests in 0 blocks with 0 failures.
