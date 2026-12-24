# Waiting for an action in the record shop

The [mixed shop test](shop-traffic.mjs) combines public pages, private lists, client navigations, static artwork and writes to SQLite. A visitor sends one request at a time. These are request latencies under mixed traffic. A navigation row covers just the data request. Rendering, browser input and paint are outside the clock.

Each cell gives **p50 / p95 completion in milliseconds**. Lower is faster. The figures are medians of ten block percentiles. There are 512 or 1,024 observations per action per round. A block contains 10,240 requests after 640 discarded warm-up requests. No action was run in isolation. In particular, a slow operation can make the next visitor wait.

The comparison verified all 819,200 statuses, operation sequences, response sizes and cache decisions. It compared each visitor’s full sequence against every other arm and round at the same concurrency. The live test also checked record data, the saved list after each mutation, anonymous reads and private session boundaries. A matching byte count alone would not show that the records were correct.

## One visitor

| Action | Per round | Node | Blood + Node | One worker | Eight workers |
| --- | ---: | ---: | ---: | ---: | ---: |
| Catalog HTML | 512 | 0.46 / 1.25 | 0.74 / 2.40 | 5.18 / 11.51 | 5.13 / 7.05 |
| Public detail HTML | 512 | 0.36 / 1.50 | 0.47 / 1.32 | 1.87 / 7.17 | 1.93 / 3.12 |
| Cover art | 1024 | 0.13 / 0.57 | 0.12 / 0.42 | 0.15 / 0.45 | 0.14 / 0.52 |
| Search HTML | 1024 | 0.46 / 1.39 | 0.66 / 1.60 | 2.52 / 5.80 | 2.59 / 3.96 |
| Detail navigation | 1024 | 0.21 / 0.93 | 0.30 / 1.13 | 0.36 / 3.06 | 0.39 / 1.10 |
| Save or remove a pick | 1024 | 0.72 / 1.94 | 0.82 / 1.96 | 0.76 / 3.12 | 0.79 / 2.25 |
| Saved navigation | 1024 | 0.34 / 0.95 | 0.50 / 1.22 | 0.73 / 1.49 | 0.81 / 1.88 |
| Read picks | 1024 | 0.27 / 0.96 | 0.40 / 1.25 | 0.39 / 1.25 | 0.46 / 1.28 |
| Saved HTML | 1024 | 0.48 / 1.27 | 0.66 / 1.65 | 2.27 / 4.05 | 2.33 / 3.84 |
| Guest picks | 1024 | 0.22 / 0.88 | 0.34 / 1.19 | 0.36 / 1.96 | 0.40 / 1.13 |
| Catalog navigation | 512 | 0.19 / 0.64 | 0.29 / 1.01 | 0.27 / 1.35 | 0.33 / 0.98 |
| Private detail HTML | 512 | 0.39 / 1.08 | 0.54 / 1.44 | 1.92 / 4.01 | 1.99 / 3.39 |

## 32 concurrent visitors

| Action | Per round | Node | Blood + Node | One worker | Eight workers |
| --- | ---: | ---: | ---: | ---: | ---: |
| Catalog HTML | 512 | 4.12 / 21.07 | 14.52 / 119.26 | 19.69 / 81.85 | 6.69 / 41.22 |
| Public detail HTML | 512 | 3.89 / 20.19 | 4.45 / 39.62 | 19.28 / 92.70 | 3.79 / 34.62 |
| Cover art | 1024 | 3.82 / 18.93 | 0.22 / 1.20 | 0.13 / 0.60 | 0.19 / 2.08 |
| Search HTML | 1024 | 3.94 / 18.65 | 4.15 / 53.90 | 19.19 / 91.87 | 4.67 / 35.30 |
| Detail navigation | 1024 | 3.88 / 19.51 | 3.67 / 50.45 | 17.15 / 88.72 | 2.74 / 34.15 |
| Save or remove a pick | 1024 | 4.01 / 19.58 | 3.72 / 48.55 | 18.04 / 80.67 | 3.55 / 33.07 |
| Saved navigation | 1024 | 3.82 / 18.73 | 3.35 / 39.65 | 17.28 / 79.74 | 3.31 / 34.76 |
| Read picks | 1024 | 3.89 / 18.66 | 3.41 / 39.28 | 18.34 / 82.00 | 3.04 / 34.31 |
| Saved HTML | 1024 | 3.85 / 20.49 | 3.29 / 42.80 | 19.74 / 92.50 | 4.95 / 37.64 |
| Guest picks | 1024 | 3.77 / 18.17 | 3.23 / 38.31 | 18.23 / 93.74 | 2.81 / 33.80 |
| Catalog navigation | 512 | 3.82 / 20.74 | 3.19 / 39.40 | 18.68 / 88.51 | 2.95 / 31.47 |
| Private detail HTML | 512 | 3.87 / 20.34 | 3.44 / 46.66 | 19.31 / 87.97 | 4.12 / 35.00 |

Catalog and public detail requests hit the public data cache. Signed-in details and search bypass it. Saved pages always fetch fresh data. Public HTML still requires React rendering. The one-visitor sequence uses just one of the four records used in the concurrent test. Compare the columns within each table.

The [per-round statistics](../evidence/bench/shop-paths.json) include first byte, completion, paired ratios against direct Node, operation counts, bytes and sequence hashes. Interpret p99 cautiously for 512-request groups. Their upper 1% contains only about five samples. Whole-server CPU and memory are measured per mixed block, with no per-action attribution.

Recompute with `node standalone/tools/shop-paths.mjs --check`. [All mixed-traffic samples](../evidence/bench/release-shop/) · [Throughput](RESULTS.md) · [Host load and order effects](SENSITIVITY.md)
