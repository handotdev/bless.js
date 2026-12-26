# Eight production configurations on Linux ARM64

This repeat uses the [private socket queue fix](../burst/README.md). The timed blocks follow warmup. See the [separate 256-client test](../burst/RESULTS.md) for fresh connections.

The [experiment](README.md) checked 12,448,892 timed responses in 1152 blocks across 192 fresh process launches. Every block completed without request errors. The pilot and warmups are excluded.

The largest wall-clock gap outside a measured block was 1142 ms, including setup, teardown and warmup. The host wall and monotonic clocks differed by 4 ms over the whole run. See the [clock check](../../../../bench/peers/clock.mjs).

Each cell is the median of 24 round measurements. All times are in milliseconds. The first three percentiles measure full responses. The next column measures time to the first byte. Wins count the rounds in which the new default Vessel server had a lower p50 than the indicated row. The request counts vary only in the two-second test of 1,000 URLs.

CPU is server time in microseconds per completed request. RSS sums resident memory across the server processes using the larger of two snapshots per block. Shared pages can count more than once. The local container reported 14 logical CPUs and 7.75 GiB of memory.

## Live HTML at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.836 | 1.663 | 2.111 | 1.656 | 33806 | 48.5 | 148.8 |  |
| Vessel alpha.18 | 1.013 | 1.982 | 2.625 | 1.974 | 27638 | 59.0 | 273.6 | 24/24 |
| Direct Node | 0.834 | 1.458 | 1.933 | 1.452 | 35140 | 34.0 | 145.8 | 12/24 |
| Standalone | 0.687 | 1.079 | 1.496 | 1.074 | 44027 | 34.0 | 48.0 | 0/24 |
| Next.js Pages | 4.819 | 7.476 | 12.010 | 7.466 | 5902 | 244.0 | 348.2 | 24/24 |
| Next.js App | 15.674 | 19.390 | 29.495 | 19.377 | 1977 | 707.5 | 411.1 | 24/24 |
| React Router | 9.291 | 14.487 | 19.242 | 14.474 | 3259 | 390.0 | 309.7 | 24/24 |
| TanStack Start | 2.504 | 4.011 | 5.681 | 4.000 | 11563 | 118.5 | 259.4 | 24/24 |

## Live HTML at 1 client

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.124 | 0.148 | 0.205 | 0.139 | 7356 | 85.0 | 144.6 |  |
| Vessel alpha.18 | 0.131 | 0.157 | 0.212 | 0.146 | 7031 | 90.0 | 255.7 | 18/24 |
| Direct Node | 0.090 | 0.111 | 0.153 | 0.101 | 9558 | 65.0 | 140.5 | 0/24 |
| Standalone | 0.108 | 0.130 | 0.148 | 0.120 | 8302 | 60.0 | 47.4 | 1/24 |
| Next.js Pages | 0.211 | 0.303 | 1.144 | 0.292 | 4040 | 277.5 | 340.8 | 24/24 |
| Next.js App | 0.579 | 0.967 | 2.154 | 0.943 | 1487 | 822.5 | 394.1 | 24/24 |
| React Router | 0.344 | 0.528 | 1.111 | 0.515 | 2527 | 450.0 | 308.4 | 24/24 |
| TanStack Start | 0.140 | 0.169 | 0.290 | 0.160 | 6227 | 140.0 | 258.9 | 22/24 |

## JSON at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.555 | 1.123 | 1.623 | 1.119 | 49715 | 40.0 | 147.5 |  |
| Vessel alpha.18 | 0.792 | 1.587 | 2.102 | 1.579 | 34736 | 51.0 | 273.6 | 24/24 |
| Direct Node | 0.539 | 1.019 | 1.353 | 1.014 | 52410 | 26.0 | 144.2 | 4/24 |
| Standalone | 0.466 | 0.933 | 1.115 | 0.929 | 61296 | 22.0 | 47.8 | 0/24 |
| Next.js Pages | 1.810 | 3.174 | 4.174 | 3.163 | 15812 | 88.0 | 348.0 | 24/24 |
| Next.js App | 3.264 | 5.308 | 7.621 | 5.300 | 8852 | 159.0 | 394.1 | 24/24 |
| React Router | 2.888 | 3.617 | 5.968 | 3.611 | 10458 | 109.0 | 308.7 | 24/24 |
| TanStack Start | 0.566 | 1.296 | 2.184 | 1.290 | 46290 | 36.0 | 260.1 | 19/24 |

## SVG at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.454 | 0.845 | 1.037 | 0.841 | 65846 | 8.0 | 147.4 |  |
| Vessel alpha.18 | 0.455 | 0.823 | 1.065 | 0.819 | 66019 | 6.0 | 273.3 | 12/24 |
| Direct Node | 0.414 | 0.766 | 1.016 | 0.762 | 71447 | 14.0 | 145.9 | 3/24 |
| Standalone | 0.458 | 0.835 | 1.059 | 0.831 | 65334 | 6.0 | 47.6 | 14/24 |
| Next.js Pages | 2.021 | 3.138 | 3.764 | 3.131 | 14945 | 116.0 | 343.2 | 24/24 |
| Next.js App | 2.066 | 3.016 | 3.550 | 3.010 | 14682 | 114.0 | 394.5 | 24/24 |
| React Router | 0.410 | 0.792 | 1.034 | 0.789 | 70934 | 12.0 | 308.4 | 4/24 |
| TanStack Start | 0.827 | 1.183 | 1.629 | 1.176 | 36663 | 46.0 | 262.3 | 24/24 |

## Rotating 1,000 URLs at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.813 | 1.602 | 2.224 | 1.597 | 34260 | 45.9 | 173.3 |  |
| Vessel alpha.18 | 0.954 | 1.893 | 2.596 | 1.886 | 28128 | 55.2 | 309.1 | 24/24 |
| Direct Node | 0.789 | 1.465 | 1.975 | 1.460 | 36221 | 32.1 | 172.1 | 8/24 |
| Standalone | 0.655 | 1.067 | 1.563 | 1.062 | 45445 | 31.7 | 48.8 | 0/24 |
| Next.js Pages | 4.846 | 7.389 | 11.539 | 7.381 | 5975 | 235.2 | 348.9 | 24/24 |
| Next.js App | 15.980 | 19.468 | 31.186 | 19.460 | 1944 | 743.4 | 410.8 | 24/24 |
| React Router | 9.498 | 14.852 | 19.537 | 14.843 | 3187 | 400.3 | 308.8 | 24/24 |
| TanStack Start | 2.458 | 4.155 | 5.777 | 4.146 | 11671 | 120.9 | 263.6 | 24/24 |

## Scheduled 500 reads per second

Latencies include delay from the planned send time. The two extra columns show p95 dispatch delay and p95 measured from actual send. All times are in ms.

| Server | p50 | p95 | p99 | First byte p95 | Delay | After send | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 1.832 | 3.329 | 4.219 | 3.277 | 2.800 | 0.929 | 341.7 | 149.3 |  |
| Vessel alpha.18 | 1.871 | 3.458 | 4.113 | 3.409 | 2.701 | 1.118 | 420.8 | 275.8 | 13/24 |
| Direct Node | 1.681 | 3.220 | 4.188 | 3.184 | 2.740 | 0.894 | 304.2 | 144.5 | 5/24 |
| Standalone | 1.611 | 3.136 | 3.733 | 3.071 | 2.676 | 0.639 | 200.0 | 47.9 | 5/24 |
| Next.js Pages | 2.172 | 4.043 | 5.758 | 3.995 | 2.708 | 2.391 | 816.7 | 348.1 | 24/24 |
| Next.js App | 2.368 | 5.284 | 8.339 | 5.248 | 2.806 | 3.753 | 1095.8 | 402.0 | 24/24 |
| React Router | 2.002 | 3.662 | 4.771 | 3.623 | 2.506 | 2.138 | 891.7 | 309.7 | 19/24 |
| TanStack Start | 2.000 | 3.761 | 4.821 | 3.722 | 2.860 | 1.582 | 629.2 | 259.2 | 20/24 |

## First response and variation

Startup runs from launching a production server to the first complete, verified page, including polling time. The ranges show the smallest and largest per-round median for fresh HTML at 32 clients. Body sizes exclude response headers.

| Server | Startup ms | 32-client p50 range, ms | HTML bytes | Requests checked |
| --- | ---: | ---: | ---: | ---: |
| Vessel preview | 75.3 | 0.712 to 1.028 | 2108 | 2,197,011 |
| Vessel alpha.18 | 69.3 | 0.884 to 1.163 | 2108 | 1,909,770 |
| Direct Node | 52.1 | 0.730 to 0.961 | 2108 | 2,284,547 |
| Standalone | 15.8 | 0.641 to 0.759 | 2108 | 2,731,954 |
| Next.js Pages | 141.1 | 4.400 to 5.723 | 2917 | 839,971 |
| Next.js App | 197.2 | 14.537 to 18.620 | 7453 | 650,186 |
| React Router | 68.6 | 8.539 to 10.425 | 5593 | 712,267 |
| TanStack Start | 62.6 | 2.118 to 2.770 | 2507 | 1,123,186 |

## Process costs by role

Memory was sampled after the first response. CPU time covers the 10,000 timed HTML requests at 32 clients in each round, excluding startup, warmup and load generation. A separate Blood listener and Node renderer can work at the same time. End-to-end latency and CPU time measure different things.

| Server | Role | RSS MiB | CPU µs/request |
| --- | ---: | ---: | ---: |
| Vessel preview | Blood listener and supervisor | 2.23 | 12.5 |
| Vessel preview | Node renderer | 70.22 | 36.0 |
| Vessel alpha.18 | Node supervisor | 63.85 | 0.0 |
| Vessel alpha.18 | Node renderer | 70.42 | 45.5 |
| Vessel alpha.18 | Blood listener | 2.25 | 13.0 |
| Direct Node | Direct Node | 75.98 | 34.0 |
| Standalone | Blood and embedded V8 | 27.29 | 34.0 |

A value of 0.0 µs can mean the change was smaller than one 10 ms tick for an entire block. The component medians need not add up to the median of a sum. The memory samples above precede the workload snapshots used in the other tables.

The [archived measurements](pressure.json.gz) retain each block summary and launch. The original per-request trace had SHA-256 `073fe14829eff6aa1434fa057a6dced96a708bd287cfba5157a00cd1f4c276c5`. The staged inputs had SHA-256 `665d640ba30844b3eff934e224ff1a7d4c66c782c6bc63cfc115618f1bc9c575`.
