# Where the time goes at 1,000 pages

Two instrumented experiments break down [the 100- and 1,000-page comparisons](../../BENCHMARKS.md). Both run the archived framework in a new private directory. They compare their inputs against the measured production trials. Neither modifies a released file.

## Packaging a standalone app

The [build profiler](probe.mjs) inserts timers and counters in the installed compiler. It builds each size twice and checks that the complete signed executable and browser files match the original. Timings include the original build with its type check, a standalone link of the server application, and construction and signing of the executable. The launch of the Node CLI, setup, notices and recording metadata account for additional time.

The [standalone plugin](../../../packages/blessjs/src/standalone/bundle.mjs) asks [esbuild to resolve imports](https://esbuild.github.io/plugins/#resolve) and records which module led to each dependency. This lets an error inside an installed package identify a page. Concurrent resolution calls overlap. Adding their individual durations overstates their contribution to total build time. The elapsed time inside the entire link includes those calls, loading sources, generating a single script and minification.

These are [individual builds with the timers installed](../../evidence/bench/compiler-probe-01/run.json), in milliseconds. The link includes source reads and input checks. Packaging includes constructing the payload, writing the app and signing it.

| Pages | Build | Total | Ordinary build | Server link | Read and check sources | Package and sign |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 100 | Clean | 1,913 | 1,021 | 343 | 33 | 91 |
| 100 | Repeat | 2,343 | 1,245 | 412 | 37 | 116 |
| 1,000 | Clean | 8,224 | 2,717 | 5,015 | 147 | 222 |
| 1,000 | Repeat | 7,412 | 1,470 | 5,191 | 133 | 299 |

The 100-page build asked esbuild to resolve 443 paths from the plugin and had at most 104 in flight. At 1,000 pages there were 4,043 calls and as many as 1,004 in flight. Both sizes reproduced the measured executables exactly. The last two rows put most of the extra cost in linking server code. The main trial has more repetitions and does not include these probes.

## Preparing an ordinary Vessel server

The [startup profiler](start.mjs) builds the ordinary application before installing a timer immediately around [pinBuild](../../../packages/blessjs/src/manifest.mjs). Each launch gets a private directory of hard links to the release it started on. This lets a running server continue serving that release across a rebuild. The test checks the manifest inode, counts files and directories, requests a new record, validates the returned HTML and ID, and requires the private directory to disappear when the process exits.

Each size gets six launches per adapter in alternating order. The denominator is elapsed time from process launch until the server announces its address. That includes one small extra write to record the pinning time. The request and file count happen afterwards. This isolates one part of startup. For complete launch-to-click results use the original browser measurements.

[All 24 launches](../../evidence/bench/start-probe-01/run.json) used hard links for the manifest. Each row reports medians of six observations. The share is the median of six individual ratios.

| Pages | Launch | Files | Pin time, ms | Ready, ms | Share of startup |
| --- | --- | ---: | ---: | ---: | ---: |
| 100 | Direct Node | 219 | 85 | 153 | 56% |
| 100 | Blood + Node | 219 | 87 | 214 | 41% |
| 1,000 | Direct Node | 2,019 | 815 | 1,002 | 80% |
| 1,000 | Blood + Node | 2,019 | 847 | 1,098 | 77% |

A substantial part of the measured start advantage at 1,000 pages comes from changing the deployment format. These results say little about the relative time for a JS engine to start. A different way of publishing an immutable build could also benefit the two ordinary adapters.

## Run locally

Start in the Vessel checkout on Apple silicon with the project dependencies installed and the original standalone evidence and package archives present. Choose new labels for collection. The final two commands only check saved records.

```sh
node standalone/lab/compiler/probe.mjs my-build-profile
node standalone/lab/compiler/start.mjs my-start-profile
node standalone/lab/compiler/probe.mjs my-build-profile --check
node standalone/lab/compiler/start.mjs my-start-profile --check
```
