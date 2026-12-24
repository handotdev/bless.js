# How often did a fresh page miss its deadline?

These are the same 3,520,000 local requests as the [fixed-rate comparison](results.html#arrival-even/end95/node). Every response completed with the expected fresh HTML. The thresholds below are examples for this machine. They exclude internet latency and browser rendering.

For each configuration we replayed 16 rounds of 10,000 requests. Time starts at the scheduled arrival. An entry of 15 means 15 responses finished strictly later than the column heading across all rounds. The same late response can appear in several columns.

The second table follows the slowest 1% of each round. All four columns use the same requests. Their means add to the mean completion time, allowing for rounding. The last column is the single worst completion across all requests.

- **Notice** covers the driver’s delay in recognizing the scheduled arrival.
- **Dispatch** covers local scheduling, including issuing earlier requests in a burst and waiting for one of the 32 slots.
- **First byte** starts when the client calls the request function. It includes client, transport and server time.
- **Finish** runs from the first socket data event until the client observes completion.

## 1,000 requests/s with even spacing

160,000 requests per row. The columns count misses.

| Configuration | 0.5 ms | 1 ms | 2 ms | 5 ms | 10 ms | 20 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel | 550 | 326 | 138 | 27 | 16 | 1 |
| Direct Node | 811 | 516 | 241 | 41 | 9 | 0 |
| Next.js Pages | 3,219 | 618 | 164 | 6 | 0 | 0 |
| Blood + Node | 871 | 506 | 229 | 41 | 17 | 0 |
| TanStack Start | 1,180 | 444 | 188 | 34 | 25 | 14 |
| React Router on Node | 9,840 | 983 | 307 | 17 | 0 | 0 |
| React Router Serve | 16,402 | 1,399 | 376 | 34 | 5 | 0 |
| Next.js App | 150,637 | 15,571 | 6,910 | 954 | 249 | 77 |

Slowest 1,600 requests per row, measured in milliseconds.

| Configuration | Notice | Dispatch | First byte | Finish | Mean total | Worst total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel | 0.233 | 0.004 | 0.586 | 0.017 | 0.840 | 20.801 |
| Direct Node | 0.042 | 0.002 | 1.046 | 0.016 | 1.106 | 15.817 |
| Next.js Pages | 0.036 | 0.004 | 1.047 | 0.023 | 1.110 | 7.025 |
| Blood + Node | 0.215 | 0.004 | 0.906 | 0.017 | 1.142 | 17.921 |
| TanStack Start | 0.361 | 0.006 | 0.871 | 0.018 | 1.256 | 31.953 |
| React Router on Node | 0.041 | 0.003 | 1.344 | 0.027 | 1.415 | 9.018 |
| React Router Serve | 0.042 | 0.003 | 1.590 | 0.027 | 1.663 | 11.031 |
| Next.js App | 0.041 | 0.008 | 6.609 | 0.026 | 6.684 | 37.436 |

## 1,000 requests/s in groups of 20

160,000 requests per row. The columns count misses.

| Configuration | 0.5 ms | 1 ms | 2 ms | 5 ms | 10 ms | 20 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel | 107,094 | 2,594 | 306 | 0 | 0 | 0 |
| Blood + Node | 135,436 | 37,199 | 729 | 20 | 0 | 0 |
| Direct Node | 127,063 | 30,187 | 624 | 113 | 20 | 0 |
| Next.js Pages | 157,306 | 139,160 | 87,664 | 633 | 0 | 0 |
| TanStack Start | 153,331 | 120,977 | 43,157 | 323 | 102 | 36 |
| React Router Serve | 160,000 | 158,414 | 134,073 | 49,538 | 158 | 2 |
| React Router on Node | 159,357 | 150,236 | 125,491 | 50,900 | 470 | 111 |
| Next.js App | 160,000 | 160,000 | 160,000 | 160,000 | 48,204 | 0 |

Slowest 1,600 requests per row, measured in milliseconds.

| Configuration | Notice | Dispatch | First byte | Finish | Mean total | Worst total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel | 0.009 | 0.089 | 1.432 | 0.006 | 1.536 | 3.696 |
| Blood + Node | 0.010 | 0.109 | 2.069 | 0.009 | 2.197 | 5.625 |
| Direct Node | 0.233 | 0.113 | 2.114 | 0.009 | 2.469 | 14.698 |
| Next.js Pages | 0.008 | 0.109 | 4.922 | 0.009 | 5.047 | 8.958 |
| TanStack Start | 0.174 | 0.141 | 4.782 | 0.010 | 5.107 | 29.180 |
| React Router Serve | 0.021 | 0.117 | 8.586 | 0.014 | 8.738 | 23.228 |
| React Router on Node | 0.262 | 0.322 | 10.509 | 0.015 | 11.108 | 52.499 |
| Next.js App | 0.023 | 0.095 | 13.869 | 0.014 | 14.002 | 18.879 |

## 8,000 requests/s with even spacing

160,000 requests per row. The columns count misses.

| Configuration | 0.5 ms | 1 ms | 2 ms | 5 ms | 10 ms | 20 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Direct Node | 2,285 | 1,396 | 600 | 128 | 15 | 0 |
| Vessel | 1,079 | 655 | 426 | 318 | 227 | 119 |
| TanStack Start | 19,332 | 7,467 | 3,406 | 1,425 | 598 | 4 |
| Blood + Node | 3,298 | 2,089 | 1,111 | 501 | 248 | 4 |

Slowest 1,600 requests per row, measured in milliseconds.

| Configuration | Notice | Dispatch | First byte | Finish | Mean total | Worst total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Direct Node | 0.346 | 0.135 | 1.707 | 0.008 | 2.196 | 11.338 |
| Vessel | 1.916 | 0.113 | 0.493 | 0.008 | 2.529 | 31.678 |
| TanStack Start | 0.830 | 0.300 | 2.391 | 0.007 | 3.528 | 21.523 |
| Blood + Node | 2.045 | 0.385 | 1.746 | 0.008 | 4.184 | 20.073 |

## 20,000 requests/s with even spacing

160,000 requests per row. The columns count misses.

| Configuration | 0.5 ms | 1 ms | 2 ms | 5 ms | 10 ms | 20 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel | 4,567 | 2,798 | 2,130 | 1,494 | 747 | 0 |
| Direct Node | 26,014 | 18,706 | 15,163 | 7,918 | 4,595 | 2,085 |

Slowest 1,600 requests per row, measured in milliseconds.

| Configuration | Notice | Dispatch | First byte | Finish | Mean total | Worst total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel | 3.137 | 0.327 | 0.814 | 0.006 | 4.283 | 19.479 |
| Direct Node | 1.873 | 2.682 | 2.206 | 0.006 | 6.767 | 27.128 |

## Reproduce

The [deadline data](tails.json) also gives the range of misses per round and how many requests were already late at notice and dispatch. Each line in a compressed sample records one request. Sorted ties in the top 1% use the earlier request index. Keep this subset distinct from a percentile and from the worst 1% pooled across rounds.

The [run manifest](../evidence/bench/vessel-arrival-01/run.json) gives the column order, schedules, versions and compressed sample digests. Check all raw responses before checking these tables.

```sh
node standalone/frameworks/arrival.mjs vessel-arrival-01 --check
node standalone/frameworks/tails.mjs --check
```
