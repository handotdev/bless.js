# Vessel performance lab

[Scorecard](SCORECARD.md) · [Local Vessel site](../examples/website/README.md) · [Interactive comparison](results.html) · [What got faster](EXPERIMENTS.md) · [One driver or four?](../lab/drivers/results.html#mac/json/rate/vessel/four) · [Request timing](PHASES.md) · [Time in the queues](../lab/latency/RESULTS.md) · [Deployment sizes](../vessel/SIZES.md) · [Release checks](../vessel/VERIFICATION.md) · [Try the executable](../START-HERE.md)

This lab compares a local build of Vessel 0.2.0-alpha.1 with Next.js App and Pages, TanStack Start, two React Router configurations and Vessel’s own Node renderers. Start with **Fresh React HTML · 32 clients**. Change the workload to one client, then check CPU per request, p95 completion and the first working click. A lead on one metric can disappear on another.

The charts run offline. Select a framework to see paired round counts for throughput, p95 completion, CPU and memory. Use the address bar to share a selection, for example [p95 against Next.js App](results.html#http-ssr-32/end95/next). The scorecard uses the same summary files. Each absolute value is the median of the measured blocks. A 12-round p95 is the median of 12 separate 95th percentiles. The report also shows **paired** ratios. For these, divide each Vessel block by the corresponding peer block and take the median. The chart compares the two absolute medians.

When a study includes extra rendering workers or servers, use **Vessel setup** to choose the red bar. **1 worker** is always the default for a new workload. Pick **Four V8 workers** to see one listener with four rendering workers, or **4 servers** to use separate process trees. The chosen setup changes the headline, the paired comparison and the detailed table. The number of load drivers is fixed within a study. For one matched comparison, open [one port with four workers against four Node ports](results.html#replicas-ssr-32/rate/node-group/four). The last part of that link selects the Vessel setup.

Expand **Explore paired rounds** under any timed HTTP comparison. Each numbered tile corresponds to the table row below it. The table shows both measurements at higher precision, which server ran first, and the ratio within the round. A value above 1 favors Vessel for throughput, below 1 for time or resources. For example, a latency ratio of 0.75 means the request took 25% less time. The panel also recomputes the median with each round removed in turn. A reversal across that interval means the reported lead depends on at least one particular round. This is a sensitivity check on observed runs. It gives no confidence interval or cross-machine prediction. The [page generator](rounds.mjs) checks every value against the summary and reconciles the stored paired win counts.

Choose [**Fixed rate**](results.html#arrival-burst/end95/node) to see how often a request missed a deadline. Select 0.5, 1, 2, 5, 10 or 20 milliseconds. The chart shows how many misses had already occurred by the time the driver issued a request. It also separates time before and after dispatch for the slowest 1% in each round. The scale is shared between the two bars. The [full breakdown](ARRIVALS.md) uses the same requests and splits each bar into four phases.

The last [Chrome run](../evidence/vessel/charts/framework-page-final-03.json) checked all 63 panels at three widths. See the [desktop overview](../evidence/vessel/charts/framework-page-final-03/desktop.png), [deadline selector](../evidence/vessel/charts/framework-page-final-03/desktop-deadlines.png), [mobile worker choices](../evidence/vessel/charts/framework-page-final-03/mobile-replicas.png) and [paired rounds at 320 px](../evidence/vessel/charts/framework-page-final-03/narrow-rounds.png). The [archive](../evidence/vessel/charts/framework-page-final-03/images.json) lists the 12 screenshots with hashes.

## Verify the saved results

Run from the repository root. The measurement harness used Node 22.18.0 and npm 10.9.3. The application servers in the main comparison used the separate pinned Node 26.15.1 installation where applicable.

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm run restore
npm run bench:vessel -- --list
npm run bench:vessel -- --check main
npm run bench:vessel -- --check
```

The last command replays all 17 studies, checks the generator and SDK hashes against the local distribution, follows links to the original build for each reused executable, and checks the saved charts and scorecard. It rejects overlapping study clocks and inconsistent machine or runtime versions. After the workspace install it needs the saved artifacts and traces, with no live servers, browser, npm registry or containers. This can take several minutes. To regenerate the deadline data, charts and scorecard after an intentional report change, run

```sh
node standalone/frameworks/tails.mjs
node standalone/frameworks/results.mjs
node standalone/frameworks/score.mjs
```

[studies.json](studies.json) is the selection for the shipped report. Each entry names a directory under [the evidence archive](../evidence/bench/). Start with `summary.json`, then `run.json`, then the individual gzip traces in `samples/` where present. Records include source and input hashes, commands, ordering, launch times, raw process snapshots, browser results and trace digests as appropriate. Development runs include `edits.json`. A missing test is distinct from a zero measurement. The [report generator](score.mjs) reads measured values from the summaries.

## Run a new comparison

Collection targets an Apple silicon Mac with the command line developer tools, Google Chrome, loopback access and the matching artifacts. The Linux stage additionally requires Docker Desktop, the arm64 image, build support and enough VM RAM for a 4 GiB temporary mount and the application processes. The host has to store several complete npm installations, builds and traces. Use a fresh series name, keep the machine on power and run one timing job at a time.

```sh
npm run bench:vessel -- --prepare --linux
npm run bench:vessel -- --run main replica
npm run bench:vessel -- --run direct replica
npm run bench:vessel -- --check direct replica
```

- Preparation downloads the pinned Node distributions, installs the [Next.js](../../bench/next/package-lock.json), [React Router](locks/router.json) and [Start](locks/start.json) lockfiles with lifecycle scripts disabled, primes the generator cache and verifies two offline installs. Leave off `--linux` for Mac-only studies. [Linux inputs](linux-inputs.mjs) include a checked Debian library required by the arm64 Node controls.
- For a complete run in **another new series**, use `npm run bench:vessel -- --run all repeat`, then `npm run bench:vessel -- --check all repeat`. The [runner](run.mjs) executes each stage serially. Existing directories are protected. It leaves failed attempts on disk. For a retry, keep the failed data and use another name.
- `pool`, `direct`, `cache`, `stress` and `replicas` reuse the `main` build. `arrival` needs both `main` and `pages`. `large` reuses `catalog`. Preserve the corresponding directories in `.work/standalone/frameworks` until collection ends. Replay reads the archived data independently.
- To check the page itself, run `node standalone/frameworks/check-page.mjs my-page-check` with a new label. It opens Chrome at three widths, checks the saved filters, table and ranking, tests keyboard selection and runs axe. The dashboard embeds the mark and licensed font. To preserve the verified screenshots, run `node standalone/frameworks/chart-proof.mjs my-page-check --archive`, then `node standalone/frameworks/chart-proof.mjs my-page-check --check`. These commands check the page hash, all selection counts and screen sizes.

## What ran

The [Listening Room fixture](../../bench/fixture.mjs) shares the catalog read, track ordering, search, counter, styles, SVGs and JSON operation. Each implementation uses the framework’s actual route conventions. The main app contains 100 pages and an API. The large app has 1,000 pages and an API. Generating pages, compiling, checking every route and probing a fresh slug are outside the warm request clock. A standalone build must use the SDK from the packed starter. [Installed files](vessel.mjs) are checked against the archive.

| Configuration | Production path |
| --- | --- |
| Vessel | Compiled Blood HTTP listener and router, embedded V8 15.8.62.23-rusty and one JS worker in one executable. |
| Direct Node | The same Vessel app and browser files with `vessel start --engine node`. |
| Blood + Node | The normal adapter with a supervisor, a Blood listener and a warm Node renderer. The measurements account for all three. |
| Vessel × 2, × 4, × 8 | The same executable with additional V8 workers. The shop includes eight. These are opt-in configurations. |
| Next.js App | Next.js 16.5.3 with `next build` and `next start`. The App Router bundles its own React version, recorded separately. |
| Next.js Pages | [Separate paired trial](pages.mjs) with per-request `getServerSideProps`, client hydration and navigation. |
| React Router Serve | React Router 8.5.5 framework mode with its production serve command. Includes the access logger. |
| React Router Node | Same build with the [official request adapter](router-node.mjs), static files preloaded and access logging omitted. |
| TanStack Start | Start 1.170.3 with Vite and Nitro’s Node server preset. |

The projects pin React and React DOM 19.3.1. They retain their real document wrappers, routing protocols, preloads, browser runtimes and checks. Generated bytes and build pipelines differ. The main browser and HTTP tests check the same visible output, styles, interactive state and dynamic data. A fresh React render is never compared with a static file, a prerender or a warmed data hit. Build times include each command’s type checks and output generation. Installation and the reusable native host compilation happen separately.

## What the clocks mean

**HTTP.** The [load driver](../../bench/http.mjs) uses loopback HTTP/1.1 with persistent connections, identity encoding and a closed loop. One virtual client waits for its response before sending the next request. Each warm block has its own warmup. The main study uses 512 warmup requests and 10,000 timed requests per block over 12 interleaved rounds. Timed counts exclude priming requests, warmups, browser visits and deliberate failures. Checks cover status, content, cache policy where observable, distinct fresh IDs, repeated IDs for hits, body completion, errors, disconnects and timeouts.

**Capacity.** The main driver verifies responses as it runs. That work can limit very fast servers. [Four independent drivers](clients.mjs) start behind a shared barrier in the additional capacity trials. The 32 clients are divided across them. One client always uses one driver. Absolute throughputs depend on the test hardware and driver. Closed-loop p95 cannot predict latency at an externally imposed arrival rate.

**Four servers.** The [replica study](replicas.mjs) holds the total at 32 clients in four groups of eight. Each generator connects directly to its own port for the four-process cases. The one-process, four-worker Vessel configuration serves all four groups on a single port. One-worker Vessel and one-process direct Node also serve all four groups on one port as controls. No load balancer runs in this test. Each server group serves 40,000 timed requests per block, with sixteen interleaved rounds. Process counts match among replicas. CPU affinity and numbers of helper threads can differ. The purpose is to separate the gain from running more JavaScript workers from the cost of coordinating them.

**Equal arrival rates.** The [fixed-rate driver](arrival.mjs) reuses both production builds from `main` and `pages`. It schedules 10,000 fresh HTML requests per block. Every configuration gets 1,000 arrivals per second in two patterns, one every millisecond and groups of 20 every 20 ms. Two additional schedules focus on servers with more headroom in the first study. At 8,000 arrivals per second the group is Vessel, direct Node, Blood with Node and Start. At 20,000 the group is Vessel and direct Node. These are separate comparisons. We set the groups before the fixed-rate study and keep each group intact for all 16 rounds.

- Request deadlines stay on a fixed clock. Warmup uses 32 persistent connections. The client checks its clock each event-loop turn, admits every arrival already due and issues work in order with at most 32 outstanding HTTP requests. A backlog keeps its original arrival times. The driver uses one busy core on the same Mac. The network timeout begins when the client issues each request.
- The reported latency includes every delay from the scheduled arrival to the end of the response. The [fixed-rate chart](results.html#arrival-even/end95/next) also shows time before the driver notices the arrival, total delay until dispatch and the remaining HTTP time. Percentiles do not add. Almost simultaneous arrivals still take time to issue. This test describes finite local bursts. The 20,000/s schedule lasts half a second per block.
- All raw rows preserve the schedule, driver clock, dispatch time, first byte, complete response, size, identity and status. The verifier accounts for every arrival, recomputes the latency distributions, checks UUID freshness and verifies the server process IDs and unchanged build identities. The JSON report includes counts taking over 1, 5 and 20 ms.

**Resources.** The server CPU measurement divides the process tree’s processor time by timed responses. It excludes the client. Resident memory adds the measured processes and can count shared pages more than once. Startup memory precedes warmup. Idle CPU is a percentage of one core over a short idle window. Coarse counters can round a very small amount of idle work to zero. System CPU includes the load clients and unrelated activity. The Linux study reports guest utilization and host activity separately. Docker ran on the same Mac, with no external network, under an unprivileged UID. Linux x64 correctness through Rosetta is separate from native arm64 timings.

**Browser.** Each cold visit starts a fresh server with a clean Chrome context. Chrome issues the first HTTP request. The interactive clock ends when the counter increments with the server’s ID intact. A separate navigation verifies a client transition. Gzip sizes are recomputed from the captured responses for consistent accounting. The initial total already includes inline script. Server readiness alone is a different event.

**Development.** Each save changes the same visible heading. The observer waits for the new text and two animation frames with React state intact. It checks search text, results, counter and document requests. This is a paint opportunity. The experiment cannot time physical pixels. The [earlier local server](../bench/refresh-input.mjs) is reconstructed from its original archive and the preserved refresh edits. Repeat builds use installed dependencies. The changed phase includes saving a change and producing a new build.

**Signed-in store.** The [six-server shop study](store.mjs) uses the shipped Mac binary and five production builds. The [fixture generator](storefront.mjs) retains the record shop’s actual component bodies, fonts, CSS, SQL, loader bodies, JSON handlers and validation. It supplies each framework’s routing, link and loading conventions. The Next.js Pages app uses per-request page props and the same App Router HTTP endpoint as the Next.js App test. The other ports use a React Router resource route or TanStack Start server handlers. All use one JS worker. The underlying SQLite builds and framework response formats can differ. This models the cost users pay with these adapters.

- The [browser pilot](../evidence/bench/store-test-03/run.json) runs every app on `localhost` while binding to `127.0.0.1`. Every matching origin could write and every unrelated origin was rejected. Both Next.js apps rejected a numeric loopback origin, which [NextURL normalizes](https://github.com/vercel/next.js/blob/canary/packages/next/src/server/web/next-url.ts). The same policy is in the [shop API](../../examples/shop/app/api/records/route.ts). The [first pilot](../evidence/bench/store-test-01/run.json) caught that difference. The [second pilot](../evidence/bench/store-test-02/run.json) caught a missing character encoding in the React Router document. Its root now declares UTF-8. All six inputs must decode the loading dash and other text correctly and hydrate without an error.

- Before timing, [Chrome](store-browser.mjs) checks a search, a list view that survives client navigation, a track list and a save. Another user sees an empty list, saves a different record and verifies it on reload. The first user’s HTML still shows the original pick. The resulting lists must match the database after the process closes.
- Each measured server starts with a new database in its own temporary directory. Warmup seeds private sessions and prepares the application. Every request carries a real cookie. No shared loader response, static assets or framework-specific client navigation protocol enters this clock. [One ten-request cycle](store-traffic.mjs) browses a filtered and a full catalog, renders two detail pages and two saved lists, reads JSON twice and adds and removes a pick. Shoppers start at staggered points with distinct ordered pairs. The agent uses at most one active socket per shopper.
- Raw samples record the checked list or detail slug, operation and step. After each server exits, a separate read-only SQLite connection checks foreign keys, integrity, every release and every visitor’s ordered list. Only hashes of the volatile session IDs are archived. Ordinary guest sessions and cache hits are covered below.

**Shop and caching.** The [shop study](shop.mjs) uses the exact shipped Mac record shop with its real SQLite store. It checks per-client writes, reads, navigation, signed-in and anonymous traffic. A delayed loader and a concurrent API call run separately. The cache trial primes one key for hits, sends fresh keys for misses and renders the page in both cases. These tests compare Vessel deployment options only. The [30-minute endurance checks](../vessel/ENDURANCE.md) include failures by design and run separately from the capacity tests.

## Limits and earlier work

A faster result can come from the renderer, routing, data transfer, an adapter, response size, compiler output or the engine. The Node and standalone comparisons change several at once. Measuring the whole app cannot isolate the language or prove a market-wide lead. The workloads do not exercise external database round trips, CDN caching, Internet TLS latency, arbitrary package compatibility or production fleet scheduling.

The exact build identities matter. Earlier experiments include [QuickJS](../BENCHMARKS.md), the [VM comparison](../evidence/bench/release-hosts/index.html), [renderer changes](../evidence/bench/tune-paired-01/summary.json), [cache checks](../evidence/bench/tune-cache-02/summary.json) and a [busy preliminary run](../evidence/bench/field-screen-02/summary.json). They have their own inputs and denominators. The [engineering log](../PROGRESS.md) records failed attempts and decisions. Only the selected completed studies contribute to the current scorecard.
