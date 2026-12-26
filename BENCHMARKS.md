# Vessel benchmarks

[Current interactive results](https://vesseljs.com/benchmarks) · [Catalog rounds](examples/docs/public/benchmarks.json) · [Server, browser and development charts](https://vesseljs.com/#benchmarks)

## Compressed npm downloads

The `vessel-react` SDK shrank by **74,938 bytes** between alpha.15 and alpha.18. The starter is `create-vessel-app`. Each size links to the compressed npm archive, before installing dependencies.

| Release | SDK | Starter |
| --- | ---: | ---: |
| 0.2.0-alpha.18 | [837,453](https://registry.npmjs.org/vessel-react/-/vessel-react-0.2.0-alpha.18.tgz) | [80,292](https://registry.npmjs.org/create-vessel-app/-/create-vessel-app-0.2.0-alpha.18.tgz) |
| 0.2.0-alpha.17 | [882,674](https://registry.npmjs.org/vessel-react/-/vessel-react-0.2.0-alpha.17.tgz) | [80,089](https://registry.npmjs.org/create-vessel-app/-/create-vessel-app-0.2.0-alpha.17.tgz) |
| 0.2.0-alpha.16 | [912,554](https://registry.npmjs.org/vessel-react/-/vessel-react-0.2.0-alpha.16.tgz) | [80,085](https://registry.npmjs.org/create-vessel-app/-/create-vessel-app-0.2.0-alpha.16.tgz) |
| 0.2.0-alpha.15 | [912,391](https://registry.npmjs.org/vessel-react/-/vessel-react-0.2.0-alpha.15.tgz) | [80,085](https://registry.npmjs.org/create-vessel-app/-/create-vessel-app-0.2.0-alpha.15.tgz) |

Sizes are in bytes. We verified each download against npm’s SHA-512 integrity value. [Compare package sizes](https://vesseljs.com/benchmarks#package-versions).

## Alpha.18 on the homepage

The homepage uses [alpha.18 on Linux ARM64](https://vesseljs.com/benchmarks#linux-18) for the server charts and timer. The JavaScript, build and edit charts use alpha.18 on macOS. The headline compares the medians of twelve fresh HTML p50 measurements with 32 clients. The 30-pair cloud study used alpha.15. Compare the releases within the new Linux rounds. Changes in activity between separate sessions can affect both frameworks.

[Compare startup and edit times](https://vesseljs.com/benchmarks#dev-18). Each launch starts from the same clean project with its dependencies installed. Each development server has twelve attempts and ten planned edits per launch. We show an edit time only if all 120 changes preserved browser state and every launch completed, including shutdown.

## Production comparisons on macOS

We tested [alpha.18](https://vesseljs.com/benchmarks#alpha-18), [alpha.17](https://vesseljs.com/benchmarks#alpha-17) and [alpha.16](https://vesseljs.com/benchmarks#alpha-16) against alpha.15 in separate sessions. Each used 12 rounds for each of the nine configurations shown on one Apple M4 Pro. Compare each update with its own alpha.15 control. These local comparisons leave the alpha.15 cloud findings unchanged.

## Browser JavaScript in alpha.15

On a personalized record page, `vessel-react@0.2.0-alpha.15` sent **0 bytes of JavaScript** for a native Save form. Adding a counter brought external scripts to 70,447 bytes. Next.js App Router 16.5.3 sent 136,735 and 137,040 bytes respectively. Both forms worked with scripting disabled.

The script sizes were stable across two runs. Timings varied on the shared computer. [Compare both server runs](https://vesseljs.com/benchmarks#requests), [download the observations](examples/docs/public/delivery.json) or [reproduce the study](tools/npm/benchmarks/ALPHA15.md).

## Changes since alpha.14

The largest gains came on specific response paths. With gzip on, Vessel took 86.7% less time at p50 to serve 64 KiB of cached navigation data in the Linux VM and 88.0% less on macOS. Without compression, 256 KiB of HTML took 9.0% more time in Linux. These percentages are the medians of changes within 12 paired rounds. The navigation fixture repeats an 8 KiB block.

With a more varied 64 KiB catalog at 32 clients, the cached response took 88.7% less time in Linux and 89.6% less on macOS. Serving the same data fresh took 5.5% less time in Linux and 2.1% less on macOS.

We also varied how often the same records appeared. In the Linux VM at 32 clients, cycling through 32 records took 90.6% less time, cycling through 512 took 2.5% less time, and sending 80% of requests to 32 popular records in the larger catalog took 5.1% less time. The data fields are 64 KiB before gzip. [Compare the 28 workloads](https://vesseljs.com/benchmarks#release).

## Fresh HTML on AWS and Google Cloud with alpha.15

We measured Vessel on 17 AWS and 13 Google Cloud pairs. Each pair used two VMs, one for the application and one for the load generator. Thirty-two concurrent clients requested fresh HTML from an in-memory catalog. The five configurations shown here completed 267,261,677 checked responses. We kept all 16 timing warnings across five pairs.

The median paired reduction in p50 response time was 90.2% versus Next.js App Router, 72.8% versus Next.js Pages Router, 54.1% versus TanStack Start and 83.0% versus React Router on Node. We calculated each percentage in the same round, then took the median across twelve rounds per pair and finally across pairs. These measurements describe one application. The original study’s pass criterion covered a different configuration and does not apply here.

[Compare the machine groups and read the method](https://vesseljs.com/benchmarks#cloud). The additional frameworks and release comparisons used separate, shorter schedules.

## Verify the published numbers

Run `node tools/verify-benchmarks.mjs` from this checkout with Node 22.18 or later. The [checker](tools/verify-benchmarks.mjs) accepts a directory containing [benchmarks.json](examples/docs/public/benchmarks.json), [delivery.json](examples/docs/public/delivery.json), [benchmark-cloud.json](examples/docs/public/benchmark-cloud.json), [benchmarks-alpha-16.json](examples/docs/public/benchmarks-alpha-16.json), [benchmarks-alpha-17.json](examples/docs/public/benchmarks-alpha-17.json), [benchmarks-dev-17.json](examples/docs/public/benchmarks-dev-17.json), [benchmarks-linux-17.json](examples/docs/public/benchmarks-linux-17.json), [benchmarks-alpha-18.json](examples/docs/public/benchmarks-alpha-18.json), [benchmarks-dev-18.json](examples/docs/public/benchmarks-dev-18.json) and [benchmarks-linux-18.json](examples/docs/public/benchmarks-linux-18.json). It works offline with no dependencies.

The checker verifies every published cloud launch position against the filtered schedule and recomputes the catalog medians, browser transfers, release comparisons, paired changes, group summaries and diagnostic warnings. Original launch positions include gaps. Hashes of the full source plans remain in the download. The published data is descriptive.

## Fresh HTML response time

Vessel `0.2.0-alpha.18` took **1.08 ms** to deliver a freshly rendered page at p50 in our 100-page catalog, 94.3% less time than Next.js App Router.

<a href="https://vesseljs.com/benchmarks">
  <picture>
    <source media="(max-width: 540px)" srcset="docs/response-time-mobile.svg">
    <img src="docs/response-time.svg" alt="Median response time across 12 rounds. Lower is faster. Vessel 1.08 ms, Next.js App Router 19.02 ms, Next.js Pages Router 5.63 ms, TanStack Start 2.79 ms, React Router 10.58 ms, Astro + React 4.78 ms, Nuxt 16.21 ms and SvelteKit 1.94 ms.">
  </picture>
</a>

The chart shows medians of 12 rounds with 32 concurrent clients on loopback inside a Linux ARM64 VM on an Apple M4 Pro. Each client validated the full response. This is a local measurement of an in-memory page. Vessel used Blood for HTTP and rendered React in Node.js. See the [method and versions](https://vesseljs.com/benchmarks#part-6) for all configurations.

The two earlier releases with retained articles are [alpha.13](tools/npm/benchmarks/ALPHA13.md) and [the alpha.6 preview](tools/npm/benchmarks/RESULTS.md).

## Archived 0.1 performance report

Local alpha `d3f75fd9e570` · 23 December 2026 · Apple M4 Pro, macOS 26.6.2 arm64, 14 logical cores, 48 GiB. The benchmark recorded battery power at all [15 checks](evidence/bench/alpha-1-r3-repeat/power.json).

**The 100-page fixture built in 1.184 seconds with strict checks.** Next.js took 3.734 seconds. At 32 clients, the median trial p95 for the first byte of fresh HTML was 2.838 ms through Blood and 30.017 ms through Next.js. Complete HTML followed at 2.848 and 30.053 ms. All 900,000 timed responses passed, including 450,000 distinct values checked for freshness. The smaller initial payload and faster build are the strongest reasons to try Bless. The [first pass](#power-conditions) and [host load](#how-sensitive-is-this-result) show why absolute timings belong to this machine.

[Full tables and ranges](evidence/bench/alpha-1-r3-repeat/SUMMARY.md) · [Recorded trial data](evidence/bench/alpha-1-r3-repeat/run.json) · [Raw HTTP samples](evidence/bench/alpha-1-r3-repeat/samples/) · [Method and commands](bench/README.md)

The [archived trial data](examples/docs/lib/trials.json) retains all five rounds from this release. The [data check](tools/docs-sync.mjs) reads the HTTP blocks used for this report.

## How the six goals held up

The default Blood path goes against Next.js, except for the native integration test against direct Node. A pair of percentages lists one client first, then 32. The native overhead target must hold at both loads in the three-way and focused runs. The browser check counts the two direct visits and both directions of travel. These are numerical thresholds on a single fixture. Check the trial ranges before drawing a wider conclusion.

<!-- goals -->
| Hypothesis | Result | Evidence |
| --- | --- | --- |
| Earlier cold HTML and interaction | Met | 384.17 ms to HTML, 435.68 ms to interaction |
| Median save below 100 ms | Met | 60.30 ms on Blood, 43.17 ms on Next.js |
| At most half the clean build time | Met | 31.7% of Next.js time, with type checks |
| 20% lower fresh HTML p95, no slower finish | Met | -92.7% / -90.5% first byte, both finish targets met |
| Native SSR below 5% extra and a workload benefit | Missed | +13.3% / -5.2% in five rounds, +26.4% / +5.8% in 16, static benefit observed |
| Fewer initial and page-specific JS bytes, quicker navigation | Mixed | 2/2 initial, 0/2 page-specific, 1/2 navigation medians |
<!-- /goals -->

## What a developer sees

<!-- headline -->
| Measurement | Blood | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Cold dev to checked HTML | 384.17 ms | 286.21 ms | 1427.09 ms |
| Cold dev to a working button | 435.68 ms | 340.24 ms | 1526.69 ms |
| Stateful save to repaint | 60.30 ms | 60.37 ms | 43.17 ms |
| 100 pages, clean build | 1.184 s | 1.184 s | 3.734 s |
| Unchanged rebuild | 0.623 s | 0.623 s | 3.517 s |
| Fresh HTML p95, first byte · 1 client | 0.152 ms | 0.134 ms | 2.091 ms |
| Fresh HTML p95, complete · 1 client | 0.170 ms | 0.150 ms | 2.151 ms |
| Fresh HTML p95, first byte · 32 clients | 2.838 ms | 2.992 ms | 30.017 ms |
| Fresh HTML p95, complete · 32 clients | 2.848 ms | 3.002 ms | 30.053 ms |
| External JS · gzip | 73,567 B | 73,567 B | 140,865 B |
| Page-specific JS · gzip | 175 B | 175 B | 0 B |
| Route index · gzip | 258 B | 258 B | 0 B |
| All captured initial resources · gzip | 75,073 B | 75,073 B | 143,498 B |
| Blue Hour to home, all resources · gzip | 575 B | 575 B | 785 B |
| Home to Blue Hour, all resources · gzip | 595 B | 595 B | 965 B |
| Direct visit to Blue Hour, usable | 68.97 ms | 63.56 ms | 66.79 ms |
| Direct visit to home, usable | 73.01 ms | 64.73 ms | 104.33 ms |
| Blue Hour to home, usable | 34.30 ms | 35.70 ms | 33.70 ms |
| Home to Blue Hour, usable | 29.70 ms | 31.10 ms | 40.40 ms |
<!-- /headline -->

These are medians. Both Bless servers use one production build. Edits pool 25 verified saves per engine. Browser sizes refer to the first direct visit to Blue Hour unless a direction is given. Page-specific means downloaded here and absent on a direct visit to home. Inline scripts are already in the document. Every downloaded resource was counted once in its phase and recompressed separately at gzip level 6. Small files can be sent uncompressed by the actual server. The numbers exclude HTTP headers.

Bless reached a working button in 436 ms through Blood. Next.js took 1,527 ms. Each of the 25 measured Blood edits repainted in under 100 ms, though **Next.js won on the edit loop** by 17.13 ms at the median. On a direct visit to Blue Hour, Next.js reached a working button 2.18 ms sooner. Bless led on a direct home visit and the trip from home to Blue Hour. Next.js led by 0.60 ms on the return trip. The ranges overlap on both direct visits and both navigations. Each direction has only five trials, and the measurements span animation frames.

Bless used 47.8% less external JavaScript initially. The Next control loaded all the JavaScript needed for both tested pages up front. It paid zero extra JS on the second page. Bless paid 172 or 175 more compressed bytes plus data. Bless used fewer total bytes on each measured transition. The smaller script hypothesis holds for the initial page and fails for the page-specific portion.

## Server work

The following table gives p95 first-byte milliseconds. Both deltas compare Blood with **in-process Node**. Negative values favor Blood. The end delta uses the complete body. Lower p95 counts rounds in which Blood’s first byte came sooner than Node's. The last column gives median CPU microseconds per checked request for the complete Blood and Node process trees.

<!-- server -->
| Work · clients | Blood | Node | Next | Δ first | Δ end | Lower p95 | CPU µs B / N |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ssr · 1 | 0.152 | 0.134 | 2.091 | +13.3% | +13.7% | 1/5 | 85.8 / 66.2 |
| ssr · 32 | 2.838 | 2.992 | 30.017 | -5.2% | -5.1% | 3/5 | 61.1 / 52.3 |
| json · 1 | 0.144 | 0.116 | 0.418 | +24.3% | +20.2% | 2/5 | 95.8 / 70.2 |
| json · 32 | 2.429 | 2.266 | 10.449 | +7.2% | +7.5% | 2/5 | 46.1 / 35.5 |
| static · 1 | 0.050 | 0.065 | 0.200 | -23.5% | -22.0% | 5/5 | 8.9 / 25.0 |
| static · 32 | 1.488 | 1.543 | 3.295 | -3.6% | -3.6% | 3/5 | 8.7 / 17.6 |
| wave · 1 | 0.059 | 0.076 | 0.192 | -23.2% | -22.1% | 4/5 | 10.4 / 25.7 |
| wave · 32 | 2.215 | 2.060 | 3.066 | +7.5% | +7.4% | 2/5 | 9.6 / 20.6 |
| hit · 1 | 0.145 | 0.140 | 2.254 | +3.7% | +1.6% | 1/5 | 96.5 / 91.5 |
| hit · 32 | 2.807 | 3.020 | 31.156 | -7.0% | -7.1% | 2/5 | 56.4 / 57.2 |
| miss · 1 | 0.158 | 0.138 | 2.443 | +14.7% | +14.8% | 0/5 | 95.5 / 86.5 |
| miss · 32 | 3.118 | 3.185 | 34.328 | -2.1% | -2.1% | 3/5 | 79.8 / 70.0 |
<!-- /server -->

Fresh SSR requires a new UUID on the same URL, the exact ordered list, a working control and complete HTML. JSON has a separate changing value. Static is a 283-byte poster. Wave is a 10,121-byte graphic. Hit is a warm public loader result rendered into a fresh document. Miss uses a new key on each request. Next can persist cached data to disk and Bless keeps it in the renderer. Cache timings reflect both storage designs. Only the fresh SSR rows test the dynamic rendering hypothesis.

See the [single-client and 32-client tables](evidence/bench/alpha-1-r3-repeat/SUMMARY.md#production-http) for p50, p95, p99, completion, requests per second, errors, CPU, RSS and p95 ranges for every workload. All measured production processes count. Endpoint RSS can double-count shared mappings and miss short peaks. A core fully in use is 100%. Client validation runs outside these process trees and can cap throughput for very small files.

### How sensitive is this result?

All rounds are included. The one-minute load average at the start of the repeat was 7.26. Other project loads were stopped. The host was still busy. In the fifth round, the direct Node fresh HTML block at 32 clients reached 98.4% host activity and 7.227 ms p95. The previous four Node blocks ranged from 2.132 to 3.220 ms. Treat the smaller differences between Bless adapters cautiously. The separate 16-round comparison never crossed 80% busy.

<!-- activity -->
| Collection | Blocks | Min busy | Median | Max busy | Above 80% |
| --- | ---: | ---: | ---: | ---: | ---: |
| First pass | 180 | 28.9% | 48.9% | 98.0% | 2 |
| Repeat | 180 | 30.5% | 47.1% | 98.4% | 4 |
| 16 rounds | 128 | 26.0% | 41.9% | 72.5% | 0 |
<!-- /activity -->

The busy percentage comes from the change in CPU ticks across the host during each block, including warmup, the load generator and every process on the Mac. It cannot attribute a delay to a specific program. The [original candidate](evidence/bench/release/SUMMARY.md) also had a slow fifth round. It predates several compiler and development fixes.

These changes compare Blood with each control. “All five” compares the two median p95s. “Paired” takes the median of the five individual round ratios. “First four” drops the last round for both servers. The right column tries dropping each complete round once and shows the full range of results. The range describes sensitivity to the sample. It provides no confidence level.

<!-- sensitivity -->
| Fresh SSR p95 | Clients | Control | All five | Paired | First four | Drop any one |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| First byte | 1 | Node | +13.3% | +16.4% | +14.8% | -0.3% to +14.8% |
| First byte | 1 | Next | -92.7% | -92.7% | -92.9% | -92.9% to -92.4% |
| First byte | 32 | Node | -5.2% | -5.2% | -5.8% | -5.8% to -3.7% |
| First byte | 32 | Next | -90.5% | -91.6% | -91.4% | -91.4% to -90.0% |
| Complete | 1 | Node | +13.7% | +14.2% | +14.0% | +1.0% to +14.0% |
| Complete | 1 | Next | -92.1% | -92.1% | -92.3% | -92.3% to -91.7% |
| Complete | 32 | Node | -5.1% | -5.1% | -5.7% | -5.7% to -3.7% |
| Complete | 32 | Next | -90.5% | -91.5% | -91.3% | -91.3% to -89.9% |
<!-- /sensitivity -->

### What the native hop costs

Blood accepts TCP, parses the request and selects a route. A supervisor and a warm Node renderer complete its process tree. The Node control accepts and renders in one process using the same modules. Every Bless response is checked for the actual engine. The harness checks the browser-facing listener’s PID and required process roles before timing, then requires their presence at both ends of each timed block.

Blood fresh SSR, in microseconds, shows p50 / p95 for each stage. Values are medians of the per-trial percentiles.

<!-- phases -->
| Clients | Route | Ingress | Setup | Load | Render | Handler |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 / 1 | 11 / 19 | 6 / 13 | 7 / 11 | 10 / 19 | 27 / 48 |
| 32 | 0 / 0 | 840 / 1957 | 4 / 6 | 5 / 7 | 8 / 11 | 19 / 29 |
<!-- /phases -->

Route includes request validation. Ingress includes the private socket, parsing in Node and any wait for the renderer. Setup overlaps module loading with constructing a Web Request. The handler already includes setup, load and render. The figures do not add up to client latency. The stock trace has no separate clock for the reply path. A zero can mean less than a microsecond.

### Two directions of the private socket

A [separate measurement](evidence/bench/hop-r3/run.json) correlated 65,536 timed requests using the same 100-page fixture, a temporary instrumented listener and an instrumented Node worker. The [raw series](evidence/bench/hop-r3/samples.json.gz) also includes the control. Each of eight rounds alternated the stock and instrumented pairs, with 512 warmups and 4,096 timed requests per block. All 131,072 timed HTML responses passed. The table gives medians of block p50 / p95, in microseconds.

<!-- hops -->
| Clients | Route | Into Node | Node to end | Back to Blood | Check reply | Browser socket | Dispatch to first send |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0.67 / 1.42 | 9.02 / 16.90 | 30.94 / 55.19 | 9.44 / 15.48 | 0.67 / 1.04 | 3.00 / 7.33 | 54.25 / 95.06 |
| 32 | 0.58 / 0.90 | 925.50 / 1927.23 | 23.71 / 35.65 | 11.06 / 16.90 | 0.71 / 0.90 | 3.02 / 6.85 | 967.69 / 1975.12 |
<!-- /hops -->

At one client the median trip to the Node request event took 9.02 µs. The return leg took 9.44 µs. At 32 clients it took 925.50 µs to reach Node and 11.06 µs to return. The first interval includes scheduling, queueing, HTTP parsing and socket work. The return interval starts just before `res.end` and ends just after Blood’s first successful read. The browser socket column measures the first send call. The kernel can still buffer data. These intervals overlap with the client’s measurement.

The [probe](native/experiments/hops.mjs) adds clock reads, in-memory recording and three digits to a private header. Client p95 moved from 0.15984 to 0.14481 ms at one client and from 2.21973 to 2.11431 ms at 32. The two single-client medians differ by about 9%. That limits the precision of small differences. Only the uninstrumented benchmarks determine the release comparison.

### Focused native repeat

For a closer look at the under-5% overhead target, a [separate run on the same release](evidence/bench/native-r3/SUMMARY.md) tested just the two listeners for 16 rounds. Each block discarded 1,024 warmups and measured 10,000 requests. All 1,280,000 timed responses passed. Columns report first-byte p95 in ms, the ratio of medians, median paired change, completion p95 change, rounds where Blood had lower first-byte p95 and median process-tree CPU microseconds per request.

<!-- native -->
| Work · clients | Blood | Node | Δ first | Δ paired | Δ end | Lower p95 | CPU µs B / N |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ssr · 1 | 0.164 | 0.130 | +26.4% | +17.7% | +25.1% | 1/16 | 95.2 / 80.0 |
| ssr · 32 | 3.163 | 2.989 | +5.8% | +4.3% | +5.8% | 3/16 | 77.9 / 61.2 |
| static · 1 | 0.051 | 0.064 | -19.4% | -21.1% | -18.5% | 16/16 | 8.7 / 25.3 |
| static · 32 | 1.248 | 1.305 | -4.3% | -3.0% | -4.3% | 10/16 | 8.5 / 22.1 |
<!-- /native -->

**Keep the native path for direct file delivery.** For the 283-byte poster, Blood reduced p95 time to first byte from 0.06373 to 0.05138 ms at one client, a 19.4% reduction. The benefit narrowed to 4.3% at 32 clients. Absolute savings on this small asset are measured in microseconds.

**Blood missed the native SSR target.** Median trial p95 for a single client rose from 0.13012 to 0.16444 ms. The extra 34.32 µs represent 26.4%. At 32 clients the difference was 5.8%. Time to complete HTML also rose, from 0.14136 to 0.17679 ms and from 2.99641 to 3.17129 ms. The trial ranges overlap. The 16-round results argue against expecting the process boundary to make an uncached React render faster.

The [separate seven-round run](evidence/bench/native-cost/SUMMARY.md) on the earlier runtime covered 560,000 timed responses. Native fresh SSR p95 was about 3% above direct Node at one client and 6% above at 32. [Three paired native experiments](native/experiments/README.md) removed the local static response branch and sent the same file through the renderer. For one client, keeping the file in Blood cut p95 by 11–45% across the two files and three runs. Results at 32 clients changed direction. An earlier [first wire proof](evidence/first/README.md) used new connections, tiny samples and a serial listener. It is preserved only as an integration milestone.

### Repeatability across four revisions

The [original starter](evidence/clean/pre-greeting.json) had two greeting strings. The [first Linux rehearsal](evidence/docker/starter-edit-before.json) changed just the tab title. The [next generator](evidence/clean/distribution.json) fixed that but still missed [project-root edits](evidence/review/root-inputs-before.json). The [root watcher revision](evidence/clean/before-interrupt.json) changed three runtime files. The latest revision changed only [the launcher](packages/blessjs/src/serve.mjs) so it could reliably handle a stop during startup. The [release check](bench/score.mjs) verifies the exact file changes, package identities, native bytes and matching fixtures.

Read each cell as Blood / direct Node / Next.js. The last four rows compare the two Bless engines. HTTP figures are median trial p95 first-byte milliseconds at the named concurrency. Earlier samples remain available for the [first comparison](evidence/bench/release-final/SUMMARY.md), [single greeting](evidence/bench/alpha-1/SUMMARY.md) and [root watcher](evidence/bench/alpha-1-r2/SUMMARY.md). Each column also has an independent [native repeat](evidence/README.md) and a two-way socket measurement.

<!-- replication -->
| Measurement | First collection | Before root edits | Root watcher | Startup fix |
| --- | ---: | ---: | ---: | ---: |
| Dev interactive · ms | 488.04 / 320.81 / 1427.23 | 474.75 / 320.47 / 1383.38 | 467.28 / 297.83 / 1312.53 | 435.68 / 340.24 / 1526.69 |
| Edit · ms | 60.06 / 60.05 / 43.79 | 58.76 / 59.56 / 43.74 | 72.88 / 60.57 / 43.29 | 60.30 / 60.37 / 43.17 |
| Clean · s | 1.123 / 1.123 / 3.567 | 1.112 / 1.112 / 3.610 | 1.075 / 1.075 / 3.283 | 1.184 / 1.184 / 3.734 |
| SSR · 1 | 0.208 / 0.128 / 2.737 | 0.145 / 0.096 / 1.609 | 0.093 / 0.073 / 1.107 | 0.152 / 0.134 / 2.091 |
| SSR · 32 | 3.103 / 2.891 / 29.418 | 2.571 / 2.735 / 24.425 | 2.357 / 2.449 / 21.838 | 2.838 / 2.992 / 30.017 |
| 16 rounds · ssr · 1 | 0.136 / 0.109 | 0.119 / 0.115 | 0.100 / 0.093 | 0.164 / 0.130 |
| 16 rounds · ssr · 32 | 2.957 / 2.825 | 2.957 / 2.894 | 2.531 / 2.373 | 3.163 / 2.989 |
| 16 rounds · static · 1 | 0.042 / 0.056 | 0.041 / 0.053 | 0.033 / 0.045 | 0.051 / 0.064 |
| 16 rounds · static · 32 | 1.189 / 1.247 | 1.366 / 1.427 | 1.144 / 1.171 | 1.248 / 1.305 |
<!-- /replication -->

### Power conditions

The [first comparison after the fix](evidence/bench/alpha-1-r3/SUMMARY.md) recorded battery power at launch. A separate sandbox reported AC while the Mac was discharging. A check from the benchmark’s own environment still reported battery. This discrepancy prompted a second comparison with repeated observations in the benchmark environment. The two runs used identical package archives, workload schedules and page sources. Both are included here.

<!-- power -->
| Measurement | First pass | Repeat with power samples |
| --- | ---: | ---: |
| Dev interactive · ms | 507.95 / 340.17 / 1442.40 | 435.68 / 340.24 / 1526.69 |
| Edit · ms | 59.72 / 60.92 / 43.60 | 60.30 / 60.37 / 43.17 |
| Clean · s | 0.648 / 0.648 / 3.616 | 1.184 / 1.184 / 3.734 |
| SSR · 1 | 0.145 / 0.153 / 2.034 | 0.152 / 0.134 / 2.091 |
| SSR · 32 | 2.611 / 3.027 / 29.941 | 2.838 / 2.992 / 30.017 |
<!-- /power -->

All 15 [power samples](evidence/bench/alpha-1-r3-repeat/power.json) reported battery power. The [sampler](bench/power.mjs) reads at each end and every 30 seconds. A brief change between samples could escape detection. The two clean Bless medians differed by more than half a second. Load, temperature and OS cache state can vary. This comparison measures repeatability and cannot isolate the effect of battery power.

### Did watching root files slow down saves?

The Blood median rose from 58.76 to 72.88 ms when the root watcher was introduced. To test whether that was the cost of the fix, we installed both generators separately and [alternated them](bench/edit-pairs.mjs) for 16 rounds per engine on identical 100-page fixtures. Each side ran five saves in a fresh tab per round. Chrome checked the heading, search text, filtered result count and button state after two animation frames. All [320 saves](evidence/bench/edit-pairs/run.json) passed.

Repaint and CLI rebuild show the before and after medians for 80 saves per version, in milliseconds. For the paired change, subtract the earlier version’s five-save median from the later version’s in each round, then take the median and range of those 16 differences. A negative difference favors the later version. The CLI clock covers just the rebuild.

<!-- edits -->
| Engine | Repaint | Paired change | Paired range | Faster pairs | CLI updates | ms per update |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Blood | 74.29 → 74.62 | +0.88 | -15.97 to +16.01 | 6/16 | 80 → 80 | 30.00 → 31.50 |
| Direct Node | 74.59 → 75.08 | +0.64 | -16.64 to +30.01 | 4/16 | 80 → 80 | 30.00 → 32.00 |
<!-- /edits -->

Both rebuild medians rose slightly. The paired browser medians moved by less than a millisecond, with individual rounds varying by a frame or more in either direction. The 14 ms change between collections did not repeat at that scale. A small additional cost is plausible.

### Does the startup fix affect a running editor?

A [separate set of 320 saves](evidence/bench/startup-edits/run.json) alternated the root watcher package and the current one with the same schedule. The only runtime file change was in the launcher. All 320 browser measurements passed. Two five-save sessions on the earlier package logged six compiler updates each, one on each engine. A check that assumed one message per save rejected the original compiler comparison. The [repeat](evidence/bench/startup-edits-repeat/run.json) kept the same schedule and versions.

The browser measurement ends after the expected heading, state and list have survived two animation frames. CLI timings measure compilation events and cannot identify which event corresponds to a particular save. The last two columns count and time every update printed by each process. The main five-round comparison also saw an extra compiler message on one Node development session. No CLI timing is used in the browser columns.

<!-- startupEdits -->
| Engine | Repaint | Paired change | Paired range | Faster pairs | CLI updates | ms per update |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Blood · first | 60.23 → 60.76 | +0.16 | -1.83 to +10.90 | 7/16 | 81 → 80 | 22.00 → 24.00 |
| Direct Node · first | 60.07 → 60.35 | +0.36 | -1.18 to +5.20 | 6/16 | 81 → 80 | 23.00 → 22.50 |
| Blood · repeat | 60.35 → 60.60 | -0.47 | -14.57 to +5.39 | 10/16 | 80 → 81 | 24.00 → 25.00 |
| Direct Node · repeat | 60.90 → 60.62 | +0.71 | -12.90 to +15.04 | 6/16 | 80 → 80 | 26.00 → 26.00 |
<!-- /startupEdits -->

The two series verified 640 browser repaints. Blood’s median paired change went from +0.16 ms to −0.47 ms. Direct Node’s went from +0.36 ms to +0.71 ms. On the repeat, the current Blood package printed one extra update. Neither revision consistently produced the extra messages. The paired changes were small relative to the spread across rounds. The measurements support keeping the shutdown fix, though they cannot establish equal performance.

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

In [ten minutes of mixed shop traffic per engine](evidence/soak/README.md#mixed-traffic), eight clients read HTML, navigation JSON, a record sleeve, a missing item and saved picks with rotating cookies. All 47,984 Blood responses and 47,880 Node responses passed. Whole-run p95 for the complete body was 8.96 ms and 9.52 ms respectively. These paced requests include SQLite reads and client scheduling. Use the alternating matched trials above for engine comparisons.

Both engines had [one unusually slow batch](evidence/soak/README.md#inside-the-slowest-batches-on-the-local-release). Seven dynamic requests waited 169–170 ms on the way from Blood into Node. The static sleeve arrived in 0.39 ms. On direct Node all eight responses took 1.68 seconds. These were separate runs. The same pattern on the native path also appeared before the launcher change. See the [renderer timing investigation](evidence/soak/README.md#did-the-renderer-pause).

## Reproduce

Use [the setup instructions](START-HERE.md) to install both locks once. Close competing builds and load generators. The default `npm run bench` uses five rounds with 1,000 measured requests per block. Use this command for the larger sample count in the release tables. Pick a fresh label each time.

```sh
npm run bench -- --samples=5000 --warmup=512 --label=my-release
node bench/audit.mjs evidence/bench/my-release
node bench/compare.mjs evidence/bench/my-release
npm run bench -- --only=http --engines=blood,node --workloads=ssr,static --trials=16 --samples=10000 --warmup=1024 --label=my-native
node bench/audit.mjs evidence/bench/my-native
```

To log power on macOS during another full three-way comparison, use `node bench/power.mjs my-power collect`, then `node bench/power.mjs my-power audit`. The sampler runs the same 5,000-request command in a child process.

The [method](bench/README.md) covers how visits, edits, fresh values and matching styles are validated. Both apps use React and React DOM 19.3.1 and TypeScript 6.0.3. The pinned stable Next.js 16.5.3 App Router also uses its bundled React 19.3.0-canary-89d7b2b4-20261123. Its server-component wire format and generated type checks are part of the control. Bless uses ordinary SSR plus hydration. Link data prefetch is disabled in the comparison. Node 22.18.0, npm 10.9.3, Chrome 159.0.8154.113 and the Blood 0.0.19 listener were used here. One fixture on loopback cannot predict performance on another application or network.

Development starts time process launch through the same first browser response and a successful interaction. Framework caches are cleared, OS caches can stay warm. Browser repaint uses a mutation observer and two animation frames. Production uses HTTP/1.1 keep-alive with identity encoding, closed-loop clients, a 10 s deadline and fresh servers for each engine in each round. The first socket data event marks first byte. The HTTP end event marks completion. Percentiles use nearest rank within a trial. The report gives medians of trial percentiles. Trial ranges are descriptive. Tiny time differences and five trials provide little evidence of a ranking. The harness marks under-sampled tails and retains failures in the denominator.

**One-time costs.** The [clean rebuild of the current packages](evidence/clean/startup-archive.json) started with empty npm caches. Installing the workspace lock took 1.930 s and the separate Next.js lock took 3.237 s, including downloads on this connection. Restoring the prebuilt listeners took 0.226 s. Repacking the exact local archives took 0.712 s. Creating a starter offline using the newly populated cache took 0.765 s. An [earlier export](evidence/clean/source-archive.json) with populated offline caches took 0.839 s and 2.935 s for the two installs. Each setup time is a single observation.

The [compiler check](evidence/first/native/build-release-darwin-arm64.json) verified and unpacked the cached Blood distribution in 1.657 s, compiled a cold native release in 5.896 s and repeated in 0.384 s. The upstream compiler download was not timed. These costs are excluded from app builds. A generated app needs no Blood installation.

For independent checks of saved tables, samples and the exact historical pair, use the commands below in the Git checkout. The last command generates fresh evidence from two historical local archives. Never run a second load test alongside it.

```sh
node bench/audit.mjs evidence/bench/alpha-1-r3
node bench/audit.mjs evidence/bench/alpha-1-r3-repeat
node bench/power.mjs alpha-1-r3-repeat audit
node bench/audit.mjs evidence/bench/native-r3
node native/experiments/hops.mjs hop-r3 audit
node bench/score.mjs
node bench/edit-pairs.mjs edit-pairs audit
node bench/edit-pairs.mjs startup-edits audit
node bench/edit-pairs.mjs startup-edits-repeat audit
node bench/response-pairs.mjs response-alternating audit
node tools/audit-soak.mjs
node native/experiments/audit.mjs
node bench/response-pairs.mjs my-pair 1681b7f 557dfa9
```

To collect new socket timings on macOS arm64, install the [pinned compiler](native/README.md) with `native/setup.sh`. Run `node native/experiments/hops.mjs my-hops collect` and `node native/experiments/hops.mjs my-hops audit`. The compiler is only needed to build the disposable probe.

For a fresh edit comparison run `node bench/edit-pairs.mjs my-edits collect` and `node bench/edit-pairs.mjs my-edits audit`. The collector reads the earlier generator at `8a0fb90` from local Git history and the current one from `artifacts/`. Both installs use the project’s offline npm cache. The audit works from tracked files alone.
