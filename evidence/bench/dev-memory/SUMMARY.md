# Bless benchmark · dev-memory

**checked** · 2026-12-23T07:43:51.118Z · 100 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --only=dev --engines=blood,node --trials=5`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

**Exploratory.** This run does not cover every full-comparison gate.

## Development

Milliseconds from process launch to a checked HTML response and to a working button on that same request. The edit column pools state-preserving saves through the next paint opportunity.

| Engine | Starts | HTML | Interactive | Edits | Edit ms |
| --- | --- | --- | --- | --- | --- |
| blood | 5 | 308.49 [294.98, 493.74] | 362.08 [352.90, 540.04] | 25 | 77.92 [61.99, 126.31] |
| node | 5 | 327.18 [306.22, 342.24] | 373.57 [353.50, 387.31] | 25 | 77.96 [60.49, 111.85] |
