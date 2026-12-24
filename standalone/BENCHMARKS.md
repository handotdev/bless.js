# Compact runtime benchmarks

**This comparison measures the earlier QuickJS-NG build.** See [current Vessel performance](frameworks/README.md) for Blood with embedded V8, the original adapters and three other React frameworks.

[Interactive comparison](bench/results.html) · [All tables](bench/RESULTS.md) · [Downloadable numbers](evidence/bench/results.json) · [Reproduce](bench/README.md)

**Keep standalone opt-in.** The default executable gets an interactive page up quickly and fits in much less memory. For a sustained stream of fresh React pages, the two V8 adapters handled far more requests than a single embedded worker.

**Shared host.** Other work occupied most CPU capacity for hours. A [30-minute sample](evidence/bench/available-03.json) before the trials averaged 98% busy. During the primary trial the median across 360 HTTP blocks was 100% busy, including the driver and server. I kept every round and ran each comparison separately. The numbers describe contention on this Mac. They cannot predict capacity on an idle server. Check [sensitivity to order and time](bench/SENSITIVITY.md) before interpreting small differences.

## The default executable

The [primary trial](evidence/bench/release-primary/SUMMARY.md) used the same 100 pages, API, browser graph and installed compiler. It checked 60 launches, 3,600,000 timed responses and 1,800,060 unique identifiers. No errors, timeouts or disconnects. Each of the following numbers is a median across ten rounds. Cold click starts at process launch. The other columns use fresh SSR with 32 concurrent clients.

| Runtime | Click on index / detail, ms | Requests/s | p95 / p99 completion, ms | Server CPU, µs/request | Process RSS, MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct Node | 366 / 392 | 6,893 | 20.5 / 59.4 | 63.8 | 164.3 |
| Blood + Node | 392 / 397 | 6,291 | 25.7 / 64.2 | 85.6 | 229.2 |
| Standalone, one worker | 117 / 98 | 1,358 | 66.5 / 102.4 | 319.9 | 14.7 |

Paired by round, the executable used **90.8% less RSS** than direct Node. Time to click was 27% of Node's on the index and 24% on the detail page. All 20 paired click times were below half of Node's. The next navigation took about 28 ms on both. The first visit explains the main browser benefit here.

Fresh SSR lost all ten rounds to each control. Standalone delivered about 20% of either control's rate at 32 clients, with roughly 5.06× direct Node's CPU per response. A public data hit still renders the page. Its paired throughput was 24% of direct Node's. Small static files avoid the JS engine. Standalone won eight of ten rounds there with 1.73× Node's paired rate. The existing Blood listener also served those files efficiently. The two Blood modes spent nearly identical CPU per small file. JSON at 32 clients split the wins evenly with direct Node. The ordering and time splits reverse the apparent lead, so there is no clear JSON winner.

The median clean, repeat and edited builds took 2.52, 2.30 and 2.75 seconds standalone against 2.05, 1.49 and 2.12 seconds for the ordinary build. This includes type checks. Packaging the executable adds work. The ordinary build serves both Node adapters.

### What held up with less contention?

The [independent repeat](evidence/bench/repeat-primary/SUMMARY.md) used the same package, browser, machine, settings and byte-identical executable. Median host utilization during the 360 blocks fell from 100% to 50.8%. All 3.6 million requests and 60 browser launches passed again. The original trial remains the basis of the main score. [Both runs and the paired analysis](evidence/bench/replication.json)

| Runtime | Click on index / detail, ms | Fresh pages/s, 32 clients | p95 / p99 completion, ms | CPU, µs/request | RSS, MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct Node | 208 / 207 | 24,472 | 2.11 / 2.81 | 46.0 | 180.6 |
| Blood + Node | 247 / 245 | 25,470 | 2.10 / 2.88 | 59.6 | 231.0 |
| Standalone, one worker | 73 / 72 | 4,392 | 7.83 / 8.10 | 242.2 | 17.1 |

Paired with Node, standalone still used **90.6% less memory**. Every click still took less than half as long. Fresh SSR remained slower in every pair against both controls, at 18.0% of Node's rate and 5.21× its CPU. The median clean, repeat and changed-file builds took 1.01, 0.86 and 1.08 seconds for standalone and 0.65, 0.55 and 0.72 seconds for ordinary Vessel.

**The static throughput lead did not repeat.** Small files cost 47% of direct Node's CPU per response at 32 clients, yet standalone served only 96% as many per second by paired median. JSON also lost all ten rounds at 32 clients, with 69% of Node's rate. The closed-loop client and host share the machine. Lower CPU per file does not guarantee higher observed throughput.

## Comparing the same React app with Next.js

The [eight-worker comparison](evidence/bench/release-tuned/SUMMARY.md) uses the same 100-page executable and the same two Vessel controls. Next.js 16.5.3 serves the matching App Router application. Both apps pin React and React DOM 19.3.1. The Next renderer also includes 19.3.0-canary-89d7b2b4-20261123. All four modes verified the record order, fresh IDs, cached data, styles, filter, hook and client navigation.

### Default worker count against Next.js

The [default-worker control](evidence/bench/release-control/SUMMARY.md) used five rounds with all four modes. The driver verified 1,200,040 unique IDs, 40 browser launches and 2.4 million timed responses. No errors, timeouts or disconnects. Each row shows medians. The last two columns cover 32 clients.

| Runtime | Click on index / detail, ms | Fresh pages/s, 1 client | Fresh pages/s, 32 clients | Completion p95 / p99, ms | CPU, µs/request |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct Node | 202 / 227 | 10,718 | 23,402 | 2.14 / 2.99 | 52 |
| Blood + Node | 249 / 265 | 9,673 | 25,626 | 2.15 / 2.92 | 56 |
| Standalone, one worker | 81 / 77 | 3,078 | 4,394 | 7.88 / 8.18 | 241 |
| Next.js | 380 / 333 | 1,101 | 1,440 | 25.76 / 35.82 | 819 |

At 32 clients the paired rate for the single worker was **2.90× Next's**, higher in all five rounds and at least twice as high in four. Relative to direct Node it was 0.19× and lost every round. Dividing two column medians does not recover the median of the five paired ratios. CPU load during HTTP blocks ranged from 27% to 100%, with a median of 50%. In round five Next ran this workload at 49% host load. All three Vessel modes then ran it at 99–100%. The results include that shift.

An [earlier complete run](evidence/bench/expired-control.json) failed the cache check. The driver rejected 8,465 responses with a changed ID even though they returned 200. All were on the one-client Next cache-hit path. Three 10,000-request blocks took 72.57, 83.94 and 77.45 seconds, exceeding the 60-second cache lifetime. The rerun used the same settings and the same release. Those five blocks took 8.53 to 12.93 seconds. No part of the failed attempt enters these medians.

### Can more cores close the gap?

These are the medians of ten rounds in the eight-worker comparison. The workload order rotates across rounds, including the tests with one and 32 clients. Timing starts with warm processes. CPU includes all server processes. The last three columns are for 32 clients.

| Runtime | Fresh pages/s, 1 client | Fresh pages/s, 32 clients | Completion p95 / p99, ms | CPU, µs/request | Average cores used |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct Node | 9,848 | 23,164 | 2.30 / 3.11 | 47 | 1.07 |
| Blood + Node | 8,520 | 26,003 | 2.15 / 2.79 | 58 | 1.45 |
| Standalone, eight workers | 2,514 | 25,064 | 2.30 / 3.07 | 287 | 7.21 |
| Next.js | 750 | 1,256 | 31.61 / 41.08 | 952 | 1.20 |

At 32 clients the eight-worker executable beat direct Node **in all ten rounds**, with an 8.9% median paired advantage. It used **5.94× as much CPU per page**. Paired p95 and p99 were 1.003× and 0.979× Node's. It split the wins evenly with Blood + Node. That small difference changed direction with order, time and the omission of a single pair. At one client it lost all ten times to both Vessel controls. Running eight JS workers helps when independent work can keep them busy. It also requires more cores and splits application globals.

The browser could successfully click on the index / detail in 119 / 100 ms for the executable, 261 / 250 ms for direct Node, 356 / 319 ms for Blood + Node and 574 / 542 ms for Next. All 80 cold loads and 4,800,000 timed responses passed. The machine was much busier in the first round than later. Comparing these numbers with the previous table would overstate the effect of worker count.

### Build and browser cost

| Build | Clean | Repeat | After a heading edit |
| --- | ---: | ---: | ---: |
| Ordinary Vessel | 2.39 s | 1.60 s | 1.94 s |
| Standalone | 2.90 s | 2.27 s | 2.83 s |
| Next.js | 9.76 s | 6.67 s | 6.08 s |

Build times include type checks, with dependencies already installed. Workloads include the work each framework normally performs in production builds. One standalone build supports any worker count.

Each Vessel mode delivered identical browser files. On the index, external scripts added up to 73,564 gzip bytes initially and 175 more on navigation. Next loaded 140,865 initially and no extra external scripts for this navigation. Detail-first results were 73,566 and 173 for Vessel, and 140,865 and zero for Next. The [browser driver](../bench/browser.mjs) requested identity encoding and compressed each resource locally at level 6. These totals exclude the document, inline code, stylesheets and navigation data.

### What a cache miss buys

All the controls performed the same record lookup on a miss, but they store different amounts of history. In a separate [restart test](evidence/bench/cache-history-01/summary.json), the client kept the Host header fixed and made 529 requests per configuration. All five reused an immediate hit and produced a new ID for the uncached page. After 520 other keys, every Vessel configuration recomputed the oldest value. They also recomputed a recent value after restart. Next retained both values and added 522 files with 376,777 bytes of data under `.next/cache/fetch-cache`. Each test finished within the 60-second TTL. The [driver](tools/cache-history.mjs) tests a public data cache. The record shop saves private picks to SQLite independently.

A [second cache test](evidence/bench/cache-window-01/summary.json) followed three fresh keys per mode across the one-minute lifetime. The last read before expiry at 58.5 seconds kept the same ID in every mode. At 61 seconds all four Vessel modes returned new IDs. Next returned the previous ID on all three keys, then new IDs at 61.1 seconds. This is consistent with returning a stale result during revalidation. In the excluded control, the first changed IDs arrived 56.7–58.9 seconds into the timed block. Priming and warm-up started the cache clock earlier. Every later ID in each affected block differed from its primed value.

The 32-client miss block raised Next's RSS by a median 392 MiB in the ten-round trial. On rounds where the fresh SSR block ran before that miss block, its median was 382 MiB. When it came later it was 937 MiB. The corresponding eight-worker standalone figures were 55.1 and 55.3 MiB. Treat totals as the cost of these workloads in this order, with different retention policies. A memory leak cannot be inferred from these snapshots. [Timing and process history](bench/SENSITIVITY.md)

## What changes while editing React?

The [edit trial](evidence/bench/release-refresh/run.json) compared the starting checkout, including its uncommitted Refresh work, with the standalone release. Both still use the normal dev server. Each of 48 fresh browser sessions included ten changes to a heading. All 480 edits kept the button count, the search text and the filtered result. The production browser graph matched byte for byte across both installs, with 112 files totaling 338,933 bytes.

| Development adapter | Original edit p50 / p95, ms | Release edit p50 / p95, ms | Paired change in session median, ms | Range of paired changes, ms |
| --- | ---: | ---: | ---: | ---: |
| Blood with Node | 27.84 / 43.14 | 27.84 / 29.07 | +0.017 | −1.061 to +0.291 |
| Direct Node | 27.76 / 29.14 | 27.70 / 39.47 | +0.020 | −0.499 to +0.406 |

The [browser clock](../bench/browser.mjs) runs from immediately before the source write through detection of the new heading and two animation frames. That allows a paint between callbacks. It cannot tell when a physical display changed. The middle edit was essentially unchanged in both adapters. Tail latency moved in opposite directions. With 120 observations per cell, only six edits lie above the reported p95. The baseline Node sessions logged 123 updates for 120 edits. Both release adapters logged exactly 120. Separate [split-save and rename tests](evidence/watch-shipped.json) check the watcher fix.

The [second edit trial](evidence/bench/repeat-refresh/run.json) used the same sessions, order, edit count and versions. All 480 edits again preserved state. The Blood adapter moved from 27.97 to 27.85 ms at the median and 35.99 to 29.21 ms at p95. For direct Node, the median moved from 27.86 to 27.89 ms and p95 from 43.77 to 29.46 ms. The earlier p95 slowdown on Node did not repeat. In that first trial, six of eight release edits above 35 ms happened in the final two Node sessions. Across both trials the release logged exactly one update per save. The evidence supports a stable median, with more uncertainty in the tail. [Paired sessions and slow-edit counts](evidence/bench/replication.json)

## At 1,000 pages

The [six-round test](evidence/bench/release-scale/SUMMARY.md) checked all pages first, then verified 36 browser launches and 720,000 fresh page and API responses. No errors, timeouts or disconnects. The executable grew to 5,482,336 bytes, or 2,214,225 compressed at gzip level 6. The server’s route table used 160,156 bytes and its JavaScript used 1,039,638 bytes. Initial external JS stayed at 73,564 gzip bytes for the index and 73,566 for the detail.

| Runtime | Click on index / detail, ms | Fresh pages/s, 32 clients | p95 / p99 completion, ms | CPU, µs/request | RSS, MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct Node | 1,204 / 1,256 | 23,599 | 2.12 / 2.74 | 54 | 142.7 |
| Blood + Node | 1,225 / 1,300 | 24,966 | 2.21 / 3.39 | 66 | 213.1 |
| Standalone, one worker | 107 / 104 | 4,386 | 8.43 / 8.87 | 242 | 33.8 |

The large application started and accepted a click much sooner with the one-file deployment. It paid for that convenience at build time. Standalone took 6.30 / 6.06 / 6.55 seconds to build cleanly, repeat the build and package a heading edit. Ordinary Vessel took 1.44 / 1.41 / 1.73 seconds. Both modes defer route module evaluation until needed. The ordinary adapters [pin the build tree](../packages/blessjs/src/manifest.mjs) into a new per-process directory before serving. Standalone opens one executable with a linked script and a packed table of assets.

[Timing the two build paths](lab/compiler/README.md) helps explain the tradeoff. At 1,000 pages, preparing 2,019 files took a median 815 ms, or 80% of startup for direct Node, and 847 ms, or 77% for Blood + Node. A signed executable avoids that step. The additional build work is mostly the link of the server JavaScript. It took 5.02 and 5.19 seconds in two instrumented builds. Constructing the payload and signing the file took only 222 and 299 ms.

### What if the same file runs with eight workers?

The [large control](evidence/bench/release-largecontrol/SUMMARY.md) used the exact same 1,000-page executable with `--workers 8` and added Next.js. All four servers passed 1,007 response checks each. Across five rounds, all 40 cold launches and 800,000 timed requests passed. Median whole-host utilization during the 80 request blocks was 91%, ranging from 42% to 100%. The last four columns show fresh SSR at 32 clients.

| Runtime | Click on index / detail, ms | Fresh pages/s | p95 / p99 completion, ms | CPU, µs/request | RSS, MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct Node | 2,365 / 2,170 | 20,524 | 2.61 / 4.43 | 64 | 143.4 |
| Blood + Node | 2,203 / 1,916 | 23,907 | 2.33 / 3.13 | 71 | 216.2 |
| Standalone, eight workers | 176 / 178 | 22,002 | 3.10 / 4.70 | 316 | 173.8 |
| Next.js | 2,505 / 2,785 | 516 | 145.53 / 234.80 | 1,489 | 460.4 |

The eight workers beat direct Node three times and Blood + Node twice. By paired median they handled 7% more requests than Node, with 5.29× the server CPU cost, 20% more RSS and 19% higher p95 latency. **The memory saving at one worker disappears at this size and worker count.** Each worker keeps its own JS heap. The process still accepted the first click much earlier.

All five paired rates for the eight workers exceeded twice Next's. The range of observations matters. The first two rounds returned 3,897–6,130 fresh pages/s with eight workers and 333–340 with Next. The last two reached 27,465–28,095 and 1,338–1,419. Each server ran in turn on the same busy computer. The two earlier and two later rounds give very different impressions of capacity.

Clean, repeat and edited builds took 3.25 / 2.42 / 3.06 seconds for ordinary Vessel, 7.87 / 6.78 / 7.18 for standalone, and 20.36 / 20.67 / 23.84 for Next. Initial script bytes on the index were 73,564 gzip for Vessel and 141,169 for Next. Navigation after the first click took 27.5 ms with Node, 38.8 with Blood + Node, 28.5 with the eight workers and 38.9 with Next.

## What a visitor experiences in the record shop

The [shop trial](evidence/bench/release-shop/summary.json) mixed 12 operations in a 20-request sequence, with one cookie per visitor. It included public HTML, private lists, searches, cover images, client navigation, 81,920 changes to real SQLite picks and checks that a guest saw an empty list. All 819,200 measured requests passed. The [action breakdown](bench/SHOP.md) shows which requests took longest. At each concurrency, every round of every runtime got the same operation mix and cache decisions.

The table shows medians of ten rounds. The last three columns are for 32 visitors.

| Runtime | Requests/s, 1 visitor | Requests/s, 32 visitors | Completion p95 / p99, ms | CPU, µs/request | RSS, MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct Node | 1,578 | 5,529 | 19.46 / 41.25 | 163 | 135.9 |
| Blood + Node | 1,307 | 3,478 | 45.12 / 118.72 | 206 | 185.4 |
| Standalone, one worker | 525 | 1,129 | 84.89 / 140.37 | 527 | 17.5 |
| Standalone, eight workers | 741 | 3,563 | 33.79 / 52.72 | 657 | 43.2 |

With one visitor, both standalone configurations lost every round to both original Vessel adapters. With 32 visitors, one worker used 87% less memory than direct Node and handled only 28% as many requests per second by paired median.

Eight workers won five of ten rounds against direct Node. Their rate relative to Node ranged from 0.38× to 1.45×, with a median of 0.98×. The two middle rounds by ratio were 0.944 and 1.017. That is why the paired median is close to one even though the two throughput column medians differ substantially. The result flipped with execution order, time and omission of a single round. CPU per request was 3.73× Node's, p95 was 1.55× and p99 was 1.19×. Against Blood + Node the eight-worker executable won six times, with a 1.13× median rate and shorter tails. That throughput result also reversed with order. **The shop gives no reliable throughput advantage for standalone here.**

Individual actions tell a useful story. At 32 visitors, serving a cover took a median 0.13 ms on one standalone worker, 0.19 ms on eight and 3.82 ms on direct Node. Saving or removing a pick took 18.04, 3.55 and 4.01 ms respectively. The corresponding p95 times for changing a pick were 80.67, 33.07 and 19.58 ms. Blood can deliver a cover while a JavaScript worker is occupied. An API mutation has to wait for a worker and write through SQLite.

### Does the mixed result repeat?

The [second trial](evidence/bench/repeat-shop/summary.json) used the same executable, database operations, package archives and order. All 819,200 requests passed again, including 81,920 saves and removals. The whole-machine utilization median from the host samples was 71.6%, down from 99.8%. The last four columns show the 32-visitor case.

| Runtime | Requests/s, 1 visitor | Requests/s, 32 visitors | Completion p95 / p99, ms | CPU, µs/request | RSS, MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct Node | 4,991 | 8,739 | 6.45 / 10.66 | 145 | 137.3 |
| Blood + Node | 4,598 | 9,544 | 9.07 / 14.61 | 145 | 193.0 |
| Standalone, one worker | 1,829 | 2,407 | 17.88 / 19.95 | 431 | 18.0 |
| Standalone, eight workers | 1,670 | 13,746 | 6.64 / 11.34 | 468 | 47.9 |

At 32 visitors, one worker still lost every pair to both original adapters. The eight workers beat each nine times, handling 1.47× as many requests/s as direct Node and 1.35× as many as Blood + Node by paired median. On this repeat, the lead held across both order and time splits. Against Node they used 3.36× as much CPU, with 1.073× the p95 and 1.065× the p99. They doubled throughput in just one of ten pairs. At one visitor both worker counts lost every pair to both controls.

The two separate trials show why extra workers should be a deliberate choice. Performance depended on available cores and concurrent demand. The [replication report](evidence/bench/replication.json) retains the results and complete per-action comparisons for both trials.

## When the loader waits

The [delayed loader](evidence/bench/release-delay/SUMMARY.md) awaited a 10 ms timer before reading the same record and rendering fresh HTML. All 20,480 responses passed. There were five rounds, 64 warm-up requests and 512 measured responses per block. The smaller blocks make the far tail especially noisy.

| Runtime | Median completion, 1 client | Requests/s, 32 clients | Completion p95, 32 clients |
| --- | ---: | ---: | ---: |
| Direct Node | 12.45 ms | 1,943 | 20.87 ms |
| Blood + Node | 12.46 ms | 2,283 | 16.57 ms |
| Standalone | 11.75 ms | 1,447 | 27.69 ms |
| Next.js | 15.58 ms | 607 | 68.02 ms |

A single standalone worker overlapped waits. The throughput from 32 clients far exceeded the 100 requests/s limit of a process handling 10 ms waits one at a time. It still lost all five rounds at 32 clients to both original Vessel adapters. A timer is a controlled wait. Real network and database behavior can differ.

## Where a 15-byte response spends CPU

The [small-response trial](evidence/bench/release-probes/SUMMARY.md) served exactly `<main>ok</main>` from a public file, a TypeScript API returning a constant, and a TypeScript API calling React DOM. All 1.8 million responses passed. The following medians use 32 clients. The last two columns subtract within a round, then take the median, in microseconds of server CPU per request.

| Runtime | File, requests/s | Constant API, requests/s | React API, requests/s | API minus file, µs | React minus API, µs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct Node | 26,038 | 17,630 | 14,863 | 14.8 | 12.3 |
| Blood + Node | 38,621 | 22,624 | 19,089 | 45.2 | −2.3 |
| Standalone | 31,251 | 22,002 | 9,855 | 44.9 | 40.8 |

Routing through the constant API cost more than serving the file in all 60 pairs across both client counts and all three runtimes. React increased standalone CPU in all 20 pairs, by a median 53.7 µs at one client and 40.8 µs at 32. The Node adapters did not show a consistent increase. For Blood + Node only four of ten 32-client pairs were positive. The small negative estimate is a warning about noise in this method. Neither subtraction measures socket time directly. [All paired costs](bench/SENSITIVITY.md#cost-of-a-small-response)

## Where the production handler spends time

The [trace of the exact 100-page executable](evidence/bench/release-profile/profile.json) used one worker, one request at a time. For each path, the driver discarded the first 200 of 1,200 observations. The trace was enabled only in this experiment. Numbers below are internal elapsed times in microseconds. Each column shows its own median and p95. They do not add up to a median request or include the client or network.

| Request | Routing | Handler | Load | React and HTML |
| --- | ---: | ---: | ---: | ---: |
| Fresh document | 1.8 / 5.5 | 246 / 336 | 48 / 64 | 149 / 190 |
| Vessel data navigation | 1.1 / 3.4 | 86 / 124 | 45 / 63 | — |
| TypeScript API | 0.8 / 1.7 | 53 / 77 | 11 / 15 | — |

Rendering accounts for the largest measured portion of the fresh document. A data navigation still runs the load function and the browser renders the result. It avoids the server HTML work. [Trace records](evidence/bench/release-profile/timings.jsonl.gz)

## How much of the difference comes from JavaScript?

The [engine test](bench/README.md#isolating-render-time) took all 335,714 bytes of server code from the measured executable. Each engine ran the same record-detail requests with the same IDs. Every normalized document, including hydration data, matched. The [raw data](evidence/bench/release-engines/run.json) cover 72,000 timed renders in 12 rounds. These are medians of block percentiles, in microseconds.

| Engine | React + HTML p50 | React + HTML p95 | Full JS dispatch p50 |
| --- | ---: | ---: | ---: |
| QuickJS-NG | 140.5 | 513.5 | 213.5 |
| V8 inside Node | 13 | 51 | 38.5 |
| Same V8 with JIT disabled | 71 | 202.5 | 124 |

Even with the listener, socket and network out of the experiment, rendering took much longer in QuickJS. Disabling V8's just-in-time compiler closed part of the gap. A [second comparison](lab/apple/README.md) used two small native processes with identical program inputs. The macOS JavaScriptCore library reduced median React and HTML time from 139 to 78.5 µs. It also cut whole-trial CPU by a third, including warm-up and result checks. Measurements came from a saturated machine and include scheduling effects.

The two experiments identify JS execution as a major cost. The quickest path to testing a higher-throughput edition is to keep the Blood host and bindings fixed and try a faster embedded engine. Repeat the cold click, memory, binary size, license and clean-machine checks before drawing a deployment conclusion. Node hosted V8 here. JavaScriptCore came from the operating system. The shipped hosts use QuickJS-NG.

## Deployment cost

The [Mac walkthrough](evidence/walkthrough-shipped.json) took **5.45 seconds to HTML and 7.04 seconds to a first successful click** from the command to create a project. That is one observation with cached dependencies on a heavily loaded Mac. It includes installation, build, startup and Chrome launch. A cold network install can take much longer. A developer who has already built the app only needs the executable.

| Target | Reusable host | Starter | Record shop | Shop gzip | Two fresh host builds |
| --- | ---: | ---: | ---: | ---: | ---: |
| macOS arm64 | 3,480,976 B | 4,165,696 B | 4,476,144 B | 2,226,982 B | 73.88 s, 80.44 s |
| Linux arm64 | 3,789,904 B | 4,448,291 B | 4,758,141 B | 2,400,313 B | 39.32 s, 39.76 s |
| Linux x64 | 4,010,504 B | 4,668,889 B | 4,978,739 B | 2,455,917 B | 228.42 s, 243.16 s |

The [ordinary app build](../packages/blessjs/src/build.mjs) still type checks and builds the browser application. Standalone also closes the server dependency graph, embeds the route table, server JavaScript, assets and notices, and signs the final Mac executable. The Mac shop has 285,504 bytes of server JavaScript, 468,890 public bytes, 115,298 bytes of compressed representations, 93,796 bytes of notices and 3,717 bytes of route data. Packaging, alignment and the signature account for the remaining difference. [Shop build report](evidence/release-final/darwin-arm64-record-shop.json)

App builds use a packaged host. The host timings come from [two](evidence/native/cpu-a/build.json) [fresh builds](evidence/native/cpu-b/build.json) with verified release archives and available compiler layers. The repeated outputs matched. X64 includes a Mac-to-Linux IR step and translated native compilation. The framework tarball with all three hosts is 6,442,933 bytes. The 6,445,975-byte generator includes that archive. [Package inventory](artifacts/packages/manifest.json)

## What changed during development

A [single-worker trace](evidence/bench/profile-first/profile.json) on the early 100-page prototype put median React rendering at 144 µs within a 245 µs median handler. The data loader took 45 µs. These are individual phase medians. They identify useful places to test changes and do not partition total HTTP latency exactly.

- **Document assembly and headers.** I measured four versions of the same program across 12 rotating rounds with 1,500 responses per block at one client. Precomputing invariant document fragments alone added 1.86% to the paired median SSR rate and won 6 of 12 rounds. Avoiding redundant header objects for pages without custom headers alone added 3.48% and won 9 of 12. Together they improved SSR by **8.43%** and won all 12 rounds. The JSON API was **3.17% slower** in the combined comparison. I retained the changes for the measured SSR benefit. The ordinary path still handles duplicate cookies and custom headers. [Inputs and samples](evidence/bench/render-changes/) · [Recomputation](bench/attribution.mjs)
- **Worker count and caching.** Pinning every publicly cached page to one worker limited the eight-worker prototype to 4,779 cached renders/s at 32 clients. The bounded process-wide data cache reached 28,748/s. That observation came from two separate three-round exploratory series. It informed the design and is too short for a general speed claim. Extra workers use distinct globals, allocate additional heaps and compete for CPU. The pool remains explicit. [Pinned](evidence/bench/workers-8/SUMMARY.md) · [Shared](evidence/bench/workers-8-shared/SUMMARY.md)
- **Failure handling.** Long wall-time stalls in an earlier endurance test led to a [process pause experiment](evidence/budget-before.json). The revised interrupt accounts for a worker's actual CPU time and keeps a separate elapsed ceiling. The results and the invalidated first Linux persistence check are recorded under [verification](VERIFICATION.md#what-failed-along-the-way).

## Sustained shop traffic

All four exact release processes ran simultaneously for 1,830 seconds with separate databases. The driver aimed for about 45 requests per second per process, including bursts from 32 clients. Other work frequently occupied all host CPUs. This is useful evidence about recovery under contention. Use the separate, serial trials to compare performance.

| System | Requests | Completion p50 / p99 / max, ms | Early → late median RSS, MiB | Peak JS heap per worker, MiB | Peak worker queue |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Mac, one worker](evidence/soak/sustained-darwin-arm64-1.json) | 81,621 | 2.36 / 53.32 / 232.78 | 14.05 → 13.89 | 1.68 | 32 |
| [Mac, eight](evidence/soak/sustained-darwin-arm64-8.json) | 81,636 | 1.74 / 48.72 / 220.60 | 32.84 → 32.84 | 1.83 | 4 |
| [Linux arm64, eight](evidence/linux/sustained-arm64-mixed.soak.json) | 81,348 | 6.45 / 69.09 / 359.81 | 33.00 → 34.02 | 1.73 | 4 |
| [Translated Linux x64, eight](evidence/linux/sustained-x64-mixed.soak.json) | 81,709 | 8.43 / 71.49 / 328.81 | 54.80 → 55.89 | 1.75 | 4 |

Early and late are medians of the first and last ten active process readings. Linux resident memory rose about 1 MiB across those windows. Most growth was early. From the 20-minute sample to the 30-minute sample the changes were +0.23 MiB on arm64 and +0.09 MiB on translated x64. This test cannot separate allocator retention, SQLite buffers and other resident pages or rule out slower growth. Early and late descriptor counts matched on each system. Every final worker sample had zero active requests, queued work, timers and fetches.

In a previous run the client stopped issuing requests while it waited for a Linux process measurement. With the observer decoupled, the slowest reading took 1,843 ms and the longest gap between requests was 362 ms. One Mac client recorded a 252 ms delay beyond a scheduled timer interval. Scheduling delays and bursts can affect response tails. The [request rows and worker samples](evidence/soak/) and [Linux traces](evidence/linux/) support replay. All 326,314 ordinary requests completed, all 244 fault cycles recovered and the databases retained 207 saved picks across 128 sessions after restart. [Audit](evidence/soak/sustained-summary.json)

## How to interpret the measurements

The direct Node and original Blood arms share Vessel's V8 renderer. Their difference includes the Blood front end, socket handoff, scheduling and process layout. Standalone also changes the JavaScript engine, request bridge and server bundle. Removing the Unix socket cannot explain the difference by itself. The small response probes narrow the comparison to a file, a JS API and an API that invokes React DOM, all returning identical bytes.

These are local closed-loop tests on a shared Apple silicon Mac. The driver, browser and server compete for the same machine. System caches can remain warm across process starts. The harness counts every production PID but excludes the client. Request validation is inside the throughput stopwatch. On fast workloads the client can limit the measured rate. Request and response headers, route matching, framework metadata, tracing policy and data-cache internals differ. Browser byte comparisons include equivalent user-visible content and client behavior. The npm React pins match. The Next App Router can load a separate bundled React revision.

The [full method](bench/README.md) fixes the comparison conditions and thresholds. Per-arm summaries preserve uncertainty with the entire trial range. There are no public-network latency, hosted cost, production reliability or bare-metal Linux speed claims here.
