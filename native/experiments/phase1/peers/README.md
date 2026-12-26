# Live React across eight production servers

[Current preview](LATEST.md) · [Queue fix](PRESSURE.md) · [API preview](UPDATED.md) · [First preview](RESULTS.md) · [Earlier browser test](../reads/CATALOG.md)

## Default Vessel with the updated renderer

The [24-round comparison](LATEST.md) verified **12,566,981 timed responses** across eight configurations on Linux ARM64. All requests passed. The 101-route catalog rendered live React with a fresh record ID on every read. The preview completed 28% more HTML requests and 45% more JSON requests per second than alpha.18 at 32 clients.

| Server | HTML p50 | HTML p95 | HTML req/s | JSON p50 | Server CPU per HTML request, µs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.797 | 1.579 | 35,495 | 0.536 | 46.0 |
| Vessel alpha.18 | 0.980 | 1.961 | 27,734 | 0.752 | 57.5 |
| Direct Node | 0.810 | 1.465 | 36,012 | 0.511 | 34.0 |
| Standalone | 0.673 | 0.960 | 45,154 | 0.455 | 33.0 |
| Next.js Pages | 4.963 | 7.558 | 5,798 | 1.819 | 243.0 |
| Next.js App | 15.805 | 19.408 | 1,974 | 3.220 | 708.5 |
| React Router | 9.350 | 14.697 | 3,234 | 2.867 | 396.5 |
| TanStack Start | 2.470 | 3.988 | 11,613 | 0.593 | 120.5 |

Times are in milliseconds at 32 clients after warmup on one M4 Pro running Docker. The preview finished the HTML response sooner at both p50 and p95 than alpha.18, both Next.js routers, React Router and TanStack Start in all 24 rounds. [The app work](#what-the-comparison-measures) is shared. Each framework produces a different document. Results for other pages, machines or network conditions can differ.

The direct Node adapter served the same build. It won 11 of 24 HTML rounds at p50 and 19 at p95. At one client, Node had the best median at 0.088 ms versus 0.121 ms for the preview. At 32 clients standalone led on this live page. The [separate public test](../headers/README.md) includes a path that the default server can finish without entering React.

Moving supervision into Blood removed a Node process that used 63.9 MiB after the first response. Under load the total resident sizes of the server processes for live HTML fell from 276.2 to 148.9 MiB. A sum of resident sizes can count shared pages more than once. Server CPU per page fell 20%. The renderer used 34.5 µs per page and Blood used 12.0 µs, measured separately.

Three results deserve caution. Launch to first response took 75.5 ms versus 68.4 ms on alpha.18. Small SVG medians were close at 0.457 and 0.448 ms. At a fixed 500 requests per second the preview's p95 was 3.322 ms versus 3.209 ms including scheduling delay, and 0.921 versus 0.950 ms measured from the actual send.

## Queue fix

The [same package](../burst/README.md) that handled fresh bursts on macOS also passed **12,448,892 timed reads** on Linux ARM64. The [24-round comparison](PRESSURE.md) covers warm requests. Each of the eight servers ran the same six workloads. On live HTML at 32 clients, the preview completed 22% more requests per second than alpha.18. Median and p95 completion improved in all 24 rounds.

| Server | HTML p50 | HTML p95 | HTML req/s | JSON p50 | SVG p50 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.836 | 1.663 | 33,806 | 0.555 | 0.454 |
| Vessel alpha.18 | 1.013 | 1.982 | 27,638 | 0.792 | 0.455 |
| Direct Node | 0.834 | 1.458 | 35,140 | 0.539 | 0.414 |
| Standalone | 0.687 | 1.079 | 44,027 | 0.466 | 0.458 |
| Next.js Pages | 4.819 | 7.476 | 5,902 | 1.810 | 2.021 |
| Next.js App | 15.674 | 19.390 | 1,977 | 3.264 | 2.066 |
| React Router | 9.291 | 14.487 | 3,259 | 2.888 | 0.410 |
| TanStack Start | 2.504 | 4.011 | 11,563 | 0.566 | 0.827 |

Times are milliseconds at 32 clients. Direct Node and the default server split the HTML median wins 12 to 12. Node won 21 rounds at p95 and used less CPU. Standalone won all 24 at both percentiles. The preview finished sooner than either Next.js router, React Router and TanStack Start in all 24 rounds at both HTML percentiles. Document sizes and shipped scripts vary. The preview and alpha.18 had nearly identical median times for a single small SVG.

For the same live HTML, server CPU fell from 59 to 48.5 µs per request and summed RSS fell from 274 to 149 MiB versus alpha.18. Direct Node still won at one client. First response after process launch took 75.3 ms versus 69.3 ms on alpha.18. These are local results. Each preview has its own control run.

## API preview

**Default Vessel served 28% more live React pages per second than alpha.18.** The same 2,108-byte page at 32 clients finished in 0.841 ms at the median, down from 1.021 ms. The preview won all 24 rounds at p50 and 23 at p95. When clients cycled through 1,000 URLs, the preview won all 24 rounds at both percentiles.

The [full run](UPDATED.md) verified 12,404,871 timed responses across eight production configurations on Linux ARM64 in Docker. The first four numeric columns measure live HTML. JSON uses an 88-byte response at 32 clients. All latencies are in ms.

| Server | One client p50 | 32 clients p50 | 32 clients p95 | 32 clients req/s | JSON p50 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.123 | 0.841 | 1.609 | 33,862 | 0.576 |
| Vessel alpha.18 | 0.130 | 1.021 | 2.027 | 26,556 | 0.762 |
| Direct Node | 0.090 | 0.829 | 1.518 | 35,360 | 0.533 |
| Standalone | 0.110 | 0.671 | 1.067 | 44,418 | 0.471 |
| Next.js Pages | 0.214 | 4.862 | 7.582 | 5,849 | 1.803 |
| Next.js App | 0.583 | 15.986 | 19.270 | 1,964 | 3.167 |
| React Router | 0.336 | 9.239 | 14.559 | 3,254 | 2.881 |
| TanStack Start | 0.141 | 2.508 | 4.201 | 11,334 | 0.575 |

- **Less CPU and memory.** In the 32-client HTML test, total server CPU fell from 61.0 to 47.5 µs per request. Sampled resident memory fell from 276.1 to 150.4 MiB, summed across processes. Shared pages can count twice. The [role breakdown](UPDATED.md#process-costs-by-role) shows where the savings came from. The first complete response after starting the server took longer, 76.2 ms versus 70.7 ms.
- **Fresh JSON.** The preview improved median latency by 24% and p95 by 25% against alpha.18. It ran very close to TanStack Start at p50. The [paired handler experiment](../api/README.md) isolates the API work with a cookie-reading control. Both the earlier and the current preview carry the same npm version. The two catalog studies used different SDK hashes and their own alpha.18 controls.
- **Limits.** Direct Node used less CPU and won all 24 single-client HTML rounds against the preview at p50. At 32 clients the median wins split evenly. Standalone led at 32 clients with a narrower runtime. The 283-byte SVG still showed no advantage over alpha.18 (0.449 versus 0.446 ms). At an offered 500 reads per second, p95 was similar (3.271 versus 3.293 ms).
- **Scope.** The preview finished live HTML sooner than both Next.js routers, React Router and TanStack Start at p50 and p95 in all 24 rounds at 32 clients. The shared loader and view performed the same catalog work. Each framework generated its own document and scripts. Use these numbers for this workload on this machine.

All runs used the [same method](#what-the-comparison-measures). The API preview was staged at `b8e9c3e`. The input receipt and original trace digest are in the [updated tables](UPDATED.md#process-costs-by-role).

## First preview

**With 32 clients, Phase 1 served 31% more live React pages per second than alpha.18.** Median completion improved by 18%, p95 improved by 22% and server CPU per request fell by 24%. The preview beat alpha.18 at both p50 and p95 in all 24 rounds. These were live 2,108-byte documents with a new record ID on every request.

| Server | One client p50 | 32 clients p50 | 32 clients p95 | 32 clients req/s |
| --- | ---: | ---: | ---: | ---: |
| Vessel preview | 0.141 ms | 0.851 ms | 1.717 ms | 32,521 |
| Vessel alpha.18 | 0.144 ms | 1.042 ms | 2.215 ms | 24,806 |
| Direct Node | 0.097 ms | 0.869 ms | 1.626 ms | 32,367 |
| Standalone | 0.119 ms | 0.704 ms | 1.059 ms | 42,214 |
| Next.js Pages | 0.240 ms | 5.503 ms | 8.465 ms | 5,253 |
| Next.js App | 0.763 ms | 18.436 ms | 22.578 ms | 1,699 |
| React Router | 0.384 ms | 10.242 ms | 15.678 ms | 2,970 |
| TanStack Start | 0.146 ms | 2.631 ms | 4.674 ms | 10,712 |

### Where the first preview improved

**Live React at 32 clients.** Default Vessel had a lower median and p95 than both Next.js routers, React Router and TanStack Start in every round. The result held when cycling through 1,000 URLs. The document sizes differed, from 2,108 bytes on Vessel to 7,453 on Next.js App. This measures complete framework responses on this catalog. The [full results](RESULTS.md#first-response-and-variation) include the sizes, variation and startup times.

**What Blood adds.** The [process samples](RESULTS.md#process-costs-by-role) show that the old Node supervisor occupied 63.87 MiB after the first response. The new Blood listener and supervisor together took 2.22 MiB, about the size of the old listener alone. The Node renderer stayed near 70 MiB. Process launch to first response increased from 77.5 to 82.4 ms.

**Where the CPU went.** In the 32-client test, renderer time fell from 52 to 36 µs per request. The Blood process used 13.5 µs. Direct Node used 36.5 µs in total. Removing the old supervisor saved memory. Most of the measured CPU savings came from doing less work in the renderer.

**The tradeoff with direct Node.** At 32 clients the preview won 14 of 24 rounds at the median and 6 of 24 at p95. Throughput differed by less than 1%. A single client finished sooner with direct Node in all 24 rounds at the median. Standalone led at 32 clients but uses a [different runtime](../../../README.md#production-ownership) with a narrower application contract.

### Where the first preview's gains stopped

- At a scheduled 500 requests per second the preview and alpha.18 had almost identical p95 completion, 3.309 and 3.308 ms. The generator itself had a p95 dispatch delay of 2.657 and 2.675 ms. Measured from the actual send, p95 was 0.909 and 0.933 ms.
- For the 88-byte JSON endpoint, the preview finished in 0.770 ms at the median, compared with 0.792 on alpha.18, 0.579 on TanStack Start and 0.475 on standalone. Preview CPU rose from 52 to 57 µs per request.
- The 283-byte SVG took 0.461 ms at the median. Alpha.18 took 0.447, direct Node 0.417 and React Router 0.416 ms. Vessel won only eight of 24 rounds against alpha.18 for that SVG. This workload never used a validator. It measures different work from [avoiding a transfer with a 304](../archive/README.md).

## What the comparison measures

The Mac went to sleep during an earlier run. The Linux wall clock showed gaps of 638, 647 and 163 seconds during rounds 17, 23 and 24. All 11,771,205 timed responses in that attempt are excluded. A [clock check](../../../../bench/peers/clock.mjs) now compares the host’s wall and monotonic clocks across the run, with one second of tolerance. The check rejects any gap above 30 seconds or a backward step greater than 50 ms between a block’s expected finish and the next start. It includes the start and end of the series. Normal gaps cover warmup, server restarts and analysis of the previous block. Both complete studies passed the clock checks.

The [staging script](../../../../bench/peers/stage.mjs) checked [the launch input receipt](../../../../examples/docs/reports/evidence/input-receipt.json) against all 572 source files and verified 267 locked packages. It made a second copy of the Vessel app and changed the two copies to use alpha.18 and the private Phase 1 SDK. React and React DOM were 19.3.1 in every app. The shared loader and view, Next.js 16.5.3 App and Pages applications, React Router 8.5.5 Node adapter and TanStack Start 1.170.3 application stayed fixed.

- **Fresh work.** Every detail page ran the same loader. The client verified the requested slug, the order of all 12 titles and a new serial on every response. Each server produced its own document, scripts and headers. A fresh serial ruled out a cached page. All timed requests asked for identity encoding. The [gzip study](../gzip/README.md) measures compressed pages separately.
- **Six workloads.** Each server handled 10,000 detail pages at 32 clients, 2,000 at one client, 5,000 JSON responses, 5,000 identical SVGs, two seconds of cycling through 1,000 detail URLs and 1,200 scheduled reads at 500 per second. Each block had its own warmup. The rotating test includes the time to drain pending requests. The scheduled test uses up to 32 sockets and includes delays in sending. Its offered rate is fixed.
- **Production builds.** A single build served all rounds for each configuration. The direct Node adapter used the exact same output directory as default Vessel. Alpha.18 and standalone each built separately. Standalone used a bundled Blood and V8 executable with an empty PATH. The regular preview used a Blood listener and a Node renderer. The raw analyzer checked the identities and start times of those processes before and after each block.
- **Rotation.** Each server occupied each of the eight launch positions three times. Each workload occupied each of the six positions four times. All eight servers used the same workload order within each round. A separate pilot verified the setup, including the 97 numbered pages on every server. No pilot requests, warmups or initial readiness probes count toward the tables.
- **Scope.** The load driver and servers shared one Apple M4 Pro through Linux ARM64 in Docker. The [runner](../../../../bench/peers/run.sh) used a read-only image, temporary in-memory storage, Node 26.15.1 and loopback only. The study excludes TLS, public networks, databases and browser work. Differences in document sizes, framework features, CPU scheduling and the load generator affect the result. These are repeated observations on one machine. They cannot establish a universal ranking.

For timings, each block uses the nearest rank. The tables take the median across rounds, weighting each round equally. The [exact checker](../peers.mjs) validates all server and workload positions, launch versions, process snapshots and resource calculations in the compact report. The full analyzer also checks the digest and each 20-byte timing record. It cannot recover the response bodies. The [client](../../../../bench/http.mjs) checked those in memory during the run.

## Check the results

From the checkout root with Node 22.18 or later, these commands read the archived summaries without installing any dependencies.

```sh
node native/experiments/phase1/peers.mjs --latest
node native/experiments/phase1/peers.mjs --pressure
node native/experiments/phase1/peers.mjs --updated
node native/experiments/phase1/peers.mjs
node --test tests/delivery-report.test.mjs
```

For the current preview, build the SDK and stage with `8b44cb7`. Earlier runs used the [queue fix](../burst/README.md) built at `7341dca`, [API preview](../api/README.md#reproduce) or [first preview](../gzip/README.md#reproduce). Keep the preview and Linux ARM64 runtime in `.work/npm-release` with the manifest from `VESSEL_NPM_VERSION=0.2.0-alpha.19 npm run pack:npm -- --preview`. The staging script requires the exact SHA-512 values of both SDKs and the runtime. Later packages need a separate study.

Use an existing launch input directory or prepare one with the [launch staging instructions](../../../../bench/launch/README.md#run-another-production-comparison). Set `LAUNCH_INPUT` to the original directory containing `apps` and `bench`. The launch staging step may need the registry for missing dependencies. Stop after staging. The commands below only need local inputs, including the Docker image pinned in the runner. If the original directory has no toolchain, pass the framework lab path as the fourth argument to `stage.mjs`. Its optional fifth argument names a directory of additional tarballs to check against the locks.

```sh
out=$(mktemp -d "$PWD/.work/peers.XXXXXX")
node bench/peers/stage.mjs "$out/input" "$LAUNCH_INPUT" .work/vessel-react-0.2.0-alpha.18.tgz
sh bench/peers/run.sh "$out/input" "$out/pilot" pilot
sh bench/peers/run.sh "$out/input" "$out/study" study
```

Run one measurement at a time on a quiet machine. The [experiment patch](../../../../bench/peers/launch.patch) applies to fresh copies and leaves the launch scripts intact. The pilot and study build separately. Each output directory receives its inputs, host clock stamps, raw trace, launch and block CSV files and an analyzed `linux.json`. For a new run use the new report. To verify the archived figures, point `out` at the original study and input folders. The historical capture command below requires the original trace.

```sh
node native/experiments/phase1/peers.mjs --capture "$out/study" "$out/input" > "$out/replay.json.gz"
gzip -dc "$out/replay.json.gz" > "$out/replay.json"
gzip -dc native/experiments/phase1/peers/latest.json.gz | cmp - "$out/replay.json"
```

For the first preview, API preview or queue fix, substitute `summary.json.gz`, `updated.json.gz` or `pressure.json.gz` for `latest.json.gz`.
