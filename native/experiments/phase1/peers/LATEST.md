# Eight production configurations on Linux ARM64

This study uses the same package as the [live read test](../headers/README.md). All catalog requests exercise live handlers or static file delivery. The warmup precedes each timed block.

The [experiment](README.md) checked 12,566,981 timed responses in 1152 blocks across 192 fresh process launches. Every block completed without request errors. The pilot and warmups are excluded.

The largest wall-clock gap outside a measured block was 1108 ms, including setup, teardown and warmup. The host wall and monotonic clocks differed by 6 ms over the whole run. See the [clock check](../../../../bench/peers/clock.mjs).

Each cell is the median of 24 round measurements. All times are in milliseconds. The first three percentiles measure full responses. The next column measures time to the first byte. Wins count the rounds in which the new default Vessel server had a lower p50 than the indicated row. The request counts vary only in the two-second test of 1,000 URLs.

CPU is server time in microseconds per completed request. RSS sums resident memory across the server processes using the larger of two snapshots per block. Shared pages can count more than once. The local container reported 14 logical CPUs and 7.75 GiB of memory.

## Live HTML at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.797 | 1.579 | 1.881 | 1.575 | 35495 | 46.0 | 148.9 |  |
| Vessel alpha.18 | 0.980 | 1.961 | 2.723 | 1.954 | 27734 | 57.5 | 276.2 | 24/24 |
| Direct Node | 0.810 | 1.465 | 1.984 | 1.460 | 36012 | 34.0 | 147.9 | 13/24 |
| Standalone | 0.673 | 0.960 | 1.247 | 0.956 | 45154 | 33.0 | 47.9 | 0/24 |
| Next.js Pages | 4.963 | 7.558 | 11.793 | 7.548 | 5798 | 243.0 | 347.7 | 24/24 |
| Next.js App | 15.805 | 19.408 | 29.861 | 19.395 | 1974 | 708.5 | 412.7 | 24/24 |
| React Router | 9.350 | 14.697 | 19.340 | 14.689 | 3234 | 396.5 | 309.3 | 24/24 |
| TanStack Start | 2.470 | 3.988 | 5.829 | 3.979 | 11613 | 120.5 | 260.2 | 24/24 |

## Live HTML at 1 client

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.121 | 0.146 | 0.205 | 0.137 | 7401 | 85.0 | 144.3 |  |
| Vessel alpha.18 | 0.128 | 0.159 | 0.210 | 0.148 | 6989 | 90.0 | 256.5 | 16/24 |
| Direct Node | 0.088 | 0.111 | 0.145 | 0.100 | 9698 | 60.0 | 141.3 | 0/24 |
| Standalone | 0.109 | 0.128 | 0.142 | 0.119 | 8270 | 60.0 | 47.6 | 0/24 |
| Next.js Pages | 0.216 | 0.321 | 1.160 | 0.309 | 3909 | 280.0 | 340.6 | 24/24 |
| Next.js App | 0.571 | 0.941 | 2.125 | 0.921 | 1498 | 832.5 | 391.7 | 24/24 |
| React Router | 0.342 | 0.492 | 1.030 | 0.476 | 2588 | 437.5 | 307.9 | 24/24 |
| TanStack Start | 0.142 | 0.182 | 0.378 | 0.173 | 6141 | 145.0 | 259.3 | 21/24 |

## JSON at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.536 | 1.101 | 1.538 | 1.097 | 51567 | 39.0 | 146.7 |  |
| Vessel alpha.18 | 0.752 | 1.566 | 2.077 | 1.560 | 35627 | 50.0 | 275.3 | 24/24 |
| Direct Node | 0.511 | 0.988 | 1.256 | 0.982 | 55836 | 27.0 | 146.5 | 9/24 |
| Standalone | 0.455 | 0.926 | 1.040 | 0.922 | 61684 | 22.0 | 47.9 | 0/24 |
| Next.js Pages | 1.819 | 3.224 | 4.143 | 3.217 | 15879 | 86.0 | 345.6 | 24/24 |
| Next.js App | 3.220 | 5.191 | 7.402 | 5.183 | 8929 | 154.0 | 393.6 | 24/24 |
| React Router | 2.867 | 3.565 | 5.999 | 3.558 | 10534 | 108.0 | 308.0 | 24/24 |
| TanStack Start | 0.593 | 1.569 | 2.258 | 1.562 | 46073 | 39.0 | 259.2 | 22/24 |

## SVG at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.457 | 0.811 | 0.965 | 0.807 | 66037 | 6.0 | 149.4 |  |
| Vessel alpha.18 | 0.448 | 0.800 | 0.984 | 0.796 | 66729 | 6.0 | 273.7 | 12/24 |
| Direct Node | 0.413 | 0.776 | 0.931 | 0.770 | 71744 | 14.0 | 145.8 | 2/24 |
| Standalone | 0.457 | 0.815 | 0.982 | 0.811 | 65522 | 6.0 | 47.7 | 10/24 |
| Next.js Pages | 2.029 | 3.115 | 3.701 | 3.110 | 15008 | 115.0 | 342.6 | 24/24 |
| Next.js App | 2.067 | 3.051 | 3.551 | 3.046 | 14684 | 113.0 | 387.0 | 24/24 |
| React Router | 0.408 | 0.779 | 0.925 | 0.774 | 72769 | 12.0 | 310.1 | 5/24 |
| TanStack Start | 0.850 | 1.180 | 1.641 | 1.175 | 35684 | 48.0 | 259.9 | 24/24 |

## Rotating 1,000 URLs at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.784 | 1.555 | 2.150 | 1.550 | 35419 | 44.2 | 173.6 |  |
| Vessel alpha.18 | 0.945 | 1.869 | 2.566 | 1.863 | 28538 | 53.9 | 309.8 | 24/24 |
| Direct Node | 0.779 | 1.446 | 2.018 | 1.441 | 36654 | 31.2 | 172.1 | 13/24 |
| Standalone | 0.652 | 1.040 | 1.390 | 1.035 | 45843 | 31.4 | 48.9 | 0/24 |
| Next.js Pages | 4.893 | 7.390 | 11.792 | 7.383 | 5949 | 241.3 | 348.5 | 24/24 |
| Next.js App | 16.011 | 19.661 | 31.317 | 19.645 | 1956 | 744.9 | 409.3 | 24/24 |
| React Router | 9.427 | 14.704 | 19.432 | 14.697 | 3211 | 395.7 | 310.9 | 24/24 |
| TanStack Start | 2.434 | 4.243 | 5.777 | 4.234 | 11643 | 123.5 | 261.7 | 24/24 |

## Scheduled 500 reads per second

Latencies include delay from the planned send time. The two extra columns show p95 dispatch delay and p95 measured from actual send. All times are in ms.

| Server | p50 | p95 | p99 | First byte p95 | Delay | After send | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 1.629 | 3.322 | 4.143 | 3.284 | 2.711 | 0.921 | 325.0 | 148.1 |  |
| Vessel alpha.18 | 1.717 | 3.209 | 3.848 | 3.170 | 2.672 | 0.950 | 362.5 | 278.0 | 13/24 |
| Direct Node | 1.589 | 3.133 | 3.577 | 3.091 | 2.783 | 0.688 | 266.7 | 148.0 | 11/24 |
| Standalone | 1.706 | 3.113 | 3.693 | 3.058 | 2.659 | 0.663 | 200.0 | 47.9 | 12/24 |
| Next.js Pages | 2.135 | 3.939 | 5.183 | 3.893 | 2.736 | 2.376 | 812.5 | 346.0 | 23/24 |
| Next.js App | 2.408 | 5.466 | 8.220 | 5.440 | 2.669 | 4.029 | 1058.3 | 411.3 | 24/24 |
| React Router | 1.913 | 3.697 | 4.883 | 3.646 | 2.534 | 2.157 | 845.8 | 308.8 | 18/24 |
| TanStack Start | 1.946 | 3.578 | 4.854 | 3.524 | 2.697 | 1.528 | 575.0 | 259.9 | 20/24 |

## First response and variation

Startup runs from launching a production server to the first complete, verified page, including polling time. The ranges show the smallest and largest per-round median for fresh HTML at 32 clients. Body sizes exclude response headers.

| Server | Startup ms | 32-client p50 range, ms | HTML bytes | Requests checked |
| --- | ---: | ---: | ---: | ---: |
| Vessel preview | 75.5 | 0.682 to 0.939 | 2108 | 2,257,485 |
| Vessel alpha.18 | 68.4 | 0.884 to 1.140 | 2108 | 1,927,386 |
| Direct Node | 52.1 | 0.739 to 0.924 | 2108 | 2,303,367 |
| Standalone | 15.6 | 0.618 to 0.754 | 2108 | 2,755,775 |
| Next.js Pages | 143.6 | 4.544 to 5.526 | 2917 | 840,450 |
| Next.js App | 201.6 | 14.818 to 16.592 | 7453 | 649,947 |
| React Router | 66.7 | 8.895 to 10.004 | 5593 | 712,705 |
| TanStack Start | 60.5 | 2.203 to 2.688 | 2507 | 1,119,866 |

## Process costs by role

Memory was sampled after the first response. CPU time covers the 10,000 timed HTML requests at 32 clients in each round, excluding startup, warmup and load generation. A separate Blood listener and Node renderer can work at the same time. End-to-end latency and CPU time measure different things.

| Server | Role | RSS MiB | CPU µs/request |
| --- | ---: | ---: | ---: |
| Vessel preview | Blood listener and supervisor | 2.24 | 12.0 |
| Vessel preview | Node renderer | 70.13 | 34.5 |
| Vessel alpha.18 | Node supervisor | 63.88 | 0.0 |
| Vessel alpha.18 | Node renderer | 70.30 | 47.0 |
| Vessel alpha.18 | Blood listener | 2.25 | 13.0 |
| Direct Node | Direct Node | 75.92 | 34.0 |
| Standalone | Blood and embedded V8 | 27.19 | 33.0 |

A value of 0.0 µs can mean the change was smaller than one 10 ms tick for an entire block. The component medians need not add up to the median of a sum. The memory samples above precede the workload snapshots used in the other tables.

The [archived measurements](latest.json.gz) retain each block summary and launch. The original per-request trace had SHA-256 `3d84847e9a43b0233383cac0b9a316657117b70ec66b62a1b53914b67d5ec291`. The staged inputs had SHA-256 `7e3ea796308df3bafc41a1da0bf83712bc15c29e9a8f1aa7b6e6c77cb18c04e6`.
