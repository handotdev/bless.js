# Does deferring a write when work is queued help?

[Implementation and tests](README.md) · [Worker timing](../latency/RESULTS.md) · [Release benchmarks](../../frameworks/SCORECARD.md)

Each system ran 18 interleaved rounds at 10,000 requests per block, with 1,024 warmups. One connection used one load thread. The 32-connection test used four independent load threads. All servers used a single application worker. All 6,480,000 timed requests passed. Static files use the same Blood path in both executables and provide a control.

Percentage changes are medians of same-round ratios. Higher throughput and lower latency or CPU are better. First and second report the change in throughput when the experiment ran before or after the release. Omit one shows the range after leaving out each round. Absolute latency percentiles are medians of per-block percentiles. The clocks cover full request completion.

## macOS arm64

[3,240,000 responses](../../evidence/bench/backlog-mac-study-01/summary.json) · [Raw blocks](../../evidence/bench/backlog-mac-study-01/run.json) · [Execution checks](../../evidence/vessel/backlog/backlog-check-01/darwin-arm64.json)

Median CPU utilization during the timed blocks was 47.0%. The client and servers shared the Mac.

### Queue-aware write versus release

| Route | Clients | Throughput | Wins | p95 | Lower p95 | CPU | Lower CPU | First | Second | Omit one |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fresh HTML | 1 | +4.5% | 12/18 | -3.9% | 13/18 | +1.5% | 6/18 | +4.9% | +4.2% | +4.2% to +4.7% |
| Fresh HTML | 32 | +1.0% | 11/18 | +0.5% | 8/18 | -0.2% | 10/18 | -0.1% | +1.3% | +0.6% to +1.3% |
| Fresh JSON | 1 | +4.1% | 15/18 | -3.3% | 12/18 | +4.0% | 4/18 | +4.1% | +4.1% | +4.1% to +4.1% |
| Fresh JSON | 32 | +1.5% | 10/18 | -2.5% | 10/18 | +0.4% | 8/18 | +3.2% | +1.3% | +1.3% to +1.7% |
| Static SVG | 1 | +0.2% | 10/18 | +1.7% | 8/18 | +1.0% | 8/18 | +0.4% | -0.0% | +0.0% to +0.4% |
| Static SVG | 32 | -1.1% | 7/18 | +1.4% | 7/18 | -0.4% | 10/18 | -0.7% | -1.7% | -1.4% to -0.9% |

### Both versus direct Node

| Route | Clients | Release vs Node | Wins | Queue-aware vs Node | Wins | p95 vs Node | CPU vs Node |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fresh HTML | 1 | +6.6% | 14/18 | +10.8% | 15/18 | -15.0% | -20.5% |
| Fresh HTML | 32 | +83.7% | 18/18 | +85.5% | 18/18 | -58.6% | -27.6% |
| Fresh JSON | 1 | +7.7% | 15/18 | +10.9% | 17/18 | -12.1% | -33.6% |
| Fresh JSON | 32 | +152.9% | 18/18 | +154.9% | 18/18 | -62.1% | -46.9% |
| Static SVG | 1 | +30.8% | 17/18 | +32.4% | 17/18 | -22.2% | -66.6% |
| Static SVG | 32 | +42.4% | 18/18 | +42.4% | 18/18 | -26.9% | -59.5% |

### Absolute medians

| Route | Clients | Process | req/s | p50 µs | p95 µs | p99 µs | CPU µs/req | MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fresh HTML | 1 | Release | 13,386 | 63.40 | 81.98 | 117.92 | 42.65 | 45.8 |
| Fresh HTML | 1 | Queue-aware write | 13,678 | 61.37 | 77.52 | 107.19 | 43.55 | 46.2 |
| Fresh HTML | 1 | Direct Node | 12,458 | 65.15 | 92.31 | 185.66 | 57.76 | 181.2 |
| Fresh HTML | 32 | Release | 46,518 | 639.06 | 863.81 | 1,016.77 | 38.49 | 47.7 |
| Fresh HTML | 32 | Queue-aware write | 46,663 | 638.45 | 866.89 | 1,060.60 | 38.47 | 47.3 |
| Fresh HTML | 32 | Direct Node | 25,258 | 1,072.79 | 2,084.94 | 2,870.19 | 52.80 | 178.5 |
| Fresh JSON | 1 | Release | 17,489 | 50.63 | 64.09 | 91.37 | 27.12 | 48.0 |
| Fresh JSON | 1 | Queue-aware write | 18,371 | 48.06 | 61.71 | 84.67 | 28.36 | 47.8 |
| Fresh JSON | 1 | Direct Node | 16,406 | 52.29 | 69.90 | 113.83 | 42.24 | 183.3 |
| Fresh JSON | 32 | Release | 96,858 | 288.31 | 540.31 | 757.75 | 19.28 | 48.0 |
| Fresh JSON | 32 | Queue-aware write | 97,752 | 288.79 | 550.33 | 753.40 | 19.41 | 47.9 |
| Fresh JSON | 32 | Direct Node | 38,530 | 673.31 | 1,477.58 | 2,327.56 | 36.71 | 184.4 |
| Static SVG | 1 | Release | 28,314 | 30.96 | 38.66 | 52.48 | 6.85 | 46.4 |
| Static SVG | 1 | Queue-aware write | 28,468 | 30.77 | 38.17 | 49.09 | 6.83 | 46.0 |
| Static SVG | 1 | Direct Node | 21,771 | 41.11 | 50.48 | 66.33 | 20.97 | 175.3 |
| Static SVG | 32 | Release | 107,372 | 237.08 | 503.38 | 673.75 | 6.92 | 43.1 |
| Static SVG | 32 | Queue-aware write | 106,204 | 238.08 | 514.36 | 699.71 | 7.07 | 43.1 |
| Static SVG | 32 | Direct Node | 75,475 | 355.57 | 714.93 | 891.96 | 17.26 | 175.4 |

The release executable was `c993423af9a43690ea2f301b53cf19bfdedc5e1d5a1402dc9b4daf6e694cf8fa`. The experimental executable was `432c1655df2dfe8faa86b4f9269f297c8fb320d057cc2c893089059a8996ac05`. Their application payloads shared SHA-256 `91464372c6ce34131562468f742c3eec644dda26d836e15b2788bf473034e23d`.

## Linux arm64 VM

[3,240,000 responses](../../evidence/bench/backlog-linux-study-01/summary.json) · [Raw blocks](../../evidence/bench/backlog-linux-study-01/run.json) · [Execution checks](../../evidence/vessel/backlog/backlog-check-01/linux-arm64.json)

Median CPU utilization during the timed blocks was 13.9%. Host utilization averaged 35.0%. The guest ran without external networking.

### Queue-aware write versus release

| Route | Clients | Throughput | Wins | p95 | Lower p95 | CPU | Lower CPU | First | Second | Omit one |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fresh HTML | 1 | +15.3% | 16/18 | -10.4% | 15/18 | -2.0% | 11/18 | +15.5% | +13.8% | +15.1% to +15.5% |
| Fresh HTML | 32 | -0.3% | 9/18 | +1.2% | 5/18 | +1.2% | 5/18 | +0.3% | -1.4% | -0.6% to +0.0% |
| Fresh JSON | 1 | +28.3% | 18/18 | -12.6% | 14/18 | -5.9% | 13/18 | +28.8% | +26.0% | +28.3% to +28.4% |
| Fresh JSON | 32 | +0.6% | 10/18 | -3.8% | 10/18 | -5.3% | 10/18 | -0.3% | +1.3% | +0.4% to +0.7% |
| Static SVG | 1 | -1.9% | 8/18 | +0.4% | 8/18 | +0.0% | 8/18 | -2.6% | -1.7% | -2.0% to -1.7% |
| Static SVG | 32 | +1.0% | 11/18 | -0.1% | 9/18 | +0.0% | 4/18 | +0.8% | +1.3% | +0.8% to +1.2% |

### Both versus direct Node

| Route | Clients | Release vs Node | Wins | Queue-aware vs Node | Wins | p95 vs Node | CPU vs Node |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fresh HTML | 1 | -5.9% | 4/18 | +9.6% | 16/18 | -12.7% | -21.5% |
| Fresh HTML | 32 | +80.3% | 18/18 | +79.7% | 18/18 | -57.7% | -30.3% |
| Fresh JSON | 1 | -8.6% | 3/18 | +11.8% | 17/18 | -9.9% | -28.9% |
| Fresh JSON | 32 | +156.6% | 18/18 | +156.6% | 18/18 | -59.7% | -53.5% |
| Static SVG | 1 | +22.6% | 17/18 | +21.7% | 14/18 | -19.7% | -55.9% |
| Static SVG | 32 | +39.2% | 18/18 | +38.3% | 18/18 | -26.4% | -64.3% |

### Absolute medians

| Route | Clients | Process | req/s | p50 µs | p95 µs | p99 µs | CPU µs/req | MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fresh HTML | 1 | Release | 9,907 | 88.46 | 120.27 | 143.77 | 56.00 | 44.6 |
| Fresh HTML | 1 | Queue-aware write | 12,130 | 60.96 | 107.31 | 127.39 | 51.50 | 44.8 |
| Fresh HTML | 1 | Direct Node | 10,149 | 70.96 | 118.91 | 178.54 | 67.00 | 170.7 |
| Fresh HTML | 32 | Release | 42,028 | 721.71 | 944.42 | 1,189.86 | 39.00 | 45.6 |
| Fresh HTML | 32 | Queue-aware write | 41,781 | 724.93 | 959.44 | 1,214.43 | 39.00 | 45.9 |
| Fresh HTML | 32 | Direct Node | 23,423 | 1,173.52 | 2,243.96 | 3,246.60 | 57.00 | 175.5 |
| Fresh JSON | 1 | Release | 12,874 | 71.48 | 99.37 | 124.61 | 36.00 | 45.5 |
| Fresh JSON | 1 | Queue-aware write | 16,910 | 46.71 | 90.71 | 104.44 | 33.50 | 46.1 |
| Fresh JSON | 1 | Direct Node | 14,044 | 53.06 | 101.17 | 138.22 | 49.50 | 177.0 |
| Fresh JSON | 32 | Release | 96,306 | 248.23 | 618.35 | 1,079.80 | 18.00 | 45.3 |
| Fresh JSON | 32 | Queue-aware write | 98,513 | 242.48 | 591.27 | 1,061.16 | 18.00 | 45.6 |
| Fresh JSON | 32 | Direct Node | 39,110 | 648.43 | 1,488.52 | 2,482.18 | 37.50 | 173.9 |
| Static SVG | 1 | Release | 26,435 | 28.94 | 52.94 | 62.23 | 8.50 | 44.7 |
| Static SVG | 1 | Queue-aware write | 26,523 | 28.81 | 56.12 | 64.65 | 9.00 | 45.1 |
| Static SVG | 1 | Direct Node | 22,356 | 34.48 | 67.56 | 85.13 | 20.00 | 167.6 |
| Static SVG | 32 | Release | 141,697 | 129.85 | 423.64 | 1,183.19 | 4.00 | 42.5 |
| Static SVG | 32 | Queue-aware write | 141,775 | 131.75 | 419.02 | 1,225.81 | 4.00 | 42.8 |
| Static SVG | 32 | Direct Node | 103,749 | 209.64 | 581.98 | 1,053.80 | 12.50 | 165.9 |

The release executable was `e75e063bd5e907220cd60bec0c8a60bff662f885ab7858428ce8c5fcb51a6bb0`. The experimental executable was `5e134dbf12dab34fc7f9c515aca5f2f22c12bfc1ab4227ac433b59b475f0a715`. Their application payloads shared SHA-256 `b40b799835e2f6b5db5a2602e026f9bb6110c9c3b3ceb7998e0205ee47867952`.
