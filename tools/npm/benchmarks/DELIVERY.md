# What does a server form cost?

This study compares the private `0.2.0-alpha.7` preview with [Vessel main at b10ad16](https://github.com/handotdev/vessel.js/commit/b10ad164363f3345f4a3717aab525adf0b8a514d) and the earlier private `0.2.0-alpha.6` SDK. All use the same native Blood and V8 host from `0.2.0-alpha.2`. The local build of main has the same `0.2.0-alpha.7` version stamp as the preview. The archive and executable hashes identify which code ran.

A form that reads and updates a personal record collection can open with **zero JavaScript**. Adding an interactive counter brings React back and uses **70,447 bytes** of external scripts. In the 100-page app, the median paired clean build was **16.6% shorter than main**. Across 36 paired runs, throughput was nearly unchanged. The separate [Next.js comparison](RECORD.md) measures the same record page in the App Router.

Use [the feature guide](../../../docs/delivery.md) to choose a page structure or run [Side A](../../../examples/delivery/) locally.

## Bytes on a direct visit

<!-- wire -->
| Page | Mode before | Mode after | Script bytes before | Script bytes after | HTML bytes before | HTML bytes after |
| --- | --- | --- | --- | --- | --- | --- |
| Native form | full | html | 73,155 | 0 | 902 | 398 |
| Form with counter | full | islands | 73,062 | 70,447 | 949 | 795 |
| Interactive record | full | full | 74,656 | 74,640 | n/a | n/a |
<!-- /wire -->

The [record page](dynamic/page.tsx) loads a record and the visitor's saved picks from SQLite. Both builds receive identical sources, including the existing `/pick` form endpoint. For the second pair, both get the same React counter. The study compares the rendered DOM inside the root, ignoring only the framework's island markers, then clicks the counter when present and submits the form. The third row uses an unchanged interactive record inside a 100-page app.

For the first two rows, Chrome's Resource Timing data matched each entry in the production manifest. Script bytes count compressed response bodies where gzip was served. The last row uses manifest sizes. HTML bytes are the decoded document size. Headers, CSS, images, a later navigation index and interaction downloads are outside the script count. The script-free document has no script, inline hydration data or module preload. A full React client navigating here via a link can keep its existing tree. Direct visits and soft navigation have different costs.

The isolated counter still downloads React and React DOM. Its page shell stays out of the initial JavaScript and its hydration data holds only control props. The framework keeps full hydration when it cannot prove that omitting it is safe.

## An unchanged interactive app

<!-- timing -->
| Measure | Main | Preview | Paired change | Lower in preview |
| --- | --- | --- | --- | --- |
| Clean build (ms) | 1,016.14 | 796.53 | -16.6% | 12/12 |
| Unchanged build (ms) | 787.68 | 718.23 | -9.2% | 11/12 |
| Edit to two frames (ms) | 25.87 | 24.41 | -4.6% | 7/12 |
| First interaction, edit study (ms) | 271.27 | 295.63 | +3.6% | 4/12 |
| Dev server ready, repeat (ms) | 234.56 | 233.80 | -0.4% | 16/24 |
| First response verified, repeat (ms) | 284.58 | 281.55 | +0.3% | 12/24 |
| First interaction, repeat (ms) | 342.42 | 330.66 | -0.3% | 12/24 |
<!-- /timing -->

Clean builds finished sooner in all 12 pairs and unchanged builds in 11. The edit and startup results are less clear. The first interaction took 3.6% longer in the initial run. A separate 24-pair repeat split evenly, with a paired change of -0.3%. There is no consistent interaction speedup against main.

The [study](delivery-study.mjs) alternates which SDK runs first. Each column shows the median for that SDK. The change is the median of paired ratios, minus one, so it can differ from dividing the two columns. The last column counts pairs in which the new value is lower. Lower is better for durations and higher is better for throughput. Even samples use the midpoint of the two central values.

The 12 initial pairs use 100 generated pages and an API. Clean builds remove the compiler output, executable and TypeScript build info. Warm builds immediately repeat the unchanged command. Both include CLI startup and the standalone packaging step with a prepared runtime. Dev edits replace a heading ten times per visit at varying intervals. The observer waits for the update and two animation frames, then checks the search, button state and document identity. Each visit contributes one median. This measures a browser update, without timing light reaching a physical display.

The 24 additional pairs measure time from starting the dev process to its ready signal, a verified first response and the first completed browser interaction separately. Startup has its own process and a fresh browser context per observation. The repeat checks the same executable hashes for the HTTP work. Both repeat studies used private APFS clones of the verified host for each SDK. The setup checks the SHA-256 of the installed binary and its clone before measurement.

### Standalone HTTP responses

<!-- http -->
| Measure | Main | Preview | Paired change | Lower in preview |
| --- | --- | --- | --- | --- |
| Initial, 1 client (requests/s) | 10,921 | 11,108 | +1.5% | 5/12 |
| Initial, 1 client p50 (ms) | 0.076 | 0.075 | -0.3% | 6/12 |
| Initial, 1 client p95 (ms) | 0.124 | 0.120 | -3.0% | 7/12 |
| Initial, 1 client p99 (ms) | 0.174 | 0.170 | -5.3% | 8/12 |
| Initial, 32 clients (requests/s) | 37,273 | 37,623 | +0.2% | 3/12 |
| Initial, 32 clients p50 (ms) | 0.737 | 0.730 | -1.5% | 8/12 |
| Initial, 32 clients p95 (ms) | 1.452 | 1.430 | -1.2% | 10/12 |
| Initial, 32 clients p99 (ms) | 1.822 | 1.782 | -2.6% | 7/12 |
| Repeat, 1 client (requests/s) | 10,698 | 10,461 | -1.8% | 13/24 |
| Repeat, 1 client p50 (ms) | 0.075 | 0.077 | +1.7% | 9/24 |
| Repeat, 1 client p95 (ms) | 0.128 | 0.136 | +2.0% | 12/24 |
| Repeat, 1 client p99 (ms) | 0.181 | 0.187 | +2.5% | 10/24 |
| Repeat, 32 clients (requests/s) | 36,065 | 34,905 | -1.7% | 15/24 |
| Repeat, 32 clients p50 (ms) | 0.750 | 0.759 | +1.9% | 9/24 |
| Repeat, 32 clients p95 (ms) | 1.511 | 1.590 | +2.0% | 9/24 |
| Repeat, 32 clients p99 (ms) | 1.976 | 2.086 | +9.2% | 11/24 |
<!-- /http -->

The repeat showed a 9.2% increase in p99 latency at 32 clients. The initial run had a 2.6% decrease. Across all 36 pairs, the paired change was +1.3% and each build won 18 times. The same split occurred for throughput at both client counts. This leaves tail latency worth tracking on dedicated hardware.

Four workers served changing SSR responses on loopback. Each initial block warms up with 800 requests then checks 5,000 per client count. The repeat uses 1,500 then 10,000. The order of client counts also alternates between groups of two pairs. The tables report the median of the block measurements, including the median of each block's percentile. The initial run and repeat recorded 1,200,000 successful measured responses across the two builds. These are local observations on one machine, with no production network or hosted load balancer.

### Check against the earlier lightweight preview

The second comparison uses the previous lightweight SDK, which already omitted scripts for some literal pages. That makes it easier to see how much of the build-time difference comes from earlier work. The same compiled preview executable and browser assets ran in both comparisons. Each comparison gets its own control, build order, timings and Chrome sessions.

Compared with alpha 6, clean builds improved by only 1.4% across pairs. Startup was the clearer difference. The dev server was ready earlier in all 24 pairs and reached the first interaction earlier in 23. This comparison includes upstream changes to the dev server.

<details>
<summary>All alpha 6 measurements</summary>

<!-- priorWire -->
| Page | Mode before | Mode after | Script bytes before | Script bytes after | HTML bytes before | HTML bytes after |
| --- | --- | --- | --- | --- | --- | --- |
| Native form | full | html | 73,169 | 0 | 902 | 398 |
| Form with counter | full | islands | 73,080 | 70,447 | 949 | 795 |
| Interactive record | full | full | 74,666 | 74,640 | n/a | n/a |
<!-- /priorWire -->

<!-- priorTiming -->
| Measure | Alpha 6 | Preview | Paired change | Lower in preview |
| --- | --- | --- | --- | --- |
| Clean build (ms) | 923.59 | 862.88 | -1.4% | 7/12 |
| Unchanged build (ms) | 736.81 | 717.38 | -0.9% | 6/12 |
| Edit to two frames (ms) | 28.12 | 27.03 | -0.6% | 7/12 |
| First interaction, edit study (ms) | 426.82 | 380.70 | -2.1% | 6/12 |
| Dev server ready, repeat (ms) | 236.17 | 208.70 | -10.9% | 24/24 |
| First response verified, repeat (ms) | 279.69 | 250.94 | -9.7% | 24/24 |
| First interaction, repeat (ms) | 332.75 | 305.69 | -8.3% | 23/24 |
<!-- /priorTiming -->

<!-- priorHttp -->
| Measure | Alpha 6 | Preview | Paired change | Lower in preview |
| --- | --- | --- | --- | --- |
| Initial, 1 client (requests/s) | 10,093 | 10,378 | -0.7% | 7/12 |
| Initial, 1 client p50 (ms) | 0.081 | 0.081 | +0.4% | 5/12 |
| Initial, 1 client p95 (ms) | 0.146 | 0.134 | +1.0% | 6/12 |
| Initial, 1 client p99 (ms) | 0.193 | 0.175 | +4.7% | 5/12 |
| Initial, 32 clients (requests/s) | 35,499 | 34,810 | -2.4% | 10/12 |
| Initial, 32 clients p50 (ms) | 0.754 | 0.758 | +1.1% | 2/12 |
| Initial, 32 clients p95 (ms) | 1.536 | 1.570 | +1.8% | 5/12 |
| Initial, 32 clients p99 (ms) | 2.059 | 2.069 | +0.6% | 6/12 |
| Repeat, 1 client (requests/s) | 9,536 | 9,628 | +1.0% | 10/24 |
| Repeat, 1 client p50 (ms) | 0.083 | 0.081 | -0.3% | 12/24 |
| Repeat, 1 client p95 (ms) | 0.160 | 0.163 | -1.6% | 13/24 |
| Repeat, 1 client p99 (ms) | 0.287 | 0.240 | -5.9% | 13/24 |
| Repeat, 32 clients (requests/s) | 33,757 | 34,282 | +2.7% | 9/24 |
| Repeat, 32 clients p50 (ms) | 0.791 | 0.769 | -1.7% | 14/24 |
| Repeat, 32 clients p95 (ms) | 1.639 | 1.616 | -3.1% | 16/24 |
| Repeat, 32 clients p99 (ms) | 2.075 | 2.100 | -4.9% | 15/24 |
<!-- /priorHttp -->

</details>

### Both HTTP studies together

<!-- pooled -->
| Reference | Clients | Measure | Before | Preview | Paired change | Preview faster |
| --- | --- | --- | --- | --- | --- | --- |
| Main | 1 | requests/s | 10,828 | 10,710 | -0.08% | 18/36 |
| Main | 1 | p95 | 0.124 | 0.129 | -1.5% | 19/36 |
| Main | 1 | p99 | 0.178 | 0.180 | -0.05% | 18/36 |
| Main | 32 | requests/s | 36,421 | 36,286 | -0.04% | 18/36 |
| Main | 32 | p95 | 1.486 | 1.498 | -0.3% | 19/36 |
| Main | 32 | p99 | 1.957 | 1.928 | +1.3% | 18/36 |
| Alpha 6 | 1 | requests/s | 9,634 | 9,892 | +0.9% | 19/36 |
| Alpha 6 | 1 | p95 | 0.156 | 0.150 | -0.7% | 19/36 |
| Alpha 6 | 1 | p99 | 0.220 | 0.218 | -0.5% | 18/36 |
| Alpha 6 | 32 | requests/s | 34,680 | 34,603 | -0.3% | 17/36 |
| Alpha 6 | 32 | p95 | 1.577 | 1.607 | -0.5% | 21/36 |
| Alpha 6 | 32 | p99 | 2.070 | 2.090 | -3.0% | 21/36 |
<!-- /pooled -->

Every pair has one vote, including the shorter initial blocks. The combined duration columns are in milliseconds. The changes and counts use the original observations before rounding. Variation on a shared development Mac makes small differences hard to interpret.

## Writes in the record shop

[Three builds](actions.mjs) of the same [shop](../../../examples/shop-actions/) use the new SDK. One uses the existing JSON API, one uses `action` with its default behavior and one explicitly redirects after every write. All six orderings ran with separate databases and four workers. The API build sent 75,863 bytes of initial JavaScript. The action builds sent 76,060 bytes each, an increase of 197 bytes.

<!-- clicks -->
| Save flow | Added RTT (ms) | First median (ms) | Repeat median (ms) | Repeat p95 (ms) |
| --- | --- | --- | --- | --- |
| JSON API | 0 | 30.4 | 32.2 | 33.4 |
| JSON API | 80 | 100.3 | 115.4 | 116.5 |
| Page action | 0 | 39.3 | 32.3 | 33.1 |
| Page action | 80 | 198.6 | 115.7 | 116.4 |
| Explicit redirect | 0 | 38.2 | 32.4 | 33.1 |
| Explicit redirect | 80 | 199.9 | 198.9 | 199.5 |
<!-- /clicks -->

A [loopback relay](action-traffic.mjs) adds half the stated round trip on each leg, including redirects. Timings start at a programmatic browser click on a focused button. They end when the button and the persistent layout count agree and focus remains on the button after two frames. Each cell has six first visits or 60 repeat clicks. The repeat p95 uses nearest rank. One transition after the first save is excluded as warmup. Frame timing makes fractional differences poor evidence for a winner.

With 80 ms of added round-trip time, repeated saves took 115.7 ms with a page action and 115.4 ms with the handwritten API. An explicit redirect took 198.9 ms. On a new session, the API finished the first save about 98 ms sooner than the page action.

The first action establishes a session cookie with a real POST, 303 and GET. Once that cookie is present, a same-page enhanced write can send the fresh loader data in a single POST response. An explicit redirect or a successful write that sets response headers still uses the redirect path. Native forms continue to use ordinary HTTP redirects for successful writes.

### Concurrent saves

<!-- traffic -->
| Save flow | Clients | Confirmed/s | p50 (ms) | p95 (ms) | p99 (ms) | Body bytes/write |
| --- | --- | --- | --- | --- | --- | --- |
| JSON API | 1 | 2,689 | 0.324 | 0.688 | 1.220 | 17.5 |
| JSON API | 8 | 8,578 | 0.539 | 2.570 | 4.327 | 36.6 |
| JSON API | 32 | 7,935 | 2.280 | 13.166 | 19.385 | 50.0 |
| Page action | 1 | 2,533 | 0.343 | 0.676 | 1.134 | 838.5 |
| Page action | 8 | 8,272 | 0.542 | 2.929 | 4.123 | 857.6 |
| Page action | 32 | 8,489 | 2.267 | 11.523 | 16.045 | 871.0 |
| Explicit redirect | 1 | 1,851 | 0.457 | 1.037 | 1.576 | 838.5 |
| Explicit redirect | 8 | 5,935 | 0.914 | 3.099 | 4.901 | 857.6 |
| Explicit redirect | 32 | 5,798 | 5.207 | 9.830 | 12.155 | 871.0 |
<!-- /traffic -->

Each driver has a separate session and a distinct starting set of records. It alternates between saving and removing a record, checks every response against that shopper's expected list, and verifies the private cache policy. One and eight clients each produce 256 measured writes per block. At 32 clients the count is 1,024. The three flows together account for 27,648 measured writes. These runs use local HTTP without added latency. The last column counts decoded response body bytes per confirmed write, excluding headers and any redirect response.

The API handled more writes at one and eight clients. At 32 clients the page action handled more writes, at a cost of 871 decoded body bytes per write versus 50 for the API. The page action returns fresh page and layout data. A small API can still be a better fit for frequent writes on a page with large loader results.

## Cross-platform demo

<!-- platforms -->
| Platform | Execution | Checks (requests) | Shelf JS | Tempo JS | Search JS |
| --- | --- | --- | --- | --- | --- |
| darwin-arm64 | native | 132 | 0 | 71,071 | 75,988 |
| linux-arm64 | local Docker ARM64 | 132 | 0 | 71,071 | 75,988 |
| linux-x64 | local Docker translated x64 | 132 | 0 | 71,071 | 75,988 |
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
