# Earlier comparison against the alpha.2 release

These measurements predate the routing update and parallel Mac host preparation. See the [current results](RESULTS.md) for the integrated framework.

The npm SDK shrank **98.46%**. The default starter needs **66.86% fewer compressed dependency bytes** on this Mac. A plain JSX page sent zero JavaScript. The 100-page interactive app compiled to the **same executable bytes** when given the same version label. The first standalone build now needs one external runtime, which can be prefetched.

This is a local comparison with the published `0.2.0-alpha.2` packages. The preview label `0.2.0-alpha.6` identifies a local build. Use [the package integrities](results/packages.json) to identify the exact bytes. See [reproduction steps and measurement definitions](README.md).

## What a new app downloads

| Compressed bytes | Alpha.2 | Preview |
| --- | ---: | ---: |
| Installer alone | 71,478 | 77,668 |
| `vessel-react` alone | 56,748,171 | 874,051 |
| Unique installed archives on Apple silicon including the SDK, React, TypeScript and other dependencies | 73,473,105 | 24,349,638 |
| Same archives plus one standalone target for this Mac | 73,473,105 | 41,643,054 |
| JavaScript on a direct production visit to `<h1>Hello</h1>` | 72,551 | 0 |

The installer is counted separately. Neither the starter nor the executable is under 1 MB. Both ordinary Blood and standalone delivered the literal page as 189 bytes of uncompressed HTML, down from 627. Pages with loaders, hooks, an interactive layout or code the compiler cannot prove safe keep hydration. The seven initial JavaScript files on the interactive test route matched byte for byte.

The optional runtime costs 17.29 MB for macOS ARM64, 18.89 MB for Linux ARM64 or 19.71 MB for Linux x64. In the final run, offline preparation from a local Mac archive into an empty runtime cache took 935 ms once. It took 543 ms in the earlier run. An online first build also pays for network transfer. Prefetch in CI to move this cost outside the build. The default starter uses TypeScript 7.1.2. Existing apps can stay on their own compiler.

## 100-page builds and browser edits

[Final study](results/final.json) on an Apple M4 Pro with Node.js 22.18.0, npm 10.9.3 and Chrome 159. The 96 builds included strict type checks, linking and signing with a prepared runtime. Each build row shows a median of 12 rounds per arm.

| Elapsed time | Alpha.2 | Preview | Faster preview rounds |
| --- | ---: | ---: | ---: |
| Clean standalone build | 1,520 ms | 1,214 ms | 10/12 |
| Unchanged build | 1,429 ms | 1,292 ms | 9/12 |
| Shared view edited | 1,510 ms | 1,271 ms | 11/12 |
| Original restored | 1,398 ms | 1,282 ms | 9/12 |

Chrome preserved the document, counter and search state across 480 saves. Each cell below covers 120 edits. The stopwatch includes two browser animation frames after the DOM changed. The DOM estimates are timing bounds, measured separately.

| Development timing | Alpha.2 | Preview |
| --- | ---: | ---: |
| Fixed intervals, median edit to paint | 44.77 ms | 44.66 ms |
| Fixed intervals, p95 | 61.96 ms | 61.85 ms |
| Varied intervals, median edit to paint | 50.16 ms | 49.33 ms |
| Varied intervals, p95 | 67.65 ms | 73.81 ms |
| Varied intervals, median DOM bounds | 21.70 to 23.19 ms | 18.86 to 20.41 ms |

The DOM moved earlier, but median paint time barely changed. The varied-interval tail was worse and has a small sample. Neither the 16 ms paint goal nor the 500 ms clean build goal was met.

## Fresh server rendering

All 480,000 timed requests in the final study passed response and freshness checks. At 32 clients the median throughput was effectively level. The one-client result was 5.1% lower.

| Standalone loopback | Alpha.2 | Preview |
| --- | ---: | ---: |
| 1 client, requests/s | 14,733 | 13,977 |
| 1 client, p95 completion | 77.0 µs | 80.6 µs |
| 32 clients, requests/s | 40,076 | 40,285 |
| 32 clients, p95 completion | 1.369 ms | 1.362 ms |

The host, routing table, embedded server and interactive JS have identical SHA-256 hashes across the two builds. The standalone files both occupy 48,561,584 bytes. Rebuilding the candidate in an isolated project with only the SDK package version set to alpha.2 produced the same SHA-256 for the entire signed executable as the published baseline build.

The [one-client crossover](results/control.json) checked another 360,000 fresh requests. All passed. Each of six launch orders ran twice. Median throughput was 12,805 requests/s for alpha.2, 12,993 for the preview and 13,307 for the byte-identical control. The preview and the control each beat the baseline in 6 of 12 rounds. The median of the preview's paired ratios was 0.987. The earlier 5% gap did not reproduce consistently. A small regression remains possible. There is no sound basis to claim a server speedup.

## Earlier run and limits

The [initial study](results/initial.json) used [an earlier candidate](results/initial-packages.json) with a small HTML rendering branch still in the embedded program. Its clean build medians were 1,150 and 869 ms. Its one-client medians were 14,394 and 13,890 requests/s. Its 32-client medians were 40,038 and 40,185 requests/s. Fixed-interval paint was 44.80 and 44.81 ms. Varied-interval paint was 49.63 and 45.81 ms.

The laptop was discharging and the two runs had different system loads. Compare paired arms within a run. This result supports a smaller default install and faster prepared builds on this machine. It cannot rank Vessel against other frameworks, predict a cold network install or establish native Linux x64 performance.
