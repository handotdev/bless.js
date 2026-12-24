# Why the one-file server got faster

[Current scorecard](SCORECARD.md) · [Open the charts](results.html) · [Architecture](../ARCHITECTURE.md) · [Decisions](../DECISIONS.md)

**Blood handles HTTP. V8 executes React.** A change to either side, or to the code that moves data between them, can change request cost. The most useful evidence came from keeping the app, route, listener and response checks fixed while changing one part of the implementation. The engine and rendering experiments predate the final package. Use their own paired comparisons, and avoid multiplying the ratios across experiments.

## Switching the engine

The [engine study](../evidence/bench/release-hosts/index.html) ran 14 rounds with the same 100-page app on a Mac. Each fresh record page needed a new ID, server-rendered React, the expected track list, working links and browser state. It also measured the original Node adapters. The rows below are [block medians](../evidence/bench/release-hosts/summary.json) for fresh HTML at 32 clients.

| Experimental configuration | Requests/s | p95 ms | CPU µs/response | Resident MiB |
| --- | --- | --- | --- | --- |
| Direct Node | 20,401 | 2.63 | 63.2 | 130.1 |
| Blood forwarding to Node | 20,238 | 2.72 | 76.4 | 184.4 |
| Blood + QuickJS, one worker | 4,283 | 8.18 | 248.2 | 15.6 |
| Blood + QuickJS, eight workers | 25,708 | 2.50 | 293.4 | 54.0 |
| Blood + JavaScriptCore prototype | 5,789 | 7.87 | 185.7 | 26.4 |
| Blood + V8, one worker | 28,909 | 1.68 | 60.4 | 46.5 |
| Blood + V8, batched watchdog | 31,304 | 1.74 | 47.8 | 46.8 |

The first executable cut resident memory but spent nearly four times the direct Node CPU cost per response. Spreading that work over eight workers raised throughput and increased aggregate CPU cost. Embedding V8 let the single worker keep pace while keeping the browser program and React server renderer. Its cost is [a substantially larger binary](../vessel/SIZES.md).

The two V8 variants differed in how frequently they woke the watchdog around JS calls. The [batched approach](../lab/hosts/README.md) reduced wakeups and CPU work. Its p95 was slightly higher in this comparison. The watchdog and request deadlines remain enabled.

## Reducing work per response

These are median same-round changes at 32 clients with independent load drivers. Each percentage uses the matching control in the linked study. The trials have different machine loads, code revisions and absolute throughput.

| Paired intervention | Fresh HTML requests/s | CPU per HTML response | Rounds won on throughput |
| --- | --- | --- | --- |
| [Convert headers and values through the V8 bridge](../evidence/bench/bridge-parallel-01/summary.json) | +6.1% | −3.6% | 12/12 |
| [Direct request dispatch and clock callbacks](../evidence/bench/calls-01/summary.json) | +2.6% | −4.3% | 8/12 |
| [Renderer changes including ID formatting](../evidence/bench/tune-paired-01/summary.json) | +10.5% | −9.3% | 15/16 |
| [Alternative output and selection callbacks](../evidence/bench/send-calls-01/summary.json) | +0.8% | −0.4% | 10/12 |

- The [native bridge](../vessel/v8/dispatch.cc) builds request values within a V8 handle scope. The JS application receives the same method, path, headers and body. Ownership of the network connection stays with Blood.
- The [renderer](../vessel/render.mjs) reuses a validated origin, defers to the full parser on unusual input, skips cache bookkeeping for a route without a shared policy and formats timing metadata directly. [Byte formatting](../vessel/request-path.mjs) avoids a temporary array while preserving the source of randomness. Every fresh response still needs a unique ID.
- A [JS-only experiment](../evidence/bench/realm-study-01/summary.json) was useful for finding work inside the renderer. It used a substitute transport, so it cannot establish HTTP capacity. The end-to-end [cache test](../evidence/bench/tune-cache-02/summary.json) showed little throughput change for either hits or misses. At 32 clients, p95 for misses increased by about 5.6%. The [JSON test](../evidence/bench/tune-paired-01/summary.json) gained throughput with a small p95 regression.
- The alternative output and selection callbacks gave too little improvement to justify their complexity. The earlier [transport trial](../evidence/bench/wire-01/summary.json) ran at 100% median system load. The recorded variation makes it a weak basis for estimating a production speedup.

## Why direct Node can still win

On [one Linux client](PHASES.md), Vessel’s HTML handler was 10.5 µs quicker than direct Node’s. The rest of the request cost 19.9 µs more. The extra time includes the client, HTTP handling, dispatch, queueing and thread scheduling. The timing data cannot distinguish those costs. At 32 clients Vessel saved 430.1 µs in median completion time and 16.5 µs in server CPU per request.

To test one possible cause, the [worker experiment](../lab/wake/README.md) changed the notification used when a worker has no requests. Neither a Linux event counter nor a condition variable reliably improved one-client performance in 20 rounds. All [six million responses](../lab/wake/RESULTS.md) passed. The release retains the portable pipe.

A [separate timing build](../lab/latency/README.md) traced 720,000 requests in an 18-round comparison with the release and direct Node. At one client, the request spent 15.11 µs on average between submission and pickup and 15.18 µs between reply preparation and collection. The HTML handler itself took 19.56 µs. At 32 clients, waiting for an occupied worker became the larger cost. This explains why enlarging the worker pool can help a busy application. The handoffs include scheduling and queue operations. Removing them could also make the listener wait for JavaScript. See the [timing and observer costs](../lab/latency/RESULTS.md).

## Route count and shape

The [1,000-page chart](results.html#large-ssr-32/rate/node) contains mostly literal pages. The [routing experiment](../lab/routes/RESULTS.md) changes 997 of them to patterns with two parameters and cycles through all of them in each block. The released Node adapter repeatedly splits patterns. Giving it a [precomputed index](../lab/routes/compiled.mjs) moved the median from 4,941 to 24,595 pages/s across independent trials. Comparing within the faster trial, the same shipping Vessel file served 42,009 pages/s at 32 clients, or 1.68× the direct Node rate by paired median. Indexed Node led 11,603 to 11,108 at one client.

A [Blood index](../lab/routes/README.md) also made late matches as fast as early ones and saved about 15% of server CPU under load. It helped throughput at one client in every round. At 32 clients it gave up roughly 1% of throughput and raised p95. It remains experimental. Neither control changes the release SDK.

## Builds and saves

The [compiler](../vessel/compiler.mjs) plans dependency resolution and overlaps work on the server graph with type checking once the required inputs are ready. Publishing still waits for both. In the [100-page experiment](../evidence/vessel/compiler/pipeline-study-02/summary.json), the measured clean phase fell from 985 to 867 ms. With [1,000 pages](../evidence/vessel/compiler/pipeline-large-01/summary.json), the edit phase fell from 2,236 to 1,955 ms. The [packaged build chart](results.html#build-production/edit/next) measures the full external build command.

On a 1,000-page app, the [linker comparison](BUILD-TIMES.md) recorded medians of 5,019 ms and 296 ms for resolving and bundling the server graph. The corresponding full builds took 7,717 ms and 2,135 ms. Switching to the release planner produced identical executables in all five pairs. At 100 pages the full build improvement was smaller, 1.12× at the median.

A separate set of 96 builds invoked the same packaged CLI with and without npm. Direct invocation saved a paired median of 167 ms on clean builds and 138 ms after an edit. The [phase chart](build-timing.svg) separates the compiler's own clock from total wall time. The longest clean build in that run took 4.13 seconds even with direct invocation. Some outliers came from inside the measured compiler work. Keep using the full command time when comparing frameworks.

Saving a component during development exercises the watcher, compiler, transport, React Refresh and browser frames. A production-only V8 optimization does not make a TypeScript edit faster. Compare [edit to paint](results.html#dev-edit/paint/prior) with the server from the starting checkout, including the user’s existing refresh changes.

In a [follow-up at 1,000 pages](../lab/frames/RESULTS.md), Chrome verified 1,080 changes with a pair of animation callbacks and a second observer for the moment the heading appeared in the document. At fixed intervals the median elapsed time was 27.88 ms on Vessel and 27.10 ms on the preserved server. Varying the pauses shifted those medians to 32.42 and 33.15 ms. Vessel’s mean rebuild cost differed by +0.72 and −0.48 ms, respectively. The earlier 1.9 ms gap did not persist.

The [development phase study](../lab/development/RESULTS.md) followed another 90 launches and 900 browser edits. Over 180 changes at 100 pages, the average 11.07 ms of measured server work included 9.22 ms waiting for the two application bundles. At 1,000 pages the corresponding times were 12.19 and 9.02 ms. Most of the added work came from route and file metadata and installing the refreshed result. The [startup clocks](../lab/development/README.md) also distinguish a slower first launch from later launches after installation.

A [separate trial](../lab/development/README.md#decision-on-sharing-jsx) moved the JSX development runtime into the shared bootstrap. Over 1,008 measured changes the paired browser difference was −1.29 ms at 100 pages and −0.61 ms at 1,000. At 1,000 pages the direction depended on which server ran first. The experimental build added 206 bytes to every update and the release keeps its existing bootstrap.

## What four workers buy

The [16-round scaling comparison](results.html#replicas-ssr-32/rate/node-group/four) gives four independent load drivers eight connections each, with the same app and the same 32 total clients. The one-worker server delivered 48,144 fresh pages/s. Four workers on one listener delivered 97,867. Four independent Vessel processes delivered 98,344. The two scaled configurations were close on throughput. They differed substantially on the resources required.

| Setup | HTML/s | p95 ms | CPU µs/HTML | RSS MiB | JSON/s |
| --- | --- | --- | --- | --- | --- |
| Vessel · default | 48,144 | 0.799 | 33.8 | 50 | 118,387 |
| Vessel · four workers | 97,867 | 0.556 | 40.8 | 81 | 102,852 |
| Vessel · four processes | 98,344 | 0.578 | 53.9 | 181 | 116,278 |
| Direct Node · four processes | 75,533 | 0.901 | 61.7 | 636 | 92,408 |

Four workers on one port used [23.2% less CPU and 55.4% less resident memory](results.html#replicas-ssr-32/cpu/vessel-group/four) per paired median than four processes. RSS can count pages shared between processes more than once. For fresh HTML, both configurations beat direct Node’s four processes on throughput and p95 in all 16 rounds. For [short API responses](results.html#replicas-json-32/rate/vessel/four), adding workers lowered paired throughput by 13.3% and raised CPU per response by 79.7%. Try extra workers when the page renderer is the limiting factor. A small API may spend more time coordinating the extra isolates than it saves on concurrent execution.

## Can the renderer save a wakeup?

We measured time [in the queues](../lab/latency/RESULTS.md) before testing a [single worker write](../lab/early-write/RESULTS.md). The worker could attempt one nonblocking socket write for a complete small response. Blood retained ownership of the connection and recovered any partial write. Both arms used the same application payload and one V8 worker. We included a direct Node control.

On Linux a single client got **16.1%** more fresh pages per second. The change lost **19.5%** at 32 clients, and used 10.3% more CPU per response. On macOS it gained 1.0% with one client and lost 17.0% at 32. All 36 high-concurrency HTML pairs went to the shipping implementation. This evidence argues against making the worker responsible for every small write.

The [follow-up](../lab/backlog/RESULTS.md) kept the worker available when its queue had more work. This retained a 15.3% gain at one Linux client. At 32 clients the paired throughput difference was −0.3% on Linux and +1.0% on macOS. The Linux worker's single-client HTML lead over direct Node was 9.6% in that study. These are measurements of a separate experimental host.

The [record shop comparison](../lab/backlog/SHOP.md) extended this to mixed requests, session writes, cache invalidation, cancellations and restart. It passed 1,966,080 timed and 983,040 recovery requests. On Linux the median throughput difference across the four workloads ranged from −0.3% to +1.0%. On macOS the treatment lost 1.5% with one worker and 32 clients. Keep the original socket handling in the release.

## How the client can change a ranking

We kept 32 connections and ran the same applications again with one JavaScript load thread or four. A [separate paired study](../lab/drivers/RESULTS.md) covers 13.44 million successful requests. On the Mac, TanStack Start led JSON with one driver (42,634 vs 41,773 responses/s). With four, Vessel led (99,310 vs 37,295). The [charts](../lab/drivers/results.html#mac/json/rate/vessel/four) show both orders and CPU cost on each side. Wall-clock wins can require more CPU on the load generator.

On Linux, the change barely affected single-worker HTML throughput (42,471 and 42,473 pages/s), while [two workers](../lab/drivers/results.html#linux/ssr/rate/two/four) rose from 43,916 to 69,270. The same split can affect a framework’s answer differently depending on the route, runtime and available CPU. Compare servers under the same driver setting.

## When a fast median hides a missed deadline

[Scheduled arrivals](ARRIVALS.md) measure time from the moment the client was supposed to send a request. At 1,000 arrivals/s in groups of 20, Vessel missed a 1 ms deadline 2,594 times out of 160,000. Direct Node missed it 30,187 times. The [interactive chart](results.html#arrival-burst/end95/node) lets you choose a different deadline.

With 8,000 evenly spaced arrivals/s, Vessel had **more** misses of a 5 ms deadline than direct Node, 318 versus 128. Two rounds account for every Vessel miss, [round 6](../evidence/bench/vessel-arrival-01/samples/5-vessel-busy.json.gz) with 41 and [round 13](../evidence/bench/vessel-arrival-01/samples/12-vessel-busy.json.gz) with 277. The worst observed completion was 31.68 ms.

Of those 318 misses, 237 had already exceeded 5 ms when the driver noticed the scheduled arrival. By the time it issued the requests that count reached 301. For Node the counts were 47 and 57. Client and server shared a machine. A busy server can also hold a connection slot. The samples isolate when the delay occurred, but cannot identify the thread that caused it. Keep those requests in the total and repeat with a separate load generator before setting a latency target.

## Reading a framework comparison

The direct Node and embedded paths both execute JavaScript on V8. Their versions, native bindings, startup paths and host APIs differ. A warmed Node renderer behind a socket adds another boundary and a process tree. Eliminating that boundary alone did not make the first QuickJS build competitive on dynamic HTML.

The Next.js, Start and React Router applications also have different HTML envelopes, routing data, browser runtimes, logging and compiler pipelines. The [production study](results.html#http-ssr-32/rate/next) measures their complete application paths. A throughput ratio against Next.js cannot establish a Blood-versus-Node language speed ratio. Check CPU cost, p95, memory and the cold click for the workload you actually serve.
