# Bless benchmark · scale-index

**checked** · 2026-12-23T08:19:58.024Z · 1000 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Next 16.5.3 (bundled React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --only=build,browser --pages=1000 --trials=3`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

**Exploratory.** This run does not cover every full-comparison gate.

## Build

Wall-clock seconds including strict type checks. Both Bless engines use this same output.

| Framework | Build | Trials | Seconds |
| --- | --- | --- | --- |
| bless | warm | 3 | 1.576 [1.473, 1.624] |
| bless | clean | 3 | 1.827 [1.493, 1.877] |
| next | warm | 3 | 9.628 [9.174, 11.226] |
| next | clean | 3 | 10.779 [9.972, 11.132] |

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 3 | 73533 | 0 | 172 | 405 | 33.10 [25.00, 33.70] | 59.70 [51.62, 70.83] |
| next | blue-hour | 3 | 141169 | 1803 | 0 | 786 | 34.10 [32.50, 36.30] | 571.51 [44.05, 724.53] |
| node | blue-hour | 3 | 73533 | 0 | 172 | 404 | 33.50 [28.60, 38.80] | 64.40 [46.44, 71.18] |
| blood | index | 3 | 73530 | 0 | 175 | 420 | 34.40 [25.20, 36.60] | 55.30 [47.86, 68.34] |
| next | index | 3 | 141169 | 1709 | 0 | 967 | 40.80 [27.20, 51.80] | 53.85 [51.48, 704.94] |
| node | index | 3 | 73530 | 0 | 175 | 421 | 35.20 [33.40, 42.30] | 58.40 [54.49, 73.65] |

Initial external JavaScript requested only by that page, compared with the other direct load in the same production build. Shared scripts are excluded.

| Engine | Initial page | Page-specific gzip B |
| --- | --- | --- |
| blood | blue-hour | 175 |
| next | blue-hour | 0 |
| node | blue-hour | 175 |
| blood | index | 172 |
| next | index | 0 |
| node | index | 172 |

Captured browser resources in gzip bytes. Initial includes the document (with inline data), scripts, styles, and fetch/XHR responses. The route index is a subset. Navigation includes data and extra code. These are per-resource recompressions, excluding headers.

| Engine | Initial page | All initial gzip B | Route index B | All navigation gzip B |
| --- | --- | --- | --- | --- |
| blood | blue-hour | 75041 | 259 | 577 |
| next | blue-hour | 143807 | 0 | 786 |
| node | blue-hour | 75042 | 259 | 576 |
| blood | index | 75034 | 259 | 595 |
| next | index | 143726 | 0 | 967 |
| node | index | 75035 | 259 | 596 |
