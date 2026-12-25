# What does a server form cost?

This study compares the private `0.2.0-alpha.7` preview with [Vessel main at 973f5a2](https://github.com/handotdev/bless.js/commit/973f5a20a51cf4205a3ee9386eb9390758cca1e9) and the earlier private `0.2.0-alpha.6` SDK. All use the same native Blood and V8 host from `0.2.0-alpha.2`. The local build of main has the same `0.2.0-alpha.7` version stamp as the preview. The archive and executable hashes identify which code ran.

A personalized record page that reads and saves records can open with **zero browser JavaScript**. Adding an independent counter brings React back and uses **70,447 bytes** of external scripts. In the unchanged 100-page app, the median paired clean build was **8.6% shorter than main**. The separate [Next.js comparison](RECORD.md) measures the same record page in the App Router.

Use [the feature guide](../../../docs/delivery.md) to choose a page structure or run [Side A](../../../examples/delivery/) locally. The [offline report](README.md#explore-an-offline-copy) uses Vessel itself to turn these measurements into a single script-free page with interactive charts.

## Bytes on a direct visit

<!-- wire -->
| Page | Mode before | Mode after | Script bytes before | Script bytes after | HTML bytes before | HTML bytes after |
| --- | --- | --- | --- | --- | --- | --- |
| Native form | full | html | 73,131 | 0 | 902 | 398 |
| Form with counter | full | islands | 73,010 | 70,447 | 949 | 795 |
| Interactive record | full | full | 74,611 | 74,608 | n/a | n/a |
<!-- /wire -->

The [record page](dynamic/page.tsx) loads a record and the visitor's saved picks from SQLite. Both builds receive identical sources, including the existing `/pick` form endpoint. For the second pair, both get the same React counter. The study compares the rendered DOM inside the root, ignoring only the framework's island markers, then clicks the counter when present and submits the form. The third row uses an unchanged interactive record inside a 100-page app.

For the first two rows, Chrome's Resource Timing data matched each entry in the production manifest. Script bytes count compressed response bodies where gzip was served. The last row uses manifest sizes. HTML bytes are the decoded document size. Headers, CSS, images, a later navigation index and interaction downloads are outside the script count. The script-free document has no script, inline hydration data or module preload. A full React client navigating here via a link can keep its existing tree. Direct visits and soft navigation have different costs.

The isolated counter still downloads React and React DOM. Its page shell stays out of the initial JavaScript and its hydration data holds only control props. The framework keeps full hydration when it cannot prove that omitting it is safe.

## An unchanged interactive app

<!-- timing -->
| Measure | Main | Preview | Paired change | Lower in preview |
| --- | --- | --- | --- | --- |
| Clean build (ms) | 799.54 | 728.55 | -8.6% | 11/12 |
| Unchanged build (ms) | 720.62 | 634.50 | -12.6% | 12/12 |
| Edit to two frames (ms) | 26.07 | 24.91 | -5.7% | 7/12 |
| First interaction, edit study (ms) | 356.31 | 344.91 | -3.2% | 7/12 |
| Dev server ready, repeat (ms) | 207.43 | 206.54 | -0.9% | 13/24 |
| First response verified, repeat (ms) | 242.78 | 242.66 | +0.4% | 11/24 |
| First interaction, repeat (ms) | 299.24 | 303.80 | +2.7% | 10/24 |
<!-- /timing -->

Clean builds finished sooner in 11 of 12 pairs. Unchanged builds finished sooner in all 12. In the edit study, 7 of 12 pairs reached a working button sooner. The 24-pair startup repeat moved in the other direction, taking 2.7% longer to reach that interaction. The strongest evidence for an improvement here is in build time.

The [study](delivery-study.mjs) alternates which SDK runs first. Each column shows the median for that SDK. The change is the median of paired ratios, minus one, so it can differ from dividing the two columns. The last column counts pairs in which the new value is lower. Lower is better for durations and higher is better for throughput. Even samples use the midpoint of the two central values.

The 12 initial pairs use 100 generated pages and an API. Clean builds remove the compiler output, executable and TypeScript build info. Warm builds immediately repeat the unchanged command. Both include CLI startup and the standalone packaging step with a prepared runtime. Dev edits replace a heading ten times per visit at varying intervals. The observer waits for the update and two animation frames, then checks the search, button state and document identity. Each visit contributes one median. This measures a browser update, without timing light reaching a physical display.

The 24 additional pairs measure time from starting the dev process to its ready signal, a verified first response and the first completed browser interaction separately. Startup has its own process and a fresh browser context per observation. The repeat checks the same executable hashes for the HTTP work. Both repeat studies used private APFS clones of the verified host for each SDK. The setup checks the SHA-256 of the installed binary and its clone before measurement.

### Standalone HTTP responses

<!-- http -->
| Measure | Main | Preview | Paired change | Lower in preview |
| --- | --- | --- | --- | --- |
| Initial, 1 client (requests/s) | 11,925 | 12,163 | +1.3% | 3/12 |
| Initial, 1 client p50 (ms) | 0.071 | 0.070 | -1.8% | 9/12 |
| Initial, 1 client p95 (ms) | 0.102 | 0.098 | -2.6% | 8/12 |
| Initial, 1 client p99 (ms) | 0.138 | 0.139 | +4.4% | 4/12 |
| Initial, 32 clients (requests/s) | 38,025 | 38,516 | +1.3% | 3/12 |
| Initial, 32 clients p50 (ms) | 0.723 | 0.720 | -0.4% | 7/12 |
| Initial, 32 clients p95 (ms) | 1.431 | 1.415 | -0.6% | 6/12 |
| Initial, 32 clients p99 (ms) | 1.785 | 1.744 | -3.1% | 8/12 |
| Repeat, 1 client (requests/s) | 12,387 | 12,450 | +3.4% | 9/24 |
| Repeat, 1 client p50 (ms) | 0.069 | 0.069 | -1.3% | 14/24 |
| Repeat, 1 client p95 (ms) | 0.105 | 0.098 | -8.2% | 16/24 |
| Repeat, 1 client p99 (ms) | 0.147 | 0.132 | -4.2% | 15/24 |
| Repeat, 32 clients (requests/s) | 38,159 | 38,329 | +2.1% | 10/24 |
| Repeat, 32 clients p50 (ms) | 0.725 | 0.722 | -0.2% | 12/24 |
| Repeat, 32 clients p95 (ms) | 1.434 | 1.432 | -1.7% | 13/24 |
| Repeat, 32 clients p99 (ms) | 1.846 | 1.778 | -5.5% | 14/24 |
<!-- /http -->

Across the two runs, the preview served more requests in 24 of 36 pairs with one client and 23 of 36 pairs with 32 clients. The median paired change was about +1.5% at each load. The combined p99 improved at both loads, though at one client the initial run saw a 4.4% increase. The differences are small on a shared machine.

Four workers served changing SSR responses on loopback. Each initial block warms up with 800 requests then checks 5,000 per client count. The repeat uses 1,500 then 10,000. The order of client counts also alternates between groups of two pairs. The tables report the median of the block measurements, including the median of each block's percentile. The initial run and repeat recorded 1,200,000 successful measured responses across the two builds. These are local observations on one machine, with no production network or hosted load balancer.

### Check against the earlier lightweight preview

The second comparison uses the previous lightweight SDK, which already omitted scripts for some literal pages. That makes it easier to see how much of the build-time difference comes from earlier work. The same compiled preview executable and browser assets ran in both comparisons. Each comparison gets its own control, build order, timings and Chrome sessions.

Against alpha 6, the median paired clean build took 1.1% longer and the unchanged build took 2.4% less time. The new dev server was ready sooner in all 24 startup pairs and reached the first interaction sooner in 23. At one client, the paired p99 increased by 7.6%. At 32 clients it fell by 3.4%. These observations include the upstream changes to dev startup, routing and error reporting. The one-client p99 was especially variable. The middle half of its paired changes stretched from -26.8% to +35.3%, so a repeatable slowdown remains uncertain.

<details>
<summary>All alpha 6 measurements</summary>

<!-- priorWire -->
| Page | Mode before | Mode after | Script bytes before | Script bytes after | HTML bytes before | HTML bytes after |
| --- | --- | --- | --- | --- | --- | --- |
| Native form | full | html | 73,169 | 0 | 902 | 398 |
| Form with counter | full | islands | 73,080 | 70,447 | 949 | 795 |
| Interactive record | full | full | 74,666 | 74,608 | n/a | n/a |
<!-- /priorWire -->

<!-- priorTiming -->
| Measure | Alpha 6 | Preview | Paired change | Lower in preview |
| --- | --- | --- | --- | --- |
| Clean build (ms) | 774.79 | 787.14 | +1.1% | 4/12 |
| Unchanged build (ms) | 691.16 | 675.43 | -2.4% | 8/12 |
| Edit to two frames (ms) | 24.18 | 23.41 | +1.3% | 6/12 |
| First interaction, edit study (ms) | 552.59 | 444.06 | -10.9% | 9/12 |
| Dev server ready, repeat (ms) | 232.58 | 205.54 | -12.1% | 24/24 |
| First response verified, repeat (ms) | 266.21 | 238.07 | -10.6% | 23/24 |
| First interaction, repeat (ms) | 323.57 | 296.29 | -9.9% | 23/24 |
<!-- /priorTiming -->

<!-- priorHttp -->
| Measure | Alpha 6 | Preview | Paired change | Lower in preview |
| --- | --- | --- | --- | --- |
| Initial, 1 client (requests/s) | 7,346 | 7,775 | +0.6% | 6/12 |
| Initial, 1 client p50 (ms) | 0.115 | 0.112 | -0.6% | 6/12 |
| Initial, 1 client p95 (ms) | 0.199 | 0.183 | -3.1% | 7/12 |
| Initial, 1 client p99 (ms) | 0.309 | 0.268 | -2.9% | 7/12 |
| Initial, 32 clients (requests/s) | 34,810 | 35,016 | +2.5% | 4/12 |
| Initial, 32 clients p50 (ms) | 0.778 | 0.763 | -1.9% | 8/12 |
| Initial, 32 clients p95 (ms) | 1.541 | 1.554 | 0.0% | 6/12 |
| Initial, 32 clients p99 (ms) | 2.100 | 1.908 | -6.3% | 8/12 |
| Repeat, 1 client (requests/s) | 9,243 | 8,620 | -3.5% | 14/24 |
| Repeat, 1 client p50 (ms) | 0.088 | 0.092 | +2.3% | 11/24 |
| Repeat, 1 client p95 (ms) | 0.153 | 0.170 | +5.7% | 10/24 |
| Repeat, 1 client p99 (ms) | 0.271 | 0.294 | +12.4% | 10/24 |
| Repeat, 32 clients (requests/s) | 35,494 | 35,085 | +0.4% | 10/24 |
| Repeat, 32 clients p50 (ms) | 0.759 | 0.757 | +2.0% | 8/24 |
| Repeat, 32 clients p95 (ms) | 1.547 | 1.560 | -0.4% | 13/24 |
| Repeat, 32 clients p99 (ms) | 2.041 | 1.986 | -2.4% | 14/24 |
<!-- /priorHttp -->

</details>

### Both HTTP studies together

<!-- pooled -->
| Reference | Clients | Measure | Before | Preview | Paired change | Preview faster | Middle half of changes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Main | 1 | requests/s | 12,353 | 12,373 | +1.6% | 24/36 | -3.1% to +10.5% |
| Main | 1 | p95 | 0.104 | 0.098 | -4.4% | 24/36 | -15.0% to +7.9% |
| Main | 1 | p99 | 0.140 | 0.135 | -2.0% | 19/36 | -25.2% to +8.1% |
| Main | 32 | requests/s | 38,103 | 38,329 | +1.5% | 23/36 | -4.8% to +5.0% |
| Main | 32 | p95 | 1.433 | 1.427 | -1.3% | 19/36 | -4.5% to +4.0% |
| Main | 32 | p99 | 1.805 | 1.756 | -4.1% | 22/36 | -15.3% to +10.2% |
| Alpha 6 | 1 | requests/s | 8,738 | 8,256 | -0.9% | 16/36 | -14.5% to +10.0% |
| Alpha 6 | 1 | p95 | 0.167 | 0.170 | +1.1% | 17/36 | -14.0% to +20.3% |
| Alpha 6 | 1 | p99 | 0.282 | 0.286 | +7.6% | 17/36 | -26.8% to +35.3% |
| Alpha 6 | 32 | requests/s | 35,128 | 35,085 | +0.6% | 22/36 | -2.7% to +4.6% |
| Alpha 6 | 32 | p95 | 1.544 | 1.554 | -0.4% | 19/36 | -7.4% to +4.7% |
| Alpha 6 | 32 | p99 | 2.062 | 1.969 | -3.4% | 22/36 | -19.0% to +2.5% |
<!-- /pooled -->

Each reference has 36 pairs per client count. In total, the four studies measured 2,400,000 responses. Every pair has one vote, including the shorter initial blocks. The combined duration columns are in milliseconds. The changes and counts use the original observations before rounding. The last column shows the 25th and 75th percentiles of the paired changes by nearest rank. A range spanning zero includes both slower and faster pairs. Variation on a shared development Mac makes small differences hard to interpret.

## Writes in the record shop

[Three builds](actions.mjs) of the same [shop](../../../examples/shop-actions/) use the new SDK. One uses the existing JSON API, one uses `action` with its default behavior and one explicitly redirects after every write. All six orderings ran with separate databases and four workers. The API build sent 75,831 bytes of initial JavaScript. Both action builds sent 76,036 bytes, an increase of 205 bytes.

<!-- clicks -->
| Save flow | Added RTT (ms) | First median (ms) | Repeat median (ms) | Repeat p95 (ms) |
| --- | --- | --- | --- | --- |
| JSON API | 0 | 31.7 | 32.4 | 34.1 |
| JSON API | 80 | 98.2 | 115.5 | 117.1 |
| Page action | 0 | 33.6 | 32.5 | 34.2 |
| Page action | 80 | 197.8 | 115.7 | 117.2 |
| Explicit redirect | 0 | 34.1 | 32.5 | 33.8 |
| Explicit redirect | 80 | 197.3 | 199.0 | 200.5 |
<!-- /clicks -->

A [loopback relay](action-traffic.mjs) adds half the stated round trip on each leg, including redirects. Timings start at a programmatic browser click on a focused button. They end when the button and the persistent layout count agree and focus remains on the button after two frames. Each cell has six first visits or 60 repeat clicks. The repeat p95 uses nearest rank. One transition after the first save is excluded as warmup. Frame timing makes fractional differences poor evidence for a winner.

With 80 ms of added round-trip time, repeat saves took about 116 ms with the default page action and the handwritten API. The explicit redirect took about 199 ms. On a new session the API finished the first save about 100 ms sooner than the page action.

The first action establishes a session cookie with a real POST, 303 and GET. Once that cookie is present, a same-page enhanced write can send the fresh loader data in a single POST response. An explicit redirect or a successful write that sets response headers still uses the redirect path. Native forms continue to use ordinary HTTP redirects for successful writes.

### Concurrent saves

<!-- traffic -->
| Save flow | Clients | Confirmed/s | p50 (ms) | p95 (ms) | p99 (ms) | Body bytes/write |
| --- | --- | --- | --- | --- | --- | --- |
| JSON API | 1 | 3,643 | 0.244 | 0.440 | 0.633 | 17.5 |
| JSON API | 8 | 9,339 | 0.496 | 2.427 | 3.492 | 36.6 |
| JSON API | 32 | 9,385 | 1.647 | 11.334 | 15.253 | 50.0 |
| Page action | 1 | 3,155 | 0.280 | 0.507 | 0.743 | 838.5 |
| Page action | 8 | 8,085 | 0.549 | 2.498 | 3.137 | 857.6 |
| Page action | 32 | 8,380 | 1.761 | 14.141 | 18.777 | 871.0 |
| Explicit redirect | 1 | 2,265 | 0.402 | 0.631 | 1.365 | 838.5 |
| Explicit redirect | 8 | 6,546 | 0.932 | 2.548 | 3.088 | 857.6 |
| Explicit redirect | 32 | 7,022 | 3.793 | 8.534 | 13.237 | 871.0 |
<!-- /traffic -->

Each driver has a separate session and a distinct starting set of records. It alternates between saving and removing a record, checks every response against that shopper's expected list, and verifies the private cache policy. One and eight clients each produce 256 measured writes per block. At 32 clients the count is 1,024. The three flows together account for 27,648 measured writes. These runs use local HTTP without added latency. The last column counts decoded response body bytes per confirmed write, excluding headers and any redirect response.

The API handled more writes at every concurrency level in this run. At 32 clients the page action confirmed 8,380 writes per second versus 9,385 for the API. The action returns the fresh page and layout data, sending 871 decoded body bytes per write versus 50 for the API. A small API can still be a better fit for frequent writes on a page with large loader results.

## Cross-platform demo

<!-- platforms -->
| Platform | Execution | Checks (requests) | Shelf JS | Tempo JS | Search JS |
| --- | --- | --- | --- | --- | --- |
| darwin-arm64 | native | 132 | 0 | 71,071 | 76,021 |
| linux-arm64 | local Docker ARM64 | 132 | 0 | 71,071 | 76,021 |
| linux-x64 | local Docker translated x64 | 132 | 0 | 71,071 | 76,021 |
<!-- /platforms -->

The [portable check](../../../examples/delivery/README.md#check-the-packed-standalone-executable) uses four workers and 16 distinct sessions, checks actual responses, verifies rejected writes and restarts the executable with the same database. On the Mac, Chrome also ran the shelf, tap meter and live search at 390 and 1344 pixels with scripting enabled and disabled. The shelf requested zero scripts in every case. Chrome can fetch module preloads for interactive routes with scripting disabled. Linux x64 ran through translation on the ARM Mac. The kit is ready for a separate native x64 check. No native x64 timing or compatibility claim follows from the translated run.

The [App Router comparison](RECORD.md) uses the same form and counter with a separate test of personalized SQLite reads.

## Reproduce or audit

Apple M4 Pro, Darwin 25.6.0 ARM64, Node.js 22.18.0, Chrome 159.0.8154.113, React and React DOM 19.3.1, TypeScript 6.0.3 and esbuild 0.28.2.

The [main](results/delivery-reference.json), [previous](results/matched-packages.json) and [candidate](results/delivery-packages.json) manifests identify the exact tarballs. The drivers check SHA-512 before extracting them. Install the workspace dependencies and prepare the verified release inputs as described in [the npm guide](../README.md). The packed study uses the workspace dependency versions so both arms see the same compiler and React. The clean npm installation checks run separately.

With [the previous SDK](results/matched-packages.json) already at `.work/npm-release/vessel-react-0.2.0-alpha.6.tgz`, run from the repository root on a Mac with Chrome. Packing uses a local runtime archive. The optional `VESSEL_BENCH_HOSTS` variable for the repeat points at a directory containing verified `<target>/vessel` binaries.

```sh
VESSEL_NPM_VERSION=0.2.0-alpha.7 npm run pack:npm -- --preview
node tools/npm/benchmarks/main.mjs --delivery
node tools/npm/benchmarks/delivery-study.mjs --main > .work/delivery-main.json
node tools/npm/benchmarks/delivery-study.mjs --main --repeat > .work/delivery-main-repeat.json
node tools/npm/benchmarks/delivery-study.mjs > .work/delivery-100.json
node tools/npm/benchmarks/delivery-study.mjs --repeat > .work/delivery-repeat.json
node tools/npm/benchmarks/actions.mjs > .work/action-traffic.json
```

The saved [main comparison](results/delivery-main.json), [main repeat](results/delivery-main-repeat.json), [first study](results/delivery-100.json), [repeat](results/delivery-repeat.json), [writes](results/action-traffic.json) and [demo checks](results/delivery-platforms.json) are sufficient to regenerate all tables without a browser, SDK tarballs or a network connection.

```sh
node tools/npm/benchmarks/delivery-summary.mjs
node --test tests/delivery-evidence.test.mjs
```
