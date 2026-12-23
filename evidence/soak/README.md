# Sustained operation

These runs are longevity checks. Other development and browser checks overlapped parts of them. Use the [matched trials](../../BENCHMARKS.md) for comparisons.

## Mixed traffic

`node tools/soak.mjs --label=local-mixed --seconds=600` creates a disposable shop with the packed generator and runs each engine separately. The [alpha run](alpha/run.json) used the reviewed runtime at commit `5046cd0`. Its script records the source and package digests, per-process CPU, RSS and open descriptor samples, exact checks, durations and the raw file checksums. The Chromium edit runs below are separate.

Every 100 ms the driver asks for eight bodies at once, including a new cache key, anonymous and private detail HTML, navigation data, a saved and an empty session, the complete Blue Hour sleeve and a known missing item. Eight seeded cookie jars rotate. The driver also cancels a slow request roughly every five seconds. It checks content, privacy, status and engine and samples the process tree every ten seconds. The two windows in the table give medians of the first six and last six full samples. The final idle measurement follows 6.5 seconds without traffic.

| Engine | Checked | Cancels | Failures | First → last median RSS MiB | Peak sampled MiB | FDs active → idle | First → last window p95 ms |
| --- | ---: | ---: | ---: | --- | ---: | --- | --- |
| [Blood](alpha/blood.json.gz) | 47,976 | 120 | 0 | 145.34 → 141.95 | 163.00 | 63 → 41 | 8.67 → 8.10 |
| [Node](alpha/node.json.gz) | 48,000 | 120 | 0 | 104.66 → 107.23 | 113.66 | 26 → 18 | 3.42 → 4.57 |

Across all successful checks the slowest completion was 223.80 ms on Blood and 27.99 ms on Node. Neither process tree restarted. Descriptor medians stayed flat during both runs. The Node windows showed higher late latency. The experiment cannot isolate the cause. Ten minutes does not establish an indefinite memory bound.

## Edit retention

`node tools/edit-soak.mjs local-edits 500 blood` makes 500 distinct component and loader revisions under one browser session. Every revision must paint its own text, preserve the filter and show only Blue Hour. At each 25th revision a separate request must return the new loader version. The tool records Chrome heap and DOM counters, process snapshots and all checked elapsed times.

| Check | Files at start → end | Disk at 500 edits | Process tree RSS at 500 edits | After stop |
| --- | --- | ---: | ---: | --- |
| [Before](edit-baseline.json) | 6 → 506 | 824.61 KiB | 227.50 MiB | 3 metadata files |
| [With reference counting](edit-pruned.json) | 6 → 6 | 6.87 KiB | 228.55 MiB | 3 metadata files |

The improvement is removal of superseded files while outstanding requests keep their lazy dependencies. Node and browser ESM caches can retain modules by URL. Restart the dev process and refresh the tab if a very long session grows excessively. These polls use Playwright’s text observation. The main edit benchmark uses a separate repaint check.
