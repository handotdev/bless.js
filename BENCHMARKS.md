# Bless performance report

Local alpha `193166262e80` · 23 December 2026 · Apple M4 Pro, macOS 26.6.2 arm64, 14 logical cores, 48 GiB, AC power.

**The 100-page fixture built in 1.123 seconds with strict checks.** Next.js took 3.567 seconds. At 32 clients, the median trial p95 for the first byte of fresh HTML was 3.103 ms through Blood and 29.418 ms through Next.js. Complete HTML followed at 3.110 and 29.490 ms. All 900,000 timed responses passed, including 450,000 distinct values checked for freshness. Faster builds and a smaller initial payload are compelling reasons to try this alpha. Absolute latency belongs to this machine.

[Full tables and ranges](evidence/bench/release-final/SUMMARY.md) · [Recorded trial data](evidence/bench/release-final/run.json) · [Raw HTTP samples](evidence/bench/release-final/samples/) · [Method and commands](bench/README.md)

## What a developer sees

<!-- headline -->
| Measurement | Blood | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Cold dev to checked HTML | 437.92 ms | 271.84 ms | 1331.84 ms |
| Cold dev to a working button | 488.04 ms | 320.81 ms | 1427.23 ms |
| Stateful save to repaint | 60.06 ms | 60.05 ms | 43.79 ms |
| 100 pages, clean build | 1.123 s | 1.123 s | 3.567 s |
| Unchanged rebuild | 1.018 s | 1.018 s | 2.587 s |
| Fresh HTML p95, first byte · 1 client | 0.208 ms | 0.128 ms | 2.737 ms |
| Fresh HTML p95, complete · 1 client | 0.225 ms | 0.141 ms | 2.820 ms |
| Fresh HTML p95, first byte · 32 clients | 3.103 ms | 2.891 ms | 29.418 ms |
| Fresh HTML p95, complete · 32 clients | 3.110 ms | 2.899 ms | 29.490 ms |
| External JS · gzip | 73,567 B | 73,567 B | 140,865 B |
| Page-specific JS · gzip | 175 B | 175 B | 0 B |
| Route index · gzip | 258 B | 258 B | 0 B |
| All captured initial resources · gzip | 75,073 B | 75,074 B | 143,500 B |
| Blue Hour to home, all resources · gzip | 575 B | 575 B | 787 B |
| Home to Blue Hour, all resources · gzip | 596 B | 595 B | 966 B |
| Direct visit to Blue Hour, usable | 50.37 ms | 53.37 ms | 52.15 ms |
| Direct visit to home, usable | 61.37 ms | 62.07 ms | 103.87 ms |
| Blue Hour to home, usable | 28.90 ms | 32.00 ms | 37.90 ms |
| Home to Blue Hour, usable | 36.90 ms | 32.00 ms | 36.00 ms |
<!-- /headline -->

These are medians. Both Bless servers use one production build. Edits pool 25 verified saves per engine. Browser sizes refer to the first direct visit to Blue Hour unless a direction is given. Page-specific means downloaded here and absent on a direct visit to home. Inline scripts are already in the document. Every downloaded resource was counted once in its phase and recompressed separately at gzip level 6. Small files can be sent uncompressed by the actual server. The numbers exclude HTTP headers.

The native dev server took about one third as long to reach an interactive page. Every measured Bless edit in this run repainted in under 100 ms. **Next.js still won on the edit loop** by 16.27 ms at the median. Navigation was mixed. Bless reached a usable home page sooner when leaving Blue Hour, and Next.js led by 0.9 ms in the reverse direction. The ranges overlap on both direct visits and both navigations. These checks span frame boundaries and have only five trials per direction.

Bless used 47.8% less external JavaScript initially. The Next control loaded all the JavaScript needed for both tested pages up front. It paid zero extra JS on the second page. Bless paid 172 or 175 more compressed bytes plus data. Bless used fewer total bytes on each measured transition. The smaller script hypothesis holds for the initial page and fails for the page-specific portion.

## Server work

The following table gives p95 first-byte milliseconds. Both deltas compare Blood with **in-process Node**. Negative values favor Blood. The end delta uses the complete body. Lower p95 counts rounds in which Blood’s first byte came sooner than Node's. The last column gives median CPU microseconds per checked request for the complete Blood and Node process trees.

<!-- server -->
| Work · clients | Blood | Node | Next | Δ first | Δ end | Lower p95 | CPU µs B / N |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ssr · 1 | 0.208 | 0.128 | 2.737 | +62.5% | +58.9% | 1/5 | 109.1 / 62.9 |
| ssr · 32 | 3.103 | 2.891 | 29.418 | +7.3% | +7.3% | 2/5 | 69.0 / 46.7 |
| json · 1 | 0.133 | 0.088 | 0.677 | +51.5% | +49.1% | 1/5 | 84.1 / 63.9 |
| json · 32 | 1.882 | 2.004 | 9.942 | -6.1% | -5.7% | 3/5 | 43.5 / 41.5 |
| static · 1 | 0.047 | 0.052 | 0.263 | -9.9% | -8.9% | 4/5 | 7.3 / 25.5 |
| static · 32 | 1.626 | 1.482 | 2.758 | +9.7% | +9.6% | 3/5 | 8.5 / 17.3 |
| wave · 1 | 0.054 | 0.062 | 0.345 | -12.7% | -11.9% | 3/5 | 9.5 / 21.6 |
| wave · 32 | 2.832 | 2.573 | 2.973 | +10.1% | +10.0% | 3/5 | 9.9 / 19.1 |
| hit · 1 | 0.234 | 0.170 | 2.261 | +37.8% | +34.4% | 2/5 | 103.2 / 108.6 |
| hit · 32 | 2.866 | 2.961 | 37.724 | -3.2% | -3.3% | 4/5 | 53.2 / 46.3 |
| miss · 1 | 0.212 | 0.158 | 2.616 | +33.6% | +30.3% | 2/5 | 120.6 / 88.2 |
| miss · 32 | 3.192 | 3.374 | 37.322 | -5.4% | -5.4% | 3/5 | 74.1 / 67.7 |
<!-- /server -->

Fresh SSR requires a new UUID on the same URL, the exact ordered list, a working control and complete HTML. JSON has a separate changing value. Static is a 283-byte poster. Wave is a 10,121-byte graphic. Hit is a warm public loader result rendered into a fresh document. Miss uses a new key on each request. Next can persist cached data to disk and Bless keeps it in the renderer. Cache timings reflect both storage designs. Only the fresh SSR rows test the dynamic rendering hypothesis.

See the [single-client and 32-client tables](evidence/bench/release-final/SUMMARY.md#production-http) for p50, p95, p99, completion, requests per second, errors, CPU, RSS and p95 ranges for every workload. All measured production processes count. Endpoint RSS can double-count shared mappings and miss short peaks. A core fully in use is 100%. Client validation runs outside these process trees and can cap throughput for very small files.

### How sensitive is this result?

I retained every round. The host started with a one-minute load average of 10.41. The measured busy fraction including the harness, warmups and server ranged from 27.2% to 97.3% across the blocks, with a median of 62.7%. Other project loads were stopped. Round three was slowest on all three servers at 32 clients. The SSR p95 reached 4.915 ms on Blood, 7.105 ms on Node and 50.061 ms on Next.js. I could not isolate the cause. An [earlier 900,000-response candidate](evidence/bench/release/SUMMARY.md) had a slow fifth round. Its numbers stay separate because the compiler and development refresh behavior subsequently changed.

These changes compare Blood with each control. “All five” compares the two median p95s. “Paired” takes the median of the five individual round ratios. “First four” drops the last round for both servers. The right column tries dropping each complete round once and shows the full range of results. The range describes sensitivity to the sample. It provides no confidence level.

<!-- sensitivity -->
| Fresh SSR p95 | Clients | Control | All five | Paired | First four | Drop any one |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| First byte | 1 | Node | +62.5% | +35.0% | +137.3% | +47.9% to +194.5% |
| First byte | 1 | Next | -92.4% | -88.6% | -86.3% | -92.0% to -86.3% |
| First byte | 32 | Node | +7.3% | +0.7% | +21.0% | +3.9% to +21.0% |
| First byte | 32 | Next | -89.5% | -89.5% | -89.1% | -89.4% to -89.1% |
| Complete | 1 | Node | +58.9% | +37.2% | +138.0% | +47.5% to +187.9% |
| Complete | 1 | Next | -92.0% | -87.8% | -85.4% | -91.6% to -85.4% |
| Complete | 32 | Node | +7.3% | +0.7% | +21.1% | +3.9% to +21.1% |
| Complete | 32 | Next | -89.5% | -89.5% | -89.1% | -89.4% to -89.1% |
<!-- /sensitivity -->

### What the native hop costs

Blood accepts TCP, parses the request and selects a route. A supervisor and a warm Node renderer complete its process tree. The Node control accepts and renders in one process using the same modules. Every Bless response is checked for the actual engine. The harness checks the browser-facing listener’s PID and required process roles before timing, then requires their presence at both ends of each timed block.

Blood fresh SSR, in microseconds, shows p50 / p95 for each stage. Values are medians of the per-trial percentiles.

<!-- phases -->
| Clients | Route | Ingress | Setup | Load | Render | Handler |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 / 2 | 12 / 28 | 7 / 22 | 7 / 12 | 12 / 24 | 29 / 65 |
| 32 | 0 / 1 | 884 / 2072 | 4 / 8 | 5 / 8 | 9 / 16 | 19 / 36 |
<!-- /phases -->

Route includes request validation. Ingress includes the private socket, parsing in Node and any wait for the renderer. Setup overlaps module loading with constructing a Web Request. The handler already includes setup, load and render. The figures do not add up to client latency. The stock trace has no separate clock for the reply path. A zero can mean less than a microsecond.

### Two directions of the private socket

A [separate measurement](evidence/bench/hop-final/run.json) correlated 65,536 timed requests using the same 100-page fixture, a temporary instrumented listener and an instrumented Node worker. The [raw series](evidence/bench/hop-final/samples.json.gz) also includes the control. Each of eight rounds alternated the stock and instrumented pairs, with 512 warmups and 4,096 timed requests per block. All 131,072 timed HTML responses passed. The table gives medians of block p50 / p95, in microseconds.

<!-- hops -->
| Clients | Route | Into Node | Node to end | Back to Blood | Check reply | Browser socket | Dispatch to first send |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0.63 / 1.44 | 8.31 / 15.92 | 29.31 / 53.98 | 8.35 / 14.71 | 0.71 / 1.04 | 2.83 / 7.71 | 50.46 / 94.31 |
| 32 | 0.52 / 0.94 | 923.46 / 1895.33 | 23.87 / 31.98 | 8.67 / 20.65 | 0.67 / 0.90 | 2.69 / 7.58 | 960.85 / 1937.50 |
<!-- /hops -->

At one client, the journey in each direction took about 8 µs at the median. At 32 clients most elapsed time before the first write fell between dispatch and the Node request event. That interval includes scheduling, queueing, HTTP parsing and socket work. The return interval starts just before `res.end` and ends just after Blood’s first successful read. The browser socket column measures the first send call. The kernel can still buffer data. The final column measures the entire interval directly, so summing column percentiles would be misleading.

The [probe](native/experiments/hops.mjs) adds clock reads, in-memory recording and three digits to a private header. Client p95 moved from 0.142 to 0.144 ms at one client and from 2.228 to 2.073 ms at 32. Small effects are sensitive to measurement. These times help locate the wait and do not enter the release rankings.

### Focused native repeat

The main comparison missed the under-5% SSR overhead target at both loads. To narrow the uncertainty, a [separate run on the same release](evidence/bench/native-final/SUMMARY.md) tested just the two listeners for 16 rounds. Each block discarded 1,024 warmups and measured 10,000 requests. All 1,280,000 timed responses passed. Columns show first-byte p95 in ms, ratios of medians, the median paired change, completion p95 change, count of rounds where Blood led, and CPU per request.

<!-- native -->
| Work · clients | Blood | Node | Δ first | Δ paired | Δ end | Lower p95 | CPU µs B / N |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ssr · 1 | 0.136 | 0.109 | +24.8% | +25.0% | +24.2% | 2/16 | 91.0 / 73.9 |
| ssr · 32 | 2.957 | 2.825 | +4.7% | -0.1% | +4.6% | 8/16 | 71.7 / 56.0 |
| static · 1 | 0.042 | 0.056 | -24.6% | -28.7% | -23.7% | 16/16 | 7.8 / 23.9 |
| static · 32 | 1.189 | 1.247 | -4.6% | -3.8% | -4.7% | 14/16 | 7.8 / 23.0 |
<!-- /native -->

**Keep the native path for direct file delivery.** The small poster had lower p95 on Blood in all 16 single-client rounds and 14 of 16 rounds at 32 clients. Both concurrency levels used about a third of Node’s process-tree CPU per file. This benefit has limits. Both files favored Node on median p95 at 32 clients in the shorter three-way run.

**The native SSR target remains open.** At one client Blood added about 27 µs to p95 in the repeat. At 32 clients the ratio of medians cleared 5% narrowly, but the two paths split the rounds evenly and Blood cost more CPU per render. The smaller experiment and the larger one disagree on the 5% cutoff. For dynamic-only workloads the single-process Node adapter is simpler to operate. The CLI defaults to Blood and never silently changes engine.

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
npm run bench -- --only=http --engines=blood,node --workloads=ssr,static --trials=16 --samples=10000 --warmup=1024 --label=my-native
node bench/audit.mjs evidence/bench/my-native
```

The [method](bench/README.md) covers how visits, edits, fresh values and matching styles are validated. Both apps use React and React DOM 19.3.1 and TypeScript 6.0.3. The pinned stable Next.js 16.5.3 App Router also uses its bundled React 19.3.0-canary-89d7b2b4-20261123. Its server-component wire format and generated type checks are part of the control. Bless uses ordinary SSR plus hydration. Link data prefetch is disabled in the comparison. Node 22.18.0, npm 10.9.3, Chrome 159.0.8154.113 and the Blood 0.0.19 listener were used here. One fixture on loopback cannot predict performance on another application or network.

Development starts time process launch through the same first browser response and a successful interaction. Framework caches are cleared, OS caches can stay warm. Browser repaint uses a mutation observer and two animation frames. Production uses HTTP/1.1 keep-alive with identity encoding, closed-loop clients, a 10 s deadline and fresh servers for each engine in each round. The first socket data event marks first byte. The HTTP end event marks completion. Percentiles use nearest rank within a trial. The report gives medians of trial percentiles. Trial ranges are descriptive. Tiny time differences and five trials provide little evidence of a ranking. The harness marks under-sampled tails and retains failures in the denominator.

**One-time costs.** On this Mac a [clean source export](evidence/clean/source-archive.json) installed the workspace lock from a populated offline cache in 0.839 s and the separate Next lock in 2.935 s. Restoring the prebuilt listeners took 0.217 s. These are single observations, excluding network downloads. The [compiler check](evidence/first/native/build-release-darwin-arm64.json) verified and unpacked the cached Blood distribution in 1.657 s, compiled a cold native release in 5.896 s and repeated in 0.384 s. The upstream network download was not timed. These costs are excluded from app builds. A generated app needs no Blood installation.

For independent checks of saved tables, samples and the exact historical pair, use the commands below in the Git checkout. The last command generates fresh evidence from two historical local archives. Never run a second load test alongside it.

```sh
node bench/audit.mjs evidence/bench/release-final
node bench/audit.mjs evidence/bench/native-final
node native/experiments/hops.mjs hop-final audit
node bench/score.mjs
node bench/response-pairs.mjs response-alternating audit
node tools/audit-soak.mjs
node native/experiments/audit.mjs
node bench/response-pairs.mjs my-pair 1681b7f 557dfa9
```

To collect new socket timings on macOS arm64, install the [pinned compiler](native/README.md) with `native/setup.sh`. Run `node native/experiments/hops.mjs my-hops collect` and `node native/experiments/hops.mjs my-hops audit`. The compiler is only needed to build the disposable probe.
