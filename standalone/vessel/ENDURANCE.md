# Record shop endurance

[Verification](VERIFICATION.md) · [Checklist](../evidence/vessel/checklist.json) · [Source of the traffic](../bench/soak.mjs) · [Separately timed comparisons](../frameworks/README.md)

**412,664 mixed responses, 0 unexpected errors and 0 timeouts.** Each of the 5 runs lasted 30 minutes and 30 seconds. Across 305 fault cycles, the checks covered deliberate 400, 404 and 500 responses, a cancellation, a delayed request, a paused reader, cache invalidation and recovery. Each restart restored every private list and an independent guest view. SQLite checked 160 sessions, 173 final picks and all foreign keys.

![Server memory, JS heap and p95 completion throughout each test](endurance.svg)

## Responses

| Target and workers | Requests | p50 ms | p95 ms | p99 ms | Longest gap ms | Fault cycles | Picks after restart |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [Mac arm64 × 1](../evidence/vessel/verify/soak-mac-01/soak.json) | 82,511 | 1.24 | 5.10 | 8.14 | 1,992.7 | 61 | 37 |
| [Mac arm64 × 8](../evidence/vessel/verify/soak-pool-01/soak.json) | 82,557 | 1.12 | 4.44 | 7.23 | 1,952.0 | 61 | 32 |
| [Linux arm64 × 1](../evidence/vessel/verify/soak-linux-arm-01/soak.soak.json) | 82,520 | 4.61 | 12.14 | 16.66 | 1,959.0 | 61 | 36 |
| [Linux arm64 × 8](../evidence/vessel/verify/soak-arm-pool-01/soak.soak.json) | 82,558 | 4.69 | 11.43 | 15.81 | 290.3 | 61 | 32 |
| [Linux x64¹ × 1](../evidence/vessel/verify/soak-linux-x64-01/soak.soak.json) | 82,518 | 5.51 | 14.56 | 20.16 | 1,883.0 | 61 | 36 |

¹ Linux x64 ran through Rosetta. Linux arm64 used the same chip as the Mac. The five sessions overlapped on this host. Each paced driver cycled through 32 clients and periodically sent a burst from all clients. This is a recovery test at a fixed pace. Use the separate throughput study to compare speed. The table covers the complete run. The chart uses per-window p95 values from successive intervals of about 30 seconds. Gap measures the longest pause between request starts.

## Slow periods

Of 412,664 ordinary responses, 59 took at least 500 ms. For those requests, completion followed the first byte by at most 0.26 ms. We group overlapping slow responses using the first process sample to estimate UTC from the monotonic clock. End spread compares the last slow response in each affected run.

| Start UTC | End UTC | Runs | Slow responses | Save requests | Worst ms | End spread ms |
| --- | --- | --- | --- | --- | --- | --- |
| 10:20:41.884 | 10:20:43.062 | 4 | 52 | 11 | 1,172.8 | 399.8 |
| 10:21:14.469 | 10:21:16.472 | 4 | 7 | 4 | 1,991.1 | 12.0 |

The simultaneous delays include independent SQLite saves in different processes and databases. A synchronous write can hold up other work in its own JS worker. The shared host or storage path could explain the timing. The traces do not identify which system call stalled. In particular, these saves succeeded and cannot explain the separate HTTP 500 from the earlier regression.

## Resources

| Target and workers | RSS MiB | Peak RSS MiB | Peak used JS heap MiB | FDs | Peak queue | Max driver slip ms | Slips ≥250 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Mac arm64 × 1 | 50.4 → 55.8 | 77.4 | 28.4 | 46 → 46 | 31 | 140.8 | 0 |
| Mac arm64 × 8 | 89.3 → 121.5 | 123.5 | 9.0 | 81 → 81 | 4 | 63.6 | 0 |
| Linux arm64 × 1 | 50.5 → 52.8 | 75.7 | 29.3 | 49 → 49 | 31 | 39.9 | 0 |
| Linux arm64 × 8 | 90.6 → 136.0 | 139.0 | 9.4 | 84 → 84 | 4 | 29.1 | 0 |
| Linux x64¹ × 1 | 94.8 → 108.3 | 123.5 | 28.4 | 52 → 52 | 31 | 20.9 | 0 |

Arrows compare the median of the first ten active samples with the last ten. RSS is resident memory for the full process. FDs count open descriptors. The heap column gives the largest sampled **individual** V8 heap. Lines in the middle chart show each worker separately, measured from its first sample. RSS also includes code, stacks, native allocations and pages retained for reuse. Driver slip measures delay in the observer’s 100 ms clock. The final drain had no outstanding requests, queued jobs, fetches, timers or worker errors. The one-worker heaps dropped after growing. The eight-worker traces were still growing at the end, with far fewer requests per heap. A 30-minute test cannot establish a long-term memory ceiling. The [higher-volume shop runs](MEMORY.md) follow those heaps over more requests and include the worst individual responses.

[Earlier failed Linux regression](VERIFICATION.md#concurrent-saves) · [Replay logic](soak-audit.mjs) · [Time series generator](endurance.mjs). Run `node standalone/vessel/endurance.mjs --check` after the checklist replay.
