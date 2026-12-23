# Bless benchmark · scale-active

**checked** · 2026-12-23T08:36:09.790Z · 1000 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Next 16.5.3 (bundled React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --only=dev --pages=1000 --trials=3`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

**Exploratory.** This run does not cover every full-comparison gate.

## Development

Milliseconds from process launch to a checked HTML response and to a working button on that same request. The edit column pools state-preserving saves through the next paint opportunity.

| Engine | Starts | HTML | Interactive | Edits | Edit ms |
| --- | --- | --- | --- | --- | --- |
| blood | 3 | 496.10 [360.53, 516.81] | 553.25 [426.51, 563.06] | 15 | 90.50 [76.25, 109.42] |
| next | 3 | 1435.53 [1433.92, 2109.30] | 1531.93 [1528.77, 2214.29] | 15 | 76.71 [27.73, 98.94] |
| node | 3 | 352.51 [338.15, 491.94] | 415.40 [381.27, 534.57] | 15 | 78.53 [60.79, 128.19] |
