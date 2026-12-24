# Searching 999 dynamic routes

[Design](README.md) · [Correctness checks](../../evidence/vessel/routes/index-proof-02.json) · [Separate release benchmark](../../frameworks/SCORECARD.md)

In the run with the indexed JavaScript control, the shipping Vessel server handled **1.68×** the direct Node throughput at 32 clients. It used 94.4% of the CPU time per response. These are paired medians. Both studies together checked 4,594,176 requests. No response failed.

Each study rotates four programs for 16 rounds on one Apple silicon Mac. The app includes 997 set pages, each with a region and a slug. The client requests every set 12 times per measured HTML block, validating both parameters, the specific page, a fresh ID and all tracks. One client uses one driving thread. For 32 clients, four threads use eight connections each. The API path uses a literal route. Columns labeled 1 and 32 give the client count.

Early, middle and late groups use sets 1–100, 449–548 and 898–997 in the [verified manifest order](compare.mjs). They occur throughout every block. Times are medians of block medians. The standalone responses omit a distinct routing field. Total completion also includes the client, server execution and loopback. An empty routing cell means no separate measurement.

## Packaged servers and the Blood experiment

[Summary](../../evidence/bench/index-study-01/summary.json) · [Raw blocks](../../evidence/bench/index-study-01/run.json) · 2,297,088 timed requests, 24 cold browser visits, 40.1% median host CPU and zero timed failures.

The release and index hosts use identical application bytes. Both run one V8 worker. The Node controls use the original package.

| Server | HTML/s · 1 | p95 ms · 1 | CPU µs · 1 | HTML/s · 32 | p95 ms · 32 | CPU µs · 32 | RSS MiB · 32 | JSON/s · 32 | Ready ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 10,922 | 0.098 | 53.2 | 42,093 | 0.913 | 45.9 | 78.4 | 105,261 | 12.86 |
| Vessel + index | 12,414 | 0.088 | 44.0 | 41,360 | 0.950 | 39.2 | 78.2 | 103,111 | 14.82 |
| Direct Node | 4,060 | 0.376 | 215.9 | 4,941 | 7.599 | 215.1 | 229.0 | 38,458 | 942.46 |
| Blood + Node | 9,162 | 0.124 | 77.1 | 27,480 | 1.952 | 67.1 | 320.8 | 46,905 | 1,001.17 |

Below, a positive rate change favors the Blood index. A negative p95 or CPU change favors it. Before and after split the throughput changes according to which host ran first in a round. CPU is server time per response.

| Index vs release | Rate change | Wins | Before | After | p95 change | Lower p95 | CPU change | Less CPU |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HTML · 1 | +12.1% | 16/16 | +13.4% | +11.3% | -10.5% | 16/16 | -18.3% | 16/16 |
| HTML · 32 | -1.3% | 4/16 | -0.1% | -2.1% | +1.4% | 3/16 | -14.6% | 16/16 |
| JSON · 32 | -0.2% | 7/16 | +1.2% | -2.1% | -2.7% | 10/16 | +0.1% | 8/16 |

These completion times group requests by where their rule appears in the table. The last three columns use the routing field in the response, when present.

| One client | Early µs | Middle µs | Late µs | Early route µs | Middle route µs | Late route µs |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel | 74.9 | 77.5 | 85.9 | — | — | — |
| Direct Node | 91.3 | 225.3 | 364.1 | 19.0 | 154.0 | 289.8 |
| Vessel + index | 68.8 | 68.6 | 68.9 | — | — | — |
| Blood + Node | 85.7 | 93.1 | 100.4 | 1.0 | 11.0 | 19.0 |

## A faster JavaScript control

[Summary](../../evidence/bench/index-js-study-01/summary.json) · [Raw blocks](../../evidence/bench/index-js-study-01/run.json) · 2,297,088 timed requests, 24 cold browser visits, 44.4% median host CPU and zero timed failures.

This run replaces the [direct Node route lookup](../../../packages/blessjs/src/match.mjs) with an [experimental JS index](compiled.mjs) after building in a new temporary project. The app and both standalone executables are byte-identical to the first study. The Blood adapter already receives a selected route ID. It still validates the chosen rule.

| Server | HTML/s · 1 | p95 ms · 1 | CPU µs · 1 | HTML/s · 32 | p95 ms · 32 | CPU µs · 32 | RSS MiB · 32 | JSON/s · 32 | Ready ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 11,108 | 0.097 | 54.5 | 42,009 | 0.945 | 46.0 | 78.3 | 102,256 | 12.83 |
| Vessel + index | 12,307 | 0.088 | 45.9 | 41,573 | 0.951 | 39.2 | 78.2 | 101,810 | 12.93 |
| Direct Node + JS index | 11,603 | 0.093 | 58.7 | 24,595 | 2.142 | 49.5 | 238.4 | 37,278 | 977.87 |
| Blood + Node | 9,330 | 0.124 | 77.4 | 27,476 | 1.937 | 68.0 | 314.9 | 45,918 | 1,031.02 |

Below, a positive rate change favors the Blood index. A negative p95 or CPU change favors it. Before and after split the throughput changes according to which host ran first in a round. CPU is server time per response.

| Index vs release | Rate change | Wins | Before | After | p95 change | Lower p95 | CPU change | Less CPU |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HTML · 1 | +13.2% | 16/16 | +11.7% | +14.7% | -11.5% | 16/16 | -18.4% | 16/16 |
| HTML · 32 | -1.2% | 5/16 | -0.6% | -2.1% | +2.1% | 4/16 | -14.9% | 16/16 |
| JSON · 32 | -1.3% | 7/16 | -1.3% | -0.1% | +2.8% | 7/16 | +0.5% | 6/16 |

These completion times group requests by where their rule appears in the table. The last three columns use the routing field in the response, when present.

| One client | Early µs | Middle µs | Late µs | Early route µs | Middle route µs | Late route µs |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel | 74.7 | 77.0 | 84.3 | — | — | — |
| Direct Node + JS index | 69.2 | 69.2 | 68.8 | 2.0 | 2.0 | 2.0 |
| Vessel + index | 69.6 | 69.2 | 69.0 | — | — | — |
| Blood + Node | 82.7 | 89.8 | 97.8 | 1.0 | 10.0 | 19.0 |

## Reproduction

Release executable e7282ff39fc00f4c901d50234fb82cc514540d780f5cf8151c9378acbf01721e. Experimental executable 46f29288cfa3eaf3289efe7912e390fc993b7544c9ed63ea368ef9863e51e4fe. Shared payload 76ffe4c2d0ef48e807aef26e046c8672f7e486018f548f4af92f1e8c2147b9e4. These experiments leave the packaged SDK and release scorecard intact.

Each study must be compared within its own rounds. See [how to reproduce](README.md). The [table generator](compare.mjs) checks both run hashes, the manifest order and the raw position samples.
