# Bless performance report

First release candidate `cbd42feb8b96` · 23 December 2026 · Apple M4 Pro, macOS 26.6.2 arm64, 14 logical cores, 48 GiB, AC power. A compiler and development refresh correction is being retested.

**The 100-page fixture built in 1.128 seconds with strict checks.** Next.js took 3.272 seconds. At 32 clients, the median trial p95 for fresh HTML was 2.457 ms through Blood and 27.066 ms through Next.js. All 900,000 timed responses passed, including 450,000 distinct values checked for freshness. A smaller client payload and faster builds are the most portable reasons to try this alpha. The absolute latency numbers belong to this machine.

[Full tables and ranges](evidence/bench/release/SUMMARY.md) · [Recorded trial data](evidence/bench/release/run.json) · [Raw HTTP samples](evidence/bench/release/samples/) · [Method and commands](bench/README.md)

## What a developer sees

<!-- headline -->
| Measurement | Blood | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Cold dev to checked HTML | 430.87 ms | 266.57 ms | 1299.30 ms |
| Cold dev to a working button | 478.00 ms | 321.82 ms | 1394.86 ms |
| Stateful save to repaint | 59.78 ms | 61.41 ms | 43.53 ms |
| 100 pages, clean build | 1.128 s | 1.128 s | 3.272 s |
| Unchanged rebuild | 0.839 s | 0.839 s | 2.662 s |
| Fresh HTML p95, first byte · 1 client | 0.124 ms | 0.160 ms | 1.621 ms |
| Fresh HTML p95, complete · 1 client | 0.137 ms | 0.177 ms | 1.648 ms |
| Fresh HTML p95, first byte · 32 clients | 2.457 ms | 2.498 ms | 27.066 ms |
| Fresh HTML p95, complete · 32 clients | 2.464 ms | 2.505 ms | 27.084 ms |
| External JS · gzip | 73,558 B | 73,558 B | 140,865 B |
| Page-specific JS · gzip | 175 B | 175 B | 0 B |
| Route index · gzip | 258 B | 258 B | 0 B |
| All captured initial resources · gzip | 75,064 B | 75,065 B | 143,499 B |
| Blue Hour to home, all resources · gzip | 576 B | 576 B | 788 B |
| Home to Blue Hour, all resources · gzip | 596 B | 595 B | 965 B |
| Direct visit to Blue Hour, usable | 56.59 ms | 64.26 ms | 49.18 ms |
| Direct visit to home, usable | 56.46 ms | 65.05 ms | 111.48 ms |
| Blue Hour to home, usable | 26.40 ms | 37.20 ms | 40.30 ms |
| Home to Blue Hour, usable | 30.20 ms | 34.50 ms | 42.20 ms |
<!-- /headline -->

These are medians. Both Bless servers use one production build. Edits pool 25 verified saves per engine. Browser sizes refer to the first direct visit to Blue Hour unless a direction is given. Page-specific means downloaded here and absent on a direct visit to home. Inline scripts are already in the document. Every downloaded resource was counted once in its phase and recompressed separately at gzip level 6. Small files can be sent uncompressed by the actual server. The numbers exclude HTTP headers.

The native dev server took about one third as long to reach an interactive page. Every measured Bless edit in this run repainted in under 100 ms. **Next.js still won on the edit loop** by 16.25 ms at the median. It also reached a usable Blue Hour page sooner on a direct production visit. The time ranges overlap on that visit and on both navigations. Those checks span frame boundaries and have only five trials per direction.

Bless used 47.8% less external JavaScript initially. The Next control loaded all the JavaScript needed for both tested pages up front. It paid zero extra JS on the second page. Bless paid 172 or 175 more compressed bytes plus data. Bless used fewer total bytes on each measured transition. The smaller script hypothesis holds for the initial page and fails for the page-specific portion.

## Server work

The following table gives p95 first-byte milliseconds. Both deltas compare Blood with **in-process Node**. Negative values favor Blood. The end delta uses the complete body. Lower p95 counts rounds in which Blood’s first byte came sooner than Node's. The last column gives median CPU microseconds per checked request for the complete Blood and Node process trees.

<!-- server -->
| Work · clients | Blood | Node | Next | Δ first | Δ end | Lower p95 | CPU µs B / N |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ssr · 1 | 0.124 | 0.160 | 1.621 | -22.6% | -22.8% | 2/5 | 75.8 / 70.7 |
| ssr · 32 | 2.457 | 2.498 | 27.066 | -1.6% | -1.6% | 2/5 | 57.6 / 45.4 |
| json · 1 | 0.108 | 0.110 | 0.322 | -2.0% | -2.3% | 2/5 | 78.1 / 79.6 |
| json · 32 | 1.721 | 2.134 | 9.682 | -19.4% | -19.0% | 4/5 | 42.4 / 32.2 |
| static · 1 | 0.046 | 0.063 | 0.160 | -26.2% | -23.9% | 5/5 | 8.1 / 22.9 |
| static · 32 | 1.407 | 1.431 | 2.833 | -1.7% | -1.8% | 1/5 | 8.0 / 17.4 |
| wave · 1 | 0.047 | 0.066 | 0.168 | -29.4% | -27.0% | 5/5 | 9.2 / 24.4 |
| wave · 32 | 1.887 | 1.823 | 2.513 | +3.5% | +3.5% | 1/5 | 8.4 / 18.3 |
| hit · 1 | 0.151 | 0.119 | 1.670 | +26.5% | +23.6% | 1/5 | 95.0 / 76.5 |
| hit · 32 | 2.757 | 2.795 | 30.808 | -1.3% | -1.4% | 2/5 | 52.5 / 45.8 |
| miss · 1 | 0.159 | 0.131 | 1.839 | +21.0% | +18.0% | 2/5 | 102.2 / 77.6 |
| miss · 32 | 2.773 | 2.788 | 29.881 | -0.5% | -0.5% | 4/5 | 63.9 / 69.1 |
<!-- /server -->

Fresh SSR requires a new UUID on the same URL, the exact ordered list, a working control and complete HTML. JSON has a separate changing value. Static is a 283-byte poster. Wave is a 10,121-byte graphic. Hit is a warm public loader result rendered into a fresh document. Miss uses a new key on each request. Next can persist cached data to disk and Bless keeps it in the renderer. Cache timings reflect both storage designs. Only the fresh SSR rows test the dynamic rendering hypothesis.

See the [single-client and 32-client tables](evidence/bench/release/SUMMARY.md#production-http) for p50, p95, p99, completion, requests per second, errors, CPU, RSS and p95 ranges for every workload. All measured production processes count. Endpoint RSS can double-count shared mappings and miss short peaks. A core fully in use is 100%. Client validation runs outside these process trees and can cap throughput for very small files.

### How sensitive is this result?

I retained every round. The host started with a one-minute load average of 12.85. The measured busy fraction including the harness, warmups and server ranged from 23.7% to 91.5% across the blocks, with a median of 44.8%. Other project loads were stopped. The last round was unusually slow on all three servers at 32 clients. The Next.js SSR p95 in that round reached 86.788 ms. No particular cause has been established.

These changes compare Blood with each control. “All five” compares the two median p95s. “Paired” takes the median of the five individual round ratios. “First four” drops the last round for both servers. The right column tries dropping each complete round once and shows the full range of results. The range describes sensitivity to the sample. It provides no confidence level.

<!-- sensitivity -->
| Fresh SSR p95 | Clients | Control | All five | Paired | First four | Drop any one |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| First byte | 1 | Node | -22.6% | +22.8% | +2.9% | -16.9% to +2.9% |
| First byte | 1 | Next | -92.4% | -93.2% | -91.7% | -93.4% to -91.7% |
| First byte | 32 | Node | -1.6% | +0.0% | +2.4% | -1.0% to +2.8% |
| First byte | 32 | Next | -90.9% | -90.9% | -91.3% | -91.3% to -90.6% |
| Complete | 1 | Node | -22.8% | +20.5% | +2.9% | -16.6% to +2.9% |
| Complete | 1 | Next | -91.7% | -92.5% | -91.0% | -92.9% to -91.0% |
| Complete | 32 | Node | -1.6% | -0.1% | +2.4% | -0.9% to +2.9% |
| Complete | 32 | Next | -90.9% | -90.9% | -91.2% | -91.2% to -90.6% |
<!-- /sensitivity -->

### What the native hop costs

Blood accepts TCP, parses the request and selects a route. A supervisor and a warm Node renderer complete its process tree. The Node control accepts and renders in one process using the same modules. Every Bless response is checked for the actual engine. The harness checks the browser-facing listener’s PID and required process roles before timing, then requires their presence at both ends of each timed block.

Blood fresh SSR, in microseconds, shows p50 / p95 for each stage. Values are medians of the per-trial percentiles.

<!-- phases -->
| Clients | Route | Ingress | Setup | Load | Render | Handler |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 / 1 | 8 / 16 | 5 / 9 | 6 / 9 | 10 / 15 | 24 / 38 |
| 32 | 0 / 0 | 858 / 1851 | 4 / 6 | 5 / 6 | 8 / 11 | 19 / 28 |
<!-- /phases -->

Route includes request validation. Ingress includes the private socket, parsing in Node and any wait for the renderer. Setup overlaps module loading with constructing a Web Request. The handler already includes setup, load and render. The figures do not add up to client latency. The reply path, kernel buffering and client scheduling lack separate clocks. A zero can mean less than a microsecond. Neither the full client residual nor the entire queue is attributable to Blood.

### Focused native repeat

<!-- native -->
<!-- /native -->

**Keep the native path for direct file delivery.** For a single client it had lower p95 on both files in every round, and both concurrency levels used substantially less process-tree CPU per file. At 32 clients, the larger graphic’s median p95 favored Node. For fresh SSR the ratios of medians cleared the under-5% overhead target, but Blood won just two of five individual rounds at each concurrency and used more CPU per render. The dynamic ranking is too sensitive to justify a native speed claim. For dynamic-only workloads the single-process Node adapter is the simpler default to operate. The CLI continues to default to Blood so it is always clear when that integration is being tested.

The [separate seven-round run](evidence/bench/native-cost/SUMMARY.md) on the earlier runtime covered 560,000 timed responses. Native fresh SSR p95 was about 3% above direct Node at one client and 6% above at 32. [Three paired native experiments](native/experiments/README.md) removed the local static response branch and sent the same file through the renderer. For one client, keeping the file in Blood cut p95 by 11–45% across the two files and three runs. Results at 32 clients changed direction. An earlier [first wire proof](evidence/first/README.md) used new connections, tiny samples and a serial listener. It is preserved only as an integration milestone.

## What changed during development

### Stateful edits and route count

The [first five-round run](evidence/bench/alpha-baseline/SUMMARY.md) missed the 100 ms edit target at 134.77 ms for Blood. We separated compiler work from the save-to-repaint check. Each profile changes a real shared view, checks that the matching entry includes the new text, discards three warmups and measures 20 more revisions. The inspector observes the JS compiler host. Idle time includes waiting for esbuild in another process.

| Compiler experiment | Median ms | Decision |
| --- | ---: | --- |
| [Initial 100-page graph](evidence/profiles/before.json) | 84.73 | Profile before changing it |
| [Reuse exact page transforms](evidence/profiles/cached-transforms.json) | 94.73 | Wall time got worse in isolation. Retain only with the measured combined improvements |
| [Native relative resolution](evidence/profiles/native-resolve.json) | 78.38 | Keep resolution in esbuild. Check final physical module paths |
| [In-memory browser output](evidence/profiles/dev-memory.json) | 42.43 | Keep, materialize lazy server entries as needed |
| [Initial 1,000-page compiler](evidence/profiles/original-1000.json) | 217.52 | Rebuilding the whole graph scales poorly |
| [Compile visited entries](evidence/profiles/active-1000.json) | 43.67 | Keep. A first visit now pays compilation time |

The corresponding [100-page browser repeat](evidence/bench/dev-memory/SUMMARY.md) reached 77.92 ms through Blood. Another [500 edits](evidence/soak/README.md) exposed a growing directory of obsolete ESM files. Reference counting reduced the final count from 506 to 6. The runtime and browser can still retain evaluated modules.

The larger experiment used three starts and 15 state-preserving saves per engine at each step. It is exploratory. The first entry is warm after startup. The editor test changes its shared view. Real sessions grow their active graph as they visit other pages.

| 1,000 pages | Blood edit | Node edit | Next edit |
| --- | ---: | ---: | ---: |
| [Eager](evidence/bench/scale-dev/SUMMARY.md) | 260.98 ms | 261.30 ms | 78.02 ms |
| [Compile on demand](evidence/bench/scale-active/SUMMARY.md) | 90.50 ms | 78.53 ms | 76.71 ms |
| [Reuse discovery on ordinary saves](evidence/bench/scale-discovery/SUMMARY.md) | 59.48 ms | 60.05 ms | 76.73 ms |

Development activates routes on first request above 32 routes. A cold page can reveal an import error later. The [installed-app checks](evidence/integration/packed-active.json) exercise a first visit, two tabs, concurrent API calls and a shared layout. Production still compiles, checks and bundles every entry. Renames, links, deletions, public files and unknown events force a directory scan.

### Browser bytes and first click

At 1,000 pages, the [first run](evidence/bench/scale-1000/SUMMARY.md) found 21,414 gzip bytes of route metadata on every direct load. The [sectioned index](evidence/bench/scale-index/SUMMARY.md) brought this to 259 gzip bytes with 210 more bytes of JS. Blue Hour’s total fell from 95,985 to 75,041 recompressed bytes. The small primary map actually travels as 491 uncompressed bytes when the server uses its normal size threshold. On the repeat, checked clean builds took 1.827 s for Bless and 10.779 s for Next. Three trials do not establish a build regression or improvement between the two Bless versions.

To expose the deferred work, a separate 1,000-page fixture puts 998 page modules and an API under one literal prefix. An [initial trial](evidence/bench/section-index/run.json) and a [confirmation run](evidence/bench/section-confirm/run.json) each compared ten visits per case. In the confirmation run the primary map dropped from 21,047 to 189 gzip bytes. A first entry into the large section adds 20,951 gzip bytes. A click with no prior focus went from 5.35 to 6.10 ms on loopback. With keyboard focus and a completed map fetch before clicking it went from 5.10 to 4.80 ms. Focus requested no page. Simulated map failures produced a single document visit to the API. This probe ends at a successful button state change, so its times are separate from the main frame-based navigation test. A distant host could make the extra round trip much more expensive. Use `node tools/audit-sections.mjs` to recompute both trials, or `node tools/section-check.mjs my-sections` to compare the old single map with today’s package in a checkout containing commit `7300062`.

### Streaming and JSON

The [original stream test](evidence/integration/streaming-first-attempt.json) returned 502 on a producer failure before any content. Reading the Web Response directly gives the framework control of header commitment and backpressure. The [regression test](tests/streaming.mjs) verifies 24 MiB, cancellation, a traced early 500 and interruption after a successful first chunk.

[Separate before](evidence/bench/response-before/SUMMARY.md) and [after](evidence/bench/response-direct/SUMMARY.md) runs lowered JSON p95 at 32 clients but moved fresh SSR substantially as well. To distinguish the change from run-to-run variation, [the paired harness](bench/response-pairs.mjs) loads two local archives with the same Blood executable and one production build. It runs ten rounds, both engines, one and 32 clients, JSON and fresh SSR. Within each pair one side serves at a time and the lead alternates. Each block discards 512 warmups and times 4,096 checked requests.

[All 655,360 responses](evidence/bench/response-alternating/run.json) passed. JSON first-byte p95 fell in **40 of 40 pairs**. Blood changed from 0.122 to 0.084 ms at one client and 3.498 to 1.461 ms at 32. At 32 the median process-tree CPU cost fell from 104.4 to 36.0 µs per request. The direct Node control also improved. The unchanged SSR path’s median p95 moved by less than 3% in every configuration. An earlier [failed start](evidence/bench/response-paired/run.json) recorded no samples because the harness expected a concrete port argument while the listener was assigned port zero. A reserved loopback port fixed the identification check.

[Four native code candidates](native/experiments/README.md#four-changes-left-out) stayed out of the release. In-place connection updates, direct descriptor I/O, vectored writes and borrowing header bytes each showed inconsistent benefits, worse results on another workload or both. Source patches and raw trials remain alongside the control.

## Reproduce

Use [the setup instructions](START-HERE.md) to install both locks once. Close competing builds and load generators. The default `npm run bench` uses five rounds with 1,000 measured requests per block. Use this command for the larger sample count in the release tables. Pick a fresh label each time.

```sh
npm run bench -- --samples=5000 --warmup=512 --label=my-release
node bench/audit.mjs evidence/bench/my-release
node bench/compare.mjs evidence/bench/my-release
```

The [method](bench/README.md) covers how visits, edits, fresh values and matching styles are validated. Both apps use React and React DOM 19.3.1 and TypeScript 6.0.3. The pinned stable Next.js 16.5.3 App Router also uses its bundled React 19.3.0-canary-89d7b2b4-20261123. Its server-component wire format and generated type checks are part of the control. Bless uses ordinary SSR plus hydration. Link data prefetch is disabled in the comparison. Node 22.18.0, npm 10.9.3, Chrome 159.0.8154.113 and the Blood 0.0.19 listener were used here. One fixture on loopback cannot predict performance on another application or network.

Development starts time process launch through the same first browser response and a successful interaction. Framework caches are cleared, OS caches can stay warm. Browser repaint uses a mutation observer and two animation frames. Production uses HTTP/1.1 keep-alive with identity encoding, closed-loop clients, a 10 s deadline and fresh servers for each engine in each round. The first socket data event marks first byte. The HTTP end event marks completion. Percentiles use nearest rank within a trial. The report gives medians of trial percentiles. Trial ranges are descriptive. Tiny time differences and five trials provide little evidence of a ranking. The harness marks under-sampled tails and retains failures in the denominator.

**One-time costs.** On this Mac a [clean source export](evidence/clean/source-archive.json) installed the workspace lock from a populated offline cache in 0.839 s and the separate Next lock in 2.935 s. Restoring the prebuilt listeners took 0.217 s. These are single observations, excluding network downloads. The [compiler check](evidence/first/native/build-release-darwin-arm64.json) verified and unpacked the cached Blood distribution in 1.657 s, compiled a cold native release in 5.896 s and repeated in 0.384 s. The upstream network download was not timed. These costs are excluded from app builds. A generated app needs no Blood installation.

For independent checks of saved tables, samples and the exact historical pair, use the commands below in the Git checkout. The last command generates fresh evidence from two historical local archives. Never run a second load test alongside it.

```sh
node bench/audit.mjs evidence/bench/release
node bench/score.mjs
node bench/response-pairs.mjs response-alternating audit
node tools/audit-soak.mjs
node native/experiments/audit.mjs
node bench/response-pairs.mjs my-pair 1681b7f 557dfa9
```
