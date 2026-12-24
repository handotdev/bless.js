# What changes when the worker starts the reply?

[Implementation and tests](README.md) · [Worker timing](../latency/RESULTS.md) · [Release benchmarks](../../frameworks/SCORECARD.md)

Each system ran 18 interleaved rounds at 10,000 requests per block, with 1,024 warmups. One connection used one load thread. The 32-connection test used four independent load threads. All servers used a single application worker. All 6,480,000 timed requests passed. Static files use the same Blood path in both executables and provide a control.

Percentage changes are medians of same-round ratios. Higher throughput and lower latency or CPU are better. First and second report the change in throughput when the experiment ran before or after the release. Omit one shows the range after leaving out each round. Absolute latency percentiles are medians of per-block percentiles. The clocks cover full request completion.

## macOS arm64

[3,240,000 responses](../../evidence/bench/early-mac-study-01/summary.json) · [Raw blocks](../../evidence/bench/early-mac-study-01/run.json) · [Execution checks](../../evidence/vessel/early-write/early-check-01/darwin-arm64.json)

Median CPU utilization during the timed blocks was 36.9%. The client and servers shared the Mac.

### Early write versus release

| Route | Clients | Throughput | Wins | p95 | Lower p95 | CPU | Lower CPU | First | Second | Omit one |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fresh HTML | 1 | +1.0% | 10/18 | -1.1% | 10/18 | +4.2% | 3/18 | -0.3% | +2.6% | +0.7% to +1.2% |
| Fresh HTML | 32 | -17.0% | 0/18 | +13.9% | 0/18 | +7.6% | 0/18 | -16.8% | -17.5% | -17.1% to -16.9% |
| Fresh JSON | 1 | +4.5% | 15/18 | -3.9% | 14/18 | +5.7% | 3/18 | +4.0% | +5.4% | +4.4% to +4.6% |
| Fresh JSON | 32 | -25.3% | 0/18 | +6.0% | 3/18 | +24.8% | 0/18 | -25.3% | -26.1% | -25.3% to -25.3% |
| Static SVG | 1 | -0.1% | 9/18 | +1.6% | 5/18 | +0.2% | 9/18 | +0.3% | -1.6% | -0.2% to +0.1% |
| Static SVG | 32 | -0.4% | 6/18 | +0.9% | 6/18 | +1.5% | 6/18 | -0.2% | -0.4% | -0.4% to -0.3% |

### Both versus direct Node

| Route | Clients | Release vs Node | Wins | Early vs Node | Wins | p95 vs Node | CPU vs Node |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fresh HTML | 1 | +7.8% | 17/18 | +11.9% | 18/18 | -16.1% | -24.6% |
| Fresh HTML | 32 | +80.8% | 18/18 | +48.8% | 18/18 | -52.0% | -20.3% |
| Fresh JSON | 1 | +8.8% | 17/18 | +14.2% | 17/18 | -19.1% | -32.7% |
| Fresh JSON | 32 | +161.1% | 18/18 | +93.4% | 18/18 | -61.7% | -37.6% |
| Static SVG | 1 | +34.4% | 18/18 | +32.5% | 18/18 | -24.4% | -68.1% |
| Static SVG | 32 | +41.6% | 18/18 | +41.9% | 18/18 | -26.6% | -59.1% |

### Absolute medians

| Route | Clients | Process | req/s | p50 µs | p95 µs | p99 µs | CPU µs/req | MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fresh HTML | 1 | Release | 13,955 | 61.46 | 75.55 | 93.04 | 40.54 | 45.9 |
| Fresh HTML | 1 | Early write | 14,111 | 60.37 | 74.03 | 92.00 | 42.13 | 46.0 |
| Fresh HTML | 1 | Direct Node | 12,638 | 65.52 | 88.26 | 173.27 | 56.43 | 180.2 |
| Fresh HTML | 32 | Release | 46,128 | 643.11 | 874.73 | 1,015.60 | 38.88 | 47.7 |
| Fresh HTML | 32 | Early write | 38,301 | 790.93 | 996.17 | 1,138.34 | 41.70 | 47.4 |
| Fresh HTML | 32 | Direct Node | 25,599 | 1,042.90 | 2,040.70 | 2,780.82 | 50.62 | 179.4 |
| Fresh JSON | 1 | Release | 17,671 | 50.23 | 60.65 | 77.56 | 26.41 | 47.8 |
| Fresh JSON | 1 | Early write | 18,491 | 47.90 | 58.42 | 74.42 | 27.85 | 47.4 |
| Fresh JSON | 1 | Direct Node | 16,475 | 53.38 | 71.43 | 110.81 | 40.42 | 183.6 |
| Fresh JSON | 32 | Release | 99,551 | 281.68 | 522.98 | 719.61 | 18.88 | 48.2 |
| Fresh JSON | 32 | Early write | 74,627 | 409.31 | 553.81 | 691.29 | 23.34 | 47.9 |
| Fresh JSON | 32 | Direct Node | 37,996 | 665.38 | 1,439.83 | 2,117.92 | 36.96 | 185.3 |
| Static SVG | 1 | Release | 28,418 | 30.98 | 38.25 | 45.94 | 6.77 | 46.4 |
| Static SVG | 1 | Early write | 28,121 | 31.34 | 38.84 | 48.06 | 6.78 | 46.3 |
| Static SVG | 1 | Direct Node | 21,245 | 42.15 | 50.83 | 66.79 | 21.07 | 175.7 |
| Static SVG | 32 | Release | 108,927 | 238.41 | 502.67 | 637.16 | 6.71 | 43.1 |
| Static SVG | 32 | Early write | 107,798 | 238.60 | 504.33 | 651.46 | 6.74 | 43.1 |
| Static SVG | 32 | Direct Node | 77,100 | 346.90 | 682.75 | 823.69 | 17.10 | 174.9 |

The release executable was `c993423af9a43690ea2f301b53cf19bfdedc5e1d5a1402dc9b4daf6e694cf8fa`. The experimental executable was `341920381ccc9c331c204328742f96e6a9415b9e64b24df7b3d2a9ff4fd56a1e`. Their application payloads shared SHA-256 `91464372c6ce34131562468f742c3eec644dda26d836e15b2788bf473034e23d`.

## Linux arm64 VM

[3,240,000 responses](../../evidence/bench/early-linux-study-01/summary.json) · [Raw blocks](../../evidence/bench/early-linux-study-01/run.json) · [Execution checks](../../evidence/vessel/early-write/early-check-01/linux-arm64.json)

Median CPU utilization during the timed blocks was 13.7%. Host utilization averaged 28.4%. The guest ran without external networking.

### Early write versus release

| Route | Clients | Throughput | Wins | p95 | Lower p95 | CPU | Lower CPU | First | Second | Omit one |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fresh HTML | 1 | +16.1% | 18/18 | -10.7% | 17/18 | -1.7% | 11/18 | +19.2% | +15.2% | +15.6% to +16.6% |
| Fresh HTML | 32 | -19.5% | 0/18 | +16.9% | 0/18 | +10.3% | 0/18 | -19.9% | -18.1% | -19.9% to -19.1% |
| Fresh JSON | 1 | +20.6% | 18/18 | -14.6% | 18/18 | -4.4% | 13/18 | +21.8% | +16.7% | +20.4% to +20.8% |
| Fresh JSON | 32 | -27.8% | 0/18 | +11.0% | 2/18 | +17.6% | 0/18 | -27.8% | -28.2% | -27.8% to -27.8% |
| Static SVG | 1 | -0.5% | 9/18 | -1.2% | 12/18 | +0.0% | 8/18 | +2.6% | -3.3% | -2.3% to +1.4% |
| Static SVG | 32 | +4.5% | 14/18 | -5.2% | 11/18 | +0.0% | 4/18 | +4.7% | +3.7% | +4.3% to +4.7% |

### Both versus direct Node

| Route | Clients | Release vs Node | Wins | Early vs Node | Wins | p95 vs Node | CPU vs Node |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fresh HTML | 1 | -6.0% | 2/18 | +9.5% | 17/18 | -7.9% | -20.9% |
| Fresh HTML | 32 | +75.5% | 18/18 | +44.4% | 18/18 | -49.4% | -22.5% |
| Fresh JSON | 1 | -6.8% | 2/18 | +9.2% | 17/18 | -9.5% | -27.1% |
| Fresh JSON | 32 | +160.3% | 18/18 | +94.0% | 18/18 | -57.7% | -43.2% |
| Static SVG | 1 | +26.2% | 18/18 | +26.8% | 18/18 | -19.4% | -62.5% |
| Static SVG | 32 | +36.5% | 18/18 | +44.0% | 18/18 | -24.2% | -65.2% |

### Absolute medians

| Route | Clients | Process | req/s | p50 µs | p95 µs | p99 µs | CPU µs/req | MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fresh HTML | 1 | Release | 8,229 | 107.46 | 127.85 | 149.27 | 60.00 | 45.0 |
| Fresh HTML | 1 | Early write | 9,551 | 90.12 | 113.52 | 134.94 | 59.00 | 45.8 |
| Fresh HTML | 1 | Direct Node | 8,740 | 96.85 | 124.16 | 190.15 | 75.00 | 171.1 |
| Fresh HTML | 32 | Release | 42,773 | 708.48 | 928.54 | 1,181.25 | 39.00 | 45.9 |
| Fresh HTML | 32 | Early write | 34,484 | 886.42 | 1,100.71 | 1,326.75 | 43.00 | 46.0 |
| Fresh HTML | 32 | Direct Node | 23,581 | 1,141.67 | 2,184.40 | 3,171.75 | 55.50 | 173.2 |
| Fresh JSON | 1 | Release | 9,652 | 93.34 | 111.94 | 125.38 | 45.00 | 45.8 |
| Fresh JSON | 1 | Early write | 11,634 | 77.14 | 96.17 | 106.87 | 43.00 | 45.9 |
| Fresh JSON | 1 | Direct Node | 10,451 | 82.88 | 106.40 | 141.36 | 59.00 | 177.4 |
| Fresh JSON | 32 | Release | 102,771 | 227.75 | 554.78 | 977.85 | 17.00 | 45.6 |
| Fresh JSON | 32 | Early write | 74,930 | 390.06 | 623.39 | 977.54 | 21.00 | 45.9 |
| Fresh JSON | 32 | Direct Node | 39,090 | 646.04 | 1,446.95 | 2,244.63 | 37.00 | 177.4 |
| Static SVG | 1 | Release | 18,159 | 50.06 | 60.27 | 68.83 | 12.00 | 44.9 |
| Static SVG | 1 | Early write | 18,485 | 49.88 | 59.73 | 70.12 | 11.50 | 45.3 |
| Static SVG | 1 | Direct Node | 14,456 | 62.84 | 73.29 | 88.31 | 31.00 | 166.0 |
| Static SVG | 32 | Release | 148,535 | 128.90 | 418.25 | 1,176.79 | 4.00 | 42.9 |
| Static SVG | 32 | Early write | 153,753 | 125.73 | 402.94 | 903.31 | 4.00 | 43.1 |
| Static SVG | 32 | Direct Node | 111,627 | 189.71 | 519.50 | 1,047.87 | 12.00 | 165.6 |

The release executable was `e75e063bd5e907220cd60bec0c8a60bff662f885ab7858428ce8c5fcb51a6bb0`. The experimental executable was `d5490b44e9673c999bbd7274c74ff5c905bdc2fe3c386450aba50da9aec76336`. Their application payloads shared SHA-256 `b40b799835e2f6b5db5a2602e026f9bb6110c9c3b3ceb7998e0205ee47867952`.
