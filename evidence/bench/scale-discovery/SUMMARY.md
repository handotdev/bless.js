# Bless benchmark · scale-discovery

**checked** · 2026-12-23T08:37:20.947Z · 1000 page modules and one API route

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
| blood | 3 | 528.09 [490.11, 775.79] | 575.06 [527.48, 831.97] | 15 | 59.48 [52.93, 75.30] |
| next | 3 | 1449.97 [1408.60, 1511.08] | 1544.75 [1509.34, 1624.61] | 15 | 76.73 [41.69, 112.42] |
| node | 3 | 372.10 [303.84, 467.86] | 418.78 [350.79, 514.93] | 15 | 60.05 [41.50, 78.46] |
