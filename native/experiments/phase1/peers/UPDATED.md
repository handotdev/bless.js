# Eight production configurations on Linux ARM64

This repeat uses the [API preview](../api/README.md). The [earlier comparison](RESULTS.md) uses the preceding SDK. Each study includes its own controls.

The [experiment](README.md) checked 12,404,871 timed responses in 1152 blocks across 192 fresh process launches. Every block completed without request errors. The pilot and warmups are excluded.

The largest wall-clock gap outside a measured block was 1184 ms, including setup, teardown and warmup. The host wall and monotonic clocks differed by 40 ms over the whole run. See the [clock check](../../../../bench/peers/clock.mjs).

Each cell is the median of 24 round measurements. All times are in milliseconds. The first three percentiles measure full responses. The next column measures time to the first byte. Wins count the rounds in which the new default Vessel server had a lower p50 than the indicated row. The request counts vary only in the two-second test of 1,000 URLs.

CPU is server time in microseconds per completed request. RSS sums resident memory across the server processes using the larger of two snapshots per block. Shared pages can count more than once. The local container reported 14 logical CPUs and 7.75 GiB of memory.

## Live HTML at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.841 | 1.609 | 2.317 | 1.603 | 33862 | 47.5 | 150.4 |  |
| Vessel alpha.18 | 1.021 | 2.027 | 2.760 | 2.018 | 26556 | 61.0 | 276.1 | 24/24 |
| Direct Node | 0.829 | 1.518 | 2.010 | 1.510 | 35360 | 33.5 | 147.8 | 12/24 |
| Standalone | 0.671 | 1.067 | 1.426 | 1.062 | 44418 | 33.0 | 48.0 | 0/24 |
| Next.js Pages | 4.862 | 7.582 | 12.341 | 7.572 | 5849 | 249.0 | 348.3 | 24/24 |
| Next.js App | 15.986 | 19.270 | 29.926 | 19.258 | 1964 | 719.0 | 411.1 | 24/24 |
| React Router | 9.239 | 14.559 | 19.255 | 14.551 | 3254 | 399.0 | 311.2 | 24/24 |
| TanStack Start | 2.508 | 4.201 | 5.842 | 4.194 | 11334 | 122.0 | 259.9 | 24/24 |

## Live HTML at 1 client

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.123 | 0.151 | 0.198 | 0.141 | 7285 | 85.0 | 144.5 |  |
| Vessel alpha.18 | 0.130 | 0.165 | 0.230 | 0.154 | 6880 | 95.0 | 257.7 | 17/24 |
| Direct Node | 0.090 | 0.112 | 0.153 | 0.101 | 9618 | 55.0 | 141.2 | 0/24 |
| Standalone | 0.110 | 0.139 | 0.163 | 0.128 | 8311 | 60.0 | 47.5 | 5/24 |
| Next.js Pages | 0.214 | 0.323 | 1.186 | 0.311 | 3930 | 277.5 | 342.4 | 24/24 |
| Next.js App | 0.583 | 0.910 | 2.178 | 0.891 | 1487 | 865.0 | 396.2 | 24/24 |
| React Router | 0.336 | 0.491 | 1.063 | 0.475 | 2601 | 427.5 | 308.4 | 24/24 |
| TanStack Start | 0.141 | 0.182 | 0.361 | 0.171 | 6185 | 142.5 | 259.0 | 24/24 |

## JSON at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.576 | 1.141 | 1.534 | 1.136 | 48419 | 41.0 | 147.2 |  |
| Vessel alpha.18 | 0.762 | 1.525 | 2.145 | 1.520 | 34999 | 52.0 | 275.4 | 23/24 |
| Direct Node | 0.533 | 1.005 | 1.350 | 1.000 | 52176 | 27.0 | 145.8 | 5/24 |
| Standalone | 0.471 | 0.946 | 1.095 | 0.941 | 60081 | 24.0 | 47.8 | 1/24 |
| Next.js Pages | 1.803 | 3.166 | 4.085 | 3.159 | 15876 | 87.0 | 345.6 | 24/24 |
| Next.js App | 3.167 | 5.383 | 7.494 | 5.377 | 9018 | 160.0 | 388.1 | 24/24 |
| React Router | 2.881 | 3.409 | 5.970 | 3.402 | 10460 | 110.0 | 309.4 | 24/24 |
| TanStack Start | 0.575 | 1.296 | 2.250 | 1.291 | 46620 | 39.0 | 259.8 | 19/24 |

## SVG at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.449 | 0.815 | 0.968 | 0.808 | 66709 | 8.0 | 147.7 |  |
| Vessel alpha.18 | 0.446 | 0.791 | 0.964 | 0.787 | 66864 | 6.0 | 274.2 | 9/24 |
| Direct Node | 0.417 | 0.774 | 0.939 | 0.769 | 71182 | 14.0 | 145.7 | 2/24 |
| Standalone | 0.449 | 0.839 | 0.980 | 0.836 | 66543 | 6.0 | 47.6 | 8/24 |
| Next.js Pages | 2.042 | 3.130 | 3.784 | 3.121 | 14727 | 119.0 | 346.4 | 24/24 |
| Next.js App | 2.042 | 2.986 | 3.514 | 2.981 | 14983 | 112.0 | 371.0 | 24/24 |
| React Router | 0.425 | 0.800 | 0.990 | 0.796 | 68721 | 12.0 | 311.2 | 9/24 |
| TanStack Start | 0.854 | 1.172 | 1.617 | 1.168 | 35726 | 48.0 | 261.7 | 24/24 |

## Rotating 1,000 URLs at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.792 | 1.574 | 2.258 | 1.569 | 34582 | 45.6 | 173.5 |  |
| Vessel alpha.18 | 0.952 | 1.901 | 2.627 | 1.895 | 28185 | 54.6 | 303.6 | 24/24 |
| Direct Node | 0.798 | 1.495 | 2.093 | 1.490 | 35313 | 33.0 | 171.0 | 14/24 |
| Standalone | 0.655 | 1.067 | 1.505 | 1.062 | 45503 | 31.7 | 48.9 | 0/24 |
| Next.js Pages | 4.895 | 7.715 | 11.943 | 7.707 | 5820 | 242.9 | 347.2 | 24/24 |
| Next.js App | 16.066 | 19.551 | 28.912 | 19.540 | 1940 | 742.9 | 406.4 | 24/24 |
| React Router | 9.313 | 14.494 | 19.367 | 14.487 | 3248 | 391.9 | 311.9 | 24/24 |
| TanStack Start | 2.494 | 4.130 | 5.780 | 4.122 | 11612 | 124.2 | 261.4 | 24/24 |

## Scheduled 500 reads per second

Latencies include delay from the planned send time. The two extra columns show p95 dispatch delay and p95 measured from actual send. All times are in ms.

| Server | p50 | p95 | p99 | First byte p95 | Delay | After send | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 1.667 | 3.271 | 3.961 | 3.234 | 2.733 | 0.828 | 358.3 | 148.9 |  |
| Vessel alpha.18 | 1.799 | 3.293 | 4.380 | 3.261 | 2.724 | 1.045 | 383.3 | 275.7 | 17/24 |
| Direct Node | 1.587 | 3.069 | 3.841 | 3.024 | 2.591 | 0.863 | 291.7 | 146.2 | 7/24 |
| Standalone | 1.621 | 3.127 | 3.646 | 3.082 | 2.726 | 0.663 | 208.3 | 47.9 | 12/24 |
| Next.js Pages | 2.130 | 4.001 | 5.046 | 3.955 | 2.699 | 2.285 | 808.3 | 347.0 | 24/24 |
| Next.js App | 2.369 | 5.163 | 7.888 | 5.112 | 2.591 | 3.772 | 1137.5 | 401.9 | 24/24 |
| React Router | 2.016 | 3.670 | 4.650 | 3.615 | 2.662 | 1.998 | 895.8 | 310.4 | 22/24 |
| TanStack Start | 1.912 | 3.623 | 4.611 | 3.585 | 2.635 | 1.554 | 629.2 | 260.0 | 20/24 |

## First response and variation

Startup runs from launching a production server to the first complete, verified page, including polling time. The ranges show the smallest and largest per-round median for fresh HTML at 32 clients. Body sizes exclude response headers.

| Server | Startup ms | 32-client p50 range, ms | HTML bytes | Requests checked |
| --- | ---: | ---: | ---: | ---: |
| Vessel preview | 76.2 | 0.722 to 0.978 | 2108 | 2,211,358 |
| Vessel alpha.18 | 70.7 | 0.871 to 1.186 | 2108 | 1,911,067 |
| Direct Node | 52.4 | 0.741 to 0.947 | 2108 | 2,250,758 |
| Standalone | 16.0 | 0.623 to 0.855 | 2108 | 2,722,300 |
| Next.js Pages | 144.9 | 4.511 to 5.782 | 2917 | 835,278 |
| Next.js App | 199.6 | 14.832 to 18.030 | 7453 | 649,382 |
| React Router | 69.4 | 8.514 to 11.153 | 5593 | 712,092 |
| TanStack Start | 61.2 | 2.158 to 2.926 | 2507 | 1,112,636 |

## Process costs by role

Memory was sampled after the first response. CPU time covers the 10,000 timed HTML requests at 32 clients in each round, excluding startup, warmup and load generation. A separate Blood listener and Node renderer can work at the same time. End-to-end latency and CPU time measure different things.

| Server | Role | RSS MiB | CPU µs/request |
| --- | ---: | ---: | ---: |
| Vessel preview | Blood listener and supervisor | 2.22 | 12.0 |
| Vessel preview | Node renderer | 70.23 | 35.0 |
| Vessel alpha.18 | Node supervisor | 63.88 | 0.0 |
| Vessel alpha.18 | Node renderer | 70.38 | 47.5 |
| Vessel alpha.18 | Blood listener | 2.25 | 13.0 |
| Direct Node | Direct Node | 75.94 | 33.5 |
| Standalone | Blood and embedded V8 | 27.19 | 33.0 |

A value of 0.0 µs can mean the change was smaller than one 10 ms tick for an entire block. The component medians need not add up to the median of a sum. The memory samples above precede the workload snapshots used in the other tables.

The [archived measurements](updated.json.gz) retain each block summary and launch. The original per-request trace had SHA-256 `83cb00bb65e6be1e734830fb8e7eab250448d12568633650465a5d6f49dcf2cd`. The staged inputs had SHA-256 `88992f028445c1dde636b862567e03f414818ff87798331c55e0bec0296761b5`.
