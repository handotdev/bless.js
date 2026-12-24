# What happens inside the development server

[Setup and limitations](README.md) · [Browser frame analysis](../frames/README.md) · [Unmodified release timings](../../frameworks/results.html#dev-edit/paint/prior)

Each number is in milliseconds. On the same Mac, three configurations start in a rotating order. Vessel and the earlier server use a Blood listener and a Node renderer. Direct Node uses the current Vessel package. The V8 standalone executable is absent during development. Chrome 159.0.8154.113 verifies every change.

## 100 pages

[Summary](../../evidence/bench/development-study-01/summary.json) · [Raw measurements](../../evidence/bench/development-study-01/run.json) · 18 visits per server and 540 verified saves. The first visit runs after installation. Later visits still use a new process and a clean output directory. Times below are medians except where noted.

| Server | First ready | Later ready | Ready | Fastest | Slowest | Activate route | First click |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 838.78 | 191.27 | 191.38 | 183.97 | 838.78 | 9.42 | 269.54 |
| Earlier server | 774.91 | 191.67 | 191.82 | 186.12 | 774.91 | 8.72 | 270.24 |
| Direct Node | 618.12 | 190.21 | 190.30 | 178.87 | 618.12 | 8.83 | 267.91 |

Outside, CLI, compiler, manifest and install add up to the mean time to ready, allowing for rounding. Ready to click includes loading the page, activating its route, hydration and a browser interaction.

| Server | Launches | Mean ready | Outside | CLI and imports | Compiler | Manifest | Install | Ready to click |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel · first | 1 | 838.78 | 31.78 | 295.41 | 227.87 | 14.21 | 269.50 | 84.26 |
| Vessel · later | 17 | 197.59 | 31.57 | 71.45 | 58.85 | 14.08 | 21.64 | 80.42 |
| Earlier server · first | 1 | 774.91 | 33.97 | 249.87 | 247.12 | 14.24 | 229.70 | 78.89 |
| Earlier server · later | 17 | 202.11 | 31.52 | 69.78 | 65.14 | 13.74 | 21.93 | 80.83 |
| Direct Node · first | 1 | 618.12 | 278.04 | 78.66 | 227.87 | 14.81 | 18.75 | 74.44 |
| Direct Node · later | 17 | 190.59 | 31.75 | 71.03 | 57.21 | 13.86 | 16.74 | 76.79 |

Largest single interval for each stage, in milliseconds. These maxima can come from different runs. Listener includes starting the native process and waiting for the port announcement. On direct Node the socket already listens before the native stage begins.

| Server | Imports | Bootstrap | Bundle | Runtime import | Listener | Outside |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel | 277.56 | 206.63 | 19.28 | 15.77 | 250.87 | 41.23 |
| Earlier server | 233.11 | 223.55 | 15.79 | 14.89 | 211.76 | 35.89 |
| Direct Node | 66.80 | 205.70 | 15.29 | 15.36 | 0.00 | 278.04 |

Builds count every completed rebuild. A save can emit more than one update. Compiler, manifest and install are means. Bundle alone is the portion of the compiler interval spent waiting for the two graphs to finish. The p95 describes this sample of updates.

| Server | Builds | Median | p95 | Mean | Compiler | Manifest | Install | Bundle alone |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 180 | 10.59 | 16.11 | 11.07 | 9.29 | 1.21 | 0.56 | 9.22 |
| Earlier server | 180 | 10.67 | 15.36 | 10.74 | 9.01 | 1.16 | 0.57 | 8.93 |
| Direct Node | 180 | 11.08 | 14.73 | 10.97 | 9.19 | 1.23 | 0.56 | 9.11 |

## 1,000 pages

[Summary](../../evidence/bench/development-large-01/summary.json) · [Raw measurements](../../evidence/bench/development-large-01/run.json) · 12 visits per server and 360 verified saves. The first visit runs after installation. Later visits still use a new process and a clean output directory. Times below are medians except where noted.

| Server | First ready | Later ready | Ready | Fastest | Slowest | Activate route | First click |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 896.04 | 232.72 | 233.51 | 219.23 | 896.04 | 10.23 | 317.00 |
| Earlier server | 748.62 | 230.06 | 230.15 | 223.94 | 748.62 | 10.40 | 305.41 |
| Direct Node | 511.42 | 224.20 | 225.38 | 218.46 | 511.42 | 9.80 | 303.38 |

Outside, CLI, compiler, manifest and install add up to the mean time to ready, allowing for rounding. Ready to click includes loading the page, activating its route, hydration and a browser interaction.

| Server | Launches | Mean ready | Outside | CLI and imports | Compiler | Manifest | Install | Ready to click |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel · first | 1 | 896.04 | 34.91 | 267.86 | 418.10 | 16.12 | 159.05 | 91.98 |
| Vessel · later | 11 | 240.65 | 33.24 | 71.97 | 96.75 | 15.12 | 23.56 | 78.56 |
| Earlier server · first | 1 | 748.62 | 95.91 | 240.40 | 267.91 | 15.20 | 129.20 | 88.04 |
| Earlier server · later | 11 | 232.79 | 31.95 | 70.37 | 92.38 | 14.95 | 23.14 | 75.76 |
| Direct Node · first | 1 | 511.42 | 274.96 | 74.24 | 111.46 | 28.36 | 22.40 | 87.37 |
| Direct Node · later | 11 | 231.14 | 32.09 | 69.73 | 95.81 | 15.29 | 18.22 | 78.94 |

Largest single interval for each stage, in milliseconds. These maxima can come from different runs. Listener includes starting the native process and waiting for the port announcement. On direct Node the socket already listens before the native stage begins.

| Server | Imports | Bootstrap | Bundle | Runtime import | Listener | Outside |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel | 251.56 | 362.73 | 17.99 | 15.44 | 116.57 | 45.89 |
| Earlier server | 224.04 | 214.34 | 16.17 | 14.95 | 111.65 | 95.91 |
| Direct Node | 57.70 | 66.21 | 19.99 | 19.53 | 0.00 | 274.96 |

Builds count every completed rebuild. A save can emit more than one update. Compiler, manifest and install are means. Bundle alone is the portion of the compiler interval spent waiting for the two graphs to finish. The p95 describes this sample of updates.

| Server | Builds | Median | p95 | Mean | Compiler | Manifest | Install | Bundle alone |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 120 | 12.43 | 15.64 | 12.19 | 9.30 | 1.94 | 0.95 | 9.02 |
| Earlier server | 120 | 12.06 | 17.17 | 12.12 | 9.19 | 1.93 | 1.00 | 8.91 |
| Direct Node | 120 | 12.25 | 16.76 | 12.23 | 9.62 | 1.89 | 0.72 | 9.35 |

The tests add timing calls and a short log line to each build. Use them to understand costs within the instrumented server. Use the release timings for comparisons with other frameworks.
