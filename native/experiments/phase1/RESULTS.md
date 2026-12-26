# Phase 1 response delivery

See the [method and interpretation](README.md). Regenerate with `node native/experiments/phase1/report.mjs`. Each number is the median of per-round measurements. Wins count rounds in which default Vessel completed a median request faster than alpha.18. Differences in work matter. A repeat file request gets a 304 on Phase 1 and direct Node, and a full 200 on alpha.18 and standalone. Public page rows compare an explicit snapshot with live rendering on the older engines.

## macOS ARM64

Apple M4 Pro · 14 logical CPUs available · Node v22.18.0 · React 19.3.1 · build `5b7c424fd0e39c8a` · 1,178,624 verified timed responses

### Vessel website

Each cell shows first byte p50 / completion p50 / completion p95 in ms over 8 rounds. Build `08c55529c881253e` includes all 16 public pages. The cookie forces live rendering on the same homepage URL.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Homepage | 16 | 6.513 / 13.210 / 15.142 | 0.279 / 0.309 / 0.758 | 0.417 / 0.445 / 1.164 | 10.412 / 10.453 / 11.115 | 8/8 |
| Getting started gzip | 16 | 4.719 / 4.757 / 8.753 | 0.187 / 0.212 / 0.512 | 0.373 / 0.406 / 0.872 | 3.661 / 3.696 / 4.527 | 8/8 |
| Guide navigation gzip | 16 | 1.233 / 1.261 / 2.652 | 0.193 / 0.216 / 0.531 | 0.405 / 0.436 / 0.907 | 0.836 / 0.867 / 1.154 | 8/8 |
| Benchmark report | 8 | 49.159 / 99.403 / 108.943 | 0.392 / 0.513 / 1.384 | 0.400 / 0.518 / 1.695 | 85.412 / 85.608 / 89.205 | 8/8 |
| Homepage with cookie | 16 | 6.495 / 13.497 / 14.470 | 13.321 / 13.369 / 15.353 | 13.313 / 13.358 / 14.751 | 10.562 / 10.601 / 11.379 | 5/8 |

Actual response body bytes follow. Standalone minifies the homepage’s inline animation. Encoders also produce different gzip sizes.

| Workload | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| Homepage | 44901 | 44901 | 44901 | 39889 |
| Getting started gzip | 5826 | 5685 | 5685 | 5818 |
| Guide navigation gzip | 2177 | 2152 | 2152 | 2184 |
| Benchmark report | 369809 | 369809 | 369809 | 369809 |
| Homepage with cookie | 44901 | 44901 | 44901 | 39889 |

### Controlled response time

First byte p50 / completion p50 / completion p95 in ms over 8 rounds.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small HTML | 1 | 0.075 / 0.086 / 0.152 | 0.080 / 0.093 / 0.160 | 0.060 / 0.070 / 0.128 | 0.064 / 0.075 / 0.131 | 4/8 |
| 64 KiB HTML | 1 | 0.272 / 0.363 / 0.574 | 0.210 / 0.247 / 0.445 | 0.172 / 0.201 / 0.336 | 0.124 / 0.150 / 0.252 | 8/8 |
| 256 KiB HTML | 1 | 0.867 / 1.194 / 2.151 | 0.563 / 0.680 / 1.558 | 0.511 / 0.590 / 1.417 | 0.274 / 0.340 / 0.559 | 8/8 |
| 4 MiB file | 1 | 0.537 / 6.635 / 8.561 | 0.224 / 1.074 / 1.562 | 0.475 / 1.874 / 2.629 | 0.135 / 1.296 / 1.842 | 8/8 |
| 256 KiB HTML at 512/s | 4 | 1.026 / 1.688 / 3.959 | 0.759 / 0.914 / 2.168 | 0.715 / 0.832 / 1.784 | 0.434 / 0.548 / 0.855 | 8/8 |
| 4 MiB file at 96/s | 4 | 0.737 / 7.316 / 10.680 | 0.457 / 1.557 / 2.546 | 0.752 / 2.230 / 4.036 | 0.346 / 1.769 / 2.950 | 8/8 |
| Small HTML | 32 | 0.777 / 0.797 / 1.889 | 0.947 / 0.970 / 2.499 | 0.979 / 1.002 / 2.195 | 0.425 / 0.439 / 1.001 | 4/8 |
| Small HTML with 4 downloads | 4 | 0.210 / 0.241 / 0.517 | 0.524 / 0.571 / 1.296 | 0.295 / 0.334 / 0.915 | 0.233 / 0.271 / 0.724 | 0/8 |
| 64 KiB HTML | 16 | 1.752 / 4.267 / 5.367 | 1.114 / 2.340 / 3.716 | 1.799 / 1.858 / 3.833 | 0.715 / 0.765 / 1.485 | 8/8 |
| 256 KiB HTML | 16 | 4.347 / 16.054 / 20.621 | 4.018 / 8.866 / 12.135 | 7.198 / 7.325 / 12.714 | 2.457 / 2.568 / 3.938 | 8/8 |
| 192 records | 16 | 2.908 / 6.823 / 8.098 | 3.456 / 6.889 / 9.468 | 5.718 / 5.781 / 7.366 | 5.726 / 5.793 / 6.830 | 4/8 |
| 256 KiB HTML gzip | 16 | 12.850 / 12.899 / 18.775 | 8.193 / 8.241 / 13.910 | 7.424 / 7.479 / 13.167 | 10.509 / 10.564 / 12.478 | 8/8 |
| 64 KiB cached JSON | 32 | 0.675 / 2.761 / 4.079 | 1.067 / 1.789 / 3.857 | 1.303 / 1.353 / 3.278 | 0.976 / 1.015 / 2.554 | 8/8 |
| 256 KiB cached JSON | 16 | 0.524 / 4.634 / 6.688 | 0.790 / 1.851 / 3.578 | 0.939 / 1.053 / 2.819 | 0.842 / 0.946 / 2.307 | 8/8 |
| 256 KiB cached JSON gzip | 16 | 0.376 / 0.412 / 1.038 | 0.443 / 0.481 / 1.004 | 0.428 / 0.461 / 1.047 | 8.139 / 8.179 / 8.861 | 4/8 |
| 256 KiB file | 16 | 0.836 / 0.945 / 2.594 | 0.820 / 0.930 / 2.601 | 0.878 / 0.985 / 2.424 | 0.666 / 1.022 / 2.885 | 3/8 |
| 2 MiB file | 8 | 1.359 / 2.482 / 4.853 | 1.314 / 2.724 / 6.084 | 1.599 / 2.786 / 5.857 | 0.558 / 3.257 / 5.054 | 4/8 |
| Repeat 256 KiB file | 16 | 0.799 / 0.910 / 2.523 | 0.221 / 0.244 / 0.646 | 0.293 / 0.319 / 0.759 | 0.648 / 0.935 / 2.289 | 8/8 |
| 4 MiB file | 8 | 0.776 / 26.750 / 32.456 | 1.718 / 5.369 / 8.186 | 2.108 / 8.601 / 12.356 | 0.729 / 7.048 / 10.331 | 8/8 |
| Public HTML | 32 | 0.824 / 0.843 / 1.860 | 0.361 / 0.375 / 1.093 | 0.601 / 0.619 / 1.390 | 0.434 / 0.450 / 1.077 | 8/8 |
| Public navigation | 32 | 0.644 / 0.662 / 1.597 | 0.347 / 0.361 / 0.963 | 0.583 / 0.597 / 1.364 | 0.421 / 0.436 / 1.128 | 8/8 |
| Same URL with cookie | 32 | 0.669 / 0.685 / 1.486 | 0.779 / 0.799 / 1.772 | 0.917 / 0.934 / 1.969 | 0.483 / 0.498 / 1.243 | 1/8 |

### Configured routing

The same timing columns cover 6 rounds on build `1e626c660d3b7a20`. Standalone lacks these redirect rules.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| 307 redirect | 32 | 0.473 / 0.487 / 1.066 | 0.326 / 0.336 / 0.930 | 0.613 / 0.628 / 1.347 | 6/6 |
| Navigation redirect | 32 | 0.568 / 0.584 / 1.288 | 0.338 / 0.349 / 0.924 | 0.706 / 0.725 / 1.628 | 6/6 |
| 256 KiB file | 16 | 1.033 / 4.796 / 6.754 | 0.752 / 0.853 / 2.208 | 0.858 / 0.980 / 2.693 | 6/6 |

### Scheduling and competing downloads

For fixed rates the clock starts at the scheduled send. Each cell shows completion p50 / completion p95 / dispatch delay p95 in ms. The final row is aggregate background throughput during the small HTML test.

| Workload | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| 256 KiB HTML at 512/s | 2.250 / 5.640 / 1.547 | 1.906 / 3.793 / 1.692 | 1.764 / 3.068 / 1.690 | 1.388 / 2.415 / 1.773 |
| 4 MiB file at 96/s | 9.867 / 17.883 / 5.329 | 4.597 / 7.366 / 5.034 | 5.475 / 8.776 / 5.036 | 4.372 / 10.467 / 5.134 |
| Background MiB/s | 304.6 | 3464.8 | 1653.7 | 2444.9 |

### Resident memory

MiB summed across the server tree. Shared pages can count more than once. The paused-reader test starts a separate server and checks all 96 MiB on resume.

| Sample | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| Processes | 3 | 2 | 1 | 1 |
| Idle | 117.12 | 67.25 | 65.91 | 28.70 |
| Idle main process | 49.78 | 4.54 | 65.91 | 28.70 |
| Before 48 paused readers | 117.51 | 67.35 | 65.18 | 28.68 |
| While paused | 217.43 | 69.05 | 68.04 | 30.27 |
| Increase while paused | 99.93 | 1.67 | 2.91 | 1.61 |
| After reading | 217.44 | 69.05 | 68.09 | 30.27 |

### Throughput and CPU

Cells show completed requests per second / server CPU microseconds per foreground request. Background download CPU is included in the mixed case. Wins refer to median completion latency throughout.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small HTML | 1 | 9112 / 53.6 | 8663 / 57.4 | 11004 / 40.4 | 10700 / 43.2 | 4/8 |
| 64 KiB HTML | 1 | 2315 / 374.9 | 3155 / 212.7 | 3886 / 150.2 | 4818 / 94.3 | 8/8 |
| 256 KiB HTML | 1 | 703 / 1375.2 | 1105 / 761.7 | 1236 / 588.6 | 2027 / 291.7 | 8/8 |
| 4 MiB file | 1 | 119 / 9686.7 | 370 / 766.5 | 283 / 2825.8 | 338 / 1095.5 | 8/8 |
| 256 KiB HTML at 512/s | 4 | 511 / 1518.9 | 512 / 850.9 | 512 / 723.1 | 512 / 358.1 | 8/8 |
| 4 MiB file at 96/s | 4 | 96 / 10251.8 | 97 / 957.9 | 96 / 3675.7 | 97 / 1325.0 | 8/8 |
| Small HTML | 32 | 33265 / 78.6 | 26720 / 84.0 | 26903 / 67.0 | 61756 / 24.2 | 4/8 |
| Small HTML with 4 downloads | 4 | 12997 / 150.0 | 5950 / 224.4 | 8730 / 191.4 | 10528 / 109.0 | 0/8 |
| 64 KiB HTML | 16 | 3652 / 387.1 | 6469 / 246.2 | 7210 / 175.2 | 17008 / 94.7 | 8/8 |
| 256 KiB HTML | 16 | 966 / 1287.5 | 1713 / 751.6 | 1993 / 540.6 | 5549 / 269.2 | 8/8 |
| 192 records | 16 | 2284 / 552.1 | 2265 / 555.7 | 2602 / 439.4 | 2684 / 419.1 | 4/8 |
| 256 KiB HTML gzip | 16 | 1168 / 1459.9 | 1726 / 1185.8 | 1932 / 1111.7 | 1477 / 729.5 | 8/8 |
| 64 KiB cached JSON | 32 | 10915 / 168.4 | 15705 / 139.8 | 18319 / 90.5 | 24444 / 54.9 | 8/8 |
| 256 KiB cached JSON | 16 | 3221 / 469.5 | 7288 / 238.4 | 10719 / 108.1 | 12337 / 101.7 | 8/8 |
| 256 KiB cached JSON gzip | 16 | 28379 / 78.7 | 27891 / 80.0 | 27849 / 50.5 | 1933 / 534.8 | 4/8 |
| 256 KiB file | 16 | 11659 / 52.2 | 11438 / 52.8 | 11533 / 72.0 | 11254 / 72.2 | 3/8 |
| 2 MiB file | 8 | 2111 / 358.2 | 1925 / 363.2 | 1910 / 443.4 | 1823 / 511.6 | 4/8 |
| Repeat 256 KiB file | 16 | 12385 / 53.6 | 46770 / 11.7 | 37310 / 34.7 | 12007 / 69.5 | 8/8 |
| 4 MiB file | 8 | 271 / 6537.7 | 1059 / 736.4 | 720 / 2285.5 | 877 / 1011.3 | 8/8 |
| Public HTML | 32 | 31332 / 64.7 | 63095 / 10.9 | 42550 / 29.6 | 56924 / 26.4 | 8/8 |
| Public navigation | 32 | 38781 / 42.8 | 67415 / 11.1 | 43583 / 22.6 | 58208 / 23.8 | 8/8 |
| Same URL with cookie | 32 | 37693 / 42.7 | 32390 / 63.3 | 27876 / 51.5 | 52307 / 29.4 | 1/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Homepage | 16 | 1173 / 999.4 | 34814 / 16.8 | 25550 / 67.5 | 1517 / 693.0 | 8/8 |
| Getting started gzip | 16 | 3127 / 447.0 | 48319 / 10.7 | 30744 / 59.7 | 4190 / 274.0 | 8/8 |
| Guide navigation gzip | 16 | 10262 / 174.4 | 48988 / 10.6 | 30042 / 70.5 | 17084 / 74.7 | 8/8 |
| Benchmark report | 8 | 80 / 13803.2 | 9289 / 69.7 | 8616 / 100.9 | 93 / 11635.6 | 8/8 |
| Homepage with cookie | 16 | 1177 / 1009.7 | 1146 / 1024.0 | 1159 / 975.3 | 1494 / 730.8 | 5/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| 307 redirect | 32 | 57198 / 48.3 | 73241 / 9.6 | 42948 / 44.0 | 6/6 |
| Navigation redirect | 32 | 47071 / 48.4 | 71941 / 9.9 | 35791 / 39.5 | 6/6 |
| 256 KiB file | 16 | 3166 / 761.9 | 12433 / 47.3 | 11150 / 109.8 | 6/6 |

## Linux ARM64 in Docker

Docker guest · 14 logical CPUs available · Node v22.24.0 · React 19.3.1 · build `5b7c424fd0e39c8a` · 1,178,624 verified timed responses

### Vessel website

Each cell shows first byte p50 / completion p50 / completion p95 in ms over 8 rounds. Build `08c55529c881253e` includes all 16 public pages. The cookie forces live rendering on the same homepage URL.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Homepage | 16 | 13.817 / 13.879 / 22.280 | 0.318 / 0.349 / 1.077 | 0.405 / 0.440 / 1.417 | 11.460 / 11.510 / 12.388 | 8/8 |
| Getting started gzip | 16 | 5.377 / 5.422 / 10.321 | 0.238 / 0.266 / 0.638 | 0.329 / 0.356 / 0.918 | 4.016 / 4.052 / 4.867 | 8/8 |
| Guide navigation gzip | 16 | 1.537 / 1.572 / 3.278 | 0.223 / 0.251 / 0.614 | 0.368 / 0.401 / 0.901 | 0.890 / 0.925 / 1.194 | 8/8 |
| Benchmark report | 8 | 65.216 / 103.416 / 166.334 | 0.385 / 0.693 / 1.778 | 0.473 / 0.648 / 1.694 | 92.394 / 92.692 / 99.877 | 8/8 |
| Homepage with cookie | 16 | 13.854 / 13.917 / 20.254 | 14.237 / 14.291 / 27.265 | 14.117 / 14.175 / 16.932 | 11.419 / 11.471 / 12.349 | 3/8 |

Actual response body bytes follow. Standalone minifies the homepage’s inline animation. Encoders also produce different gzip sizes.

| Workload | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| Homepage | 44901 | 44901 | 44901 | 39889 |
| Getting started gzip | 5826 | 5685 | 5685 | 5818 |
| Guide navigation gzip | 2177 | 2152 | 2152 | 2184 |
| Benchmark report | 369809 | 369809 | 369809 | 369809 |
| Homepage with cookie | 44901 | 44901 | 44901 | 39889 |

### Controlled response time

First byte p50 / completion p50 / completion p95 in ms over 8 rounds.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small HTML | 1 | 0.119 / 0.132 / 0.197 | 0.130 / 0.145 / 0.218 | 0.081 / 0.092 / 0.160 | 0.108 / 0.123 / 0.187 | 3/8 |
| 64 KiB HTML | 1 | 0.305 / 0.332 / 0.495 | 0.266 / 0.297 / 0.480 | 0.196 / 0.222 / 0.365 | 0.171 / 0.198 / 0.282 | 8/8 |
| 256 KiB HTML | 1 | 0.976 / 1.064 / 1.966 | 0.745 / 0.839 / 1.634 | 0.615 / 0.688 / 1.575 | 0.316 / 0.392 / 0.661 | 8/8 |
| 4 MiB file | 1 | 0.586 / 3.120 / 4.707 | 0.190 / 1.075 / 1.887 | 0.475 / 2.089 / 2.771 | 0.196 / 1.154 / 1.977 | 8/8 |
| 256 KiB HTML at 512/s | 4 | 1.333 / 1.518 / 3.173 | 0.928 / 1.083 / 2.211 | 0.909 / 1.047 / 2.005 | 0.543 / 0.694 / 1.315 | 8/8 |
| 4 MiB file at 96/s | 4 | 0.810 / 3.362 / 4.881 | 0.338 / 1.856 / 3.106 | 0.715 / 2.548 / 3.897 | 0.376 / 1.919 / 3.153 | 8/8 |
| Small HTML | 32 | 0.924 / 0.944 / 2.072 | 0.993 / 1.011 / 2.072 | 0.943 / 0.961 / 1.944 | 0.353 / 0.365 / 0.912 | 3/8 |
| Small HTML with 4 downloads | 4 | 0.299 / 0.339 / 1.007 | 0.269 / 0.305 / 0.939 | 0.312 / 0.352 / 1.157 | 0.220 / 0.268 / 0.884 | 6/8 |
| 64 KiB HTML | 16 | 3.162 / 3.212 / 6.304 | 1.888 / 1.945 / 4.239 | 1.821 / 1.870 / 3.930 | 0.791 / 0.838 / 1.405 | 8/8 |
| 256 KiB HTML | 16 | 8.258 / 15.326 / 21.272 | 5.632 / 9.594 / 15.307 | 8.424 / 8.562 / 16.336 | 2.675 / 2.792 / 4.082 | 8/8 |
| 192 records | 16 | 6.262 / 6.319 / 11.234 | 6.279 / 6.343 / 10.203 | 6.317 / 6.375 / 7.362 | 5.797 / 5.856 / 6.356 | 3/8 |
| 256 KiB HTML gzip | 16 | 14.344 / 14.390 / 23.862 | 9.613 / 9.662 / 15.173 | 9.084 / 9.137 / 14.857 | 10.059 / 10.114 / 11.160 | 8/8 |
| 64 KiB cached JSON | 32 | 1.580 / 1.632 / 3.450 | 1.208 / 1.258 / 3.094 | 1.004 / 1.041 / 2.501 | 0.861 / 0.898 / 2.022 | 6/8 |
| 256 KiB cached JSON | 16 | 1.355 / 2.553 / 4.645 | 0.908 / 1.203 / 2.844 | 0.943 / 1.056 / 2.176 | 0.891 / 1.034 / 2.282 | 8/8 |
| 256 KiB cached JSON gzip | 16 | 0.407 / 0.441 / 0.988 | 0.431 / 0.464 / 1.061 | 0.375 / 0.405 / 0.937 | 7.665 / 7.710 / 8.000 | 3/8 |
| 256 KiB file | 16 | 0.687 / 1.031 / 2.103 | 0.792 / 1.038 / 2.366 | 0.831 / 1.104 / 2.305 | 0.744 / 0.875 / 2.289 | 5/8 |
| 2 MiB file | 8 | 1.301 / 2.559 / 4.575 | 1.136 / 2.514 / 5.600 | 1.656 / 2.975 / 5.513 | 1.141 / 2.638 / 4.562 | 5/8 |
| Repeat 256 KiB file | 16 | 0.681 / 1.023 / 2.124 | 0.209 / 0.238 / 0.567 | 0.235 / 0.257 / 0.599 | 0.753 / 0.936 / 2.310 | 8/8 |
| 4 MiB file | 8 | 1.169 / 7.568 / 11.506 | 1.427 / 5.217 / 8.040 | 2.341 / 7.021 / 10.560 | 1.538 / 5.461 / 8.007 | 8/8 |
| Public HTML | 32 | 0.911 / 0.930 / 1.969 | 0.288 / 0.299 / 0.756 | 0.425 / 0.438 / 1.148 | 0.366 / 0.378 / 0.910 | 8/8 |
| Public navigation | 32 | 0.705 / 0.723 / 1.549 | 0.290 / 0.302 / 0.780 | 0.424 / 0.440 / 0.998 | 0.376 / 0.389 / 0.967 | 8/8 |
| Same URL with cookie | 32 | 0.784 / 0.803 / 1.724 | 0.911 / 0.929 / 1.975 | 0.942 / 0.961 / 1.961 | 0.373 / 0.386 / 0.912 | 1/8 |

### Configured routing

The same timing columns cover 6 rounds on build `1e626c660d3b7a20`. Standalone lacks these redirect rules.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| 307 redirect | 32 | 0.567 / 0.581 / 1.226 | 0.265 / 0.274 / 0.663 | 0.553 / 0.566 / 1.187 | 6/6 |
| Navigation redirect | 32 | 0.593 / 0.610 / 1.361 | 0.278 / 0.288 / 0.690 | 0.478 / 0.492 / 1.148 | 6/6 |
| 256 KiB file | 16 | 1.987 / 3.277 / 4.236 | 0.700 / 1.076 / 2.055 | 0.773 / 1.014 / 2.220 | 6/6 |

### Scheduling and competing downloads

For fixed rates the clock starts at the scheduled send. Each cell shows completion p50 / completion p95 / dispatch delay p95 in ms. The final row is aggregate background throughput during the small HTML test.

| Workload | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| 256 KiB HTML at 512/s | 2.778 / 4.664 / 2.280 | 2.308 / 4.067 / 2.323 | 2.454 / 3.604 / 2.333 | 1.945 / 3.306 / 2.348 |
| 4 MiB file at 96/s | 5.299 / 9.271 / 5.623 | 4.255 / 7.901 / 5.894 | 5.192 / 8.673 / 5.882 | 4.297 / 8.223 / 5.866 |
| Background MiB/s | 1380.7 | 4366.5 | 2042.4 | 3464.8 |

### Resident memory

MiB summed across the server tree. Shared pages can count more than once. The paused-reader test starts a separate server and checks all 96 MiB on resume.

| Sample | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| Processes | 3 | 2 | 1 | 1 |
| Idle | 127.02 | 70.88 | 71.41 | 31.14 |
| Idle main process | 54.55 | 4.31 | 71.41 | 31.14 |
| Before 48 paused readers | 126.87 | 70.45 | 71.35 | 31.14 |
| While paused | 128.91 | 70.69 | 74.47 | 31.36 |
| Increase while paused | 2.50 | 0.24 | 3.12 | 0.22 |
| After reading | 128.91 | 70.69 | 74.47 | 31.36 |

### Throughput and CPU

Cells show completed requests per second / server CPU microseconds per foreground request. Background download CPU is included in the mixed case. Wins refer to median completion latency throughout.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small HTML | 1 | 6496 / 75.7 | 5936 / 83.0 | 8757 / 51.3 | 6895 / 61.0 | 3/8 |
| 64 KiB HTML | 1 | 2504 / 278.3 | 2621 / 239.3 | 3530 / 166.0 | 3859 / 112.3 | 8/8 |
| 256 KiB HTML | 1 | 760 / 1093.8 | 952 / 869.1 | 1126 / 634.8 | 1774 / 293.0 | 8/8 |
| 4 MiB file | 1 | 199 / 4166.7 | 359 / 156.3 | 262 / 2291.7 | 344 / 625.0 | 8/8 |
| 256 KiB HTML at 512/s | 4 | 512 / 1435.5 | 511 / 1005.9 | 512 / 908.2 | 512 / 419.9 | 8/8 |
| 4 MiB file at 96/s | 4 | 96 / 5000.0 | 97 / 208.3 | 96 / 3489.6 | 96 / 677.1 | 8/8 |
| Small HTML | 32 | 29300 / 81.8 | 28198 / 78.1 | 28754 / 65.9 | 68514 / 22.0 | 3/8 |
| Small HTML with 4 downloads | 4 | 8713 / 271.0 | 8921 / 134.3 | 7955 / 239.3 | 9840 / 119.6 | 6/8 |
| 64 KiB HTML | 16 | 4391 / 307.6 | 6694 / 224.6 | 7006 / 180.7 | 16287 / 92.8 | 8/8 |
| 256 KiB HTML | 16 | 1047 / 1093.8 | 1592 / 810.5 | 1717 / 644.5 | 5064 / 283.2 | 8/8 |
| 192 records | 16 | 2395 / 546.9 | 2349 / 527.3 | 2359 / 468.8 | 2677 / 429.7 | 3/8 |
| 256 KiB HTML gzip | 16 | 1021 / 1543.0 | 1528 / 1191.4 | 1595 / 1132.8 | 1562 / 693.4 | 8/8 |
| 64 KiB cached JSON | 32 | 15214 / 136.7 | 20438 / 117.2 | 23383 / 83.0 | 26423 / 48.8 | 6/8 |
| 256 KiB cached JSON | 16 | 5413 / 302.7 | 9775 / 175.8 | 11640 / 97.7 | 11677 / 107.4 | 8/8 |
| 256 KiB cached JSON gzip | 16 | 29717 / 78.1 | 27628 / 78.1 | 31067 / 39.1 | 2064 / 507.8 | 3/8 |
| 256 KiB file | 16 | 12649 / 39.1 | 11590 / 39.1 | 11501 / 68.4 | 12240 / 39.1 | 5/8 |
| 2 MiB file | 8 | 2131 / 260.4 | 1990 / 260.4 | 1873 / 416.7 | 2075 / 286.5 | 5/8 |
| Repeat 256 KiB file | 16 | 12802 / 29.3 | 45417 / 19.5 | 43859 / 29.3 | 12002 / 39.1 | 8/8 |
| 4 MiB file | 8 | 787 / 2968.8 | 1069 / 156.3 | 851 / 2148.4 | 1048 / 664.1 | 8/8 |
| Public HTML | 32 | 28083 / 65.9 | 79586 / 7.3 | 54743 / 24.4 | 66427 / 23.2 | 8/8 |
| Public navigation | 32 | 35671 / 43.9 | 78816 / 7.3 | 58191 / 18.3 | 66071 / 20.8 | 8/8 |
| Same URL with cookie | 32 | 31393 / 47.6 | 28579 / 65.9 | 28250 / 51.3 | 66094 / 26.9 | 1/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Homepage | 16 | 1073 / 1080.7 | 25883 / 13.0 | 23603 / 78.1 | 1376 / 768.2 | 8/8 |
| Getting started gzip | 16 | 2692 / 514.3 | 40189 / 13.0 | 33106 / 71.6 | 3785 / 312.5 | 8/8 |
| Guide navigation gzip | 16 | 8477 / 201.8 | 41462 / 6.5 | 31906 / 65.1 | 16044 / 84.6 | 8/8 |
| Benchmark report | 8 | 76 / 14349.0 | 7164 / 52.1 | 7364 / 104.2 | 85 / 12682.3 | 8/8 |
| Homepage with cookie | 16 | 1078 / 1087.2 | 1031 / 1145.8 | 1075 / 1048.2 | 1380 / 794.3 | 3/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| 307 redirect | 32 | 48534 / 53.7 | 86460 / 7.3 | 47722 / 41.5 | 6/6 |
| Navigation redirect | 32 | 43783 / 51.3 | 82819 / 6.1 | 51990 / 34.2 | 6/6 |
| 256 KiB file | 16 | 4543 / 517.6 | 12227 / 29.3 | 12017 / 97.7 | 6/6 |

## Sustained recovery test

A separate 600 second macOS run served 19 public paths (41184742 uncompressed bytes). After killing the renderer, three public reads and identification of the new renderer took 199 ms together. The test observed exactly one restart.

Across 60 samples the listener held 23 to 25 file descriptors and used 34.5 to 34.6875 MiB of resident memory.

| Verified operation | Count |
| --- | ---: |
| Small public HTML | 11815 |
| Large public HTML or JSON | 1184 |
| Private or unlisted read | 59070 |
| Conditional file read | 11814 |
| Stale navigation | 11814 |
| Cancelled download | 1182 |
