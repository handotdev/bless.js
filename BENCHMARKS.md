# Bless performance report

Local alpha `193166262e80` · 23 December 2026 · Apple M4 Pro, macOS 26.6.2 arm64, 14 logical cores, 48 GiB, AC power.

**The 100-page fixture built in 1.112 seconds with strict checks.** Next.js took 3.610 seconds. At 32 clients, the median trial p95 for the first byte of fresh HTML was 2.571 ms through Blood and 24.425 ms through Next.js. Complete HTML followed at 2.580 and 24.439 ms. All 900,000 timed responses passed, including 450,000 distinct values checked for freshness. Faster builds and a smaller initial payload are compelling reasons to try this alpha. Absolute latency belongs to this machine.

[Full tables and ranges](evidence/bench/alpha-1/SUMMARY.md) · [Recorded trial data](evidence/bench/alpha-1/run.json) · [Raw HTTP samples](evidence/bench/alpha-1/samples/) · [Method and commands](bench/README.md)

Run `npm run docs` and open [Explore the trials](http://127.0.0.1:3100/benchmarks#part-2) to see all five rounds, with selectable workloads, client counts, response times, CPU and memory. The [data check](tools/docs-sync.mjs) reads the same HTTP blocks used for this report.

## How the six goals held up

The default Blood path goes against Next.js, except for the native integration test against direct Node. A pair of percentages lists one client first, then 32. The native overhead target must hold at both loads in the three-way and focused runs. The browser check counts the two direct visits and both directions of travel. These are numerical thresholds on a single fixture. Check the trial ranges before drawing a wider conclusion.

<!-- goals -->
| Hypothesis | Result | Evidence |
| --- | --- | --- |
| Earlier cold HTML and interaction | Met | 424.70 ms to HTML, 474.75 ms to interaction |
| Median save below 100 ms | Met | 58.76 ms on Blood, 43.74 ms on Next.js |
| At most half the clean build time | Met | 30.8% of Next.js time, with type checks |
| 20% lower fresh HTML p95, no slower finish | Met | -91.0% / -89.5% first byte, both finish targets met |
| Native SSR below 5% extra and a workload benefit | Mixed | +50.1% / -6.0% in five rounds, +2.8% / +2.2% in 16, static benefit observed |
| Fewer initial and page-specific JS bytes, quicker navigation | Mixed | 2/2 initial, 0/2 page-specific, 2/2 navigation medians |
<!-- /goals -->

## What a developer sees

<!-- headline -->
| Measurement | Blood | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Cold dev to checked HTML | 424.70 ms | 266.70 ms | 1284.07 ms |
| Cold dev to a working button | 474.75 ms | 320.47 ms | 1383.38 ms |
| Stateful save to repaint | 58.76 ms | 59.56 ms | 43.74 ms |
| 100 pages, clean build | 1.112 s | 1.112 s | 3.610 s |
| Unchanged rebuild | 0.973 s | 0.973 s | 2.593 s |
| Fresh HTML p95, first byte · 1 client | 0.145 ms | 0.096 ms | 1.609 ms |
| Fresh HTML p95, complete · 1 client | 0.161 ms | 0.107 ms | 1.646 ms |
| Fresh HTML p95, first byte · 32 clients | 2.571 ms | 2.735 ms | 24.425 ms |
| Fresh HTML p95, complete · 32 clients | 2.580 ms | 2.742 ms | 24.439 ms |
| External JS · gzip | 73,567 B | 73,567 B | 140,865 B |
| Page-specific JS · gzip | 175 B | 175 B | 0 B |
| Route index · gzip | 258 B | 258 B | 0 B |
| All captured initial resources · gzip | 75,074 B | 75,073 B | 143,497 B |
| Blue Hour to home, all resources · gzip | 575 B | 575 B | 786 B |
| Home to Blue Hour, all resources · gzip | 596 B | 596 B | 965 B |
| Direct visit to Blue Hour, usable | 53.88 ms | 53.36 ms | 51.71 ms |
| Direct visit to home, usable | 65.02 ms | 60.48 ms | 107.22 ms |
| Blue Hour to home, usable | 38.90 ms | 34.00 ms | 42.10 ms |
| Home to Blue Hour, usable | 36.40 ms | 35.80 ms | 40.00 ms |
<!-- /headline -->

These are medians. Both Bless servers use one production build. Edits pool 25 verified saves per engine. Browser sizes refer to the first direct visit to Blue Hour unless a direction is given. Page-specific means downloaded here and absent on a direct visit to home. Inline scripts are already in the document. Every downloaded resource was counted once in its phase and recompressed separately at gzip level 6. Small files can be sent uncompressed by the actual server. The numbers exclude HTTP headers.

The native dev server took about one third as long to reach an interactive page. Every measured Bless edit in this run repainted in under 100 ms. **Next.js still won on the edit loop** by 15.02 ms at the median. On a direct production visit to Blue Hour it reached a working button 2.17 ms sooner. Bless led on the home page and on both navigations. The ranges overlap on both direct visits and both navigations. These checks span frame boundaries and have only five trials per direction. In [the first collection](evidence/bench/release-final/SUMMARY.md#production-browser) the home-to-detail median slightly favored Next.js.

Bless used 47.8% less external JavaScript initially. The Next control loaded all the JavaScript needed for both tested pages up front. It paid zero extra JS on the second page. Bless paid 172 or 175 more compressed bytes plus data. Bless used fewer total bytes on each measured transition. The smaller script hypothesis holds for the initial page and fails for the page-specific portion.

## Server work

The following table gives p95 first-byte milliseconds. Both deltas compare Blood with **in-process Node**. Negative values favor Blood. The end delta uses the complete body. Lower p95 counts rounds in which Blood’s first byte came sooner than Node's. The last column gives median CPU microseconds per checked request for the complete Blood and Node process trees.

<!-- server -->
| Work · clients | Blood | Node | Next | Δ first | Δ end | Lower p95 | CPU µs B / N |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ssr · 1 | 0.145 | 0.096 | 1.609 | +50.1% | +50.6% | 1/5 | 66.3 / 64.8 |
| ssr · 32 | 2.571 | 2.735 | 24.425 | -6.0% | -5.9% | 3/5 | 56.5 / 44.5 |
| json · 1 | 0.101 | 0.073 | 0.308 | +37.8% | +31.6% | 1/5 | 68.2 / 57.4 |
| json · 32 | 2.128 | 2.070 | 7.773 | +2.8% | +2.8% | 3/5 | 44.0 / 30.5 |
| static · 1 | 0.031 | 0.055 | 0.129 | -43.7% | -41.3% | 3/5 | 7.2 / 22.9 |
| static · 32 | 1.330 | 1.423 | 2.816 | -6.6% | -6.6% | 4/5 | 6.8 / 17.6 |
| wave · 1 | 0.045 | 0.058 | 0.125 | -23.3% | -22.6% | 5/5 | 7.7 / 19.9 |
| wave · 32 | 1.992 | 2.090 | 2.620 | -4.7% | -4.7% | 3/5 | 7.7 / 19.7 |
| hit · 1 | 0.126 | 0.104 | 1.298 | +20.9% | +20.1% | 0/5 | 84.8 / 71.5 |
| hit · 32 | 2.625 | 2.824 | 24.484 | -7.0% | -7.6% | 3/5 | 46.7 / 43.0 |
| miss · 1 | 0.130 | 0.110 | 1.651 | +18.6% | +16.8% | 0/5 | 74.9 / 67.5 |
| miss · 32 | 2.756 | 3.061 | 31.139 | -9.9% | -9.8% | 4/5 | 58.2 / 68.1 |
<!-- /server -->

Fresh SSR requires a new UUID on the same URL, the exact ordered list, a working control and complete HTML. JSON has a separate changing value. Static is a 283-byte poster. Wave is a 10,121-byte graphic. Hit is a warm public loader result rendered into a fresh document. Miss uses a new key on each request. Next can persist cached data to disk and Bless keeps it in the renderer. Cache timings reflect both storage designs. Only the fresh SSR rows test the dynamic rendering hypothesis.

See the [single-client and 32-client tables](evidence/bench/alpha-1/SUMMARY.md#production-http) for p50, p95, p99, completion, requests per second, errors, CPU, RSS and p95 ranges for every workload. All measured production processes count. Endpoint RSS can double-count shared mappings and miss short peaks. A core fully in use is 100%. Client validation runs outside these process trees and can cap throughput for very small files.

### How sensitive is this result?

I retained every round. The host started with a one-minute load average of 12.34. The measured busy fraction including the harness, warmups and server ranged from 19.9% to 93.1% across the blocks, with a median of 43.9%. Other project loads were stopped. The direct Node single-client SSR p95 in round four reached 0.386 ms, compared with 0.076 to 0.159 ms in the other rounds. Dropping one paired round can change which Bless engine leads. The gap with Next.js persisted across all five omissions. An [earlier 900,000-response candidate](evidence/bench/release/SUMMARY.md) had a slow fifth round. Its numbers stay separate because the compiler and development refresh behavior subsequently changed.

These changes compare Blood with each control. “All five” compares the two median p95s. “Paired” takes the median of the five individual round ratios. “First four” drops the last round for both servers. The right column tries dropping each complete round once and shows the full range of results. The range describes sensitivity to the sample. It provides no confidence level.

<!-- sensitivity -->
| Fresh SSR p95 | Clients | Control | All five | Paired | First four | Drop any one |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| First byte | 1 | Node | +50.1% | +38.0% | +42.6% | -9.7% to +91.0% |
| First byte | 1 | Next | -91.0% | -91.2% | -88.8% | -92.9% to -88.8% |
| First byte | 32 | Node | -6.0% | -1.4% | -0.3% | -3.7% to +3.2% |
| First byte | 32 | Next | -89.5% | -89.8% | -89.9% | -89.9% to -88.8% |
| Complete | 1 | Node | +50.6% | +39.2% | +43.5% | -8.9% to +87.9% |
| Complete | 1 | Next | -90.2% | -90.4% | -87.9% | -92.3% to -87.9% |
| Complete | 32 | Node | -5.9% | -1.4% | -0.1% | -3.6% to +3.3% |
| Complete | 32 | Next | -89.4% | -89.8% | -89.8% | -89.8% to -88.8% |
<!-- /sensitivity -->

### What the native hop costs

Blood accepts TCP, parses the request and selects a route. A supervisor and a warm Node renderer complete its process tree. The Node control accepts and renders in one process using the same modules. Every Bless response is checked for the actual engine. The harness checks the browser-facing listener’s PID and required process roles before timing, then requires their presence at both ends of each timed block.

Blood fresh SSR, in microseconds, shows p50 / p95 for each stage. Values are medians of the per-trial percentiles.

<!-- phases -->
| Clients | Route | Ingress | Setup | Load | Render | Handler |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 / 1 | 8 / 19 | 4 / 8 | 5 / 7 | 9 / 13 | 21 / 33 |
| 32 | 0 / 0 | 867 / 1735 | 4 / 5 | 5 / 6 | 9 / 11 | 19 / 26 |
<!-- /phases -->

Route includes request validation. Ingress includes the private socket, parsing in Node and any wait for the renderer. Setup overlaps module loading with constructing a Web Request. The handler already includes setup, load and render. The figures do not add up to client latency. The stock trace has no separate clock for the reply path. A zero can mean less than a microsecond.

### Two directions of the private socket

A [separate measurement](evidence/bench/hop-a1/run.json) correlated 65,536 timed requests using the same 100-page fixture, a temporary instrumented listener and an instrumented Node worker. The [raw series](evidence/bench/hop-a1/samples.json.gz) also includes the control. Each of eight rounds alternated the stock and instrumented pairs, with 512 warmups and 4,096 timed requests per block. All 131,072 timed HTML responses passed. The table gives medians of block p50 / p95, in microseconds.

<!-- hops -->
| Clients | Route | Into Node | Node to end | Back to Blood | Check reply | Browser socket | Dispatch to first send |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0.52 / 0.67 | 5.90 / 9.77 | 24.67 / 34.71 | 5.75 / 9.81 | 0.67 / 0.79 | 2.21 / 3.27 | 39.81 / 57.40 |
| 32 | 0.50 / 0.67 | 922.73 / 1814.40 | 23.73 / 30.83 | 8.42 / 12.02 | 0.67 / 0.83 | 2.40 / 4.06 | 960.00 / 1850.77 |
<!-- /hops -->

At one client, the journey in each direction took about 6 µs at the median. At 32 clients most elapsed time before the first write fell between dispatch and the Node request event. That interval includes scheduling, queueing, HTTP parsing and socket work. The return interval starts just before `res.end` and ends just after Blood’s first successful read. The browser socket column measures the first send call. The kernel can still buffer data. The final column measures the entire interval directly, so summing column percentiles would be misleading.

The [probe](native/experiments/hops.mjs) adds clock reads, in-memory recording and three digits to a private header. Client p95 moved from 0.094 to 0.090 ms at one client and from 1.884 to 1.892 ms at 32. Small effects are sensitive to measurement. These times help locate the wait and do not enter the release rankings.

### Focused native repeat

The main comparison missed the under-5% SSR overhead target at one client. To narrow the uncertainty, a [separate run on the same release](evidence/bench/native-a1/SUMMARY.md) tested just the two listeners for 16 rounds. Each block discarded 1,024 warmups and measured 10,000 requests. All 1,280,000 timed responses passed. Columns show first-byte p95 in ms, ratios of medians, the median paired change, completion p95 change, count of rounds where Blood led, and CPU per request.

<!-- native -->
| Work · clients | Blood | Node | Δ first | Δ paired | Δ end | Lower p95 | CPU µs B / N |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ssr · 1 | 0.119 | 0.115 | +2.8% | -0.5% | +2.1% | 9/16 | 81.3 / 73.1 |
| ssr · 32 | 2.957 | 2.894 | +2.2% | +2.3% | +2.2% | 7/16 | 76.2 / 57.1 |
| static · 1 | 0.041 | 0.053 | -23.2% | -29.0% | -21.2% | 13/16 | 7.9 / 22.4 |
| static · 32 | 1.366 | 1.427 | -4.3% | -2.8% | -4.3% | 10/16 | 8.3 / 21.7 |
<!-- /native -->

**Keep the native path for direct file delivery.** The small poster had lower p95 on Blood in 13 of 16 single-client rounds and 10 of 16 rounds at 32 clients. Its process-tree CPU cost fell by more than half at both loads. The [previous focused run](evidence/bench/native-final/SUMMARY.md) showed a similar improvement. The smaller latency differences at 32 clients are less reliable. Both files favored Node at that load in the [previous three-way comparison](evidence/bench/release-final/SUMMARY.md#production-http).

**The native SSR target remains open.** The 16-round comparison measured 2.8% and 2.2% added latency. Both meet the goal. The five-round comparison measured 50.1% more at one client, and the previous 16-round run found 24.8% more. The differences are small in absolute terms but large relative to a response this short. Both focused runs used more CPU per render on Blood. For dynamic-only workloads the single-process Node adapter is simpler to operate. The CLI defaults to Blood and never silently changes engine.

The [separate seven-round run](evidence/bench/native-cost/SUMMARY.md) on the earlier runtime covered 560,000 timed responses. Native fresh SSR p95 was about 3% above direct Node at one client and 6% above at 32. [Three paired native experiments](native/experiments/README.md) removed the local static response branch and sent the same file through the renderer. For one client, keeping the file in Blood cut p95 by 11–45% across the two files and three runs. Results at 32 clients changed direction. An earlier [first wire proof](evidence/first/README.md) used new connections, tiny samples and a serial listener. It is preserved only as an integration milestone.

### Repeatability on the same runtime

The first collection used a [starter with two greeting strings](evidence/clean/pre-greeting.json). The [first Linux rehearsal](evidence/docker/starter-edit-before.json) changed only the tab title, so the starter now uses a single editable value. The server, compiler, benchmark applications and their generated fixtures remained the same. The [release check](bench/score.mjs) compares both runtime hashes and fixture identities. The two collections expose ordinary variation across runs. They cannot measure the effect of a starter edit on these separate fixtures.

Read each cell as Blood / direct Node / Next.js. The last four lines have only the two Bless engines. HTTP figures are median trial p95 first-byte milliseconds at the named concurrency. The original [three-way run](evidence/bench/release-final/SUMMARY.md), [native comparison](evidence/bench/native-final/SUMMARY.md) and [instrumented timing](evidence/bench/hop-final/run.json) are preserved alongside the release collection.

<!-- replication -->
| Measurement | First collection | Release collection |
| --- | ---: | ---: |
| Dev interactive · ms | 488.04 / 320.81 / 1427.23 | 474.75 / 320.47 / 1383.38 |
| Edit · ms | 60.06 / 60.05 / 43.79 | 58.76 / 59.56 / 43.74 |
| Clean · s | 1.123 / 1.123 / 3.567 | 1.112 / 1.112 / 3.610 |
| SSR · 1 | 0.208 / 0.128 / 2.737 | 0.145 / 0.096 / 1.609 |
| SSR · 32 | 3.103 / 2.891 / 29.418 | 2.571 / 2.735 / 24.425 |
| 16 rounds · ssr · 1 | 0.136 / 0.109 | 0.119 / 0.115 |
| 16 rounds · ssr · 32 | 2.957 / 2.825 | 2.957 / 2.894 |
| 16 rounds · static · 1 | 0.042 / 0.056 | 0.041 / 0.053 |
| 16 rounds · static · 32 | 1.189 / 1.247 | 1.366 / 1.427 |
<!-- /replication -->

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

### Sustained shop traffic

The [ten-minute runs](evidence/soak/README.md#mixed-traffic) measure a different question. Eight clients read HTML, navigation JSON, an SVG, a missing item and saved picks with rotating cookies. With the final packages, 47,992 Blood responses and 48,000 Node responses passed. Whole-run p95 to the complete body was 6.88 ms and 6.94 ms respectively. These paced, mixed requests include SQLite reads and client scheduling. Use the alternating matched trials above for engine comparisons. The [slowest batches](evidence/soak/README.md#where-did-the-longest-requests-wait) include earlier stalls and per-request timings from the repeat.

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
node bench/audit.mjs evidence/bench/alpha-1
node bench/audit.mjs evidence/bench/native-a1
node native/experiments/hops.mjs hop-a1 audit
node bench/score.mjs
node bench/response-pairs.mjs response-alternating audit
node tools/audit-soak.mjs
node native/experiments/audit.mjs
node bench/response-pairs.mjs my-pair 1681b7f 557dfa9
```

To collect new socket timings on macOS arm64, install the [pinned compiler](native/README.md) with `native/setup.sh`. Run `node native/experiments/hops.mjs my-hops collect` and `node native/experiments/hops.mjs my-hops audit`. The compiler is only needed to build the disposable probe.
