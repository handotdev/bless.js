# Sustained operation

These runs check whether a process keeps working. Use the [matched trials](../../BENCHMARKS.md) to compare speed. Run `node tools/audit-soak.mjs` to reconstruct seven tables of mixed traffic and edit retention from raw samples. The [separate timing probe](#did-the-renderer-pause) has its own replay commands.

## Mixed traffic

`node tools/soak.mjs --label=local-mixed --seconds=600 --profile` creates a disposable shop with the packed generator and runs each engine separately. [The script](../../tools/soak.mjs) records the source and package digests, per-process CPU, RSS and open descriptor samples, exact checks, durations and raw file checksums. The Chromium edit runs below are separate. `node tools/audit-soak.mjs` replays the checks on the recorded numbers.

Every 100 ms the driver asks for eight bodies at once, including a new cache key, anonymous and private detail HTML, navigation data, a saved and an empty session, the complete Blue Hour sleeve and a known missing item. Eight seeded cookie jars rotate. The driver also cancels a slow request roughly every five seconds. It checks content, privacy, status and engine and samples the process tree every ten seconds. The two windows in the table give nearest-rank medians of the first six and last six samples with at least 400 responses. The final idle measurement follows 6.5 seconds without traffic.

<!-- traffic -->
| Run · engine | Checked | Cancels | Failures | First → last median RSS MiB | Peak sampled MiB | FDs active → idle | First → last window p95 ms |
| --- | ---: | ---: | ---: | --- | ---: | --- | --- |
| Early · [Blood](alpha/blood.json.gz) | 47,976 | 120 | 0 | 145.34 → 141.95 | 163.00 | 63 → 41 | 8.67 → 8.10 |
| Early · [Node](alpha/node.json.gz) | 48,000 | 120 | 0 | 104.66 → 107.23 | 113.66 | 26 → 18 | 3.42 → 4.57 |
| Candidate · [Blood](release/blood.json.gz) | 48,000 | 120 | 0 | 146.56 → 149.59 | 178.31 | 63 → 41 | 4.30 → 4.38 |
| Candidate · [Node](release/node.json.gz) | 48,000 | 120 | 0 | 95.39 → 113.84 | 116.45 | 26 → 18 | 2.92 → 6.75 |
| Review · [Blood](release-final/blood.json.gz) | 47,968 | 120 | 0 | 144.47 → 148.88 | 167.58 | 63 → 41 | 2.78 → 2.33 |
| Review · [Node](release-final/node.json.gz) | 47,664 | 120 | 0 | 96.34 → 115.50 | 115.69 | 27 → 18 | 2.92 → 6.23 |
| Profiled · [Blood](alpha-1/blood.json.gz) | 47,992 | 120 | 0 | 146.89 → 155.38 | 183.88 | 63 → 41 | 6.82 → 6.18 |
| Profiled · [Node](alpha-1/node.json.gz) | 48,000 | 120 | 0 | 96.42 → 113.41 | 122.08 | 26 → 18 | 7.60 → 2.47 |
| Root watcher · [Blood](alpha-1-r2/blood.json.gz) | 47,984 | 120 | 0 | 146.13 → 156.58 | 180.86 | 63 → 41 | 8.75 → 7.84 |
| Root watcher · [Node](alpha-1-r2/node.json.gz) | 48,000 | 120 | 0 | 95.50 → 118.20 | 123.14 | 26 → 18 | 7.19 → 7.43 |
| Startup fix · [Blood](alpha-1-r3/blood.json.gz) | 47,984 | 120 | 0 | 132.91 → 141.17 | 162.73 | 63 → 41 | 8.40 → 9.27 |
| Startup fix · [Node](alpha-1-r3/node.json.gz) | 47,880 | 120 | 0 | 88.63 → 108.81 | 116.80 | 26 → 18 | 9.41 → 9.08 |
<!-- /traffic -->

The [early run](alpha/run.json) used `5046cd0`. The [candidate](release/run.json) used `cbd42feb8b96`. The [review run](release-final/run.json) used runtime `193166262e80` with the earlier starter. The [first profiled repeat](alpha-1/run.json) paired that runtime with the new greeting. The [root watcher](alpha-1-r2/run.json) uses `fafdafb02594`. The [startup fix](alpha-1-r3/run.json) uses `d3f75fd9e570`. The driver waits for each batch, so pauses reduce the number of batches that fit into 600 seconds. Every attempted response is counted. The active descriptor column uses the last six qualifying windows.

### Where did the longest requests wait?

The review run overlapped other checks. In Blood’s slowest batch the cover image arrived in less than a millisecond and the seven other bodies finished close to 299 ms. In Node’s slowest batch all eight responses took about 1.8 seconds. The columns below use complete bodies and milliseconds. Each p95 and p99 uses every successful request in the run. Batch numbers start at zero. The last column spans the eight members of the batch containing the longest request.

<!-- outliers -->
| Run · engine | p95 | p99 | Bodies over 100 ms | Batches over 100 ms | Worst batch | Range in batch |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Review · Blood | 5.38 | 8.98 | 7 | 1 | 5637 | 0.73 – 299.37 |
| Review · Node | 5.20 | 7.88 | 64 | 8 | 5315 | 1797.51 – 1798.64 |
| Profiled · Blood | 6.88 | 9.92 | 0 | 0 | 56 | 1.83 – 23.86 |
| Profiled · Node | 6.94 | 9.59 | 0 | 0 | 4248 | 46.93 – 47.21 |
| Root watcher · Blood | 8.24 | 11.08 | 7 | 1 | 2211 | 1.51 – 186.83 |
| Root watcher · Node | 7.62 | 10.55 | 0 | 0 | 1033 | 1.70 – 34.40 |
| Startup fix · Blood | 8.96 | 11.97 | 7 | 1 | 3417 | 0.39 – 171.48 |
| Startup fix · Node | 9.52 | 12.31 | 8 | 1 | 4480 | 1677.09 – 1679.15 |
<!-- /outliers -->

For each profiled run, other project traffic was stopped and the server timing headers captured for each request. Handler and private ingress values below are p95 / maximum in ms, sampled only where the server provided that timing. Static responses have no React handler. Direct Node has no private hop. A 20 ms timer in the load generator records callback gaps above 40 ms. This includes the generator’s own process measurements.

<!-- phase -->
| Run · engine | Timed handlers | Handler | Ingress | Timer gaps | Longest gap | Requests overlapping it |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Profiled · Blood | 41,993 | 1.32 / 18.88 | 4.45 / 21.79 | 4 | 267.66 | 0 |
| Profiled · Node | 42,000 | 1.17 / 11.83 | — | 2 | 40.60 | 0 |
| Root watcher · Blood | 41,986 | 1.58 / 16.51 | 4.81 / 175.97 | 3 | 217.32 | 0 |
| Root watcher · Node | 42,000 | 1.52 / 19.66 | — | 7 | 73.15 | 0 |
| Startup fix · Blood | 41,986 | 1.27 / 29.84 | 6.62 / 170.39 | 10 | 230.77 | 0 |
| Startup fix · Node | 41,895 | 1.47 / 30.92 | — | 9 | 60.06 | 0 |
<!-- /phase -->

In the first profiled repeat, Blood’s longest driver gap fell between batches 100 and 101, around the first process snapshot. It does not belong in a response time. In batch 56 the private detail page took 23.86 ms, with 2.397 ms of reported ingress and a 0.357 ms handler. The missing-record request in that same batch took 22.41 ms, with 21.792 ms of ingress and a 0.089 ms handler. Two similar waits at the client can have very different traces.

All eight requests in Node’s batch 4248 in that repeat took about 47 ms. Even its longest timed handler took only 0.353 ms. The last response was the SVG, which has no handler measurement. Neither engine repeated a 100 ms delay in this first repeat. The cause of the earlier spikes remains open.

### Inside the slowest batches on the local release

Each group of columns describes one simultaneous batch of eight requests in milliseconds. For each engine, the batch contains its longest request in the outlier table. The engines ran at different times. Read down each group to see which requests waited together.

**Before the startup fix** · [Root watcher](alpha-1-r2/run.json)

<!-- batch -->
| Request | Blood client | Blood ingress | Blood handler | Node client | Node handler |
| --- | ---: | ---: | ---: | ---: | ---: |
| filtered HTML | 176.616 | 171.590 | 1.798 | 34.402 | 0.421 |
| anonymous detail | 177.281 | 173.834 | 0.402 | 28.649 | 0.115 |
| cookie detail | 186.828 | 174.572 | 0.506 | 4.358 | 0.129 |
| data | 176.662 | 175.322 | 0.115 | 1.702 | 0.021 |
| user API | 186.093 | 175.455 | 0.407 | 1.769 | 0.128 |
| guest API | 186.235 | 175.933 | 0.120 | 1.835 | 0.039 |
| SVG | 1.514 | — | — | 2.040 | — |
| missing | 186.139 | 175.973 | 0.173 | 1.941 | 0.056 |
<!-- /batch -->

In Blood batch 2211 all seven dynamic requests spent 171.59–175.97 ms in ingress, the time from dispatch in Blood until the request event in Node. The static sleeve arrived in 1.51 ms. No gap above 40 ms on the load generator overlapped that batch. Direct Node’s longest request came in batch 1033. Its 0.421 ms handler accounts for only a small part of the 34.40 ms response. Neither the ingress stamp nor the client clock identifies the underlying cause of a wait.

**After the startup fix** · [Current packages](alpha-1-r3/run.json)

<!-- startupBatch -->
| Request | Blood client | Blood ingress | Blood handler | Node client | Node handler |
| --- | ---: | ---: | ---: | ---: | ---: |
| filtered HTML | 171.480 | 168.902 | 0.493 | 1677.092 | 2.004 |
| anonymous detail | 170.974 | 169.690 | 0.100 | 1677.984 | 0.572 |
| cookie detail | 170.998 | 169.878 | 0.184 | 1678.108 | 0.650 |
| data | 170.692 | 170.151 | 0.023 | 1677.161 | 0.093 |
| user API | 170.817 | 170.212 | 0.129 | 1677.633 | 0.218 |
| guest API | 170.857 | 170.381 | 0.033 | 1677.694 | 0.063 |
| SVG | 0.394 | — | — | 1679.148 | — |
| missing | 170.867 | 170.387 | 0.047 | 1677.869 | 0.113 |
<!-- /startupBatch -->

In Blood batch 3417, the same pattern appeared again. The static image finished in 0.39 ms. For all seven other responses, 168.90–170.39 ms had already elapsed between dispatch and Node’s request event. Each handler took under 0.50 ms. The longest response in the preceding batch took 5.08 ms and the longest in the next took 2.12 ms. No client timer gap above 40 ms overlapped the slow batch.

On direct Node, all eight bodies in batch 4480 took **1.677–1.679 seconds**, including the SVG. No measured handler in that batch took more than 2.01 ms. The preceding batch completed in 8.79 ms and the one after in 2.78 ms. No client timer gap over 40 ms overlapped the affected requests. This driver starts a new batch only when the previous one has completed, so this stall also reduced the number of requests it could start.

The client clock includes time spent in the kernel, scheduling, queues and response transfer. Server phases account for only part of it. Ten minutes cannot establish a bound on long-term memory use.

### Did the renderer pause?

The [diagnostic collector](../../tools/pause.mjs) repeats the same workload with a [Node preload](../../tools/pause-watch.mjs) in the JavaScript server. It records a 10 ms timer when the interval exceeds 30 ms, garbage collection entries and the durations of three synchronous operations used by [local traces](../../packages/blessjs/src/trace.mjs). Those operations check a manifest, write a temporary file and rename it. It records times and CPU use without recording paths, headers, SQL or response contents. The extra clocks and wrapped calls can affect the process. These samples stay separate from release numbers.

The [first calibration](pause-calibration/pause.json) on the root watcher deliberately blocked one measured write on each engine for 210 ms. It tested detection only. The longest request in Blood batch 44 overlapped that operation by 152.61 ms. Seven bodies took more than 100 ms. In Node batch 44 the overlap was 159.56 ms and eight bodies took more than 100 ms. The calibrated delay does not identify what happened during the earlier uninstrumented runs.

The [root watcher repeat](renderer-pause/run.json) then ran for another ten minutes per engine **with the delay off**. All 48,000 Blood responses and 48,008 Node responses passed. Neither had a response over 100 ms. The [overlap calculation](renderer-pause/pause.json) found no recorded timer gap, GC entry or measured file operation overlapping either engine’s longest request.

- [Blood renderer](renderer-pause/blood-events.json.gz) · The longest response was a 27.50 ms user API read. Its reported ingress was 23.49 ms. The longest callback interval was 30.31 ms. Across 6,000 writes, the median write took 0.85 ms and the maximum was 10.40 ms. The longest rename was 7.05 ms. The longest GC entry was 5.28 ms.
- [Direct Node](renderer-pause/node-events.json.gz) · The longest response was a 21.60 ms SVG. The longest callback interval was 33.83 ms. Across 6,001 writes, the median write took 0.85 ms and the maximum was 22.86 ms. The longest rename was 13.48 ms. The longest GC entry was 6.21 ms.

Those maxima come from different events. The 187 ms wait did not recur in that run.

**After the startup fix** · The [new calibration](pause-calibration-r3/pause.json) inserted the same 210 ms pause. Seven Blood responses and eight on direct Node crossed 100 ms in batch 44. The longest responses overlapped the blocked write by 149.31 and 148.60 ms respectively. These 1,904 calibration responses are separate from the ordinary traffic and the follow-up.

The [current repeat](renderer-pause-r3/run.json) ran the same packages for ten minutes per engine with the delay disabled. It passed **96,000 responses** and 240 intentional cancellations. No response took over 100 ms. Both longest requests were filtered HTML.

| Engine | Longest response | Handler | Largest timer overlap | Trace writes | Maximum write | Longest GC |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Blood renderer](renderer-pause-r3/blood-events.json.gz) | 31.66 ms | 1.77 ms | 30.37 ms | 6,000 | 17.84 ms | 4.32 ms |
| [Direct Node](renderer-pause-r3/node-events.json.gz) | 65.49 ms | 27.60 ms | 40.51 ms | 5,999 | 20.35 ms | 7.41 ms |

The [overlap calculation](renderer-pause-r3/pause.json) found no measured file operation or garbage collection overlapping either longest request. A gap between timer callbacks can include ordinary application work. The 171 ms and 1.68 s stalls remain unexplained. If either recurs, compare process scheduling and disk activity on the affected host with these clocks.

The collector uses Node 22.18.0’s [module preload](https://nodejs.org/download/release/v22.18.0/docs/api/cli.html#--importmodule), [built-in ESM bindings](https://nodejs.org/download/release/v22.18.0/docs/api/module.html#modulesyncbuiltinesmexports), [GC entries](https://nodejs.org/download/release/v22.18.0/docs/api/perf_hooks.html#garbage-collection-gc-details) and [monotonic clock](https://nodejs.org/download/release/v22.18.0/docs/api/process.html#processhrtimebigint). The two processes each record a time origin before comparing intervals on the same host. Timer gaps are entire periods between callbacks. Overlaps describe intervals that coincide. They do not partition a request into independent causes.

To repeat both experiments, use unused labels. The calibration inserts a wait. Collection leaves that branch off. Auditing replays both sets of samples offline.

```sh
node tools/pause.mjs local-calibration calibrate
node tools/pause.mjs local-calibration audit
node tools/pause.mjs local-pause collect
node tools/pause.mjs local-pause audit
```

## Edit retention

`node tools/edit-soak.mjs local-edits 500 blood` makes 500 distinct component and loader revisions under one browser session. Every revision must paint its own text, preserve the filter and show only Blue Hour. At each 25th revision a separate request must return the new loader version. The tool records Chrome heap and DOM counters, process snapshots and all checked elapsed times.

<!-- disk -->
| Check | Files at start → end | Disk at 500 edits | Process tree RSS at 500 edits | After stop |
| --- | --- | ---: | ---: | --- |
| [Before](edit-baseline.json) | 6 → 506 | 824.61 KiB | 227.50 MiB | 3 metadata files |
| [With reference counting](edit-pruned.json) | 6 → 6 | 6.87 KiB | 228.55 MiB | 3 metadata files |
<!-- /disk -->

The improvement is removal of superseded files while outstanding requests keep their lazy dependencies. Node and browser ESM caches can retain modules by URL. Restart the dev process and refresh the tab if a very long session grows excessively. These polls use Playwright’s text observation. The main edit benchmark uses a separate repaint check.

The [first attempt on the revised packages](edit-r2.json) stopped during sample 2,950. The browser had accepted that edit, but the driver listed a temporary trace file just before a rename and failed to read its size. The last complete sample was 2,925. None of this run contributes to the completed figures. The [revised sampler](../../tools/measure-files.mjs) retries the entire inventory if a name disappears or the list changes. Five consecutive failures stop the run. The [tests](../../tests/measure-files.test.mjs) also verify that access failures propagate immediately.

### How much stays alive?

Each run below used the native listener and one tab. Sizes are MiB. In all three 4,200-save runs, the driver asked Chrome to [collect garbage](https://chromedevtools.github.io/devtools-protocol/tot/HeapProfiler/#method-collectGarbage) every 25 saves and measured [used heap](https://chromedevtools.github.io/devtools-protocol/tot/Runtime/#method-getHeapUsage) afterwards. The other runs include memory the browser may later reclaim.

<!-- retention -->
| Run | Saves | Process RSS start → end | Chrome heap start → end | Final descriptors | Final files | Heap after reload |
| --- | ---: | --- | --- | ---: | ---: | ---: |
| [Prior candidate](edit-release.json) | 500 | 144.89 → 234.67 | 3.92 → 10.79 | 37 | 6 | — |
| [Longer candidate](edit-long.json) | 2,500 | 146.27 → 260.83 | 3.93 → 35.16 | 37 | 6 | — |
| [Exact undo and redo](edit-undo.json) | 500 | 144.86 → 245.88 | 3.94 → 10.10 | 37 | 6 | — |
| [Unique revisions](edit-final.json) | 2,500 | 145.06 → 263.84 | 3.93 → 35.37 | 37 | 6 | — |
| [After collection](edit-retained.json) | 4,200 | 146.14 → 290.41 | 3.10 → 43.03 | 37 | 6 | 3.30 |
| [Root watcher · undo](edit-r2-undo.json) | 500 | 145.45 → 237.13 | 3.93 → 9.97 | 35 | 6 | — |
| [Root watcher · collected](edit-r2-repeat.json) | 4,200 | 146.88 → 302.58 | 3.10 → 43.03 | 35 | 6 | 3.30 |
| [Startup fix · undo](edit-r3-undo.json) | 500 | 147.34 → 245.92 | 3.91 → 10.48 | 37 | 6 | — |
| [Startup fix · collected](edit-r3-repeat.json) | 4,200 | 145.61 → 276.22 | 3.10 → 43.03 | 37 | 6 | 3.30 |
<!-- /retention -->

The first undo, unique revision and collected runs used runtime `193166262e80`. The root watcher used `fafdafb02594` and the startup fix used `d3f75fd9e570`. Each undo test alternates exact source snapshots and renames both the field returned by the loader and its consumer.

All three 4,200-save runs crossed the development registration history limit of 4,096 script names. The 169 collected snapshots in each run held one document, 34 DOM nodes and 176 listeners. The page kept its input and its result. On the latest run, all file samples succeeded on their first attempt. The final server process tree used 276.22 MiB, excluding Chrome. Across the three runs the browser’s collected heap grew to **43.03 MiB** and returned to **3.30 MiB** on a full refresh. The growth is consistent with module retention. The experiment does not attribute every byte.

```sh
node tools/edit-soak.mjs local-undo 500 blood --undo
node tools/edit-soak.mjs local-unique 2500 blood
node tools/edit-soak.mjs local-retained 4200 blood --gc
```
