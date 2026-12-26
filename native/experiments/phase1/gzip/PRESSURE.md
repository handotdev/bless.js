# File reads during concurrent compression

The [compression comparison](README.md) also checks how a small page fares when large pages compete for the same server. The driver verified 153,600 small responses and 640,000 compressed responses. Cells show medians of ten rounds. In every table, wins count rounds in which the updated preview had a lower **small page p95** than the earlier preview.

Four foreground sockets requested 256 pages per second for two seconds. Each request carried a cookie. The live loader read a warm 4 KiB JSON file and rendered one title on every request. The standalone compiler embeds this literal file, so its result includes different I/O work. For the other engines, asynchronous filesystem work can compete with gzip.

Eight other sockets requested the 64 KiB live page at 1,600 requests per second, either evenly spaced or in groups of eight every 5 ms. The quiet control sent only the small reads. Latencies start at the scheduled send, include any delay starting a request and end when the full response arrives. The generator uses one clock to signal the scheduled sockets and waits for every request. It may occupy a CPU core while timing the sends. The CPU figures count only the server processes.

## macOS ARM64 with Node v22.18.0

File read and render, p50 / p95 / p99 in ms.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| File read alone | 4 | 0.474 / 0.865 / 1.084 | 0.403 / 0.754 / 0.921 | 0.472 / 0.838 / 1.091 | 0.413 / 0.844 / 0.972 | 0.259 / 0.368 / 0.532 | 4/10 |
| Even spacing | 4 | 0.707 / 1.411 / 2.280 | 0.623 / 1.046 / 1.505 | 0.625 / 0.980 / 1.387 | 0.605 / 1.101 / 1.472 | 0.236 / 0.456 / 0.574 | 5/10 |
| Bursts of eight | 4 | 0.970 / 3.269 / 3.830 | 0.541 / 2.593 / 3.090 | 0.510 / 1.890 / 2.378 | 0.461 / 1.619 / 2.080 | 0.300 / 1.647 / 1.911 | 9/10 |

The same small reads measured from actual send to completion, p50 / p95 / p99 in ms. These exclude dispatch delay.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| File read alone | 4 | 0.454 / 0.847 / 1.059 | 0.388 / 0.736 / 0.893 | 0.458 / 0.820 / 1.071 | 0.398 / 0.815 / 0.954 | 0.242 / 0.346 / 0.516 | 4/10 |
| Even spacing | 4 | 0.689 / 1.373 / 2.248 | 0.606 / 1.025 / 1.491 | 0.609 / 0.964 / 1.320 | 0.589 / 1.077 / 1.455 | 0.218 / 0.438 / 0.551 | 5/10 |
| Bursts of eight | 4 | 0.955 / 3.253 / 3.813 | 0.522 / 2.550 / 3.069 | 0.492 / 1.853 / 2.357 | 0.440 / 1.580 / 1.974 | 0.282 / 1.617 / 1.872 | 9/10 |

Concurrent gzip response, p50 / p95 / p99 in ms.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| File read alone | 4 | n/a | n/a | n/a | n/a | n/a | 4/10 |
| Even spacing | 4 | 0.530 / 0.710 / 1.115 | 0.430 / 0.553 / 0.745 | 0.432 / 0.550 / 0.789 | 0.417 / 0.558 / 0.781 | 0.343 / 0.430 / 0.546 | 5/10 |
| Bursts of eight | 4 | 1.769 / 3.013 / 3.438 | 1.317 / 2.312 / 2.855 | 1.438 / 2.086 / 2.596 | 1.300 / 1.861 / 2.286 | 1.135 / 1.936 / 2.220 | 9/10 |

Dispatch delay p95 in ms for the small reads / concurrent responses, then server CPU in µs per completed request of either kind.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| File read alone | 4 | 0.025 / n/a / 372.5 | 0.023 / n/a / 342.4 | 0.027 / n/a / 402.9 | 0.025 / n/a / 341.6 | 0.023 / n/a / 81.6 | 4/10 |
| Even spacing | 4 | 0.027 / 0.021 / 446.5 | 0.024 / 0.019 / 369.4 | 0.026 / 0.020 / 354.1 | 0.025 / 0.019 / 348.6 | 0.025 / 0.017 / 211.7 | 5/10 |
| Bursts of eight | 4 | 0.038 / 0.108 / 381.5 | 0.034 / 0.098 / 300.7 | 0.049 / 0.121 / 360.4 | 0.043 / 0.106 / 309.8 | 0.037 / 0.110 / 202.0 | 9/10 |

## Linux ARM64 with Node v22.24.0

File read and render, p50 / p95 / p99 in ms.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| File read alone | 4 | 0.704 / 0.929 / 1.076 | 0.690 / 0.943 / 1.135 | 0.690 / 0.983 / 1.178 | 0.637 / 0.837 / 0.949 | 0.364 / 0.529 / 0.660 | 5/10 |
| Even spacing | 4 | 1.228 / 2.210 / 2.950 | 0.900 / 1.452 / 1.961 | 0.892 / 1.416 / 1.689 | 0.848 / 1.389 / 1.793 | 0.346 / 0.580 / 0.716 | 6/10 |
| Bursts of eight | 4 | 1.445 / 3.682 / 4.297 | 0.806 / 2.895 / 3.390 | 0.750 / 2.238 / 2.689 | 0.674 / 2.153 / 2.604 | 0.383 / 1.764 / 2.100 | 9/10 |

The same small reads measured from actual send to completion, p50 / p95 / p99 in ms. These exclude dispatch delay.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| File read alone | 4 | 0.664 / 0.886 / 1.015 | 0.650 / 0.899 / 1.085 | 0.651 / 0.933 / 1.138 | 0.600 / 0.785 / 0.888 | 0.326 / 0.476 / 0.605 | 5/10 |
| Even spacing | 4 | 1.187 / 2.170 / 2.914 | 0.866 / 1.414 / 1.928 | 0.859 / 1.373 / 1.622 | 0.813 / 1.340 / 1.761 | 0.309 / 0.544 / 0.648 | 6/10 |
| Bursts of eight | 4 | 1.408 / 3.640 / 4.257 | 0.758 / 2.835 / 3.320 | 0.712 / 2.154 / 2.651 | 0.635 / 2.056 / 2.535 | 0.346 / 1.713 / 2.028 | 9/10 |

Concurrent gzip response, p50 / p95 / p99 in ms.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| File read alone | 4 | n/a | n/a | n/a | n/a | n/a | 5/10 |
| Even spacing | 4 | 0.666 / 0.924 / 1.230 | 0.532 / 0.709 / 0.961 | 0.532 / 0.689 / 0.808 | 0.496 / 0.644 / 0.856 | 0.444 / 0.573 / 0.684 | 6/10 |
| Bursts of eight | 4 | 1.976 / 3.379 / 3.893 | 1.526 / 2.604 / 3.034 | 1.788 / 2.475 / 2.816 | 1.637 / 2.281 / 2.767 | 1.252 / 2.053 / 2.324 | 9/10 |

Dispatch delay p95 in ms for the small reads / concurrent responses, then server CPU in µs per completed request of either kind.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| File read alone | 4 | 0.058 / n/a / 459.0 | 0.059 / n/a / 498.0 | 0.060 / n/a / 488.3 | 0.055 / n/a / 419.9 | 0.057 / n/a / 146.5 | 5/10 |
| Even spacing | 4 | 0.057 / 0.049 / 521.3 | 0.048 / 0.042 / 421.6 | 0.047 / 0.040 / 425.6 | 0.049 / 0.042 / 393.3 | 0.048 / 0.038 / 247.8 | 6/10 |
| Bursts of eight | 4 | 0.067 / 0.166 / 420.3 | 0.064 / 0.159 / 331.4 | 0.071 / 0.166 / 402.7 | 0.080 / 0.177 / 348.9 | 0.064 / 0.163 / 220.9 | 9/10 |
