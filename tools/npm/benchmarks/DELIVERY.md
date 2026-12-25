# What does a server form cost?

This study compares the private `0.2.0-alpha.7` preview with [Vessel main at 973f5a2](https://github.com/handotdev/bless.js/commit/973f5a20a51cf4205a3ee9386eb9390758cca1e9) and the earlier private `0.2.0-alpha.6` SDK. All use the same native Blood and V8 host from `0.2.0-alpha.2`. The local build of main has the same `0.2.0-alpha.7` version stamp as the preview. The archive and executable hashes identify which code ran.

A personalized record page that reads and saves records can open with **zero browser JavaScript**. Adding an independent counter brings React back and uses **70,447 bytes** of external scripts. In the unchanged 100-page app, the median paired clean build was **5.3% shorter than main**. The separate [Next.js comparison](RECORD.md) measures the same record page in the App Router.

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
| Clean build (ms) | 839.26 | 800.59 | -5.3% | 9/12 |
| Unchanged build (ms) | 746.61 | 662.71 | -10.7% | 11/12 |
| Edit to two frames (ms) | 26.11 | 24.30 | -9.6% | 10/12 |
| First interaction, edit study (ms) | 269.25 | 278.93 | +3.0% | 4/12 |
| Dev server ready, repeat (ms) | 187.79 | 188.38 | -0.2% | 13/24 |
| First response verified, repeat (ms) | 222.92 | 220.11 | -0.4% | 13/24 |
| First interaction, repeat (ms) | 276.82 | 276.72 | -0.9% | 14/24 |
<!-- /timing -->

Clean builds finished sooner in 9 of 12 pairs and unchanged builds in 11. After an edit, the new heading reached the two-frame check in 24.30 ms versus 26.11 ms on main. That check finished sooner in 10 of 12 pairs. The first working click took 3.0% longer in the edit study and 0.9% less time in the separate 24-pair startup study. The first-click timings show no consistent advantage.

The [study](delivery-study.mjs) alternates which SDK runs first. Each column shows the median for that SDK. The change is the median of paired ratios, minus one, so it can differ from dividing the two columns. The last column counts pairs in which the new value is lower. Lower is better for durations and higher is better for throughput. Even samples use the midpoint of the two central values.

The 12 initial pairs use 100 generated pages and an API. Clean builds remove the compiler output, executable and TypeScript build info. Warm builds immediately repeat the unchanged command. Both include CLI startup and the standalone packaging step with a prepared runtime. Dev edits replace a heading ten times per visit at varying intervals. The observer waits for the update and two animation frames, then checks the search, button state and document identity. Each visit contributes one median. This measures a browser update, without timing light reaching a physical display.

The 24 additional pairs measure time from starting the dev process to its ready signal, a verified first response and the first completed browser interaction separately. Startup has its own process and a fresh browser context per observation. The repeat checks the same executable hashes for the HTTP work. Both repeat studies used private APFS clones of the verified host for each SDK. The setup checks the SHA-256 of the installed binary and its clone before measurement.

### Standalone HTTP responses

<!-- http -->
| Measure | Main | Preview | Paired change | Lower in preview |
| --- | --- | --- | --- | --- |
| Initial, 1 client (requests/s) | 9,971 | 9,780 | -1.4% | 6/12 |
| Initial, 1 client p50 (ms) | 0.082 | 0.086 | +0.7% | 5/12 |
| Initial, 1 client p95 (ms) | 0.140 | 0.144 | -2.8% | 7/12 |
| Initial, 1 client p99 (ms) | 0.202 | 0.231 | -0.5% | 6/12 |
| Initial, 32 clients (requests/s) | 37,242 | 36,873 | +1.7% | 4/12 |
| Initial, 32 clients p50 (ms) | 0.731 | 0.729 | -1.3% | 7/12 |
| Initial, 32 clients p95 (ms) | 1.457 | 1.476 | -1.8% | 8/12 |
| Initial, 32 clients p99 (ms) | 1.896 | 1.846 | -3.6% | 7/12 |
| Repeat, 1 client (requests/s) | 11,253 | 11,142 | -0.6% | 15/24 |
| Repeat, 1 client p50 (ms) | 0.070 | 0.070 | -0.6% | 13/24 |
| Repeat, 1 client p95 (ms) | 0.124 | 0.125 | +3.5% | 9/24 |
| Repeat, 1 client p99 (ms) | 0.214 | 0.258 | +7.1% | 11/24 |
| Repeat, 32 clients (requests/s) | 37,567 | 37,511 | -0.6% | 13/24 |
| Repeat, 32 clients p50 (ms) | 0.728 | 0.734 | +0.6% | 11/24 |
| Repeat, 32 clients p95 (ms) | 1.466 | 1.467 | +0.9% | 11/24 |
| Repeat, 32 clients p99 (ms) | 1.924 | 1.901 | +0.2% | 12/24 |
<!-- /http -->

Together the two runs put the paired throughput change at -0.6% with one client and +0.4% with 32 clients. The one-client p99 took 4.9% longer. The middle half of its paired changes ranged from -10.3% to +42.6%. At 32 clients, p99 took 0.4% less time. In this case the separate throughput medians favor main (37,467 vs 37,360 pages/s), while direct comparisons favor the preview in 19 of 36 pairs. Both differences are small relative to the variation between runs.

Four workers served changing SSR responses on loopback. Each initial block warms up with 800 requests then checks 5,000 per client count. The repeat uses 1,500 then 10,000. The order of client counts also alternates between groups of two pairs. The tables report the median of the block measurements, including the median of each block's percentile. The initial run and repeat recorded 1,200,000 successful measured responses across the two builds. These are local observations on one machine, with no production network or hosted load balancer.

### Check against the earlier lightweight preview

The second comparison uses the previous lightweight SDK, which already omitted scripts for some literal pages. That makes it easier to see how much of the build-time difference comes from earlier work. The same compiled preview executable and browser assets ran in both comparisons. Each comparison gets its own control, build order, timings and Chrome sessions.

Against alpha 6, the median paired clean build took 2.8% longer. Unchanged builds and edits were within 1%. The new dev server was ready sooner in all 24 startup pairs. It reached the first interaction sooner in 23, with a median paired reduction of 9.2%. The one-client p99 rose 5.2% and the 32-client p99 fell 4.3%. These results also include upstream changes to startup, routing and error reporting.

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
| Clean build (ms) | 750.82 | 798.29 | +2.8% | 5/12 |
| Unchanged build (ms) | 662.88 | 673.03 | +0.4% | 5/12 |
| Edit to two frames (ms) | 22.99 | 23.37 | +0.6% | 5/12 |
| First interaction, edit study (ms) | 320.90 | 371.49 | -0.5% | 6/12 |
| Dev server ready, repeat (ms) | 212.51 | 183.56 | -13.6% | 24/24 |
| First response verified, repeat (ms) | 242.29 | 214.55 | -11.6% | 24/24 |
| First interaction, repeat (ms) | 301.30 | 270.45 | -9.2% | 23/24 |
<!-- /priorTiming -->

<!-- priorHttp -->
| Measure | Alpha 6 | Preview | Paired change | Lower in preview |
| --- | --- | --- | --- | --- |
| Initial, 1 client (requests/s) | 12,028 | 11,290 | -4.1% | 9/12 |
| Initial, 1 client p50 (ms) | 0.071 | 0.075 | +3.5% | 4/12 |
| Initial, 1 client p95 (ms) | 0.105 | 0.116 | +9.6% | 3/12 |
| Initial, 1 client p99 (ms) | 0.134 | 0.147 | +7.2% | 2/12 |
| Initial, 32 clients (requests/s) | 38,725 | 38,745 | +0.3% | 4/12 |
| Initial, 32 clients p50 (ms) | 0.714 | 0.716 | +0.3% | 5/12 |
| Initial, 32 clients p95 (ms) | 1.422 | 1.414 | -0.2% | 8/12 |
| Initial, 32 clients p99 (ms) | 1.703 | 1.655 | -4.0% | 9/12 |
| Repeat, 1 client (requests/s) | 11,774 | 11,509 | -0.9% | 14/24 |
| Repeat, 1 client p50 (ms) | 0.073 | 0.077 | +0.8% | 11/24 |
| Repeat, 1 client p95 (ms) | 0.100 | 0.103 | +0.5% | 11/24 |
| Repeat, 1 client p99 (ms) | 0.127 | 0.130 | +1.8% | 10/24 |
| Repeat, 32 clients (requests/s) | 37,909 | 38,201 | +0.7% | 9/24 |
| Repeat, 32 clients p50 (ms) | 0.740 | 0.733 | +0.1% | 10/24 |
| Repeat, 32 clients p95 (ms) | 1.460 | 1.447 | -0.2% | 13/24 |
| Repeat, 32 clients p99 (ms) | 1.738 | 1.713 | -4.3% | 16/24 |
<!-- /priorHttp -->

</details>

### Both HTTP studies together

<!-- pooled -->
| Reference | Clients | Measure | Before | Preview | Paired change | Preview faster | Middle half of changes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Main | 1 | requests/s | 10,718 | 10,868 | -0.6% | 15/36 | -5.9% to +5.4% |
| Main | 1 | p95 | 0.127 | 0.130 | +3.0% | 16/36 | -10.1% to +15.8% |
| Main | 1 | p99 | 0.213 | 0.254 | +4.9% | 17/36 | -10.3% to +42.6% |
| Main | 32 | requests/s | 37,467 | 37,360 | +0.4% | 19/36 | -2.5% to +4.3% |
| Main | 32 | p95 | 1.462 | 1.467 | -0.2% | 19/36 | -4.2% to +3.2% |
| Main | 32 | p99 | 1.921 | 1.888 | -0.4% | 19/36 | -12.4% to +7.9% |
| Alpha 6 | 1 | requests/s | 11,989 | 11,435 | -1.2% | 13/36 | -5.0% to +2.7% |
| Alpha 6 | 1 | p95 | 0.103 | 0.107 | +4.3% | 14/36 | -8.2% to +10.0% |
| Alpha 6 | 1 | p99 | 0.133 | 0.132 | +5.2% | 12/36 | -6.5% to +8.8% |
| Alpha 6 | 32 | requests/s | 38,112 | 38,487 | +0.7% | 23/36 | -1.2% to +2.3% |
| Alpha 6 | 32 | p95 | 1.448 | 1.426 | -0.2% | 21/36 | -1.6% to +1.0% |
| Alpha 6 | 32 | p99 | 1.735 | 1.679 | -4.3% | 25/36 | -11.5% to +1.8% |
<!-- /pooled -->

Each reference has 36 pairs per client count. In total, the four studies measured 2,400,000 responses. Every pair has one vote, including the shorter initial blocks. The combined duration columns are in milliseconds. The changes and counts use the original observations before rounding. The last column shows the 25th and 75th percentiles of the paired changes by nearest rank. A range spanning zero includes both slower and faster pairs. Variation on a shared development Mac makes small differences hard to interpret.

## Writes in the record shop

[Three builds](actions.mjs) of the same [shop](../../../examples/shop-actions/) use the new SDK. One uses the existing JSON API, one uses `action` with its default behavior and one explicitly redirects after every write. All six orderings ran with separate databases and four workers. The API build sent 75,831 bytes of initial JavaScript. Both action builds sent 76,036 bytes, an increase of 205 bytes.

<!-- clicks -->
| Save flow | Added RTT (ms) | First median (ms) | Repeat median (ms) | Repeat p95 (ms) |
| --- | --- | --- | --- | --- |
| JSON API | 0 | 31.6 | 32.5 | 34.2 |
| JSON API | 80 | 96.8 | 115.8 | 117.5 |
| Page action | 0 | 36.5 | 32.5 | 34.3 |
| Page action | 80 | 200.7 | 115.7 | 116.9 |
| Explicit redirect | 0 | 36.8 | 32.7 | 34.1 |
| Explicit redirect | 80 | 200.7 | 199.1 | 200.1 |
<!-- /clicks -->

A [loopback relay](action-traffic.mjs) adds half the stated round trip on each leg, including redirects. Timings start at a programmatic browser click on a focused button. They end when the button and the persistent layout count agree and focus remains on the button after two frames. Each cell has six first visits or 60 repeat clicks. The repeat p95 uses nearest rank. One transition after the first save is excluded as warmup. Frame timing makes fractional differences poor evidence for a winner.

With 80 ms of added round-trip time, repeat saves took about 116 ms with the default page action and the handwritten API. An explicit redirect took about 199 ms. In a new session the first save took 201 ms with the action and 97 ms with the API.

The first action establishes a session cookie with a real POST, 303 and GET. Once that cookie is present, a same-page enhanced write can send the fresh loader data in a single POST response. An explicit redirect or a successful write that sets response headers still uses the redirect path. Native forms continue to use ordinary HTTP redirects for successful writes.

### Concurrent saves

<!-- traffic -->
| Save flow | Clients | Confirmed/s | p50 (ms) | p95 (ms) | p99 (ms) | Body bytes/write |
| --- | --- | --- | --- | --- | --- | --- |
| JSON API | 1 | 3,749 | 0.235 | 0.400 | 0.742 | 17.5 |
| JSON API | 8 | 8,739 | 0.532 | 2.583 | 3.190 | 36.6 |
| JSON API | 32 | 8,850 | 1.766 | 11.064 | 16.840 | 50.0 |
| Page action | 1 | 3,454 | 0.252 | 0.440 | 0.846 | 838.5 |
| Page action | 8 | 8,854 | 0.521 | 2.497 | 3.782 | 857.6 |
| Page action | 32 | 9,191 | 1.706 | 11.564 | 13.253 | 871.0 |
| Explicit redirect | 1 | 2,558 | 0.347 | 0.577 | 1.281 | 838.5 |
| Explicit redirect | 8 | 7,342 | 0.829 | 2.619 | 3.228 | 857.6 |
| Explicit redirect | 32 | 7,406 | 3.476 | 7.504 | 10.388 | 871.0 |
<!-- /traffic -->

Each driver has a separate session and a distinct starting set of records. It alternates between saving and removing a record, checks every response against that shopper's expected list, and verifies the private cache policy. One and eight clients each produce 256 measured writes per block. At 32 clients the count is 1,024. The three flows together account for 27,648 measured writes. These runs use local HTTP without added latency. The last column counts decoded response body bytes per confirmed write, excluding headers and any redirect response.

In the short blocks the API led at one writer. Page actions had a higher median at 8 and 32. At 32 writers, the action returned 871 decoded bytes per write for the refreshed page and layout data. The JSON endpoint returned 50 bytes for the saved list. A small API can be a better fit for frequent writes on a page with large loader results.

### Longer runs with independent reads

The short blocks took only a fraction of a second. The [extended test](results/action-extended.json) used the same three executables with larger samples to see which differences persisted. Each round ran the three implementations in one of the six possible orders. It also rotated the order of writer counts. All three implementations used the same order of writer counts within a round.

<!-- extended -->
| Save flow | Clients | Confirmed/s | p50 (ms) | p95 (ms) | p99 (ms) | Body bytes/write |
| --- | --- | --- | --- | --- | --- | --- |
| JSON API | 1 | 3,214 | 0.171 | 0.315 | 3.087 | 17.5 |
| JSON API | 8 | 9,835 | 0.448 | 2.673 | 4.297 | 36.6 |
| JSON API | 32 | 5,164 | 1.635 | 17.668 | 56.457 | 50.0 |
| Page action | 1 | 3,586 | 0.184 | 0.349 | 3.210 | 838.5 |
| Page action | 8 | 3,982 | 0.491 | 7.081 | 21.897 | 857.6 |
| Page action | 32 | 4,880 | 1.712 | 19.088 | 72.396 | 871.0 |
| Explicit redirect | 1 | 2,526 | 0.258 | 0.434 | 3.709 | 838.5 |
| Explicit redirect | 8 | 8,550 | 0.710 | 2.231 | 2.881 | 857.6 |
| Explicit redirect | 32 | 5,222 | 3.033 | 23.405 | 71.706 | 871.0 |
<!-- /extended -->

Each block warmed up with one eighth of its measured count, then used new sessions for 4,096, 8,192 or 16,384 measured writes at 1, 8 or 32 writers respectively. The driver checked every response and then fetched each shopper's saved page outside the timer. It verified 516,096 writes and 738 final lists. The table gives medians across six blocks per cell. The [interactive report](README.md#explore-an-offline-copy) shows the range as well.

The ordering changed in the longer test. At 32 writers the JSON API confirmed 5,164 writes per second and page actions confirmed 4,880. The largest gap appeared at 8 writers. The six page action blocks ranged from 2,397 to 10,280 writes per second. The six API blocks ranged from 4,023 to 11,650. The same binaries produced both tables, and neither table alone predicts a sustained rate for a different app or host.

### A closer look at eight writers

The [repeat](results/action-eight.json) ran the same page action and API executables at eight writers. It alternated the order for 12 adjacent pairs with fresh databases. Each block warmed up with 1,024 writes before measuring 8,192. The total was 196,608 confirmed writes and 192 independent reads of the final lists.

<!-- eight -->
| 8 writers | JSON API | Page action | Paired change | Action faster | Middle half of changes |
| --- | --- | --- | --- | --- | --- |
| Confirmed/s | 9,000 | 8,317 | -2.3% | 5/12 | -66.6% to +126.5% |
| p50 (ms) | 0.449 | 0.478 | +6.7% | 1/12 | +1.9% to +10.8% |
| p95 (ms) | 2.726 | 2.832 | +2.7% | 5/12 | -69.3% to +243.3% |
| p99 (ms) | 4.573 | 4.612 | +0.5% | 6/12 | -84.7% to +523.0% |
<!-- /eight -->

The large eight-writer gap did not repeat consistently. The median paired throughput change was -2.3%, and actions handled more writes in 5 of the 12 pairs. The middle half of the changes ranged from -66.6% to +126.5%. Median latency gave a more consistent signal. The API had a lower p50 in 11 pairs. This test cannot assign the variation to the framework, SQLite, storage or the shared host.

For a form that needs fresh page data after saving, the built-in action keeps validation and the page together. For a high-frequency control that only needs a small acknowledgment, a dedicated API can send fewer bytes and save a round trip when it sets the first cookie. Measure both with the real database and network.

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
node tools/npm/benchmarks/actions.mjs --extended > .work/action-extended.json
node tools/npm/benchmarks/actions.mjs --repeat-eight > .work/action-eight.json
```

The saved [main comparison](results/delivery-main.json), [main repeat](results/delivery-main-repeat.json), [first study](results/delivery-100.json), [repeat](results/delivery-repeat.json), [writes](results/action-traffic.json), [extended writes](results/action-extended.json) and [demo checks](results/delivery-platforms.json) are sufficient to regenerate all tables without a browser, SDK tarballs or a network connection.

```sh
node tools/npm/benchmarks/delivery-summary.mjs
node --test tests/delivery-evidence.test.mjs
```
