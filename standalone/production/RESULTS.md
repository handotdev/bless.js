# Vessel standalone 0.2.0-alpha.2 results

**Ready for a controlled ARM64 pilot.** The release passed the local startup, recovery, HTTP, npm fixture and diagnostics checks. Native Linux x64 verification is still open. All testing used one Apple silicon Mac. Linux ARM64 ran in a local VM and Linux x64 ran under CPU translation.

Use [the release inventory](release.json) to identify these builds. Run `npm run check:production` to verify the installer, check the inputs and replay the retained evidence. To run actual servers, use the [live test instructions](README.md#reproduce-from-a-clean-checkout). The [operator guide](OPERATIONS.md) covers private ingress, TLS termination, logging, data and rollback.

## Concurrent SQLite startup and recovery

The old Linux ARM64 diagnostic build passed 2,000 single-listener starts. With two listeners opening the same new file it returned HTTP 500 in **42 of 125 rollouts**. SQLite reported `SQLITE_BUSY` during setup. A separate aborted first save left a session without a pick. The [original single-listener incident](../evidence/vessel/verify/arm-final-01/regression.json) lacked a numeric SQLite code, so its exact cause remains unknown.

Alpha.2 bounds the wait for WAL initialization, checks the schema under a write lock and commits a new session and its first pick together. A lock held beyond the budget now yields a non-cacheable 503 with `Retry-After: 1`. The server never automatically repeats application writes. [Baseline and release assertions](checks.test.mjs) · [Storage implementation](../engine/database.c) · [Shop transactions](../../examples/shop/lib/catalog.server.ts)

| Target | Fresh stores | Two-listener rollouts | Failed first saves | Forced stops |
| --- | ---: | ---: | ---: | ---: |
| [Mac ARM64](evidence/checks-extended/darwin-arm64/results.json) | 1,000 | 550 | 0 | 120 |
| [Linux ARM64](evidence/checks-extended/linux-arm64/results.json) | 7,500 | 2,500 | 0 | 180 |
| [Linux x64 (translated)](evidence/checks-extended/linux-x64/results.json) | 300 | 150 | 0 | 30 |
| **Total** | **8,800** | **3,200** | **0** | **330** |

- Each of the 12,000 rounds started with an empty store and 32 concurrent shoppers. Each listener ran eight workers. Across the [initial](evidence/checks/) and [extended](evidence/checks-extended/) runs, 384,000 first saves and 514,560 private reads passed. The tests checked the stored rows, cookie isolation and access after restart.
- The separate [crash tests](recovery.mjs) killed the server during a second wave of writes and changed the worker count on restart. All 15,461 acknowledged saves survived. Of 5,659 requests without a confirmed reply, 281 had already committed. Retrying the shop's idempotent save recovered the expected state without duplicates. A process kill tests crash recovery. Power loss and filesystem failure remain untested.
- The [upgrade test](upgrade.mjs) preserved an edited catalog and existing private picks across the two versions. The [full-volume tests](volume.test.mjs) verified recovery after running out of database or log space. A failed first write set no cookie. Previously acknowledged changes survived. A full log volume incremented the dropped-event counter while saves continued.
- The [live backup drill](OPERATIONS.md#recover-a-shop-backup) restored two snapshots on each target. The first contained 32 sessions and 64 picks. The second included 32 removals and eight new shoppers, with 40 sessions and 40 picks. Each copy returned the expected private lists, accepted independent writes and preserved them across a worker-count change. The original shop kept its own state. [Mac](evidence/backup/darwin-arm64.json) · [Linux ARM64](evidence/backup/linux-arm64.json) · [Translated x64](evidence/backup/linux-x64.json)

## Errors, transport and packages

| Check | Result |
| --- | --- |
| [HTTP](http.mjs) and [capacity](capacity.mjs) | Each target passed 288 exchanges, including deliberate failures. After 192 disconnected clients and six deliberate capacity refusals, all 19 recovery requests passed and the tracked buffers drained. |
| [Application failures](faults.mjs) | 27 cases per target covered exceptions, deadlines, cancellation, SQL failures, rollback and handler recovery. Private error details stayed out of public replies. |
| [Concurrent diagnostics](log-load.test.mjs) | 61,830 responses matched their delivery logs and worker traces. All 768 intentionally rejected writes had the correct SQLite error and request ID. Zero dropped events in this run. |
| [Package coverage](../BUNDLING.md#built-in-imports-in-020-alpha2) | 14 direct dependencies in the portable fixture plus [Drizzle](library-test.mjs) over SQLite. Chrome checked the store and reading list. General Node APIs, native addons and computed module lookup remain outside the supported subset. |
| [Regression checks](verification.test.mjs) | 40 groups across the three targets. The Linux app containers ran unprivileged, offline, with read-only roots and no Node or `node_modules`. |
| [Rebuilds](rebuild.test.mjs) | Clean builds reproduced both npm archives, all 18 default Mac-built executables and all 12 Linux executables from each Linux builder. The full release inventory covers 33 executables. |

The [sanitizer runs](evidence/sanitizers.json) exercised shared C code in the QuickJS-NG test harness with release JavaScript payloads. The production V8 binary was tested separately.

## Sustained private sessions

Six [30.5-minute runs](endurance.test.mjs) kept 32 private sessions active. All **495,745 ordinary requests** completed without an unexpected error or timeout. There were also 366 deliberate interruptions or failures. Each run checked private data after restart and ended with its starting file descriptor count. These runs shared a busy machine. The longest request took 2.41 seconds, so the small percentile figures cannot serve as a latency guarantee.

| Target | Workers | Ordinary requests | p95 ms | p99 ms | Max ms | Max sampled RSS MiB | Max open descriptors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Mac ARM64](evidence/endurance/darwin-arm64-1/audit.json) | 1 | 82,460 | 5.24 | 12.25 | 2279.27 | 57.5 | 46 |
| [Mac ARM64](evidence/endurance/darwin-arm64-8/audit.json) | 8 | 82,916 | 5.13 | 8.85 | 1853.53 | 88.1 | 81 |
| [Linux ARM64](evidence/endurance/linux-arm64-1/audit.json) | 1 | 82,324 | 12.92 | 32.82 | 2406.03 | 75.3 | 49 |
| [Linux ARM64](evidence/endurance/linux-arm64-8/audit.json) | 8 | 82,877 | 7.35 | 13.69 | 1897.19 | 132.6 | 84 |
| [Linux x64 (translated)](evidence/endurance/linux-x64-1/audit.json) | 1 | 82,280 | 15.55 | 39.05 | 2159.93 | 125.5 | 52 |
| [Linux x64 (translated)](evidence/endurance/linux-x64-8/audit.json) | 8 | 82,888 | 7.92 | 13.59 | 1905.92 | 270.2 | 87 |

Separate Mac memory tests ran 1,638,400 requests and 163,840 writes per configuration with 32 clients. [One worker](evidence/memory/1/summary.json) reached 83.1 MiB sampled RSS and ended at 68.7 MiB. [Eight workers](evidence/memory/8/summary.json) reached 330.3 MiB and ended at 247.8 MiB. Open descriptor counts stayed at 46 and 81 respectively. Start with one worker and measure the actual concurrency and memory budget before scaling.

## Framework comparison

The [signed-in shop comparison](STORE.md) runs the packaged standalone server, Vessel on Node, both Next.js routers, React Router and TanStack Start. That workload uses 20% writes and includes no timed static assets. Keep its throughput figures separate from the release comparison below.

On Linux ARM64 at 32 clients, the default standalone build handled 12,457 requests/s at 3.35 ms p95. Vessel on Node handled 7,992, Next.js App Router 1,371 and Pages Router 2,303. These are medians from 14 rounds on one Docker VM with memory-backed SQLite storage. With one client, the default server led the Node build in nine of 14 rounds. The linked report includes both Mac runs and the cost of using eight workers.

## Throughput changes from alpha.1

With eight workers and 32 clients the Mac shop improved in all ten pairs. Throughput rose 28.83%, and p95 fell from 4.292 to 1.555 ms. Median response time **increased** from 0.509 to 0.740 ms. The Linux ARM64 shop gained 1.50% on median throughput, winning four of ten pairs. That difference is inconclusive. With one client, shop throughput fell about 3% and JSON throughput fell about 5.5% on both platforms.

The [comparison driver](compare.mjs) alternated release order in ten pairs per setting. Each platform handled 640,000 timed, verified responses. Shop traffic here included 10% writes. The tables show medians across runs, with alpha.1 first and alpha.2 second. Each p95 measures time to the complete response. The load generator shared the host over loopback. [Mac runs](evidence/performance/darwin-arm64.json) · [Linux runs](evidence/performance/linux-arm64.json) · [Recalculation](measurements.test.mjs)

| Host | Workers / clients | Workload | Requests/s | Change | p95 ms |
| --- | ---: | --- | ---: | ---: | ---: |
| Mac ARM64 | 1 / 1 | JSON | 17,295 → 16,345 | -5.49% | 0.062 → 0.068 |
| Mac ARM64 | 1 / 1 | SSR | 14,966 → 14,766 | -1.34% | 0.073 → 0.075 |
| Mac ARM64 | 1 / 1 | Static | 15,709 → 15,446 | -1.68% | 0.063 → 0.068 |
| Mac ARM64 | 1 / 1 | Shop | 9,005 → 8,710 | -3.28% | 0.199 → 0.203 |
| Mac ARM64 | 8 / 32 | JSON | 49,214 → 48,916 | -0.60% | 1.147 → 1.157 |
| Mac ARM64 | 8 / 32 | SSR | 44,735 → 44,616 | -0.27% | 1.235 → 1.239 |
| Mac ARM64 | 8 / 32 | Static | 24,733 → 25,391 | +2.66% | 1.878 → 1.415 |
| Mac ARM64 | 8 / 32 | Shop | 27,162 → 34,993 | +28.83% | 4.292 → 1.555 |
| Linux ARM64 | 1 / 1 | JSON | 10,288 → 9,717 | -5.55% | 0.133 → 0.153 |
| Linux ARM64 | 1 / 1 | SSR | 9,160 → 9,005 | -1.69% | 0.157 → 0.169 |
| Linux ARM64 | 1 / 1 | Static | 18,110 → 17,349 | -4.20% | 0.044 → 0.045 |
| Linux ARM64 | 1 / 1 | Shop | 4,961 → 4,804 | -3.18% | 0.373 → 0.377 |
| Linux ARM64 | 8 / 32 | JSON | 29,106 → 30,432 | +4.56% | 1.970 → 1.818 |
| Linux ARM64 | 8 / 32 | SSR | 25,504 → 27,457 | +7.65% | 2.285 → 2.049 |
| Linux ARM64 | 8 / 32 | Static | 18,220 → 17,872 | -1.91% | 2.214 → 2.355 |
| Linux ARM64 | 8 / 32 | Shop | 19,555 → 19,849 | +1.50% | 3.231 → 3.032 |

## Remaining release checks

A separate [offline x64 rehearsal](evidence/linux-x64-extended.json) finished all 100 rollouts and ten forced restarts. The one-worker and eight-worker endurance runs checked 261,252 and 259,560 responses respectively. Together that was 520,812 responses including 115,736 writes. Both passed their memory and file descriptor limits. The guest reported Rosetta translation. These counts are separate from the earlier six endurance runs.

The [x64 kit](native-x64/README.md) contains the four release executables, a verifier and checksums. It needs one complete run on confirmed x86-64 hardware. The [result checker](native-result.mjs) rejects rehearsals. Keep the Linux x64 target provisional until that result is available.

Before serving a public workload, test its actual dependencies, ingress, storage, backups and limits on the intended machines. These results cover the shipped examples and the documented HTTP/1.1 subset. They cannot establish Internet-facing readiness, cross-machine consistency or a universal framework ranking.
