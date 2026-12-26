# Evidence for the launch film

[Catalog results](https://vesseljs.com/benchmarks) · [Machine-readable rounds](https://vesseljs.com/benchmarks.json)

Vessel standalone 0.2.0-alpha.1 and Next.js App Router 16.5.3. The fresh HTML test ran on Linux ARM64 with 32 clients. Each framework served 10,000 timed requests in each of 12 paired rounds, excluding warmup. Lower is better for the values shown here.

| Measurement | Unit | Vessel | Next.js App Router |
| --- | --- | ---: | ---: |
| Response time · p50 (Linux) | ms | 0.6895 | 15.26662 |
| First interaction | ms | 65.57579 | 296.28262 |
| First HTML | ms | 24.89854 | 259.03039 |
| Client navigation | ms | 32.25 | 39.75 |
| CPU time per request | µs | 37 | 690.5 |
| Server memory · RSS | MiB | 46.73633 | 408.75195 |
| Fresh HTML (macOS) | ms | 0.86347 | 14.20646 |
| Server memory (macOS) | MiB | 46.74219 | 419.20313 |
| Clean build | s | 1.33505388 | 3.18834 |
| Rebuild after an edit | s | 0.91189342 | 2.8517774 |
| Dev server startup | ms | 488.91457 | 1118.89779 |
| Edit to paint | ms | 26.88623 | 42.78273 |

The fresh HTML median fell by 95.48%, rounded to 95% on screen.

## Save form

[The cost of a Save button](https://vesseljs.com/benchmarks/alpha-13) · [Delivery results](https://vesseljs.com/delivery.json)

Vessel 0.2.0-alpha.13 delivered 0 bytes of initial browser JavaScript on the native form page. Next.js App Router delivered 136,735 bytes. The separate route with a counter delivered 70,447 and 137,040 bytes respectively.
