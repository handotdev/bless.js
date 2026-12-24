# What happens in the record shop?

[Scheduling policy](README.md) · [Fresh HTML and JSON](RESULTS.md) · [Shipping results](../../frameworks/SCORECARD.md)

**1,966,080 timed responses** and **983,040 more responses during recovery checks** passed, including 294,912 changes to saved records. Every ordinary request returned the expected status and body on time. All sessions survived and every database check passed. Warmups and deliberately interrupted requests are separate.

Each block started the same application in a new process with a new SQLite database. Only the native host changed. The release and the candidate alternated order across rounds. A single driver used persistent connections for a 20-request cycle of pages, data, artwork, guest and signed-in APIs and private saves. Each server had 32 private sessions, with the indicated number active during steady timing.

Every timed interval finished before the recovery traffic began. In each of the 192 recovery checks, 32 clients made regular requests alongside a paused reader, a slow page, an aborted fetch, expected HTTP 400, 404 and 500 responses, and 64 additional client closes. Across the runs this tested 12,288 additional closes. A dropped reader can close before or after the server sees that request. The probe also updated an album and checked cache invalidation. After each stop the same file reopened the database, verified every private list, and passed an independent SQLite integrity and foreign-key check.

Percentages are medians of within-round ratios. Higher rate and lower latency and CPU favor the candidate. First and second split throughput by order. Omit one gives the range of median throughput changes after removing each round in turn. Absolute times are medians of block percentiles in milliseconds. Probe p95 covers ordinary requests during the recovery exercise. CPU is server process time per timed response. Linux reports it in scheduler ticks. The client and server share the same machine.

## macOS arm64

Apple silicon on AC power, Node v22.18.0 for the test driver, 14 reported cores. Median whole-system utilization during the timed intervals was 30.2%.

[Trial summaries](../../evidence/bench/backlog-shop-mac-study-01/summary.json) · [Timing, database and recovery checks](../../evidence/bench/backlog-shop-mac-study-01/run.json) · [Request samples](../../evidence/bench/backlog-shop-mac-study-01/samples/)

### Queue-aware write compared with the release

| Workers | Clients | Rate | Higher | p95 | Lower | CPU | First | Second | Omit one |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | +3.0% | 7/12 | -5.1% | 8/12 | -1.3% | +1.2% | +7.3% | +3.0% to +3.1% |
| 1 | 4 | -0.3% | 5/12 | -3.2% | 8/12 | -1.7% | -1.7% | +5.3% | -0.5% to -0.0% |
| 1 | 32 | -1.5% | 4/12 | +1.4% | 4/12 | +1.1% | -1.2% | -3.7% | -2.3% to -0.6% |
| 4 | 32 | +5.3% | 8/12 | -3.6% | 7/12 | +1.3% | +9.7% | -0.7% | +5.2% to +5.4% |

### Absolute medians

| Workers | Clients | Server | Req/s | TTFB p95 | p50 | p95 | p99 | CPU µs | RSS MiB | Probe p95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | Release | 9,827 | 0.16 | 0.08 | 0.17 | 0.21 | 70.1 | 61.9 | 2.16 |
| 1 | 1 | Queue-aware | 10,237 | 0.16 | 0.08 | 0.16 | 0.20 | 69.3 | 61.9 | 2.12 |
| 1 | 4 | Release | 18,474 | 0.36 | 0.20 | 0.37 | 0.47 | 66.6 | 61.8 | 2.08 |
| 1 | 4 | Queue-aware | 18,703 | 0.35 | 0.20 | 0.36 | 0.45 | 64.4 | 61.8 | 2.11 |
| 1 | 32 | Release | 20,032 | 2.16 | 1.69 | 2.17 | 2.55 | 62.5 | 56.4 | 2.10 |
| 1 | 32 | Queue-aware | 19,898 | 2.17 | 1.70 | 2.18 | 2.58 | 63.2 | 56.3 | 2.15 |
| 4 | 32 | Release | 26,340 | 4.19 | 0.57 | 4.19 | 10.68 | 89.9 | 84.3 | 3.42 |
| 4 | 32 | Queue-aware | 27,852 | 3.93 | 0.54 | 3.94 | 8.96 | 90.5 | 85.1 | 3.41 |

The release file had SHA-256 `ca2278adaa85725474e598f8e553ad272e14e4f51d6d9bc9a1aefc3cf4afddb8`. The queue-aware file had SHA-256 `e07b513b2b48c86a9994312bd2396c66e1e08c037b965cf6636d50f7c781078f`.

## Linux arm64

Linux arm64 guest with the network disabled, Node v22.18.0 for the test driver, 14 reported cores. Median whole-system utilization during the timed intervals was 13.2%.

[Trial summaries](../../evidence/bench/backlog-shop-linux-study-01/summary.json) · [Timing, database and recovery checks](../../evidence/bench/backlog-shop-linux-study-01/run.json) · [Request samples](../../evidence/bench/backlog-shop-linux-study-01/samples/)

### Queue-aware write compared with the release

| Workers | Clients | Rate | Higher | p95 | Lower | CPU | First | Second | Omit one |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | +1.0% | 8/12 | -1.4% | 8/12 | -2.5% | +0.5% | +1.4% | +1.0% to +1.1% |
| 1 | 4 | -0.1% | 6/12 | -0.8% | 8/12 | +1.6% | -1.7% | +0.2% | -0.2% to +0.0% |
| 1 | 32 | -0.3% | 6/12 | +0.4% | 6/12 | +0.0% | -0.6% | +0.3% | -0.6% to +0.1% |
| 4 | 32 | -0.0% | 6/12 | -1.6% | 8/12 | +1.0% | +0.0% | -0.0% | -0.3% to +0.3% |

### Absolute medians

| Workers | Clients | Server | Req/s | TTFB p95 | p50 | p95 | p99 | CPU µs | RSS MiB | Probe p95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | Release | 8,183 | 0.18 | 0.11 | 0.19 | 0.24 | 80.1 | 56.9 | 1.96 |
| 1 | 1 | Queue-aware | 8,229 | 0.18 | 0.11 | 0.19 | 0.24 | 78.6 | 57.3 | 1.98 |
| 1 | 4 | Release | 19,051 | 0.36 | 0.19 | 0.37 | 0.49 | 62.0 | 50.5 | 1.92 |
| 1 | 4 | Queue-aware | 19,070 | 0.36 | 0.19 | 0.37 | 0.49 | 62.5 | 51.3 | 1.96 |
| 1 | 32 | Release | 23,057 | 1.85 | 1.47 | 1.86 | 2.19 | 57.6 | 50.8 | 1.94 |
| 1 | 32 | Queue-aware | 22,933 | 1.90 | 1.49 | 1.91 | 2.19 | 57.6 | 51.4 | 1.95 |
| 4 | 32 | Release | 26,455 | 2.38 | 1.03 | 2.39 | 3.33 | 93.3 | 83.4 | 2.44 |
| 4 | 32 | Queue-aware | 26,623 | 2.33 | 1.05 | 2.34 | 3.34 | 95.7 | 83.4 | 2.37 |

The release file had SHA-256 `bf15f70351641dfafb0074e30a65f7f256921e0c887abb2eeb49569654518c4a`. The queue-aware file had SHA-256 `37aed4a34f34a2ad04bcc7150203a10726ac15e5c60fce3fcafd46f2d4d1950b`.
