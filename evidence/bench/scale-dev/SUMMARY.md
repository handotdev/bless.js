# Bless benchmark · scale-dev

**checked** · 2026-12-23T08:30:11.212Z · 1000 page modules and one API route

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
| blood | 3 | 967.42 [854.73, 1116.68] | 1013.48 [906.22, 1157.76] | 15 | 260.98 [243.56, 448.32] |
| next | 3 | 1489.52 [1456.82, 1921.66] | 1591.41 [1556.54, 2021.68] | 15 | 78.02 [44.56, 112.22] |
| node | 3 | 673.25 [631.71, 842.09] | 732.32 [677.99, 889.45] | 15 | 261.30 [244.15, 337.26] |
