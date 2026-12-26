# Live React catalog

Six interleaved rounds on Apple M4 Pro with Node v22.18.0, Chrome 159.0.8154.113 and Next.js 16.5.3 App Router. Both projects install React 19.3.1 and TypeScript 6.0.3. The App Router also bundles React 19.3.0-canary-89d7b2b4-20261123. Vessel and direct Node share one strict production build. All 100 interactive pages render on demand. A cache hit reuses only loader data.

The [catalog harness](../../../../bench/README.md) verified 442,368 timed requests with zero errors, 221,184 distinct fresh UUIDs, 36 browser loads and 90 state-preserving edits. Each block discards 256 warmups and measures 2,048 requests. The values below are medians across the six rounds. Edits use the median across 30 saves per engine.

| Development and build, ms | Vessel | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Launch to verified HTML | 391.32 | 371.91 | 1586.72 |
| Launch to working control | 449.23 | 425.88 | 1687.29 |
| Save to paint opportunity | 27.98 | 27.73 | 43.92 |
| Clean strict build | 568.81 | 568.81 | 2535.78 |
| Repeat strict build | 454.32 | 454.32 | 1927.08 |

Browser cells show time to a working control in ms / navigation in ms / external JS in bytes / all initial response bodies in bytes. Sizes use per-resource gzip estimates from identity transfers. The first two measurements include browser scheduling.

| First document | Vessel | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Catalog | 57.47 / 29.90 / 73903 / 75407 | 59.86 / 28.60 / 73903 / 75408 | 86.51 / 41.65 / 140865 / 143418 |
| Record | 59.46 / 35.45 / 73906 / 75412 | 57.02 / 31.70 / 73906 / 75413 | 83.93 / 31.65 / 140865 / 143499 |

HTTP cells show first byte p50 / completion p50 / completion p95 in ms / successful requests per second. Clients run on the same machine using keep-alive connections. These numbers describe this fixture, hardware and concurrency. They exclude network distance, external services and installation.

| Request at 1 client | Vessel | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Live HTML | 0.073 / 0.082 / 0.115 / 10374 | 0.061 / 0.070 / 0.100 / 11725 | 0.795 / 0.817 / 1.555 / 1070 |
| JSON handler | 0.073 / 0.082 / 0.126 / 10572 | 0.061 / 0.070 / 0.119 / 11883 | 0.250 / 0.265 / 0.350 / 3395 |
| 283 B SVG | 0.029 / 0.037 / 0.049 / 23410 | 0.042 / 0.051 / 0.068 / 17531 | 0.131 / 0.141 / 0.200 / 6387 |
| 10,121 B SVG | 0.031 / 0.040 / 0.060 / 21094 | 0.043 / 0.052 / 0.080 / 15523 | 0.134 / 0.145 / 0.199 / 6243 |
| HTML with cached data | 0.088 / 0.098 / 0.148 / 8704 | 0.062 / 0.071 / 0.105 / 11563 | 0.926 / 0.948 / 1.701 / 952 |
| HTML with a new key | 0.092 / 0.102 / 0.162 / 8065 | 0.069 / 0.078 / 0.107 / 10445 | 0.999 / 1.026 / 1.748 / 886 |

| Request at 32 clients | Vessel | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Live HTML | 1.029 / 1.037 / 1.813 / 28587 | 1.048 / 1.056 / 2.074 / 26333 | 22.580 / 22.597 / 25.209 / 1392 |
| JSON handler | 0.961 / 0.971 / 1.993 / 28972 | 1.037 / 1.045 / 1.964 / 26423 | 6.964 / 6.985 / 9.274 / 4493 |
| 283 B SVG | 0.715 / 0.722 / 1.188 / 41262 | 0.721 / 0.728 / 1.265 / 40348 | 1.923 / 1.933 / 2.887 / 15665 |
| 10,121 B SVG | 0.820 / 0.827 / 1.337 / 36338 | 0.827 / 0.835 / 1.350 / 35718 | 1.842 / 1.852 / 2.800 / 16003 |
| HTML with cached data | 0.985 / 0.993 / 1.869 / 29119 | 1.061 / 1.068 / 1.991 / 27417 | 24.003 / 24.024 / 29.516 / 1288 |
| HTML with a new key | 1.385 / 1.395 / 2.721 / 20485 | 1.449 / 1.459 / 3.179 / 18541 | 25.834 / 25.853 / 29.631 / 1215 |

## Variation and cost

This was a shared development Mac with 14 logical cores. Its one-minute load average was 24.6 at the start. Launch times in particular varied across rounds. These intervals show the full range of measurements. The HTTP rows use the fastest and slowest block medians.

| Across six rounds, ms | Vessel | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Launch to working control | 270 to 746 | 272 to 765 | 1387 to 5850 |
| Clean strict build | 561 to 582 | 561 to 582 | 2471 to 2881 |
| Live HTML at 1 client | 0.081 to 0.152 | 0.062 to 0.124 | 0.753 to 1.033 |
| Live HTML at 32 clients | 0.946 to 1.258 | 0.966 to 1.261 | 20.016 to 23.996 |

For live HTML, Vessel had a lower median completion time than direct Node in 0 of 6 rounds at one client and 4 of 6 at 32 clients. Vessel led Next.js in 6 of 6 rounds at one client and 6 of 6 at 32 clients.

The server measurements below use medians across rounds. CPU includes all server processes and can exceed 100% when they use multiple cores. Per-request CPU divides each block’s CPU time by its completed requests. RSS sums the resident memory of those processes at the start and end of each block and uses the larger sample. It can count shared pages more than once.

| Live HTML at 32 clients | Vessel | Direct Node | Next.js |
| --- | ---: | ---: | ---: |
| Processes | 2 | 1 | 1 |
| CPU, % of one core | 173.5 | 131.9 | 124.9 |
| CPU per request, µs | 64.1 | 50.1 | 897.4 |
| Resident memory, MiB | 126.7 | 120.5 | 466.2 |

## Reproduce

Use revision `c16a1cd98545c2d1d6a2fd3c9032f94c5148b8e8` with the locked dependencies and `npm run restore`. Run these commands from the repository root with no competing benchmarks.

```sh
npm run bench -- --label=catalog-local --trials=6 --samples=2048 --warmup=256
node bench/audit.mjs evidence/bench/catalog-local
```

The audit replays the raw samples and checks the computed summaries. Only the [audited aggregates](catalog.json.gz) are archived here. To reproduce the table from them, use `node native/experiments/phase1/catalog.mjs reads`. The original local `run.json` had SHA-256 `b9c8527afab7ed8469a563f28748718a9b9093a40d1d2bd78ef5a52ae943db53`.
