# Sustained operation

These runs check whether a process keeps working. Use the [matched trials](../../BENCHMARKS.md) to compare speed. Run `node tools/audit-soak.mjs` to reconstruct the five tables from raw samples and check the figures here.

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
<!-- /traffic -->

The [early run](alpha/run.json) used `5046cd0`. The [candidate](release/run.json) used `cbd42feb8b96`. The [review run](release-final/run.json) used the final runtime `193166262e80` with the earlier greeting. The [profiled repeat](alpha-1/run.json) used both final tarballs. The driver waits for each batch, so pauses reduce the number of batches that fit into 600 seconds. Every attempted response is counted. The active descriptor column uses the last six qualifying windows.

### Where did the longest requests wait?

The review run overlapped other checks. In Blood’s slowest batch the cover image arrived in less than a millisecond and the seven other bodies finished close to 299 ms. In Node’s slowest batch all eight responses took about 1.8 seconds. The columns below use complete bodies and milliseconds. Each p95 and p99 uses every successful request in the run. Batch numbers start at zero. The last column spans the eight members of the batch containing the longest request.

<!-- outliers -->
| Run · engine | p95 | p99 | Bodies over 100 ms | Batches over 100 ms | Worst batch | Range in batch |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Review · Blood | 5.38 | 8.98 | 7 | 1 | 5637 | 0.73 – 299.37 |
| Review · Node | 5.20 | 7.88 | 64 | 8 | 5315 | 1797.51 – 1798.64 |
| Profiled · Blood | 6.88 | 9.92 | 0 | 0 | 56 | 1.83 – 23.86 |
| Profiled · Node | 6.94 | 9.59 | 0 | 0 | 4248 | 46.93 – 47.21 |
<!-- /outliers -->

For the repeat I stopped other project traffic and captured the server timing headers for each request. Handler and private ingress values below are p95 / maximum in ms, sampled only where the server provided that timing. Static responses have no React handler. Direct Node has no private hop. A 20 ms timer in the load generator records callback gaps above 40 ms. This includes the generator’s own process measurements.

<!-- phase -->
| Engine | Timed handlers | Handler | Ingress | Timer gaps | Longest gap | Requests overlapping it |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Blood | 41,993 | 1.32 / 18.88 | 4.45 / 21.79 | 4 | 267.66 | 0 |
| Node | 42,000 | 1.17 / 11.83 | — | 2 | 40.60 | 0 |
<!-- /phase -->

Blood’s longest driver gap fell between batches 100 and 101, around the first process snapshot. It does not belong in a response time. In batch 56 the private detail page took 23.86 ms, with 2.397 ms of reported ingress and a 0.357 ms handler. The missing-record request in that same batch took 22.41 ms, with 21.792 ms of ingress and a 0.089 ms handler. Two similar waits at the client can have very different traces.

All eight requests in Node’s batch 4248 took about 47 ms. Even its longest timed handler took only 0.353 ms. The last response was the SVG, which has no handler measurement. Neither engine repeated a 100 ms delay. No process restarted in either run. The earlier spikes remain unexplained.

These maxima can come from different requests. The clocks do not separate all client, kernel, queueing and response transfer costs. Ten minutes cannot establish a bound on long-term memory use.

## Edit retention

`node tools/edit-soak.mjs local-edits 500 blood` makes 500 distinct component and loader revisions under one browser session. Every revision must paint its own text, preserve the filter and show only Blue Hour. At each 25th revision a separate request must return the new loader version. The tool records Chrome heap and DOM counters, process snapshots and all checked elapsed times.

<!-- disk -->
| Check | Files at start → end | Disk at 500 edits | Process tree RSS at 500 edits | After stop |
| --- | --- | ---: | ---: | --- |
| [Before](edit-baseline.json) | 6 → 506 | 824.61 KiB | 227.50 MiB | 3 metadata files |
| [With reference counting](edit-pruned.json) | 6 → 6 | 6.87 KiB | 228.55 MiB | 3 metadata files |
<!-- /disk -->

The improvement is removal of superseded files while outstanding requests keep their lazy dependencies. Node and browser ESM caches can retain modules by URL. Restart the dev process and refresh the tab if a very long session grows excessively. These polls use Playwright’s text observation. The main edit benchmark uses a separate repaint check.

### How much stays alive?

Each run below used the native listener and one tab. Sizes are MiB. The first four Chrome readings include memory the browser may later reclaim. In the final run, the driver asked Chrome to [collect garbage](https://chromedevtools.github.io/devtools-protocol/tot/HeapProfiler/#method-collectGarbage) every 25 saves and measured [used heap](https://chromedevtools.github.io/devtools-protocol/tot/Runtime/#method-getHeapUsage) afterwards.

<!-- retention -->
| Run | Saves | Process RSS start → end | Chrome heap start → end | Final descriptors | Final files |
| --- | ---: | --- | --- | ---: | ---: |
| [Prior candidate](edit-release.json) | 500 | 144.89 → 234.67 | 3.92 → 10.79 | 37 | 6 |
| [Longer candidate](edit-long.json) | 2,500 | 146.27 → 260.83 | 3.93 → 35.16 | 37 | 6 |
| [Exact undo and redo](edit-undo.json) | 500 | 144.86 → 245.88 | 3.94 → 10.10 | 37 | 6 |
| [Unique revisions](edit-final.json) | 2,500 | 145.06 → 263.84 | 3.93 → 35.37 | 37 | 6 |
| [After collection](edit-retained.json) | 4,200 | 146.14 → 290.41 | 3.10 → 43.03 | 37 | 6 |
<!-- /retention -->

The last three used runtime `193166262e80`. The undo run alternates exact source snapshots and renames both the field returned by the loader and its consumer. The 4,200-save run crosses the development registration history limit of 4,096 script names. All 169 collected snapshots held one document, 34 DOM nodes and 176 listeners. The page retained its input and result. A full refresh reduced the collected heap to **3.30 MiB**. The growth is consistent with module retention. The experiment does not attribute every byte. The 290.41 MiB server-side figure is a process-tree RSS sum, separate from Chrome.

```sh
node tools/edit-soak.mjs local-undo 500 blood --undo
node tools/edit-soak.mjs local-unique 2500 blood
node tools/edit-soak.mjs local-retained 4200 blood --gc
```
