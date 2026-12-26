# Default Vessel with the shared page archive

See the [method and interpretation](README.md). Regenerate with `node native/experiments/phase1/report.mjs archive`. Each number is the median of per-round measurements. Wins count rounds in which default Vessel completed a median request faster than alpha.18. Differences in work matter. A repeat file request gets a 304 on Phase 1 and direct Node, and a full 200 on alpha.18 and standalone. Public page rows compare an explicit snapshot with live rendering on the older engines.

## macOS ARM64

Apple M4 Pro · 14 logical CPUs available · Node v22.18.0 · React 19.3.1 · build `5b7c424fd0e39c8a` · 6,187,256 verified timed responses

### Vessel website

Each cell shows first byte p50 / completion p50 / completion p95 in ms over 8 rounds. Build `13d08bc0d52baebc` includes all 16 public pages. The cookie forces live rendering on the same homepage URL.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Homepage | 16 | 7.679 / 15.119 / 17.066 | 0.324 / 0.358 / 0.925 | 0.422 / 0.454 / 1.184 | 10.505 / 10.539 / 11.382 | 8/8 |
| Getting started gzip | 16 | 5.558 / 5.593 / 10.047 | 0.199 / 0.225 / 0.538 | 0.372 / 0.401 / 0.798 | 3.934 / 3.967 / 4.662 | 8/8 |
| Guide navigation gzip | 16 | 1.626 / 1.653 / 3.243 | 0.190 / 0.216 / 0.512 | 0.419 / 0.453 / 1.009 | 0.924 / 0.954 / 1.190 | 8/8 |
| Benchmark report | 8 | 92.163 / 165.323 / 203.787 | 0.617 / 0.830 / 2.129 | 0.571 / 0.754 / 2.107 | 137.404 / 137.653 / 143.121 | 8/8 |
| Homepage with cookie | 16 | 7.399 / 14.938 / 16.291 | 15.883 / 15.931 / 17.973 | 13.654 / 13.692 / 19.841 | 10.221 / 10.252 / 10.812 | 2/8 |

Actual response body bytes follow. Standalone minifies the homepage’s inline animation. Encoders also produce different gzip sizes.

| Workload | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| Homepage | 46383 | 46383 | 46383 | 41368 |
| Getting started gzip | 5825 | 5685 | 5685 | 5817 |
| Guide navigation gzip | 2178 | 2153 | 2153 | 2182 |
| Benchmark report | 664904 | 664904 | 664904 | 664904 |
| Homepage with cookie | 46383 | 46383 | 46383 | 41368 |

### Controlled response time

First byte p50 / completion p50 / completion p95 in ms over 8 rounds.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small HTML | 1 | 0.071 / 0.081 / 0.118 | 0.068 / 0.077 / 0.120 | 0.056 / 0.066 / 0.095 | 0.057 / 0.066 / 0.106 | 3/8 |
| 64 KiB HTML | 1 | 0.248 / 0.330 / 0.470 | 0.157 / 0.183 / 0.309 | 0.137 / 0.158 / 0.254 | 0.105 / 0.124 / 0.196 | 8/8 |
| 256 KiB HTML | 1 | 0.792 / 1.059 / 1.741 | 0.448 / 0.541 / 1.131 | 0.433 / 0.492 / 1.120 | 0.232 / 0.286 / 0.419 | 8/8 |
| 4 MiB file | 1 | 0.353 / 5.312 / 6.702 | 0.144 / 0.909 / 1.112 | 0.292 / 1.366 / 1.824 | 0.093 / 0.870 / 1.488 | 8/8 |
| 256 KiB HTML at 512/s | 4 | 0.925 / 1.803 / 3.924 | 0.640 / 0.849 / 2.156 | 0.633 / 0.735 / 1.733 | 0.379 / 0.485 / 0.791 | 8/8 |
| 4 MiB file at 96/s | 4 | 0.544 / 6.699 / 9.059 | 0.378 / 1.365 / 2.308 | 0.584 / 2.014 / 3.556 | 0.299 / 1.611 / 2.600 | 8/8 |
| Small HTML | 32 | 0.740 / 0.757 / 1.577 | 0.800 / 0.815 / 1.686 | 0.817 / 0.833 / 1.594 | 0.361 / 0.374 / 0.751 | 4/8 |
| Small HTML with 4 downloads | 4 | 0.157 / 0.183 / 0.348 | 0.237 / 0.269 / 0.635 | 0.217 / 0.248 / 0.634 | 0.177 / 0.205 / 0.420 | 1/8 |
| 64 KiB HTML | 16 | 1.679 / 3.909 / 4.624 | 0.960 / 2.004 / 2.781 | 1.493 / 1.536 / 3.141 | 0.656 / 0.698 / 0.991 | 8/8 |
| 256 KiB HTML | 16 | 5.586 / 15.468 / 17.013 | 3.506 / 8.014 / 9.437 | 6.819 / 6.931 / 10.702 | 2.325 / 2.414 / 3.587 | 8/8 |
| 192 records | 16 | 2.647 / 6.106 / 6.839 | 2.935 / 5.820 / 6.815 | 5.363 / 5.412 / 6.447 | 5.526 / 5.571 / 5.902 | 6/8 |
| 256 KiB HTML gzip | 16 | 11.800 / 11.838 / 17.565 | 7.079 / 7.118 / 12.195 | 7.123 / 7.159 / 12.136 | 10.412 / 10.447 / 11.444 | 8/8 |
| 64 KiB cached JSON | 32 | 0.571 / 2.467 / 3.415 | 0.765 / 1.116 / 2.737 | 1.031 / 1.071 / 2.430 | 0.775 / 0.811 / 1.841 | 8/8 |
| 256 KiB cached JSON | 16 | 0.480 / 3.902 / 5.913 | 0.642 / 1.276 / 2.319 | 0.752 / 0.841 / 2.016 | 0.722 / 0.816 / 1.868 | 8/8 |
| 256 KiB cached JSON gzip | 16 | 0.363 / 0.391 / 0.829 | 0.337 / 0.366 / 0.834 | 0.360 / 0.392 / 0.842 | 8.314 / 8.348 / 8.654 | 4/8 |
| 256 KiB file | 16 | 0.660 / 0.745 / 1.752 | 0.633 / 0.735 / 1.808 | 0.694 / 0.796 / 2.406 | 0.920 / 1.038 / 1.814 | 4/8 |
| 2 MiB file | 8 | 1.204 / 2.115 / 3.935 | 1.109 / 2.267 / 4.055 | 1.441 / 2.463 / 4.804 | 1.042 / 2.687 / 4.627 | 3/8 |
| Repeat 256 KiB file | 16 | 0.603 / 0.702 / 1.856 | 0.176 / 0.200 / 0.523 | 0.276 / 0.299 / 0.648 | 0.634 / 0.813 / 2.001 | 8/8 |
| 4 MiB file | 8 | 0.560 / 22.826 / 26.228 | 1.314 / 4.363 / 6.918 | 1.401 / 6.308 / 8.915 | 0.837 / 5.430 / 9.125 | 8/8 |
| Public HTML | 32 | 0.736 / 0.754 / 1.672 | 0.294 / 0.304 / 0.804 | 0.554 / 0.567 / 1.190 | 0.378 / 0.390 / 0.817 | 8/8 |
| Public navigation | 32 | 0.590 / 0.604 / 1.252 | 0.315 / 0.327 / 0.779 | 0.548 / 0.562 / 1.150 | 0.385 / 0.397 / 0.802 | 8/8 |
| Same URL with cookie | 32 | 0.658 / 0.674 / 1.402 | 0.718 / 0.733 / 1.527 | 0.866 / 0.882 / 1.727 | 0.411 / 0.425 / 0.869 | 1/8 |

### Configured routing

The same timing columns cover 6 rounds on build `1e626c660d3b7a20`. Standalone lacks these redirect rules.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| 307 redirect | 32 | 0.603 / 0.620 / 1.289 | 0.321 / 0.331 / 0.765 | 0.670 / 0.685 / 1.361 | 6/6 |
| Navigation redirect | 32 | 0.700 / 0.722 / 1.588 | 0.356 / 0.369 / 0.858 | 0.649 / 0.665 / 1.376 | 6/6 |
| 256 KiB file | 16 | 1.100 / 5.486 / 7.795 | 0.716 / 0.830 / 2.114 | 0.857 / 0.969 / 2.223 | 6/6 |

### Scheduling and competing downloads

For fixed rates the clock starts at the scheduled send. Each cell shows completion p50 / completion p95 / dispatch delay p95 in ms. The final row is aggregate background throughput during the small HTML test.

| Workload | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| 256 KiB HTML at 512/s | 2.188 / 5.988 / 3.022 | 2.480 / 4.736 / 3.183 | 2.426 / 4.282 / 3.297 | 2.046 / 4.001 / 3.392 |
| 4 MiB file at 96/s | 8.508 / 18.801 / 10.024 | 7.776 / 12.211 / 10.027 | 7.861 / 12.820 / 10.026 | 7.707 / 12.337 / 10.025 |
| Background MiB/s | 407.5 | 4534.9 | 2094.6 | 3244.7 |

### Equal download volume

Four foreground clients repeatedly fetch small HTML for two seconds. Four other sockets download exactly 64 files of 4 MiB each, staggered across that window. Times show first byte p50 / completion p50 / completion p95 in ms. Foreground request counts vary with latency. The background delivery columns include all scheduled downloads.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small HTML alone | 4 | 0.086 / 0.093 / 0.178 | 0.082 / 0.088 / 0.158 | 0.073 / 0.079 / 0.138 | 0.070 / 0.076 / 0.114 | 5/8 |
| Small HTML with 128 MiB/s of downloads | 4 | 0.088 / 0.095 / 0.184 | 0.080 / 0.086 / 0.164 | 0.075 / 0.081 / 0.172 | 0.076 / 0.082 / 0.130 | 8/8 |

| Download measure | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| Median delivered MiB/s | 127.99 | 127.99 | 127.99 | 127.99 |
| Slowest dispatch delay, ms | 10.05 | 10.04 | 10.07 | 10.05 |
| Latest completion, ms | 1990.10 | 1974.62 | 1981.32 | 1982.44 |

Foreground requests per second / server CPU microseconds per foreground request, including transfers.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small HTML alone | 4 | 34735 / 41.9 | 38255 / 39.4 | 41612 / 25.4 | 45460 / 26.7 | 5/8 |
| Small HTML with 128 MiB/s of downloads | 4 | 35018 / 45.8 | 38567 / 39.1 | 39190 / 27.1 | 41856 / 29.0 | 8/8 |

### Resident memory

MiB summed across the server tree. Shared pages can count more than once. The paused-reader test starts a separate server and checks all 96 MiB on resume.

| Sample | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| Processes | 3 | 2 | 1 | 1 |
| Idle | 116.60 | 67.08 | 64.97 | 28.66 |
| Idle main process | 49.71 | 4.54 | 64.97 | 28.66 |
| Before 48 paused readers | 116.89 | 67.09 | 65.09 | 28.68 |
| While paused | 215.58 | 68.75 | 68.52 | 30.27 |
| Increase while paused | 98.85 | 1.66 | 3.24 | 1.59 |
| After reading | 215.58 | 68.75 | 68.52 | 30.27 |

### Throughput and CPU

Cells show completed requests per second / server CPU microseconds per foreground request. Background download CPU is included in the mixed case. Wins refer to median completion latency throughout.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small HTML | 1 | 10464 / 48.4 | 10918 / 47.1 | 12527 / 34.6 | 12331 / 35.7 | 3/8 |
| 64 KiB HTML | 1 | 2547 / 338.4 | 4153 / 160.3 | 4730 / 120.1 | 5679 / 85.8 | 8/8 |
| 256 KiB HTML | 1 | 798 / 1223.8 | 1377 / 593.4 | 1515 / 467.0 | 2343 / 249.0 | 8/8 |
| 4 MiB file | 1 | 141 / 7417.4 | 405 / 532.8 | 337 / 1499.1 | 404 / 746.5 | 8/8 |
| 256 KiB HTML at 512/s | 4 | 512 / 1283.9 | 512 / 818.3 | 512 / 680.6 | 512 / 307.1 | 8/8 |
| 4 MiB file at 96/s | 4 | 96 / 7522.8 | 96 / 707.3 | 96 / 3401.9 | 96 / 1103.8 | 8/8 |
| Small HTML | 32 | 37372 / 70.8 | 33795 / 71.6 | 34794 / 57.5 | 75216 / 21.3 | 4/8 |
| Small HTML with 4 downloads | 4 | 17388 / 130.1 | 11745 / 130.0 | 12049 / 159.6 | 15529 / 82.8 | 1/8 |
| 64 KiB HTML | 16 | 3970 / 357.1 | 7699 / 222.8 | 8810 / 146.6 | 20221 / 82.4 | 8/8 |
| 256 KiB HTML | 16 | 1022 / 1186.2 | 1952 / 661.5 | 2145 / 495.3 | 5890 / 245.5 | 8/8 |
| 192 records | 16 | 2567 / 483.2 | 2740 / 469.2 | 2802 / 404.5 | 2845 / 388.0 | 6/8 |
| 256 KiB HTML gzip | 16 | 1252 / 1395.8 | 2032 / 1093.5 | 1988 / 1051.6 | 1514 / 713.4 | 8/8 |
| 64 KiB cached JSON | 32 | 12406 / 158.4 | 22856 / 108.8 | 22251 / 83.6 | 30131 / 46.3 | 8/8 |
| 256 KiB cached JSON | 16 | 3538 / 413.1 | 10195 / 178.6 | 13033 / 80.6 | 13477 / 82.4 | 8/8 |
| 256 KiB cached JSON gzip | 16 | 33965 / 69.7 | 34621 / 70.5 | 30256 / 49.2 | 1910 / 540.9 | 4/8 |
| 256 KiB file | 16 | 14159 / 41.0 | 13681 / 39.9 | 12599 / 61.0 | 12752 / 58.5 | 4/8 |
| 2 MiB file | 8 | 2469 / 283.9 | 2322 / 271.1 | 2163 / 344.6 | 2080 / 418.1 | 3/8 |
| Repeat 256 KiB file | 16 | 14328 / 41.1 | 51206 / 9.0 | 41294 / 34.3 | 13419 / 57.6 | 8/8 |
| 4 MiB file | 8 | 320 / 5778.1 | 1246 / 530.4 | 953 / 1767.6 | 1066 / 806.8 | 8/8 |
| Public HTML | 32 | 33863 / 59.6 | 77863 / 9.6 | 46294 / 27.7 | 69710 / 23.5 | 8/8 |
| Public navigation | 32 | 41948 / 38.1 | 77174 / 9.9 | 46776 / 21.6 | 71238 / 21.7 | 8/8 |
| Same URL with cookie | 32 | 38313 / 40.9 | 34871 / 59.4 | 30747 / 47.6 | 65139 / 27.9 | 1/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Homepage | 16 | 1042 / 1127.3 | 27070 / 17.5 | 25450 / 71.6 | 1500 / 716.9 | 8/8 |
| Getting started gzip | 16 | 2634 / 543.1 | 45585 / 11.3 | 31872 / 61.7 | 3875 / 293.0 | 8/8 |
| Guide navigation gzip | 16 | 8399 / 191.6 | 47488 / 11.2 | 26835 / 67.4 | 15641 / 84.5 | 8/8 |
| Benchmark report | 8 | 46 / 24819.3 | 5495 / 110.9 | 6024 / 183.9 | 58 / 20192.3 | 8/8 |
| Homepage with cookie | 16 | 1069 / 1075.6 | 967 / 1192.0 | 1098 / 1047.2 | 1546 / 708.7 | 2/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| 307 redirect | 32 | 43757 / 58.9 | 74090 / 10.0 | 39703 / 46.6 | 6/6 |
| Navigation redirect | 32 | 36942 / 65.6 | 66767 / 11.2 | 38301 / 42.3 | 6/6 |
| 256 KiB file | 16 | 2728 / 945.1 | 12178 / 45.5 | 11243 / 121.8 | 6/6 |

## Linux ARM64 in Docker

Docker guest · 14 logical CPUs available · Node v22.24.0 · React 19.3.1 · build `5b7c424fd0e39c8a` · 5,107,763 verified timed responses

### Vessel website

Each cell shows first byte p50 / completion p50 / completion p95 in ms over 8 rounds. Build `13d08bc0d52baebc` includes all 16 public pages. The cookie forces live rendering on the same homepage URL.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Homepage | 16 | 12.915 / 12.970 / 16.015 | 0.305 / 0.334 / 1.044 | 0.383 / 0.410 / 1.225 | 10.825 / 10.865 / 11.606 | 8/8 |
| Getting started gzip | 16 | 5.222 / 5.262 / 10.082 | 0.234 / 0.263 / 0.640 | 0.323 / 0.352 / 0.777 | 4.039 / 4.079 / 4.846 | 8/8 |
| Guide navigation gzip | 16 | 1.543 / 1.581 / 3.303 | 0.214 / 0.243 / 0.544 | 0.359 / 0.389 / 0.805 | 0.910 / 0.942 / 1.159 | 8/8 |
| Benchmark report | 8 | 94.699 / 160.023 / 175.396 | 0.579 / 0.897 / 2.754 | 0.734 / 1.001 / 2.213 | 155.163 / 155.465 / 163.467 | 8/8 |
| Homepage with cookie | 16 | 12.878 / 12.923 / 17.051 | 13.803 / 13.859 / 16.656 | 13.141 / 13.184 / 15.908 | 11.104 / 11.152 / 12.104 | 2/8 |

Actual response body bytes follow. Standalone minifies the homepage’s inline animation. Encoders also produce different gzip sizes.

| Workload | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| Homepage | 46383 | 46383 | 46383 | 41368 |
| Getting started gzip | 5825 | 5685 | 5685 | 5817 |
| Guide navigation gzip | 2178 | 2153 | 2153 | 2182 |
| Benchmark report | 664904 | 664904 | 664904 | 664904 |
| Homepage with cookie | 46383 | 46383 | 46383 | 41368 |

### Controlled response time

First byte p50 / completion p50 / completion p95 in ms over 8 rounds.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small HTML | 1 | 0.118 / 0.131 / 0.160 | 0.111 / 0.123 / 0.154 | 0.081 / 0.093 / 0.132 | 0.103 / 0.116 / 0.147 | 6/8 |
| 64 KiB HTML | 1 | 0.321 / 0.349 / 0.465 | 0.219 / 0.242 / 0.332 | 0.196 / 0.220 / 0.321 | 0.157 / 0.181 / 0.240 | 8/8 |
| 256 KiB HTML | 1 | 1.021 / 1.108 / 1.927 | 0.639 / 0.716 / 1.440 | 0.623 / 0.692 / 1.487 | 0.286 / 0.354 / 0.568 | 8/8 |
| 4 MiB file | 1 | 0.466 / 3.009 / 3.804 | 0.135 / 1.037 / 1.703 | 0.382 / 2.054 / 2.766 | 0.134 / 0.989 / 1.662 | 8/8 |
| 256 KiB HTML at 512/s | 4 | 1.155 / 1.440 / 3.052 | 0.787 / 0.970 / 2.100 | 0.755 / 0.870 / 1.845 | 0.477 / 0.618 / 1.519 | 8/8 |
| 4 MiB file at 96/s | 4 | 0.632 / 3.291 / 5.020 | 0.263 / 1.697 / 2.988 | 0.561 / 2.369 / 3.985 | 0.313 / 1.727 / 2.821 | 8/8 |
| Small HTML | 32 | 0.876 / 0.894 / 1.800 | 0.886 / 0.902 / 1.830 | 0.813 / 0.829 / 1.658 | 0.322 / 0.333 / 0.806 | 5/8 |
| Small HTML with 4 downloads | 4 | 0.281 / 0.315 / 0.830 | 0.211 / 0.243 / 0.617 | 0.272 / 0.309 / 0.873 | 0.183 / 0.215 / 0.604 | 7/8 |
| 64 KiB HTML | 16 | 3.147 / 3.188 / 6.241 | 1.836 / 1.881 / 3.971 | 1.784 / 1.829 / 3.725 | 0.776 / 0.816 / 1.219 | 8/8 |
| 256 KiB HTML | 16 | 8.190 / 14.763 / 23.752 | 5.343 / 8.758 / 14.673 | 8.167 / 8.259 / 15.779 | 2.578 / 2.684 / 3.863 | 8/8 |
| 192 records | 16 | 6.084 / 6.141 / 7.902 | 6.000 / 6.056 / 7.839 | 5.872 / 5.928 / 6.745 | 5.731 / 5.779 / 6.250 | 5/8 |
| 256 KiB HTML gzip | 16 | 14.076 / 14.119 / 22.199 | 8.922 / 8.958 / 14.158 | 8.644 / 8.683 / 13.383 | 9.954 / 10.003 / 10.809 | 8/8 |
| 64 KiB cached JSON | 32 | 1.550 / 1.598 / 3.405 | 1.034 / 1.069 / 2.206 | 0.942 / 0.975 / 2.191 | 0.849 / 0.883 / 1.982 | 8/8 |
| 256 KiB cached JSON | 16 | 1.332 / 2.481 / 4.370 | 0.779 / 0.985 / 2.155 | 0.749 / 0.955 / 2.056 | 0.906 / 1.051 / 2.215 | 8/8 |
| 256 KiB cached JSON gzip | 16 | 0.408 / 0.439 / 0.916 | 0.406 / 0.437 / 0.857 | 0.351 / 0.378 / 0.795 | 7.665 / 7.704 / 8.003 | 4/8 |
| 256 KiB file | 16 | 0.673 / 0.930 / 1.972 | 0.653 / 0.998 / 1.957 | 0.668 / 0.934 / 1.976 | 0.688 / 0.838 / 2.191 | 2/8 |
| 2 MiB file | 8 | 1.306 / 2.547 / 4.616 | 1.011 / 2.196 / 4.820 | 1.157 / 2.488 / 4.182 | 1.135 / 2.678 / 4.475 | 8/8 |
| Repeat 256 KiB file | 16 | 0.675 / 0.943 / 2.049 | 0.186 / 0.209 / 0.496 | 0.205 / 0.225 / 0.483 | 0.695 / 0.856 / 2.179 | 8/8 |
| 4 MiB file | 8 | 1.133 / 7.573 / 12.832 | 1.342 / 4.823 / 7.522 | 2.167 / 5.569 / 8.487 | 1.348 / 4.988 / 7.485 | 8/8 |
| Public HTML | 32 | 0.866 / 0.884 / 1.860 | 0.274 / 0.285 / 0.653 | 0.384 / 0.398 / 0.867 | 0.325 / 0.336 / 0.796 | 8/8 |
| Public navigation | 32 | 0.676 / 0.692 / 1.415 | 0.279 / 0.289 / 0.682 | 0.381 / 0.394 / 0.829 | 0.345 / 0.357 / 0.817 | 8/8 |
| Same URL with cookie | 32 | 0.789 / 0.806 / 1.632 | 0.813 / 0.832 / 1.707 | 0.789 / 0.806 / 1.740 | 0.349 / 0.362 / 0.807 | 4/8 |

### Configured routing

The same timing columns cover 6 rounds on build `1e626c660d3b7a20`. Standalone lacks these redirect rules.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| 307 redirect | 32 | 0.517 / 0.530 / 1.101 | 0.264 / 0.274 / 0.663 | 0.539 / 0.552 / 1.140 | 6/6 |
| Navigation redirect | 32 | 0.562 / 0.576 / 1.342 | 0.287 / 0.298 / 0.700 | 0.481 / 0.495 / 1.138 | 6/6 |
| 256 KiB file | 16 | 1.945 / 3.206 / 3.933 | 0.654 / 1.054 / 2.081 | 0.799 / 1.001 / 2.174 | 6/6 |

### Scheduling and competing downloads

For fixed rates the clock starts at the scheduled send. Each cell shows completion p50 / completion p95 / dispatch delay p95 in ms. The final row is aggregate background throughput during the small HTML test.

| Workload | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| 256 KiB HTML at 512/s | 2.733 / 5.481 / 3.259 | 2.144 / 4.759 / 3.208 | 2.038 / 4.503 / 3.307 | 2.015 / 4.559 / 3.570 |
| 4 MiB file at 96/s | 5.732 / 14.728 / 10.439 | 4.190 / 12.726 / 10.523 | 4.622 / 13.124 / 10.359 | 3.811 / 12.412 / 10.396 |
| Background MiB/s | 1458.9 | 4579.9 | 2217.6 | 3848.8 |

### Equal download volume

Four foreground clients repeatedly fetch small HTML for two seconds. Four other sockets download exactly 64 files of 4 MiB each, staggered across that window. Times show first byte p50 / completion p50 / completion p95 in ms. Foreground request counts vary with latency. The background delivery columns include all scheduled downloads.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small HTML alone | 4 | 0.123 / 0.134 / 0.205 | 0.118 / 0.129 / 0.197 | 0.073 / 0.081 / 0.167 | 0.100 / 0.109 / 0.153 | 6/8 |
| Small HTML with 128 MiB/s of downloads | 4 | 0.129 / 0.140 / 0.245 | 0.118 / 0.129 / 0.219 | 0.074 / 0.083 / 0.179 | 0.101 / 0.111 / 0.154 | 7/8 |

| Download measure | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| Median delivered MiB/s | 127.99 | 127.99 | 127.99 | 127.98 |
| Slowest dispatch delay, ms | 10.36 | 9.07 | 10.88 | 10.87 |
| Latest completion, ms | 1976.87 | 1974.53 | 1975.81 | 1974.25 |

Foreground requests per second / server CPU microseconds per foreground request, including transfers.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small HTML alone | 4 | 26253 / 49.0 | 27017 / 48.7 | 39337 / 25.8 | 32137 / 27.8 | 6/8 |
| Small HTML with 128 MiB/s of downloads | 4 | 24451 / 57.4 | 26444 / 51.0 | 37167 / 28.8 | 31987 / 29.2 | 7/8 |

### Resident memory

MiB summed across the server tree. Shared pages can count more than once. The paused-reader test starts a separate server and checks all 96 MiB on resume.

| Sample | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| Processes | 3 | 2 | 1 | 1 |
| Idle | 126.72 | 70.89 | 71.29 | 31.14 |
| Idle main process | 54.54 | 4.31 | 71.29 | 31.14 |
| Before 48 paused readers | 127.01 | 70.85 | 71.28 | 31.14 |
| While paused | 129.16 | 71.09 | 74.40 | 31.36 |
| Increase while paused | 2.29 | 0.24 | 3.12 | 0.22 |
| After reading | 129.16 | 71.09 | 74.40 | 31.36 |

### Throughput and CPU

Cells show completed requests per second / server CPU microseconds per foreground request. Background download CPU is included in the mixed case. Wins refer to median completion latency throughout.

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small HTML | 1 | 6812 / 70.8 | 7262 / 68.4 | 9225 / 43.9 | 7713 / 53.7 | 6/8 |
| 64 KiB HTML | 1 | 2432 / 288.1 | 3380 / 185.5 | 3548 / 170.9 | 4306 / 107.4 | 8/8 |
| 256 KiB HTML | 1 | 754 / 1113.3 | 1106 / 703.1 | 1132 / 693.4 | 1971 / 273.4 | 8/8 |
| 4 MiB file | 1 | 210 / 3906.3 | 366 / 156.3 | 261 / 2187.5 | 371 / 520.8 | 8/8 |
| 256 KiB HTML at 512/s | 4 | 512 / 1230.5 | 512 / 888.7 | 512 / 752.0 | 512 / 419.9 | 8/8 |
| 4 MiB file at 96/s | 4 | 96 / 4583.3 | 97 / 208.3 | 96 / 3385.4 | 97 / 677.1 | 8/8 |
| Small HTML | 32 | 31823 / 78.1 | 30806 / 78.1 | 33814 / 58.6 | 76883 / 19.5 | 5/8 |
| Small HTML with 4 downloads | 4 | 9396 / 249.0 | 11738 / 114.7 | 9662 / 210.0 | 12688 / 95.2 | 7/8 |
| 64 KiB HTML | 16 | 4501 / 297.9 | 7022 / 210.0 | 7431 / 170.9 | 17018 / 87.9 | 8/8 |
| 256 KiB HTML | 16 | 1062 / 1074.2 | 1711 / 712.9 | 1796 / 605.5 | 5367 / 263.7 | 8/8 |
| 192 records | 16 | 2416 / 517.6 | 2489 / 498.0 | 2538 / 449.2 | 2710 / 419.9 | 5/8 |
| 256 KiB HTML gzip | 16 | 1049 / 1494.1 | 1654 / 1123.0 | 1710 / 1084.0 | 1581 / 683.6 | 8/8 |
| 64 KiB cached JSON | 32 | 15667 / 127.0 | 23563 / 97.7 | 26220 / 83.0 | 27388 / 48.8 | 8/8 |
| 256 KiB cached JSON | 16 | 5618 / 283.2 | 12525 / 156.3 | 12968 / 78.1 | 12056 / 107.4 | 8/8 |
| 256 KiB cached JSON gzip | 16 | 29129 / 78.1 | 29948 / 78.1 | 33839 / 39.1 | 2057 / 507.8 | 4/8 |
| 256 KiB file | 16 | 12992 / 48.8 | 12721 / 19.5 | 13044 / 39.1 | 12489 / 39.1 | 2/8 |
| 2 MiB file | 8 | 2127 / 260.4 | 2235 / 208.3 | 2232 / 260.4 | 2039 / 312.5 | 8/8 |
| Repeat 256 KiB file | 16 | 12825 / 39.1 | 49978 / 0.0 | 51903 / 19.5 | 12646 / 39.1 | 8/8 |
| 4 MiB file | 8 | 786 / 3007.8 | 1127 / 195.3 | 1027 / 2031.3 | 1109 / 546.9 | 8/8 |
| Public HTML | 32 | 29303 / 65.9 | 85482 / 4.9 | 63502 / 23.2 | 76040 / 22.0 | 8/8 |
| Public navigation | 32 | 37474 / 41.5 | 82931 / 7.3 | 67399 / 14.6 | 75035 / 19.5 | 8/8 |
| Same URL with cookie | 32 | 32500 / 46.4 | 31627 / 62.3 | 32047 / 48.8 | 73535 / 23.2 | 4/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Homepage | 16 | 1162 / 989.6 | 27573 / 13.0 | 25825 / 65.1 | 1451 / 742.2 | 8/8 |
| Getting started gzip | 16 | 2776 / 501.3 | 40557 / 13.0 | 34523 / 58.6 | 3775 / 306.0 | 8/8 |
| Guide navigation gzip | 16 | 8197 / 208.3 | 44958 / 13.0 | 34212 / 58.6 | 15913 / 84.6 | 8/8 |
| Benchmark report | 8 | 49 / 22552.1 | 5141 / 52.1 | 5256 / 156.3 | 51 / 22838.5 | 8/8 |
| Homepage with cookie | 16 | 1176 / 1035.2 | 1094 / 1054.7 | 1153 / 989.6 | 1418 / 761.7 | 2/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| 307 redirect | 32 | 51477 / 51.3 | 87025 / 6.1 | 49020 / 39.1 | 6/6 |
| Navigation redirect | 32 | 46271 / 47.6 | 80805 / 6.1 | 52969 / 36.6 | 6/6 |
| 256 KiB file | 16 | 4699 / 507.8 | 12337 / 29.3 | 12224 / 87.9 | 6/6 |

## Sustained recovery test

A separate 600 second macOS run served 19 public paths (41184742 uncompressed bytes). After killing the renderer, three public reads and identification of the new renderer took 217 ms together. The test observed exactly one restart.

Across 60 samples the listener held 23 to 25 file descriptors and used 34.4375 to 34.75 MiB of resident memory.

| Verified operation | Count |
| --- | ---: |
| Small public HTML | 11840 |
| Large public HTML or JSON | 1186 |
| Private or unlisted read | 59195 |
| Conditional file read | 11839 |
| Stale navigation | 11839 |
| Cancelled download | 1184 |
