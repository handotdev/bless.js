# Live React across eight production servers

[All results by workload](RESULTS.md) · [What changed in the renderer](../reads/README.md) · [Public pages and gzip](../gzip/README.md) · [Earlier browser test](../reads/CATALOG.md)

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

## Where the difference comes from

**Live React at 32 clients.** Default Vessel had a lower median and p95 than both Next.js routers, React Router and TanStack Start in every round. The result held when cycling through 1,000 URLs. The document sizes differed, from 2,108 bytes on Vessel to 7,453 on Next.js App. This measures complete framework responses on this catalog. The [full results](RESULTS.md#first-response-and-variation) include the sizes, variation and startup times.

**What Blood adds.** The [process samples](RESULTS.md#process-costs-by-role) show that the old Node supervisor occupied 63.87 MiB after the first response. The new Blood listener and supervisor together took 2.22 MiB, about the size of the old listener alone. The Node renderer stayed near 70 MiB. Process launch to first response increased from 77.5 to 82.4 ms.

**Where the CPU went.** In the 32-client test, renderer time fell from 52 to 36 µs per request. The Blood process used 13.5 µs. Direct Node used 36.5 µs in total. Removing the old supervisor saved memory. Most of the measured CPU savings came from doing less work in the renderer.

**The tradeoff with direct Node.** At 32 clients the preview won 14 of 24 rounds at the median and 6 of 24 at p95. Throughput differed by less than 1%. A single client finished sooner with direct Node in all 24 rounds at the median. Standalone led at 32 clients but uses a [different runtime](../../../README.md#production-ownership) with a narrower application contract.

## Where the gains stopped

- At a scheduled 500 requests per second the preview and alpha.18 had almost identical p95 completion, 3.309 and 3.308 ms. The generator itself had a p95 dispatch delay of 2.657 and 2.675 ms. Measured from the actual send, p95 was 0.909 and 0.933 ms.
- For the 88-byte JSON endpoint, the preview finished in 0.770 ms at the median, compared with 0.792 on alpha.18, 0.579 on TanStack Start and 0.475 on standalone. Preview CPU rose from 52 to 57 µs per request.
- The 283-byte SVG took 0.461 ms at the median. Alpha.18 took 0.447, direct Node 0.417 and React Router 0.416 ms. Vessel won only eight of 24 rounds against alpha.18 for that SVG. This workload never used a validator. It measures different work from [avoiding a transfer with a 304](../archive/README.md).

## What the comparison measures

The Mac went to sleep during an earlier run. The Linux wall clock showed gaps of 638, 647 and 163 seconds during rounds 17, 23 and 24. All 11,771,205 timed responses in that attempt are excluded. A [clock check](../../../../bench/peers/clock.mjs) now compares the host’s wall and monotonic clocks across the run, with one second of tolerance. The check rejects any gap above 30 seconds or a backward step greater than 50 ms between a block’s expected finish and the next start. It includes the start and end of the series. Normal gaps cover warmup, server restarts and analysis of the previous block. All 24 rounds below come from the second run.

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
node native/experiments/phase1/peers.mjs
node --test tests/delivery-report.test.mjs
```

For a new measurement, start from the private [Phase 1 package](../gzip/README.md#reproduce) and the alpha.18 control. Keep the preview and Linux ARM64 runtime in `.work/npm-release` with the manifest from `npm run pack:npm`. The staging script requires the exact SHA-512 values of both SDKs and the runtime. Later packages need a separate study.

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
gzip -dc native/experiments/phase1/peers/summary.json.gz | cmp - "$out/replay.json"
```
