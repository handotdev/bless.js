# Live React catalog

Six interleaved rounds on Apple M4 Pro with Node v22.18.0, Chrome 159.0.8154.113 and Next.js 16.5.3 App Router. Both projects install React 19.3.1 and TypeScript 6.0.3. The App Router also bundles React 19.3.0-canary-89d7b2b4-20261123. Vessel and direct Node share one strict production build. All 100 interactive pages render on demand. A cache hit reuses only loader data.

The [catalog harness](../../../../bench/README.md) verified 442,368 timed requests with zero errors, 221,184 distinct fresh UUIDs, 36 browser loads and 90 state-preserving edits. Each block discards 256 warmups and measures 2,048 requests. The values below are medians across the six rounds. Edits use the median across 30 saves per engine.

| Development and build, ms | Vessel | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Launch to verified HTML | 371.41 | 210.96 | 1304.97 |
| Launch to working control | 426.28 | 260.03 | 1405.28 |
| Save to paint opportunity | 27.16 | 27.81 | 43.62 |
| Clean strict build | 557.82 | 557.82 | 2440.77 |
| Repeat strict build | 446.22 | 446.22 | 1866.79 |

Browser cells show time to a working control in ms / navigation in ms / external JS in bytes / all initial response bodies in bytes. Sizes use per-resource gzip estimates from identity transfers. The first two measurements include browser scheduling.

| First document | Vessel | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Catalog | 60.64 / 25.40 / 73903 / 75408 | 57.42 / 33.65 / 73903 / 75407 | 80.51 / 33.70 / 140865 / 143417 |
| Record | 60.17 / 36.50 / 73906 / 75413 | 56.67 / 33.50 / 73906 / 75412 | 83.42 / 27.80 / 140865 / 143499 |

HTTP cells show first byte p50 / completion p50 / completion p95 in ms / successful requests per second. Clients run on the same machine using keep-alive connections. These numbers describe this fixture, hardware and concurrency. They exclude network distance, external services and installation.

| Request at 1 client | Vessel | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Live HTML | 0.089 / 0.099 / 0.143 / 8685 | 0.064 / 0.074 / 0.105 / 11240 | 0.845 / 0.871 / 1.620 / 1004 |
| JSON handler | 0.090 / 0.101 / 0.153 / 8620 | 0.060 / 0.069 / 0.105 / 12457 | 0.244 / 0.262 / 0.396 / 3375 |
| 283 B SVG | 0.031 / 0.040 / 0.060 / 21709 | 0.042 / 0.051 / 0.066 / 17603 | 0.134 / 0.145 / 0.196 / 6343 |
| 10,121 B SVG | 0.035 / 0.044 / 0.071 / 18036 | 0.043 / 0.053 / 0.071 / 16362 | 0.135 / 0.146 / 0.192 / 6222 |
| HTML with cached data | 0.085 / 0.095 / 0.142 / 9008 | 0.063 / 0.072 / 0.114 / 11337 | 0.861 / 0.883 / 1.681 / 1023 |
| HTML with a new key | 0.095 / 0.106 / 0.150 / 8079 | 0.073 / 0.082 / 0.123 / 9856 | 0.980 / 1.008 / 1.752 / 878 |

| Request at 32 clients | Vessel | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Live HTML | 1.030 / 1.038 / 1.913 / 27767 | 1.112 / 1.121 / 2.093 / 24386 | 21.244 / 21.264 / 23.883 / 1484 |
| JSON handler | 1.008 / 1.016 / 2.409 / 26749 | 1.066 / 1.075 / 1.963 / 26975 | 6.756 / 6.771 / 9.373 / 4599 |
| 283 B SVG | 0.706 / 0.713 / 1.096 / 41840 | 0.723 / 0.730 / 1.220 / 40417 | 1.972 / 1.982 / 2.899 / 15332 |
| 10,121 B SVG | 0.801 / 0.808 / 1.353 / 36537 | 0.827 / 0.835 / 1.473 / 35513 | 1.814 / 1.823 / 2.662 / 16660 |
| HTML with cached data | 1.048 / 1.056 / 2.115 / 28094 | 1.041 / 1.049 / 1.871 / 27246 | 23.970 / 23.993 / 27.999 / 1319 |
| HTML with a new key | 1.368 / 1.379 / 2.669 / 20232 | 1.449 / 1.458 / 2.631 / 19247 | 24.683 / 24.700 / 27.906 / 1275 |

## Reproduce

Use revision `5fed83bb4d169e6aee8badcaf663f0e1abc7afb3` with the locked dependencies and `npm run restore`. Run these commands from the repository root with no competing benchmarks.

```sh
npm run bench -- --label=catalog-local --trials=6 --samples=2048 --warmup=256
node bench/audit.mjs evidence/bench/catalog-local
```

The audit replays the raw samples and checks the computed summaries. Only the [audited aggregates](catalog.json.gz) are archived here. To reproduce the table from them, use `node native/experiments/phase1/catalog.mjs`. The original local `run.json` had SHA-256 `10b3dbed09fa67233aedb52544b4aeb213a0badc77257d22499deb4c949d9784`.
