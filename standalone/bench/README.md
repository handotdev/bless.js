# Matched production measurements

The driver reuses the project’s [fixture](../../bench/fixture.mjs), [HTTP validation](../../bench/http.mjs), [browser assertions](../../bench/browser.mjs) and [process meter](../../bench/system.mjs). Each run creates private app roots under `.work/`. Both checked-out benchmark apps, their caches and earlier evidence stay intact. Results go under `standalone/evidence/bench/<label>/`. A repeated label fails before running a build. Raw per-request files in each `samples/` directory stay in the local handoff and are ignored by Git. Preserve those directories along with the executables and the summaries to replay a trial.

## Reading the local report

The [interactive comparison](results.html) works offline. Choose a trial first, then a workload and a client count. The filled bars show medians. A line spans the fastest and slowest rounds. Each table can scroll sideways on a narrow display. Use these views to answer different questions.

| View | What it isolates |
| --- | --- |
| [Requests](results.html#http) | HTTP throughput and tail latency, time to first byte, CPU per request and resident memory. The real SQLite shop is its own comparison. [Per-action latency](SHOP.md) separates saving a pick, reading a list, loading a cover and navigating. |
| [Startup](results.html#cold) | Listening, verified HTML, a working button and the later navigation. |
| [Builds](results.html#build) and [Refresh](results.html#dev) | A change to a production file and a change observed in a running browser have different start and end events. |
| [JS engines](results.html#engine) | The same server bundle, route and inputs with QuickJS-NG and both V8 configurations. Select the 50th, 95th or 99th percentile. |
| [File size](results.html#size) | Choose one of seven apps and three targets. The chart separates the reusable host, public bytes, server script, route data, notices, compression and other bytes. |
| [Endurance](results.html#soak) | Resident memory and descriptors over 30½ minutes for four separate processes. |

The chart embeds all its measurements and typefaces. Its evidence links expect the supplied directory layout. The [complete tables](RESULTS.md) also work without a browser.

## Run

Use the checkout with its locked dependencies, the production Blood listener, a standalone host for this OS and CPU, and Chrome available locally. The meter uses clang on macOS and procfs on Linux. Install the separately pinned dependencies in `bench/next/` before including Next. When selected, its dependency directory is copied into the scratch project before timing so Turbopack stays within its configured project root.

```sh
node standalone/bench/run.mjs --help
node standalone/bench/run.mjs --quick --label=first-check
node standalone/bench/audit.mjs standalone/evidence/bench/first-check
```

The quick run uses five pages, one round and 64 warm-up plus 64 measured requests per HTTP block. It tests the harness. Use an idle machine, one driver at a time and representative sample sizes for performance claims. The default run covers all three Vessel arms, 100 pages plus the API, five interleaved rounds, 192 discarded requests and 10,000 measured responses per engine, workload, concurrency and round. The default combined run can take several minutes. Run distinct experiments under different labels.

```sh
node standalone/bench/run.mjs --label=primary
node standalone/bench/run.mjs --engines=node,blood,standalone,next --label=next-control
node standalone/bench/run.mjs --only=http --workloads=ssr,delay --probes --label=paired
node standalone/bench/run.mjs --only=build --pages=1000 --rounds=3 --label=scale
```

`--only=check` verifies routes without Chrome. `--only=http` still runs a browser preflight for every engine. `--only=build` performs clean, repeat and changed builds without starting services. `--only=browser` checks both direct-entry URLs from cold server processes in every round. Use `--rounds=10` or more for small differences. Keep optional extensions and trimmed runs separate from the main comparison.

## What the driver checks

- The three Vessel arms start from identical generated sources. Release runs extract the SHA-256-checked framework tarball into a private `node_modules` tree. The fixture shares the locked dependency versions from the workspace. Direct Node and Blood with Node share an ordinary Vessel build. The standalone arm builds the same app with `--standalone`. Both Vessel builds must emit identical browser trees. Next uses the original matched App Router implementation. The report records package versions, Next’s bundled React version when detectable, host details and source hashes.
- Each clean build starts without its app output and incremental TypeScript cache. A repeat uses those outputs. The edit clock starts just before writing a changed heading. The harness verifies the changed bytes and checksum of the standalone executable. A separate restore build prepares canonical content before serving. A build-only run leaves the edited program last if `--keep` is set. The file-size summary always refers to canonical input.
- The build measurements exclude dependency installation, compiler or host compilation and fixture staging. Gzip level 6 is measured for the whole standalone executable. Its build report separates the host, route table, server JS, browser and public assets, compressed asset copies and notices. Ordinary app build trees omit runtime dependencies and cannot be compared directly to that complete file.
- The standalone file is copied to a separate empty service directory and started with an empty `PATH`. The process meter verifies one PID throughout each measured HTTP block. Full deployment isolation is a separate runtime test. The legacy Blood arm includes its Node supervisor, native listener and Node renderer. Its numeric port is allocated before timing so the existing listener verifier can match process arguments. Other engines select port zero.
- Before HTTP timing, every page must return the correct record ordering, UUID, controls and SSR document. Repeated fresh reads, JSON, two static assets and a cache miss, hit and second miss are checked independently. The browser preflight compares visible content, layout and CSS between engines. It filters tracks, clicks through client navigation, verifies a second interactive control and checks for hydration problems and unexpected requests.
- Every cold browser measurement starts with a prepared blank tab and a new server. The timer begins immediately before process spawn. Ready time uses the server’s listening announcement. The first request fetches the app itself. Verified HTML and a working button refer to that same response, including agreement on the server UUID. Navigation starts at the link click and ends after a state update on the destination. These times exclude launching Chrome and creating the blank context.
- HTTP uses loopback, identity encoding and a closed pool of keep-alive clients. The harness performs warm-up and response validation on every block. Fresh SSR, JSON, small SVG, larger SVG, cached data and forced misses run separately. It rotates engines, concurrency and workloads by round. Timing samples cover first socket data, parsed headers and body completion. Throughput counts successful responses over the entire block including client validation. Timeouts and disconnects remain failures.
- RSS sums resident bytes of the production process tree and can count shared pages more than once. Reported steady RSS is the larger of the snapshots before and after each measured block. CPU includes every measured production process, divided by attempted request count. Startup and idle observations come from separate process starts for HTTP. Host busy percentage includes warm-up. This is a same-machine comparison and client load can influence results.

## Paired probes

Adding `delay` generates a separate dynamic page with the same `readRecord` and view as the original record detail. It first awaits a timer, 10 ms by default. Set `--delay-ms` to change it. A delayed response must still pass full fresh SSR checks. This longer experiment can take substantial time at one client.

`--probes` adds three Vessel-only paths returning the same 15 HTML bytes. `pair-file` serves a public file, `pair-api` returns the constant body from JavaScript, and `pair-react` calls React DOM’s `renderToString` to produce it. Comparing file and API delivery gives an indication of dispatch overhead. Comparing the two APIs helps estimate the incremental React cost on a minimal tree. The shared Node renderer allows a separate look at direct Node versus the legacy Blood front end. Headers, routing, process topology and JS engines also affect these results. No difference between full frameworks isolates a single cause.

## Inspect or reproduce

`run.json` holds configuration, commands, source and executable identities, environment details, checked browser outcomes and block summaries. `samples/*.json.gz` stores raw rows with the column names in each block. `summary.json` contains medians and ranges across rounds. `SUMMARY.md` is generated from these data. The audit verifies sample checksums and ordering, successful response timings, freshness, error counts, CPU and RSS, engine roles, browser equivalence and recomputed tables. A failed warm-up, invalid state, partial launch or sample error leaves evidence and exits nonzero. Warm-up samples are discarded after validation.

The paired ratios compare engines within the same round. The numerator appears first. All measured failures remain visible and a round with errors is excluded from paired ratios. A p99 from fewer than 1,000 requests has fewer than ten observations in its upper tail. Preserve the original evidence when investigating outliers or changing the fixture. Use `--keep` to inspect the scratch apps, otherwise the driver removes only the directories it created.

The local Mintlify Index `context` lookup failed to resolve. Fallback checks used the pinned Node type declarations, Next server source, Playwright declarations and the existing project benchmark implementation.

## Recompute this release

Start in the repository root with the supplied archives, executables, host templates and evidence. The full replay decompresses millions of timings and uses a fresh Node process for each large trial. It makes no HTTP requests.

```sh
node standalone/bench/score.mjs --check
node standalone/tools/sensitivity.mjs --check
node standalone/lab/apple/compare.mjs release-apple release-engines --check
node standalone/tools/checklist.mjs --check
```

For a single trial, run `node standalone/bench/score.mjs --job=primary`. To regenerate the [tables](RESULTS.md), [offline charts](results.html) and [combined data](../evidence/bench/results.json), drop `--check` from the score command. To exercise the local charts in Chrome at three viewport widths, run `node standalone/tools/check-report.mjs`. The report embeds the fonts and licenses from the isolated landing snapshot. Its links to the raw evidence assume the supplied directory layout.

The release uses the following [fixed plan](plan.mjs). Fresh production processes are interleaved between engines. The single-worker and eight-worker trials use the same executable and different command lines. CSS, client assets, record operations and successful interactions are checked before timing. The Next control uses its App Router, `connection()`, dynamic rendering and `unstable_cache` on the archive pages. Its internal React revision is recorded independently of the package pins. Ordinary Vessel records request observations in its existing bounded log. The standalone timing runs leave the optional on-disk trace off. The existing behavior of each adapter is part of its measured cost.

| Trial | Rounds | Design |
| --- | ---: | --- |
| `primary` | 10 | Three Vessel arms, 100 pages, default one worker, 6 workloads, 10,000 observations per block |
| `tuned` | 10 | Same fixture, standalone with eight workers, both Vessel controls and Next |
| `control` | 5 | One worker with all four engines, cold browser launches and HTTP |
| `shop` | 10 | Installed Vessel controls and the release shop at 1 and 8 workers, 10,240 requests per block, 640 discarded |
| `probes` | 10 | Three matched 15-byte bodies on all Vessel arms |
| `delay` | 5 | All four engines with a 10 ms timer on each dynamic detail, 64 discarded and 512 measured per block |
| `scale` | 6 | Three Vessel arms with 1,000 pages, fresh SSR and JSON |
| `largeControl` | 5 | 1,000 pages, eight workers, both Vessel controls and Next |
| `refresh` | 12 | 10 state-preserving edits in each new session on each side per developer adapter |
| `profile` | 1 | Single-worker phase trace for HTML, navigation and API work, 1,200 calls each and 200 discarded |

The normal HTTP trials use 384 discarded requests and 10,000 measured responses at one and 32 clients. Each shop lane follows a [20-operation cycle](shop-traffic.mjs), including a real mutation every tenth operation. The harness verifies exact bodies, private session state, operation counts and cache decisions. The two developer adapters use the same pre-standalone [native binary and local refresh inputs](refresh-input.mjs) as the original checkout. The production browser file graph is also compared against that baseline after the edit stopwatch finishes.

A speed ratio above one favors the numerator. A cost, RSS or latency ratio below one favors it. The interpretation thresholds were set before collecting the release measurements. Test memory and fresh SSR on the same 32-client case. Score the cold click target on both index and detail. For the 2× goal, count only full 100-page SSR, JSON, cached and miss workloads and the actual mixed shop at each concurrency. Require at least twice the throughput in eight of ten rounds and in the paired median, p95 and p99 completion ratios at most 1.10 in paired medians, and zero errors. The edit check allows 10% above the starting median and also reports p95 and the full range of paired session changes. These are engineering thresholds. They provide no confidence interval and cannot predict internet performance.

## Checking for order effects

After scoring, run `node standalone/tools/sensitivity.mjs` to generate the [order and time comparisons](SENSITIVITY.md). Check the saved results again with `node standalone/tools/sensitivity.mjs --check`. For each ten-round 100-page or mixed shop result, the script confirms the actual run order, matches the paired medians to the main score and shows how they change across early and late rounds, when the standalone block comes first or second relative to its control, and when omitting any one pair. It does this for speed, CPU per request, RSS and p95 and p99 completion. Check the arithmetic with `node --test standalone/tools/sensitivity.test.mjs`.

This separate analysis was added when the release trials began on a saturated machine. It leaves every round in the main report, highlights reversals and makes no attempt to estimate hypothetical idle-machine speeds. The chart shows a warning when median whole-host utilization across sampling intervals reaches 80%. The [detailed data](../evidence/bench/sensitivity.json) count intervals reaching 95%. Both are indicators of contention, independent of the scoring thresholds.

The extra memory table groups fresh SSR by its position before or after the 32-client cache-miss requests within a process. It covers the primary, tuned and single-worker Next control runs. Use the before, after and change columns to see if earlier requests influenced RSS. This follow-up was prompted by changes in resident memory during the first Next.js rounds.

## Keeping bundle identities comparable

Building from the workspace and building from an extracted archive initially produced different chunk filenames, with a three-byte difference across the 112 browser files including gzip copies. The source fixture was identical. The archive and workspace used different relative paths to the compiler and its imports. The benchmark now gives the early checkout, the release, ordinary Vessel and standalone equivalent package and fixture layouts. The release driver records the SHA-256 of the archive, selected compiler files, original Blood listener and standalone host. It verifies the CLI location in every Vessel build and runtime command. The [preflight](../evidence/bench/pack-graph-01/run.json) and [development comparison](../evidence/bench/refresh-graph-01/run.json) agree on 112 files and 338,933 bytes with an identical digest. The [trace](../evidence/bench/pack-profile-01/profile.json) independently rebuilt the same standalone executable. These short runs were for functional checks only.

## Load-generator memory

The client validates every dynamic response and checks UUIDs for duplicates across engines, pages and warm-up. A substring returned by a regular expression could keep the parent document alive until the end of the run. In a [separate test](retention.mjs) on Node 22.18, each unique ID from a 2,108-byte synthetic document retained about 2,198 bytes. From a 7,453-byte document it retained 7,542 bytes. The lengths come from early 100-page runs. Keeping a copy of just the validated ASCII string reduced retained heap to about 95 and 94 bytes per ID including the Set. [Previous validator](../evidence/bench/http-before-retention.mjs.txt) · [Before](../evidence/bench/retention-before.json) · [After](../evidence/bench/retention-after.json)

```sh
node standalone/bench/retention.mjs retention-recheck
```

Each row uses a fresh process, 1,000 warm-ups and 10,000 distinct IDs. Only this diagnostic forces garbage collection. It measures heap retention in the client, outside HTTP measurements. Release trials run the same revised validator in every arm. The harness releases the complete collection before reconstructing freshness from the persisted samples.

## Isolating render time

The [engine study](engine-study.mjs) unpacks the actual 100-page executable from the primary comparison. It verifies the executable hash, payload checksum, server byte count and record-detail route. The experiment executes those exact server bytes in QuickJS-NG, V8 and the same V8 build with `--jitless`. A [small C host](engine.c) links the release build's VM archive. Node supplies V8 with a fresh VM context. All three configurations run only trusted local builds. An isolated JavaScript global object has no security role in this test.

Every block starts in a new process. The six possible orders run twice. Each round supplies the three processes with a [shared program](engine-trial.js.in) and the same 3,200 pre-generated random UUIDs. Requests go through the app's real JavaScript dispatch, module selection, load, serialization, React server renderer, HTML template and response handling. The harness checks each status, fresh ID, cache decision and full HTML including hydration data. The independent HTTP oracle checks the expected titles and order. After replacing only the expected ID, every response must match across calls, processes and rounds.

Discard the first 1,200 observations per block. The traces use monotonic clocks to measure individual stages, including React rendering plus HTML generation, in microseconds. They also retain the outer dispatch interval and 1,000 consecutive clock-pair samples. The latter give an indication of instrumentation cost and timer resolution. No overhead is subtracted. The result files contain all UUIDs, program digests, normalized references and individual samples, including warm-up. `--check` recalculates the summaries without running any application JavaScript.

The harness skips the HTTP server, native response copies, system randomness and real timers. Output inspection happens after timing. CPU scheduling, VM warm-up, garbage collection, cross-context calls and timer implementation can still differ. Comparing the two V8 settings gives one estimate of the effect of JIT compilation within V8. It cannot isolate every reason for a difference with QuickJS, measure an embedded V8 port of Vessel or forecast its end-to-end speed.

## Run new measurements

Use the [verified release](../VERIFICATION.md) and the same Mac for both collection and timing. Keep every experiment separate from other builds. The Next control has its own lockfile. The generated project, private Node cache and test clients are outside the runtime. Use a fresh prefix. Each completed group saves its inputs, results, host readings and evidence in its own directory.

```sh
npm ci --prefix bench/next --cache "$PWD/.work/bench-npm" --no-audit --no-fund
node standalone/bench/suite.mjs rerun primary
node standalone/bench/score.mjs --prefix=rerun --job=primary
# Reuse the Mac native build's checked VM inputs. Only build them if missing.
test -f .work/standalone/lib/libvm.a || sh standalone/engine/deps.sh
node standalone/bench/engine-study.mjs rerun-engines rerun-primary
node standalone/bench/engine-study.mjs rerun-engines rerun-primary --check
node standalone/bench/suite.mjs rerun tuned control shop probes delay scale largeControl refresh profile
node standalone/bench/score.mjs --prefix=rerun
```

The full set can take hours. `--prefix=rerun` generates separate `rerun-` reports for a repeat of the same release, preserving the original. Do not run two suites simultaneously. The score also replays the historical optimization and endurance evidence. Comparing a different framework archive requires a new release identity and new endurance results. The early four-way experiment preserves its [changed inputs](../evidence/bench/render-changes/inputs/) and [earlier project trees](../artifacts/experiments-for-review/). The combined report reconstructs the rates and wins from the 96 compressed blocks.

### Endurance

Start from the same repository root. Docker needs the Linux runtime sets generated by the native builds. These checks run in parallel with one another and separately from speed tests. Use a fresh label for each run. Leave all active temporary files, mounts and work directories in place until the entire command returns.

```sh
standalone/bench/endurance.sh repeat-soak final 1830
node standalone/bench/check-soak.mjs repeat-soak final
```

The 32 sessions in each process see a mix of low-rate requests and bursts. Roughly every 30 seconds the harness adds HTTP 400, 404 and 500 cases, a slow reader, a cancellation, a delayed route, a recovery and a public data mutation. It independently checks SQLite integrity, foreign keys, saved rows and guest isolation after restart. It samples worker counters at five-second intervals and process RSS, CPU and file descriptors about every 30 seconds. The Linux process observer runs outside the service image. The driver records timer delays separately from request latencies. The audit checks all rows, offsets, window quantiles, queue counters, errors, restart evidence and binary identities. The only extra files in these instrumented deployments are test metrics, in addition to the configured application data.

An [earlier run](../evidence/before-portable/soak/sustained-summary.json) recorded a 2.52 s gap between Linux x64 requests while the client waited on a Docker process reading. The slowest response was 302 ms. The final client keeps issuing requests while its Linux observer runs, recording the time spent collecting each reading separately. The gap between requests, delay in the driver's timer and duration of an HTTP response measure different things.

## Cache lifetime and execution order

Run `node standalone/tools/cache-history.mjs my-cache-test` with the same installed controls and the archived `release-tuned` input available. This checks records, IDs, route behavior and compiled executable identity. Within one TTL it tests immediate hits, cache pressure, a fresh process and an uncached control. For the [recorded run](../evidence/bench/cache-history-01/run.json) replay `node standalone/tools/cache-history.mjs cache-history-01 --check`. Next uses its default local [cache implementation](https://nextjs.org/docs/app/guides/self-hosting#configuring-caching). Only changes to `.next/cache/fetch-cache` count toward the file total. This is a behavior check with no timed throughput claim.

See the [order and time splits](SENSITIVITY.md) for the memory used before and after the miss block. The [engine substitution study](../lab/hosts/README.md) tests what happens when the Blood listener calls a different VM for the exact same application script.

### When a hit can turn into a miss

A trial expects one ID for a given public record from priming through warm-up and all 10,000 timed requests. When a slow block outlasts the 60-second lifetime, the driver marks every changed ID as a failure even if all HTTP statuses are 200. Extending the lifetime or accepting changed IDs would alter the test. A new complete attempt keeps the original settings.

- Replay every [excluded control](../evidence/bench/expired-control.json) with `node standalone/tools/expired-control.mjs --check`. The replay verifies the sample files and records where the IDs first changed. The source label inside the raw data is the one used by the serial driver, `release-control`. The first failed run was moved intact to `attempt-control-01` before retrying the original command.
- Check the [one-minute boundary](../evidence/bench/cache-window-01/run.json) with `node standalone/tools/cache-window.mjs cache-window-01 --check`. To collect a fresh observation use `node standalone/tools/cache-window.mjs new-window`. The driver uses a fixed Host header, three new record IDs per arm, and eleven reads per key over 66 seconds. It stores scheduled offsets, actual request start and finish times, data IDs and available cache headers. Runtimes can return either a fresh or a stale value on the first request after expiry. All must reach a new stable value by the last observation.

## Repeating the primary, shop and editor comparisons

A second ten-round trial checks how the result changes under different background load. The [replication report](../evidence/bench/replication.json) includes independent input hashes, rates, matched ratios, builds, launch times and sensitivity checks. The main dashboard and thresholds use only the original trial. The results remain separate, even where the second trial ran with more available CPU.

Use the following commands in a fresh measurement tree with `release-primary`, `release-shop` and `release-refresh` present. Collection refuses to overwrite existing labels.

```sh
node standalone/bench/suite.mjs repeat primary
node standalone/bench/suite.mjs repeat shop
node standalone/bench/suite.mjs repeat refresh
node standalone/tools/shop-paths.mjs
node standalone/tools/replication.mjs
```

To audit the saved trials, use `node standalone/tools/shop-paths.mjs --check` then `node standalone/tools/replication.mjs --check`. The scripts compare machine, packages and application hashes, the real browser and browser assets in the primary trial, and the sequences of operations in the shop. Both the original and the repeat cover 3.6 million requests on the Listening Room app, 819,200 in the shop, and 480 state-preserving edits. The edit repeat checks the identical starting workspace, browser, session order and production graph. An exploratory count of edits taking over 35 ms per session helps identify clusters in the tail. This threshold was chosen after inspecting the original run and has no part in the score. Retain the separate output for each period under `standalone/evidence/bench/` when comparing with [the analysis](../BENCHMARKS.md).

## Following a visitor through the shop

Run `node standalone/tools/shop-paths.mjs --check` to replay the [mixed-workload breakdown](SHOP.md). The driver saves requests in visitor order, including the 32-client test where different visitors overlap. The secondary check reconstructs each visitor’s position after warm-up and checks their complete sequence of operations, byte counts, status codes and cache decisions against the other rounds at the same concurrency. Ratios in [the data](../evidence/bench/shop-paths.json) compare completion times within matched rounds. Lower is faster. These observations do not measure single-route throughput. Run `node --test standalone/tools/shop-paths.test.mjs` for the checks that reject wrong sequences or invalid timing.
