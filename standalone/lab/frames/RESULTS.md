# Where the edit time goes

[Measurement details](README.md) · [Original development study](../../frameworks/results.html#dev-edit/paint/next)

These two tests made 1,080 verified changes in 1,000-page projects. Each test used 18 rounds with 10 changes per server visit. Only the pause between saves changes across schedules. Chrome 159.0.8154.113 waited for the new heading and two animation callbacks. It checked the existing search, selection count and document on every visit.

**Times are in milliseconds.** These measurements include the server, the browser and the measurement harness. They cannot identify when an external display actually changed. Every server uses Node for development. The standalone V8 executable is a production build option.

## Fixed pause between saves

[Measurements](../../evidence/bench/frames-repeat-02/summary.json) · [All saves](../../evidence/bench/frames-repeat-02/run.json). The DOM estimate gives the medians of the per-save lower and upper estimates. Total and both frame waits are medians. The p95 column covers the entire save. Each first save follows the initial hydration check.

| Development server | Total | p95 | First save | Later saves | Build | DOM estimate | Wait 1 | Wait 2 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 27.88 | 43.76 | 39.84 | 27.33 | 13.00 | 20.36–22.28 | 0.30 | 10.25 |
| Earlier server | 27.10 | 44.49 | 38.06 | 27.04 | 12.00 | 18.55–20.24 | 0.30 | 9.40 |
| Direct Node | 27.04 | 42.97 | 39.63 | 26.78 | 12.00 | 19.43–20.98 | 0.30 | 9.45 |

The next table uses arithmetic means. Other work covers the driver, filesystem notification, transport, UI update and any other time outside the recorded rebuild and frame waits. Rounding can affect the sum.

| Development server | Mean total | Rebuild | Other work | First frame wait | Second frame wait |
| --- | --- | --- | --- | --- | --- |
| Vessel | 33.25 | 12.83 | 9.10 | 1.11 | 10.21 |
| Earlier server | 31.98 | 12.11 | 8.87 | 1.29 | 9.71 |
| Direct Node | 31.37 | 12.36 | 8.49 | 0.89 | 9.64 |

Positive differences mean Vessel took longer. The first four numeric columns attribute the change in the mean. The paired column compares the two median edit times within each round, then takes the median difference. Wins count rounds with a shorter median on Vessel.

| Vessel minus | Mean total | Rebuild | Other work | Frame waits | Paired change | Wins |
| --- | --- | --- | --- | --- | --- | --- |
| Earlier server | +1.28 | +0.72 | +0.23 | +0.32 | -0.14 | 9/18 |
| Direct Node | +1.88 | +0.48 | +0.61 | +0.79 | +0.28 | 8/18 |

Each save has at least one logged update before the next edit. The rebuild column uses the first one. More than one message can arrive between saves. This table also counts cases where even the first log message arrived after Chrome returned the result.

| Development server | Saves | Build messages | Extra messages | Saves with multiple messages | First message after observation |
| --- | --- | --- | --- | --- | --- |
| Vessel | 180 | 180 | 0 | 0 | 0 |
| Earlier server | 180 | 180 | 0 | 0 | 0 |
| Direct Node | 180 | 180 | 0 | 0 | 0 |

## Variable pause between saves

[Measurements](../../evidence/bench/frames-varied-01/summary.json) · [All saves](../../evidence/bench/frames-varied-01/run.json). The DOM estimate gives the medians of the per-save lower and upper estimates. Total and both frame waits are medians. The p95 column covers the entire save. Each first save follows the initial hydration check.

| Development server | Total | p95 | First save | Later saves | Build | DOM estimate | Wait 1 | Wait 2 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 32.42 | 44.50 | 40.45 | 32.04 | 12.00 | 19.19–20.78 | 0.30 | 12.00 |
| Earlier server | 33.15 | 44.35 | 40.82 | 32.44 | 13.00 | 20.33–21.98 | 0.30 | 11.90 |
| Direct Node | 31.41 | 44.57 | 40.55 | 31.08 | 12.00 | 18.46–20.11 | 0.30 | 11.05 |

The next table uses arithmetic means. Other work covers the driver, filesystem notification, transport, UI update and any other time outside the recorded rebuild and frame waits. Rounding can affect the sum.

| Development server | Mean total | Rebuild | Other work | First frame wait | Second frame wait |
| --- | --- | --- | --- | --- | --- |
| Vessel | 32.61 | 12.08 | 8.74 | 0.92 | 10.87 |
| Earlier server | 33.39 | 12.56 | 9.02 | 0.99 | 10.81 |
| Direct Node | 31.40 | 11.89 | 8.39 | 0.81 | 10.30 |

Positive differences mean Vessel took longer. The first four numeric columns attribute the change in the mean. The paired column compares the two median edit times within each round, then takes the median difference. Wins count rounds with a shorter median on Vessel.

| Vessel minus | Mean total | Rebuild | Other work | Frame waits | Paired change | Wins |
| --- | --- | --- | --- | --- | --- | --- |
| Earlier server | -0.78 | -0.48 | -0.28 | -0.02 | -1.66 | 11/18 |
| Direct Node | +1.21 | +0.19 | +0.34 | +0.67 | +0.59 | 8/18 |

Each save has at least one logged update before the next edit. The rebuild column uses the first one. More than one message can arrive between saves. This table also counts cases where even the first log message arrived after Chrome returned the result.

| Development server | Saves | Build messages | Extra messages | Saves with multiple messages | First message after observation |
| --- | --- | --- | --- | --- | --- |
| Vessel | 180 | 180 | 0 | 0 | 0 |
| Earlier server | 180 | 180 | 0 | 0 | 0 |
| Direct Node | 180 | 180 | 0 | 0 | 0 |

## Initial run with ambiguous logs

The [first fixed-pause run](../../evidence/bench/frames-repeat-01/timeline.json) checked another 540 changes. The earlier server logged twelve rebuilds for ten saves in round nine. The [initial analysis](../../evidence/vessel/sources/frames-repeat-01/run.mjs.txt) refused to assign rebuild durations by position. We retain every browser observation and omit the server split for this run. Both runs above count messages between saves.

| Development server | Saves | Build messages | Median | p95 | Mean outside frames | Mean frame waits |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel | 180 | 180 | 26.93 | 44.20 | 21.22 | 10.76 |
| Earlier server | 180 | 182 | 26.79 | 43.52 | 21.42 | 9.89 |
| Direct Node | 180 | 180 | 26.75 | 43.36 | 20.37 | 10.19 |

The original [180-edit comparison](../../evidence/bench/vessel-devlarge-01/edits.json) remains unchanged. These instrumented observations have separate clocks, samples and denominators.
