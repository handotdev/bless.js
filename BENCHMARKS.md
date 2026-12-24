# VesselJS benchmarks

[Current interactive results](https://vesseljs.com/benchmarks) · [Round data](examples/docs/public/benchmarks.json) · [Server, browser and development charts](https://vesseljs.com/#benchmarks)

The December 24 comparison covers the standalone 0.2.0-alpha.1 server, both Next.js routers, TanStack Start and React Router. The guide reports a separate 0.2.0-alpha.2 preview on a shared host.

## Archived 0.1 performance report

Local alpha `fafdafb02594` · 23 December 2026 · Apple M4 Pro, macOS 26.6.2 arm64, 14 logical cores, 48 GiB, AC power.

**The 100-page fixture built in 1.075 seconds with strict checks.** Next.js took 3.283 seconds. At 32 clients, the median trial p95 for the first byte of fresh HTML was 2.357 ms through Blood and 21.838 ms through Next.js. Complete HTML followed at 2.364 and 21.860 ms. All 900,000 timed responses passed, including 450,000 distinct values checked for freshness. The build time and smaller initial payload make the strongest case for trying Bless. Absolute latency belongs to this machine.

[Full tables and ranges](evidence/bench/alpha-1-r2/SUMMARY.md) · [Recorded trial data](evidence/bench/alpha-1-r2/run.json) · [Raw HTTP samples](evidence/bench/alpha-1-r2/samples/) · [Method and commands](bench/README.md)

The [archived trial data](examples/docs/lib/trials.json) retains all five rounds from this release. The [data check](tools/docs-sync.mjs) reads the HTTP blocks used for this report.

## How the six goals held up

The default Blood path goes against Next.js, except for the native integration test against direct Node. A pair of percentages lists one client first, then 32. The native overhead target must hold at both loads in the three-way and focused runs. The browser check counts the two direct visits and both directions of travel. These are numerical thresholds on a single fixture. Check the trial ranges before drawing a wider conclusion.

<!-- goals -->
| Hypothesis | Result | Evidence |
| --- | --- | --- |
| Earlier cold HTML and interaction | Met | 422.59 ms to HTML, 467.28 ms to interaction |
| Median save below 100 ms | Met | 72.88 ms on Blood, 43.29 ms on Next.js |
| At most half the clean build time | Met | 32.8% of Next.js time, with type checks |
| 20% lower fresh HTML p95, no slower finish | Met | -91.6% / -89.2% first byte, both finish targets met |
| Native SSR below 5% extra and a workload benefit | Missed | +27.0% / -3.7% in five rounds, +8.1% / +6.6% in 16, static benefit observed |
| Fewer initial and page-specific JS bytes, quicker navigation | Mixed | 2/2 initial, 0/2 page-specific, 2/2 navigation medians |
<!-- /goals -->

## What a developer sees

<!-- headline -->
| Measurement | Blood | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Cold dev to checked HTML | 422.59 ms | 246.11 ms | 1220.73 ms |
| Cold dev to a working button | 467.28 ms | 297.83 ms | 1312.53 ms |
| Stateful save to repaint | 72.88 ms | 60.57 ms | 43.29 ms |
| 100 pages, clean build | 1.075 s | 1.075 s | 3.283 s |
| Unchanged rebuild | 0.514 s | 0.514 s | 2.613 s |
| Fresh HTML p95, first byte · 1 client | 0.093 ms | 0.073 ms | 1.107 ms |
| Fresh HTML p95, complete · 1 client | 0.103 ms | 0.083 ms | 1.126 ms |
| Fresh HTML p95, first byte · 32 clients | 2.357 ms | 2.449 ms | 21.838 ms |
| Fresh HTML p95, complete · 32 clients | 2.364 ms | 2.457 ms | 21.860 ms |
| External JS · gzip | 73,567 B | 73,567 B | 140,865 B |
| Page-specific JS · gzip | 175 B | 175 B | 0 B |
| Route index · gzip | 258 B | 258 B | 0 B |
| All captured initial resources · gzip | 75,074 B | 75,073 B | 143,500 B |
| Blue Hour to home, all resources · gzip | 575 B | 575 B | 789 B |
| Home to Blue Hour, all resources · gzip | 596 B | 596 B | 968 B |
| Direct visit to Blue Hour, usable | 54.34 ms | 55.14 ms | 50.32 ms |
| Direct visit to home, usable | 54.73 ms | 58.66 ms | 110.54 ms |
| Blue Hour to home, usable | 35.60 ms | 37.30 ms | 38.20 ms |
| Home to Blue Hour, usable | 38.20 ms | 37.70 ms | 41.70 ms |
<!-- /headline -->

These are medians. Both Bless servers use one production build. Edits pool 25 verified saves per engine. Browser sizes refer to the first direct visit to Blue Hour unless a direction is given. Page-specific means downloaded here and absent on a direct visit to home. Inline scripts are already in the document. Every downloaded resource was counted once in its phase and recompressed separately at gzip level 6. Small files can be sent uncompressed by the actual server. The numbers exclude HTTP headers.

The native dev server took 36% as long to reach an interactive page. Every measured Bless edit in this run repainted in under 100 ms. **Next.js still won on the edit loop** by 29.59 ms at the median. On a direct production visit to Blue Hour it reached a working button 4.02 ms sooner. Bless led on the home page and on both navigations. The ranges overlap on both direct visits and both navigations. These checks span frame boundaries and have only five trials per direction. In [the first collection](evidence/bench/release-final/SUMMARY.md#production-browser) the home-to-detail median slightly favored Next.js.

Bless used 47.8% less external JavaScript initially. The Next control loaded all the JavaScript needed for both tested pages up front. It paid zero extra JS on the second page. Bless paid 172 or 175 more compressed bytes plus data. Bless used fewer total bytes on each measured transition. The smaller script hypothesis holds for the initial page and fails for the page-specific portion.

## Server work

The following table gives p95 first-byte milliseconds. Both deltas compare Blood with **in-process Node**. Negative values favor Blood. The end delta uses the complete body. Lower p95 counts rounds in which Blood’s first byte came sooner than Node's. The last column gives median CPU microseconds per checked request for the complete Blood and Node process trees.

<!-- server -->
| Work · clients | Blood | Node | Next | Δ first | Δ end | Lower p95 | CPU µs B / N |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ssr · 1 | 0.093 | 0.073 | 1.107 | +27.0% | +23.8% | 0/5 | 64.2 / 57.1 |
| ssr · 32 | 2.357 | 2.449 | 21.838 | -3.7% | -3.8% | 1/5 | 53.3 / 40.4 |
| json · 1 | 0.082 | 0.073 | 0.293 | +12.3% | +10.4% | 0/5 | 68.7 / 61.1 |
| json · 32 | 1.815 | 1.418 | 6.443 | +28.0% | +27.9% | 2/5 | 43.6 / 26.2 |
| static · 1 | 0.034 | 0.044 | 0.133 | -23.1% | -20.6% | 5/5 | 7.2 / 21.3 |
| static · 32 | 1.319 | 1.330 | 2.343 | -0.8% | -0.6% | 2/5 | 7.1 / 15.8 |
| wave · 1 | 0.037 | 0.046 | 0.119 | -20.0% | -18.1% | 5/5 | 7.7 / 21.2 |
| wave · 32 | 1.665 | 1.622 | 2.238 | +2.6% | +2.6% | 2/5 | 7.7 / 17.4 |
| hit · 1 | 0.102 | 0.077 | 1.127 | +32.3% | +29.3% | 0/5 | 83.8 / 66.3 |
| hit · 32 | 2.542 | 2.427 | 21.806 | +4.8% | +4.7% | 1/5 | 50.1 / 40.0 |
| miss · 1 | 0.101 | 0.081 | 1.331 | +24.0% | +22.2% | 0/5 | 74.9 / 60.8 |
| miss · 32 | 2.764 | 2.736 | 25.353 | +1.0% | +1.0% | 2/5 | 57.2 / 58.2 |
<!-- /server -->

Fresh SSR requires a new UUID on the same URL, the exact ordered list, a working control and complete HTML. JSON has a separate changing value. Static is a 283-byte poster. Wave is a 10,121-byte graphic. Hit is a warm public loader result rendered into a fresh document. Miss uses a new key on each request. Next can persist cached data to disk and Bless keeps it in the renderer. Cache timings reflect both storage designs. Only the fresh SSR rows test the dynamic rendering hypothesis.

See the [single-client and 32-client tables](evidence/bench/alpha-1-r2/SUMMARY.md#production-http) for p50, p95, p99, completion, requests per second, errors, CPU, RSS and p95 ranges for every workload. All measured production processes count. Endpoint RSS can double-count shared mappings and miss short peaks. A core fully in use is 100%. Client validation runs outside these process trees and can cap throughput for very small files.

### How sensitive is this result?

I retained every round. The host started with a one-minute load average of 4.01. The measured busy fraction including the harness, warmups and server ranged from 18.4% to 55.0% across the blocks, with a median of 27.9%. Other project loads were stopped. At 32 clients Blood led Node on first byte in just one of five paired rounds. Comparing two separate medians gives Blood a 3.7% lead. Taking the median of the five round-by-round changes instead gives Node the advantage. Dropping any paired round also favors Node. The gap with Next.js persisted across all five omissions. An [earlier 900,000-response candidate](evidence/bench/release/SUMMARY.md) had a slow fifth round. That separate collection predates several compiler and development fixes.

These changes compare Blood with each control. “All five” compares the two median p95s. “Paired” takes the median of the five individual round ratios. “First four” drops the last round for both servers. The right column tries dropping each complete round once and shows the full range of results. The range describes sensitivity to the sample. It provides no confidence level.

<!-- sensitivity -->
| Fresh SSR p95 | Clients | Control | All five | Paired | First four | Drop any one |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| First byte | 1 | Node | +27.0% | +31.2% | +21.7% | +17.9% to +30.4% |
| First byte | 1 | Next | -91.6% | -91.6% | -91.5% | -91.6% to -91.5% |
| First byte | 32 | Node | -3.7% | +6.1% | +1.1% | +1.1% to +6.6% |
| First byte | 32 | Next | -89.2% | -89.8% | -90.1% | -90.1% to -88.1% |
| Complete | 1 | Node | +23.8% | +28.1% | +19.7% | +15.5% to +27.5% |
| Complete | 1 | Next | -90.8% | -90.7% | -90.7% | -90.8% to -90.7% |
| Complete | 32 | Node | -3.8% | +6.1% | +1.1% | +1.1% to +6.6% |
| Complete | 32 | Next | -89.2% | -89.7% | -90.1% | -90.1% to -88.1% |
<!-- /sensitivity -->

### What the native hop costs

Blood accepts TCP, parses the request and selects a route. A supervisor and a warm Node renderer complete its process tree. The Node control accepts and renders in one process using the same modules. Every Bless response is checked for the actual engine. The harness checks the browser-facing listener’s PID and required process roles before timing, then requires their presence at both ends of each timed block.

Blood fresh SSR, in microseconds, shows p50 / p95 for each stage. Values are medians of the per-trial percentiles.

<!-- phases -->
| Clients | Route | Ingress | Setup | Load | Render | Handler |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 / 0 | 8 / 11 | 5 / 6 | 5 / 7 | 9 / 12 | 21 / 27 |
| 32 | 0 / 0 | 953 / 1825 | 4 / 5 | 5 / 6 | 9 / 11 | 21 / 26 |
<!-- /phases -->

Route includes request validation. Ingress includes the private socket, parsing in Node and any wait for the renderer. Setup overlaps module loading with constructing a Web Request. The handler already includes setup, load and render. The figures do not add up to client latency. The stock trace has no separate clock for the reply path. A zero can mean less than a microsecond.

### Two directions of the private socket

A [separate measurement](evidence/bench/hop-r2/run.json) correlated 65,536 timed requests using the same 100-page fixture, a temporary instrumented listener and an instrumented Node worker. The [raw series](evidence/bench/hop-r2/samples.json.gz) also includes the control. Each of eight rounds alternated the stock and instrumented pairs, with 512 warmups and 4,096 timed requests per block. All 131,072 timed HTML responses passed. The table gives medians of block p50 / p95, in microseconds.

<!-- hops -->
| Clients | Route | Into Node | Node to end | Back to Blood | Check reply | Browser socket | Dispatch to first send |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0.63 / 0.71 | 7.44 / 9.50 | 24.73 / 30.31 | 7.58 / 9.60 | 0.71 / 0.83 | 2.33 / 2.94 | 43.88 / 52.27 |
| 32 | 0.58 / 0.71 | 979.04 / 1798.48 | 26.48 / 31.21 | 9.38 / 11.81 | 0.75 / 0.88 | 2.56 / 3.46 | 1019.88 / 1841.35 |
<!-- /hops -->

At one client the private socket took about 7.5 µs in each direction at the median. At 32 clients most elapsed time before the first write fell between dispatch and the Node request event. That interval includes scheduling, queueing, HTTP parsing and socket work. The return interval starts just before `res.end` and ends just after Blood’s first successful read. The browser socket column measures the first send call. The kernel can still buffer data. The final column measures the entire interval directly, so summing column percentiles would be misleading.

The [probe](native/experiments/hops.mjs) adds clock reads, in-memory recording and three digits to a private header. Client p95 moved from 0.08927 to 0.08070 ms at one client and from 1.92867 to 1.92912 ms at 32. The two single-client medians differ by almost 10%. That limits the precision with which we can interpret tiny latency differences. These times do not enter the release rankings.

### Focused native repeat

The main comparison missed the under-5% SSR overhead target at one client. To narrow the uncertainty, a [separate run on the same release](evidence/bench/native-r2/SUMMARY.md) tested just the two listeners for 16 rounds. Each block discarded 1,024 warmups and measured 10,000 requests. All 1,280,000 timed responses passed. Columns show first-byte p95 in ms, ratios of medians, the median paired change, completion p95 change, count of rounds where Blood led, and CPU per request.

<!-- native -->
| Work · clients | Blood | Node | Δ first | Δ paired | Δ end | Lower p95 | CPU µs B / N |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ssr · 1 | 0.100 | 0.093 | +8.1% | +16.6% | +7.2% | 1/16 | 73.7 / 64.5 |
| ssr · 32 | 2.531 | 2.373 | +6.6% | +7.8% | +6.7% | 2/16 | 68.9 / 52.4 |
| static · 1 | 0.033 | 0.045 | -26.2% | -26.0% | -24.7% | 16/16 | 7.1 / 23.3 |
| static · 32 | 1.144 | 1.171 | -2.3% | -3.3% | -2.3% | 12/16 | 7.1 / 19.4 |
<!-- /native -->

**Keep the native path for direct file delivery.** The small poster had lower p95 on Blood in 16 of 16 single-client rounds and 12 of 16 rounds at 32 clients. Its process-tree CPU cost fell by more than half at both loads. The [previous focused run](evidence/bench/native-a1/SUMMARY.md) also favored Blood. The smaller latency differences at 32 clients are less reliable. The larger graphic favored Node at that load in this release.

**Blood missed the native SSR target.** The focused comparison added 8.1% at one client and 6.6% at 32. Blood led in only one and two rounds respectively. The three-way comparison measured 27.0% more at one client. The two earlier focused runs measured 24.8% and 2.8% more for a single client. Only the second of those met the 5% target at both loads. The absolute differences are small but large relative to a response this short. All three focused runs used more CPU per render on Blood. For dynamic-only workloads the single-process Node adapter is simpler to operate. The CLI defaults to Blood and never silently changes engine.

The [separate seven-round run](evidence/bench/native-cost/SUMMARY.md) on the earlier runtime covered 560,000 timed responses. Native fresh SSR p95 was about 3% above direct Node at one client and 6% above at 32. [Three paired native experiments](native/experiments/README.md) removed the local static response branch and sent the same file through the renderer. For one client, keeping the file in Blood cut p95 by 11–45% across the two files and three runs. Results at 32 clients changed direction. An earlier [first wire proof](evidence/first/README.md) used new connections, tiny samples and a serial listener. It is preserved only as an integration milestone.

### Repeatability across three collections

The first collection used a [starter with two greeting strings](evidence/clean/pre-greeting.json). The [first Linux rehearsal](evidence/docker/starter-edit-before.json) changed only the tab title, so the starter now has one editable value. [The next package pair](evidence/clean/distribution.json) still missed [project-root edits](evidence/review/root-inputs-before.json). In the local release, three runtime files changed to handle those edits and improve the one-page build message. [The release check](bench/score.mjs) verifies the exact set of differing files, package identities, native bytes and matching fixtures. The production request path stayed the same.

Read each cell as Blood / direct Node / Next.js. The last four lines have only the two Bless engines. HTTP figures are median trial p95 first-byte milliseconds at the named concurrency. Compare the first [three-way run](evidence/bench/release-final/SUMMARY.md), [native comparison](evidence/bench/native-final/SUMMARY.md) and [probe](evidence/bench/hop-final/run.json) with the second [three-way run](evidence/bench/alpha-1/SUMMARY.md), [native comparison](evidence/bench/native-a1/SUMMARY.md) and [probe](evidence/bench/hop-a1/run.json). The differences between whole runs include host variation.

<!-- replication -->
| Measurement | First collection | Before root edits | Local release |
| --- | ---: | ---: | ---: |
| Dev interactive · ms | 488.04 / 320.81 / 1427.23 | 474.75 / 320.47 / 1383.38 | 467.28 / 297.83 / 1312.53 |
| Edit · ms | 60.06 / 60.05 / 43.79 | 58.76 / 59.56 / 43.74 | 72.88 / 60.57 / 43.29 |
| Clean · s | 1.123 / 1.123 / 3.567 | 1.112 / 1.112 / 3.610 | 1.075 / 1.075 / 3.283 |
| SSR · 1 | 0.208 / 0.128 / 2.737 | 0.145 / 0.096 / 1.609 | 0.093 / 0.073 / 1.107 |
| SSR · 32 | 3.103 / 2.891 / 29.418 | 2.571 / 2.735 / 24.425 | 2.357 / 2.449 / 21.838 |
| 16 rounds · ssr · 1 | 0.136 / 0.109 | 0.119 / 0.115 | 0.100 / 0.093 |
| 16 rounds · ssr · 32 | 2.957 / 2.825 | 2.957 / 2.894 | 2.531 / 2.373 |
| 16 rounds · static · 1 | 0.042 / 0.056 | 0.041 / 0.053 | 0.033 / 0.045 |
| 16 rounds · static · 32 | 1.189 / 1.247 | 1.366 / 1.427 | 1.144 / 1.171 |
<!-- /replication -->

### Did watching root files slow down saves?

The Blood median rose from 58.76 to 72.88 ms between collections. To test whether that was the cost of the fix, I installed both generators separately, then [alternated them](bench/edit-pairs.mjs) for 16 rounds per engine on identical 100-page fixtures. Each side ran five saves in a fresh tab per round. Chrome checked the changed heading, search text, filtered result count and button state after two animation frames. All [320 saves](evidence/bench/edit-pairs/run.json) passed.

Repaint and CLI rebuild show the previous and current medians over 80 saves per version, in milliseconds. For the paired change I subtracted the earlier version’s five-save median from the new version’s in each round, then took the median and range of those 16 differences. A negative difference favors the release. The CLI clock covers just the rebuild.

<!-- edits -->
| Engine | Repaint | Paired change | Paired range | Faster pairs | CLI rebuild |
| --- | ---: | ---: | ---: | ---: | ---: |
| Blood | 74.29 → 74.62 | +0.88 | -15.97 to +16.01 | 6/16 | 30.00 → 31.50 |
| Direct Node | 74.59 → 75.08 | +0.64 | -16.64 to +30.01 | 4/16 | 30.00 → 32.00 |
<!-- /edits -->

Both rebuild medians rose slightly. The paired browser medians moved by less than a millisecond, with individual rounds varying by a frame or more in either direction. The 14 ms change between collections did not repeat at that scale. A small additional cost is plausible. I kept the fix and the 72.88 ms result from the three-way comparison.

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

In [ten minutes of mixed shop traffic per engine](evidence/soak/README.md#mixed-traffic), eight clients read HTML, navigation JSON, an SVG, a missing item and saved picks with rotating cookies. All 47,984 Blood responses and 48,000 Node responses passed. Whole-run p95 for the complete body was 8.24 ms and 7.62 ms respectively. These paced requests include SQLite reads and client scheduling. Use the alternating matched trials above for engine comparisons. In [one Blood batch](evidence/soak/README.md#inside-the-slowest-batches-on-the-local-release), seven dynamic requests waited more than 170 ms on the way into Node. The native file arrived in 1.51 ms.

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

**One-time costs.** The [final export](evidence/clean/final-archive.json) started with empty npm caches. Installing the workspace lock took 1.210 s and the separate Next.js lock took 3.000 s, including package downloads on this connection. Restoring the prebuilt listeners took 0.195 s. Repacking the exact local archives took 0.561 s. Creating a starter offline using the newly populated cache took 0.683 s. An [earlier export](evidence/clean/source-archive.json) with populated offline caches took 0.839 s and 2.935 s for the two installs. Each setup time is a single observation.

The [compiler check](evidence/first/native/build-release-darwin-arm64.json) verified and unpacked the cached Blood distribution in 1.657 s, compiled a cold native release in 5.896 s and repeated in 0.384 s. The upstream compiler download was not timed. These costs are excluded from app builds. A generated app needs no Blood installation.

For independent checks of saved tables, samples and the exact historical pair, use the commands below in the Git checkout. The last command generates fresh evidence from two historical local archives. Never run a second load test alongside it.

```sh
node bench/audit.mjs evidence/bench/alpha-1-r2
node bench/audit.mjs evidence/bench/native-r2
node native/experiments/hops.mjs hop-r2 audit
node bench/score.mjs
node bench/edit-pairs.mjs edit-pairs audit
node bench/response-pairs.mjs response-alternating audit
node tools/audit-soak.mjs
node native/experiments/audit.mjs
node bench/response-pairs.mjs my-pair 1681b7f 557dfa9
```

To collect new socket timings on macOS arm64, install the [pinned compiler](native/README.md) with `native/setup.sh`. Run `node native/experiments/hops.mjs my-hops collect` and `node native/experiments/hops.mjs my-hops audit`. The compiler is only needed to build the disposable probe.

For a fresh edit comparison on this Mac run `node bench/edit-pairs.mjs my-edits collect`, then `node bench/edit-pairs.mjs my-edits audit`. The collector uses the local Git history at `d8df1fe` for the previous generator and `artifacts/` for this one. Both installs use the project’s offline npm cache. The audit works from tracked files alone.
