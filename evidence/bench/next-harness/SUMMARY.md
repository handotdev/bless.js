# Bless benchmark · next-harness

**checked** · 2026-12-23T07:17:09.919Z · 5 page modules and one API route

Apple M4 Pro · 14 logical cores · 48 GiB · macOS 26.6.2 arm64 · AC Power

Node v22.18.0 · React 19.3.1 · TypeScript 6.0.3 · Next 16.5.3 (bundled React 19.3.0-canary-89d7b2b4-20261123) · Chrome 159.0.8154.113

[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)

Reproduce from the project root with `npm run bench -- --quick --engines=next`.

Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths.

**Exploratory.** This run does not cover every full-comparison gate.

## Development

Milliseconds from process launch to a checked HTML response and to a working button on that same request. The edit column pools state-preserving saves through the next paint opportunity.

| Engine | Starts | HTML | Interactive | Edits | Edit ms |
| --- | --- | --- | --- | --- | --- |
| next | 1 | 2174.60 [2174.60, 2174.60] | 2214.67 [2214.67, 2214.67] | 2 | 43.34 [43.29, 43.40] |

## Build

Wall-clock seconds including strict type checks. Both Bless engines use this same output.

| Framework | Build | Trials | Seconds |
| --- | --- | --- | --- |
| next | warm | 1 | 2.402 [2.402, 2.402] |
| next | clean | 1 | 2.616 [2.616, 2.616] |

## Production browser

Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.

| Engine | Initial page | Trials | JS B | Inline B | Extra JS B | Nav data B | Nav ms | Initial interactive ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| next | blue-hour | 1 | 140860 | 1801 | 0 | 788 | 31.90 [31.90, 31.90] | 62.97 [62.97, 62.97] |
| next | index | 1 | 140860 | 1711 | 0 | 965 | 35.20 [35.20, 35.20] | 100.20 [100.20, 100.20] |

## Production HTTP

Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.

An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.

### Concurrency 1

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | next | 64 | 0 | 2.041 | 2.759 [2.759, 2.759]* | 3.557* | 2.128 | 2.841* | 3.634* | 455 | 128.0 | 155.8 |
| json | next | 64 | 0 | 0.436 | 0.791 [0.791, 0.791]* | 1.917* | 0.480 | 0.838* | 1.984* | 1766 | 120.3 | 143.4 |
| miss | next | 64 | 0 | 2.396 | 3.826 [3.826, 3.826]* | 4.082* | 2.498 | 3.911* | 4.239* | 378 | 130.9 | 156.5 |
| ssr | next | 64 | 0 | 1.878 | 2.851 [2.851, 2.851]* | 3.260* | 1.950 | 2.973* | 3.399* | 472 | 135.5 | 138.3 |
| static | next | 64 | 0 | 0.265 | 0.433 [0.433, 0.433]* | 0.687* | 0.298 | 0.479* | 0.778* | 2993 | 119.2 | 143.7 |
| wave | next | 64 | 0 | 0.242 | 0.343 [0.343, 0.343]* | 0.876* | 0.262 | 0.382* | 0.930* | 3256 | 103.3 | 146.1 |

### Concurrency 32

| Work | Engine | n | Errors | First p50 | First p95 [range] | First p99 | End p50 | End p95 | End p99 | OK/s | CPU % | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hit | next | 64 | 0 | 37.501 | 52.925 [52.925, 52.925]* | 53.110* | 37.607 | 52.950* | 53.123* | 726 | 143.3 | 197.5 |
| json | next | 64 | 0 | 10.387 | 13.843 [13.843, 13.843]* | 23.404* | 10.427 | 13.870* | 23.438* | 2542 | 134.8 | 178.4 |
| miss | next | 64 | 0 | 32.616 | 46.868 [46.868, 46.868]* | 47.220* | 32.661 | 46.902* | 47.239* | 832 | 185.7 | 215.3 |
| ssr | next | 64 | 0 | 35.331 | 37.906 [37.906, 37.906]* | 38.287* | 35.407 | 37.939* | 38.310* | 872 | 151.8 | 175.1 |
| static | next | 64 | 0 | 2.540 | 3.676 [3.676, 3.676]* | 3.791* | 2.556 | 3.689* | 3.802* | 10461 | 166.0 | 179.8 |
| wave | next | 64 | 0 | 3.294 | 4.583 [4.583, 4.583]* | 4.721* | 3.313 | 4.595* | 4.749* | 8189 | 249.6 | 181.2 |
