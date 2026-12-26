# Reproduce the comparison

Start with [the default server results](../native/experiments/phase1/README.md). The [live read study](../native/experiments/phase1/headers/README.md) separates the first private request after public traffic from warm page and API reads. The [burst study](../native/experiments/phase1/burst/README.md) counts every connection attempt, including the warmup.

The [API study](../native/experiments/phase1/api/README.md) compares GET handlers that use a cookie, read route parameters or need no request data. Use the [offline replay](../native/experiments/phase1/api/README.md#reproduce) to check all bodies, handler counts and trial schedules.

The [Phase 1 comparison](../native/experiments/phase1/peers/README.md) reruns the launch catalog with the private Vessel preview, alpha.18, direct Node, standalone, Next.js App and Pages, React Router and TanStack Start. [Regenerate the tables](../native/experiments/phase1/peers/README.md#check-the-results) from the archived summaries or run the pinned Linux ARM64 experiment.

See the [live catalog results](../native/experiments/phase1/reads/CATALOG.md) for a six-round run of this harness with Vessel, direct Node and Next.js. The catalog harness uses the source checkout. The [live loader comparison](../native/experiments/phase1/reads/README.md) and [delivery study](../native/experiments/phase1/archive/README.md) exercise packaged servers with alpha.18, direct Node and standalone.

The [compression study](../native/experiments/phase1/gzip/README.md) compares the packaged servers on gzip responses. Its [fixed-rate tests](../native/experiments/phase1/gzip/PRESSURE.md) track small file reads while larger pages compete for CPU. To check the saved results locally, run `node --test tests/delivery-report.test.mjs`.

Use the Bless repository root, Node 22.18.0, npm 10.9.3, Google Chrome and a verified platform binary in `packages/blessjs/bin/`. On macOS the HTTP meter also needs Clang and the macOS SDK. The benchmark only binds to loopback. Keep one run active at a time. Quit other builds, load generators and media processing before collecting numbers.

Install both locks once. The second command has its own dependency tree and npm cache. Network access is only required for uncached packages.

```sh
npm ci --ignore-scripts --userconfig=/dev/null
npm ci --prefix bench/next --cache .work/bench-npm --userconfig=/dev/null --ignore-scripts --no-fund --no-audit
npm run restore
```

Restore verifies and stages the same three listeners as the npm SDK without compiling Blood. It preserves different local builds. To test a new native build separately, see the [native guide](../native/README.md). With packages in place, run the full comparison locally.

```sh
npm run bench
```

The final line names the report in `evidence/bench/<timestamp>/SUMMARY.md`. A run never replaces earlier evidence. Add `-- --label=baseline` to choose a new directory name. The framework and the fixture stay local.

On macOS, use `node bench/power.mjs my-power collect` to repeat the full release comparison with 5,000 timed requests and 512 warmups per block. It records the power source before launch, every 30 seconds and after the last trial. Run `node bench/power.mjs my-power audit` and `node bench/audit.mjs evidence/bench/my-power` to check the readings and the timed samples separately. The sampler cannot detect a change between readings.

## Smaller experiments

| Command | What it checks |
| --- | --- |
| `node --test bench/harness.test.mjs` | Errors the verifier must catch, tail thresholds, medians, process accounting and run selection |
| `npm run bench -- --quick` | Five-page rehearsal, one round, two edits, 64 samples per HTTP cell |
| `npm run bench -- --only=dev` | Cold development launch, hydration and stateful edits |
| `npm run bench -- --only=build --pages=1000 --trials=3` | Scale strict builds to 1,000 page files, then request all of them |
| `npm run bench -- --only=browser` | Initial browser bytes, hydration and navigation after a production build |
| `npm run bench -- --only=http --engines=blood,node --workloads=ssr,static,wave` | Native cost with the same app and renderer, including a browser preflight |
| `npm run bench -- --help` | All flags, defaults and fixture size controls |

For an explicit named run, recompute every HTTP block and the two generated summaries from disk. Substitute the output directory from your run.

```sh
node bench/audit.mjs evidence/bench/all-harness
node bench/compare.mjs evidence/bench/all-harness
```

The comparison command reads existing samples. With one directory it compares adapters and frameworks. With two directories in baseline then candidate order, it compares changes within each engine. Keep the same engines, workloads, counts, concurrency levels, fixture, host, versions and harness for both optimization runs. It checks these fields before calculating deltas, lists changed files, and shows how many trial pairs went in the same direction. A percentage is the relative change between two medians.

The [three-way rehearsal](../evidence/bench/all-harness/SUMMARY.md) is an integration check. Concurrent development, short blocks and one trial make its timings unsuitable for claims. The [first Next probe](../evidence/bench/first/README.md) is earlier still. The [native startup failure](../evidence/bench/bless-http-preflight/SUMMARY.md) and [successful retry](../evidence/bench/bless-http-retry/SUMMARY.md) retain the transition from an outdated absolute-only socket binary to relative socket support.

## What runs

[fixture.mjs](fixture.mjs) generates ordinary source in `bench/bless/app` and `bench/next/app`. The ignored app and public directories are disposable. Put changes in [shared](shared/) and the generator. The same source supplies the CSS, query filter, counter, track ordering, dynamic UUID, JSON handler and static content. Each app gets its own modules and its own build output. The Bless fixture resolves the local workspace package and the root lock intentionally. Distribution isolation is a different test.

The default suite generates 100 real interactive page files, including the index, two dynamic pages and 97 distinct named pages under `/sets`, plus the JSON route. The named pages render different slugs and derive a track order from each slug. Every generated page is requested after the build. Each fresh response must contain a new v4 UUID, complete HTML, the exact ordered twelve-track list, a control and the destination link. A separately implemented oracle checks the track order. Chrome checks matching visible text, computed styling, hydration with that same UUID, filtering and usable client navigation. A shell or a repeated fresh result fails.

| Workload | Path | Check |
| --- | --- | --- |
| ssr | `/records/blue-hour` | Same URL, new UUID on every request and full HTML |
| json | `/api/pulse` | Same station and count, new UUID |
| static | `/poster.svg` | Exact 283-byte public file |
| wave | `/wave.svg` | Exact 10,121-byte waveform graphic |
| hit | `/archive/[slug]` | Prime once under a unique key, then require that same UUID for the whole block |
| miss | `/archive/[slug]` | A never-used key and a new UUID on every request |

The checkout uses one production build for both runtime modes. Direct Node accepts requests, selects routes and renders in one process. In the current default CLI, Blood owns the public socket and supervises one Node renderer. Historical builds and the compatibility fallback have a separate Node supervisor. The process meter verifies both arrangements. The HTTP client checks `X-Bless-Engine` on every response and `X-Bless-Cache` on every page. All catalog pages render on demand, including the ones that reuse loader data.

The stable control uses the Next.js App Router with Turbopack, `next start`, a client view and a server page that awaits [connection()](https://nextjs.org/docs/app/api-reference/functions/connection) before reading data. Both archives cache **only loader data** for 60 seconds. Next wraps the read in [unstable_cache](https://nextjs.org/docs/app/api-reference/functions/unstable_cache) outside the page. This lets the page render dynamically on every request without opting into a static shell. Its cache can persist on disk. Bless uses an in-process cache. Unique prefixes prevent an earlier run from warming the timed keys. The two cache timings therefore include different storage costs and are separate from fresh SSR.

The control pins Next 16.5.3, the stable npm tag observed on 2026-12-23. Both trees install React and React DOM 19.3.1, TypeScript 6.0.3 and matching declaration packages. The App Router also ships a bundled React build, 19.3.0-canary-89d7b2b4-20261123. Its version is recorded separately. Default framework runtime behavior stays intact. [Link prefetch](https://nextjs.org/docs/app/api-reference/components/link#prefetch) is disabled for the first-navigation measurement on both sides. The control skips the dev badge, agent-file creation and upgrade reminders, disables telemetry, and pins the Turbopack root to its own directory. No external fonts, data services or user accounts are involved.

The connected Mintlify tools did not expose Index `context`. The version checks used public npm metadata, the exact lockfiles, the [Next.js reference](https://nextjs.org/docs/app/api-reference/cli/next), the bundled `bench/next/node_modules/next/dist/docs` for that release, Playwright's installed type documentation and the local Apple SDK headers for process metrics.

## Reading a result

**Development.** Each launch clears framework output and TypeScript incremental state. A fresh Chrome context is waiting before process launch. TCP readiness polling touches no HTTP route. The first browser document request supplies both the complete, validated HTML timing and the first successful button state change. The clock starts immediately before spawning the CLI. OS file caches and installed toolchains stay warm. The editable view holds a filtered query and a changed counter. Each save changes the heading in a real TSX file. A MutationObserver and two animation frames verify the new heading at a paint opportunity, the exact original input, the counter and one filtered track. These measurements include filesystem delivery and browser scheduling. They do not observe physical display scanout.

**Build.** A deliberate `null` to `string` assignment must fail both frameworks' build commands before collection. Each measured pair clears the output and TypeScript state, times the complete production CLI process, then reruns with unchanged sources and the build cache present. Type checking stays enabled. The same Bless build serves both adapters. Time for dependency installation, native compilation and the intentional failure is excluded. The actual CLI logs, including compiler timing detail when available, are in `run.json`.

**Browser.** Each direct visit starts with a new Chrome context and empty browser cache. Connection to the local host, application delivery, module evaluation and successful interaction are included. Search and the counter must work. A link click must produce a different UUID and a working control on the target through an actual data request, with no second document navigation or prefetched destination. The route timing includes frame scheduling. The first load uses `/` and then `/records/blue-hour` in alternating order across trials. Each also navigates to the other.

HTTP and browser responses use identity encoding so that codec defaults cannot shift latency. The browser test inspects actual downloaded resources, then recompresses each script separately with gzip level 6. It records raw sizes and compressed sizes. Page-specific JS means scripts absent from the other initial page on the same build. Navigation JS is the extra script data downloaded after the click. Inline executable scripts are measured separately by concatenating and gzipping them. Data embedded in documents, including Next's inline payload, also contributes to the separately measured document size. Avoid adding the two payload figures to the document cost. The response URL and sizes of navigation data and route manifests remain in the resource list.

**Production requests.** Five rounds rotate engine order and workload order. Each engine gets a fresh production server for that round, then both concurrency levels on the same warm server. The HTTP client opens up to 1 or 32 keep-alive connections. A block starts with 192 discarded validated warmups and then attempts 1,000 measured requests. A 10-second wall deadline applies per request. Socket reuse is counted. Error details and timeouts remain in the samples and in error-rate denominators. The client verifies each body before issuing the next request in that lane. This closed-loop method measures local capacity under controlled concurrency. The client can limit throughput on extremely fast static files and cannot model open-loop queue buildup.

**Latency.** TTFB starts at dispatch and ends on the first socket data event. The client separately records parsed response headers and completion at the HTTP end event. Only successful checked responses contribute to the percentiles. Quantiles use nearest rank within a trial. Across trials the report gives ordinary medians and ranges. A tail with fewer than ten expected observations beyond its percentile is marked weak. That means fewer than 200 samples for p95 or fewer than 1,000 for p99. A five-trial range is descriptive and cannot establish statistical significance.

**Costs.** The harness snapshots the entire server process tree just before and after each measured block. macOS uses [meter.c](meter.c) and the Mach timebase. Linux uses `/proc` scheduler ticks. CPU percent equals the delta in aggregate user plus system CPU time divided by the measured wall time. A core running continuously is 100%. RSS is the larger sum at the two endpoints. Shared mappings can be counted more than once and short peaks can be missed. The raw rows include open file descriptors, PIDs and global host busy estimates. A changing server process tree fails the audit. The client, browser and unrelated applications are outside the server totals.

**Internal timing.** Each raw sample preserves the server's timing header when present. Blood ingress includes the trip into the renderer and any waiting before its handler. It is a one-way measurement. The renderer's module stage overlaps request construction. Its handler timing already contains loader and render work. Node routing can lie inside that handler interval. The response path, client scheduling and kernel buffering are not individually instrumented. A missing phase is unavailable. Never add overlapping spans or attribute the full client residual to Blood.

## Evidence files

- `run.json` contains versions, run settings, commands, startup/build logs, fixture hashes, browser resources and checked per-trial metrics.
- `samples/*.json.gz` contains one compressed JSON array per measured HTTP block. The corresponding run entry names each column and gives the SHA-256 digest for checking file integrity.
- `summary.json` preserves trial medians and ranges. `SUMMARY.md` presents the same data in tables.
- The three direct-detail PNGs come from actual headless Chrome visits after successful hydration. Those screenshots have no role in timed navigation.

A nonzero exit, incomplete report or failed preflight is evidence of a failed comparison. Keep the directory and repeat under a new label after fixing the cause.
