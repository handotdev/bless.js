# Bless benchmark · bless-http-retry

**checked** · 2026-12-23T07:21:33.164Z · 5 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --quick --only=build --engines=node,blood`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

**Exploratory.** This run does not cover every full-comparison gate.

## Build

Wall-clock seconds including strict type checks. Both Bless engines use this same output.

| Framework | Build | Trials | Seconds |
| --- | --- | --- | --- |
| bless | warm | 1 | 0.516 [0.516, 0.516] |
| bless | clean | 1 | 0.701 [0.701, 0.701] |
