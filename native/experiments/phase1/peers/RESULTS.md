# Eight production configurations on Linux ARM64

The [experiment](README.md) checked 12,000,562 timed responses in 1152 blocks across 192 fresh process launches. Every block completed without request errors. The pilot and warmups are excluded.

The largest wall-clock gap outside a measured block was 1303 ms, including setup, teardown and warmup. The host wall and monotonic clocks differed by 9 ms over the whole run. See the [clock check](../../../../bench/peers/clock.mjs).

Each cell is the median of 24 round measurements. All times are in milliseconds. The first three percentiles measure full responses. The next column measures time to the first byte. Wins count the rounds in which the new default Vessel server had a lower p50 than the indicated row. The request counts vary only in the two-second test of 1,000 URLs.

CPU is server time in microseconds per completed request. RSS sums resident memory across the server processes using the larger of two snapshots per block. Shared pages can count more than once. The local container reported 14 logical CPUs and 7.75 GiB of memory.

## Live HTML at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.851 | 1.717 | 2.371 | 1.712 | 32521 | 49.5 | 160.1 |  |
| Vessel alpha.18 | 1.042 | 2.215 | 3.187 | 2.205 | 24806 | 65.5 | 275.2 | 24/24 |
| Direct Node | 0.869 | 1.626 | 2.243 | 1.619 | 32367 | 36.5 | 157.9 | 14/24 |
| Standalone | 0.704 | 1.059 | 1.519 | 1.055 | 42214 | 36.0 | 47.9 | 0/24 |
| Next.js Pages | 5.503 | 8.465 | 13.247 | 8.450 | 5253 | 273.0 | 347.5 | 24/24 |
| Next.js App | 18.436 | 22.578 | 33.882 | 22.558 | 1699 | 811.0 | 408.6 | 24/24 |
| React Router | 10.242 | 15.678 | 21.132 | 15.666 | 2970 | 440.5 | 309.9 | 24/24 |
| TanStack Start | 2.631 | 4.674 | 6.341 | 4.663 | 10712 | 130.5 | 259.9 | 24/24 |

## Live HTML at 1 client

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.141 | 0.196 | 0.271 | 0.182 | 6313 | 97.5 | 154.0 |  |
| Vessel alpha.18 | 0.144 | 0.214 | 0.299 | 0.198 | 5918 | 115.0 | 253.8 | 14/24 |
| Direct Node | 0.097 | 0.150 | 0.216 | 0.137 | 8618 | 80.0 | 150.1 | 0/24 |
| Standalone | 0.119 | 0.161 | 0.210 | 0.148 | 7420 | 75.0 | 47.6 | 4/24 |
| Next.js Pages | 0.240 | 0.453 | 1.494 | 0.433 | 3349 | 315.0 | 341.9 | 24/24 |
| Next.js App | 0.763 | 1.411 | 2.681 | 1.374 | 1112 | 1095.0 | 396.9 | 24/24 |
| React Router | 0.384 | 0.683 | 1.324 | 0.664 | 2192 | 502.5 | 308.3 | 24/24 |
| TanStack Start | 0.146 | 0.244 | 0.440 | 0.230 | 5677 | 155.0 | 260.2 | 17/24 |

## JSON at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.770 | 1.688 | 2.869 | 1.681 | 34522 | 57.0 | 156.2 |  |
| Vessel alpha.18 | 0.792 | 1.692 | 2.372 | 1.686 | 34169 | 52.0 | 271.9 | 17/24 |
| Direct Node | 0.730 | 1.623 | 2.523 | 1.616 | 36029 | 42.0 | 154.3 | 10/24 |
| Standalone | 0.475 | 0.970 | 1.215 | 0.966 | 57364 | 24.0 | 48.0 | 0/24 |
| Next.js Pages | 1.849 | 3.486 | 4.234 | 3.478 | 15213 | 90.0 | 344.5 | 24/24 |
| Next.js App | 3.561 | 6.184 | 8.398 | 6.175 | 8023 | 173.0 | 392.8 | 24/24 |
| React Router | 3.066 | 3.987 | 6.537 | 3.980 | 9809 | 116.0 | 308.9 | 24/24 |
| TanStack Start | 0.579 | 1.382 | 2.290 | 1.377 | 45074 | 40.0 | 259.9 | 1/24 |

## SVG at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.461 | 0.831 | 1.108 | 0.828 | 64409 | 8.0 | 159.0 |  |
| Vessel alpha.18 | 0.447 | 0.808 | 1.038 | 0.804 | 66270 | 6.0 | 271.1 | 8/24 |
| Direct Node | 0.417 | 0.809 | 1.061 | 0.804 | 69037 | 16.0 | 155.4 | 4/24 |
| Standalone | 0.457 | 0.830 | 1.050 | 0.825 | 64250 | 6.0 | 47.6 | 14/24 |
| Next.js Pages | 2.282 | 3.630 | 4.364 | 3.623 | 13306 | 128.0 | 342.6 | 24/24 |
| Next.js App | 2.269 | 3.292 | 4.000 | 3.284 | 13606 | 122.0 | 387.7 | 24/24 |
| React Router | 0.416 | 0.796 | 1.050 | 0.792 | 69035 | 14.0 | 310.5 | 2/24 |
| TanStack Start | 0.907 | 1.282 | 1.692 | 1.274 | 33447 | 51.0 | 260.8 | 24/24 |

## Rotating 1,000 URLs at 32 clients

| Server | p50 | p95 | p99 | First byte p95 | Req/s | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 0.826 | 1.653 | 2.362 | 1.647 | 33200 | 48.0 | 180.9 |  |
| Vessel alpha.18 | 0.997 | 2.001 | 2.851 | 1.995 | 26825 | 57.2 | 304.4 | 24/24 |
| Direct Node | 0.831 | 1.607 | 2.266 | 1.601 | 33324 | 34.8 | 176.1 | 13/24 |
| Standalone | 0.691 | 1.091 | 1.623 | 1.086 | 42953 | 34.3 | 48.8 | 0/24 |
| Next.js Pages | 5.521 | 8.457 | 13.412 | 8.445 | 5282 | 274.0 | 346.4 | 24/24 |
| Next.js App | 18.625 | 23.537 | 34.908 | 23.526 | 1655 | 874.1 | 407.0 | 24/24 |
| React Router | 10.556 | 15.767 | 21.861 | 15.758 | 2893 | 452.1 | 309.3 | 24/24 |
| TanStack Start | 2.532 | 4.521 | 6.207 | 4.512 | 11198 | 132.2 | 261.5 | 24/24 |

## Scheduled 500 reads per second

Latencies include delay from the planned send time. The two extra columns show p95 dispatch delay and p95 measured from actual send. All times are in ms.

| Server | p50 | p95 | p99 | First byte p95 | Delay | After send | CPU µs | RSS MiB | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vessel preview | 1.703 | 3.309 | 3.853 | 3.282 | 2.657 | 0.909 | 333.3 | 159.3 |  |
| Vessel alpha.18 | 1.782 | 3.308 | 3.917 | 3.259 | 2.675 | 0.933 | 350.0 | 273.8 | 15/24 |
| Direct Node | 1.571 | 3.040 | 3.675 | 3.000 | 2.539 | 0.730 | 258.3 | 157.6 | 9/24 |
| Standalone | 1.651 | 2.970 | 3.538 | 2.923 | 2.540 | 0.583 | 175.0 | 47.9 | 9/24 |
| Next.js Pages | 2.179 | 3.794 | 4.428 | 3.745 | 2.634 | 1.984 | 854.2 | 347.2 | 24/24 |
| Next.js App | 2.428 | 5.238 | 7.517 | 5.192 | 2.534 | 3.454 | 1237.5 | 408.1 | 24/24 |
| React Router | 2.006 | 3.723 | 4.558 | 3.657 | 2.669 | 2.234 | 841.7 | 308.8 | 20/24 |
| TanStack Start | 1.899 | 3.570 | 4.500 | 3.513 | 2.619 | 1.422 | 575.0 | 260.1 | 19/24 |

## First response and variation

Startup runs from launching a production server to the first complete, verified page, including polling time. The ranges show the smallest and largest per-round median for fresh HTML at 32 clients. Body sizes exclude response headers.

| Server | Startup ms | 32-client p50 range, ms | HTML bytes | Requests checked |
| --- | ---: | ---: | ---: | ---: |
| Vessel preview | 82.4 | 0.736 to 1.035 | 2108 | 2,141,871 |
| Vessel alpha.18 | 77.5 | 0.903 to 1.215 | 2108 | 1,846,035 |
| Direct Node | 55.9 | 0.755 to 1.099 | 2108 | 2,164,213 |
| Standalone | 17.1 | 0.645 to 0.789 | 2108 | 2,621,865 |
| Next.js Pages | 155.3 | 5.016 to 6.206 | 2917 | 807,716 |
| Next.js App | 223.4 | 16.642 to 21.521 | 7453 | 636,461 |
| React Router | 74.2 | 9.613 to 11.442 | 5593 | 695,777 |
| TanStack Start | 65.2 | 2.218 to 3.063 | 2507 | 1,086,624 |

## Process costs by role

Memory was sampled after the first response. CPU time covers the 10,000 timed HTML requests at 32 clients in each round, excluding startup, warmup and load generation. A separate Blood listener and Node renderer can work at the same time. End-to-end latency and CPU time measure different things.

| Server | Role | RSS MiB | CPU µs/request |
| --- | ---: | ---: | ---: |
| Vessel preview | Blood listener and supervisor | 2.22 | 13.5 |
| Vessel preview | Node renderer | 70.26 | 36.0 |
| Vessel alpha.18 | Node supervisor | 63.87 | 0.0 |
| Vessel alpha.18 | Node renderer | 70.38 | 52.0 |
| Vessel alpha.18 | Blood listener | 2.25 | 14.5 |
| Direct Node | Direct Node | 75.91 | 36.5 |
| Standalone | Blood and embedded V8 | 27.19 | 36.0 |

A value of 0.0 µs can mean the change was smaller than one 10 ms tick for an entire block. The component medians need not add up to the median of a sum. The memory samples above precede the workload snapshots used in the other tables.

The [archived measurements](summary.json.gz) retain each block summary and launch. The original per-request trace had SHA-256 `1918203af1d469c60768e3ce100711a2af69a1def42aa7a04a0f8a2f31857bc8`. The staged inputs had SHA-256 `84e42a1567e036a66c46fca6155adaf08259f8d969b84fa55f341406388be793`.
