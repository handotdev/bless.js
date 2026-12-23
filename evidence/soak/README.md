# Sustained operation

These runs check whether a process keeps working. Use the [matched trials](../../BENCHMARKS.md) to compare speed. Run `node tools/audit-soak.mjs` to reconstruct the six tables from raw samples and check the figures here.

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
| Local release · [Blood](alpha-1-r2/blood.json.gz) | 47,984 | 120 | 0 | 146.13 → 156.58 | 180.86 | 63 → 41 | 8.75 → 7.84 |
| Local release · [Node](alpha-1-r2/node.json.gz) | 48,000 | 120 | 0 | 95.50 → 118.20 | 123.14 | 26 → 18 | 7.19 → 7.43 |
<!-- /traffic -->

The [early run](alpha/run.json) used `5046cd0`. The [candidate](release/run.json) used `cbd42feb8b96`. The [review run](release-final/run.json) used runtime `193166262e80` with the earlier starter. The [first profiled repeat](alpha-1/run.json) paired that runtime with the new greeting. The [local release](alpha-1-r2/run.json) uses `fafdafb02594` and the generator that includes the root input fix. The driver waits for each batch, so pauses reduce the number of batches that fit into 600 seconds. Every attempted response is counted. The active descriptor column uses the last six qualifying windows.

### Where did the longest requests wait?

The review run overlapped other checks. In Blood’s slowest batch the cover image arrived in less than a millisecond and the seven other bodies finished close to 299 ms. In Node’s slowest batch all eight responses took about 1.8 seconds. The columns below use complete bodies and milliseconds. Each p95 and p99 uses every successful request in the run. Batch numbers start at zero. The last column spans the eight members of the batch containing the longest request.

<!-- outliers -->
| Run · engine | p95 | p99 | Bodies over 100 ms | Batches over 100 ms | Worst batch | Range in batch |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Review · Blood | 5.38 | 8.98 | 7 | 1 | 5637 | 0.73 – 299.37 |
| Review · Node | 5.20 | 7.88 | 64 | 8 | 5315 | 1797.51 – 1798.64 |
| Profiled · Blood | 6.88 | 9.92 | 0 | 0 | 56 | 1.83 – 23.86 |
| Profiled · Node | 6.94 | 9.59 | 0 | 0 | 4248 | 46.93 – 47.21 |
| Local release · Blood | 8.24 | 11.08 | 7 | 1 | 2211 | 1.51 – 186.83 |
| Local release · Node | 7.62 | 10.55 | 0 | 0 | 1033 | 1.70 – 34.40 |
<!-- /outliers -->

For both profiled runs I stopped other project traffic and captured the server timing headers for each request. Handler and private ingress values below are p95 / maximum in ms, sampled only where the server provided that timing. Static responses have no React handler. Direct Node has no private hop. A 20 ms timer in the load generator records callback gaps above 40 ms. This includes the generator’s own process measurements.

<!-- phase -->
| Run · engine | Timed handlers | Handler | Ingress | Timer gaps | Longest gap | Requests overlapping it |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Profiled · Blood | 41,993 | 1.32 / 18.88 | 4.45 / 21.79 | 4 | 267.66 | 0 |
| Profiled · Node | 42,000 | 1.17 / 11.83 | — | 2 | 40.60 | 0 |
| Local release · Blood | 41,986 | 1.58 / 16.51 | 4.81 / 175.97 | 3 | 217.32 | 0 |
| Local release · Node | 42,000 | 1.52 / 19.66 | — | 7 | 73.15 | 0 |
<!-- /phase -->

In the first profiled repeat, Blood’s longest driver gap fell between batches 100 and 101, around the first process snapshot. It does not belong in a response time. In batch 56 the private detail page took 23.86 ms, with 2.397 ms of reported ingress and a 0.357 ms handler. The missing-record request in that same batch took 22.41 ms, with 21.792 ms of ingress and a 0.089 ms handler. Two similar waits at the client can have very different traces.

All eight requests in Node’s batch 4248 in that repeat took about 47 ms. Even its longest timed handler took only 0.353 ms. The last response was the SVG, which has no handler measurement. Neither engine repeated a 100 ms delay in this first repeat. The cause of the earlier spikes remains open.

### Inside the slowest batches on the local release

Each group of columns describes one simultaneous batch of eight requests in milliseconds. For each engine, the batch is the one containing its longest request in the outlier table. The engines ran at different times. Read down each group to see which requests waited together.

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

The client clock includes time spent in the kernel, scheduling, queues and response transfer. Server phases account for only part of it. Ten minutes cannot establish a bound on long-term memory use.

### Did the renderer pause?

The [diagnostic collector](../../tools/pause.mjs) repeats the same workload with a [Node preload](../../tools/pause-watch.mjs) in the JavaScript server. It records a 10 ms timer when the interval exceeds 30 ms, garbage collection entries and the durations of three synchronous operations used by [local traces](../../packages/blessjs/src/trace.mjs). Those operations check a manifest, write a temporary file and rename it. It records times and CPU use without recording paths, headers, SQL or response contents. The extra clocks and wrapped calls can affect the process. These samples stay separate from release numbers.

The [calibration](pause-calibration/pause.json) deliberately blocks one measured write on each engine for 210 ms. It tests detection only. The longest request in Blood batch 44 overlapped that operation by 152.61 ms. Seven bodies took more than 100 ms. In Node batch 44 the overlap was 159.56 ms and eight bodies took more than 100 ms. The calibrated delay does not identify what happened during the earlier uninstrumented runs.

The [instrumented repeat](renderer-pause/run.json) then ran for another ten minutes per engine **with the delay off**. All 48,000 Blood responses and 48,008 Node responses passed. Neither had a response over 100 ms. The [overlap calculation](renderer-pause/pause.json) found no recorded timer gap, GC entry or measured file operation overlapping either engine’s longest request.

- [Blood renderer](renderer-pause/blood-events.json.gz) · The longest response was a 27.50 ms user API read. Its reported ingress was 23.49 ms. The longest callback interval was 30.31 ms. Across 6,000 writes, the median write took 0.85 ms and the maximum was 10.40 ms. The longest rename was 7.05 ms. The longest GC entry was 5.28 ms.
- [Direct Node](renderer-pause/node-events.json.gz) · The longest response was a 21.60 ms SVG. The longest callback interval was 33.83 ms. Across 6,001 writes, the median write took 0.85 ms and the maximum was 22.86 ms. The longest rename was 13.48 ms. The longest GC entry was 6.21 ms.

Those maxima come from different events. The original 187 ms wait did not recur. Its cause is unresolved. A future reproduction should record scheduling and disk activity on the affected host along with these clocks.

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

Each run below used the native listener and one tab. Sizes are MiB. In both 4,200-save runs, the driver asked Chrome to [collect garbage](https://chromedevtools.github.io/devtools-protocol/tot/HeapProfiler/#method-collectGarbage) every 25 saves and measured [used heap](https://chromedevtools.github.io/devtools-protocol/tot/Runtime/#method-getHeapUsage) afterwards. The other runs include memory the browser may later reclaim.

<!-- retention -->
| Run | Saves | Process RSS start → end | Chrome heap start → end | Final descriptors | Final files | Heap after reload |
| --- | ---: | --- | --- | ---: | ---: | ---: |
| [Prior candidate](edit-release.json) | 500 | 144.89 → 234.67 | 3.92 → 10.79 | 37 | 6 | — |
| [Longer candidate](edit-long.json) | 2,500 | 146.27 → 260.83 | 3.93 → 35.16 | 37 | 6 | — |
| [Exact undo and redo](edit-undo.json) | 500 | 144.86 → 245.88 | 3.94 → 10.10 | 37 | 6 | — |
| [Unique revisions](edit-final.json) | 2,500 | 145.06 → 263.84 | 3.93 → 35.37 | 37 | 6 | — |
| [After collection](edit-retained.json) | 4,200 | 146.14 → 290.41 | 3.10 → 43.03 | 37 | 6 | 3.30 |
| [Local release · undo](edit-r2-undo.json) | 500 | 145.45 → 237.13 | 3.93 → 9.97 | 35 | 6 | — |
| [Local release · collected](edit-r2-repeat.json) | 4,200 | 146.88 → 302.58 | 3.10 → 43.03 | 35 | 6 | 3.30 |
<!-- /retention -->

The first undo, unique revision and collected runs used runtime `193166262e80`. The final two runs used `fafdafb02594`. The undo test alternates exact source snapshots and renames both the field returned by the loader and its consumer. Both 4,200-save runs crossed the development registration history limit of 4,096 script names. All 169 collected snapshots in each run held one document, 34 DOM nodes and 176 listeners. The page retained its input and result. A full refresh reduced the collected heap to **3.30 MiB** in each run. The growth is consistent with module retention. The experiment does not attribute every byte. The final process-tree RSS measurements of 290.41 and 302.58 MiB exclude Chrome.

```sh
node tools/edit-soak.mjs local-undo 500 blood --undo
node tools/edit-soak.mjs local-unique 2500 blood
node tools/edit-soak.mjs local-retained 4200 blood --gc
```
