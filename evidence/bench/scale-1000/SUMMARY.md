# Bless benchmark · scale-1000

**checked** · 2026-12-23T08:15:06.761Z · 1000 page modules and one API route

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
| bless | warm | 3 | 1.501 [1.224, 1.664] |
| bless | clean | 3 | 1.739 [1.480, 1.937] |
| next | warm | 3 | 9.799 [9.266, 9.871] |
| next | clean | 3 | 10.758 [10.330, 11.349] |

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blood | blue-hour | 3 | 73323 | 0 | 172 | 403 | 30.00 [29.30, 32.80] | 61.52 [48.45, 64.53] |
| next | blue-hour | 3 | 141169 | 1804 | 0 | 786 | 39.50 [32.10, 43.10] | 611.89 [58.91, 623.60] |
| node | blue-hour | 3 | 73323 | 0 | 172 | 403 | 36.20 [25.90, 36.30] | 64.32 [48.06, 64.46] |
| blood | index | 3 | 73320 | 0 | 175 | 421 | 30.80 [22.40, 36.10] | 58.31 [56.83, 62.50] |
| next | index | 3 | 141169 | 1709 | 0 | 968 | 38.10 [30.30, 43.20] | 55.00 [43.81, 637.23] |
| node | index | 3 | 73320 | 0 | 175 | 418 | 32.20 [29.90, 37.20] | 49.68 [49.44, 65.04] |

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
| blood | blue-hour | 95985 | 21414 | 575 |
| next | blue-hour | 143807 | 0 | 786 |
| node | blue-hour | 95985 | 21414 | 575 |
| blood | index | 95978 | 21414 | 596 |
| next | index | 143725 | 0 | 968 |
| node | index | 95980 | 21414 | 593 |
