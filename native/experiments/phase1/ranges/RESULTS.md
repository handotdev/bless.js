# Resumable file reads in the regular server

The [experiment](README.md) verified 1,907,200 timed responses. Each cell shows the median of ten rounds. Wins always compare the updated preview with the earlier [queue fix](../burst/README.md) on completion p50. Each round started five fresh servers, one at a time.

For each slice the driver requested bytes 1,572,997 through 1,638,532 inclusive. Only the updated default listener and direct Node sent 64 KiB. The other servers sent the whole file. This comparison includes the benefit of transferring fewer bytes. Use the whole-file rows to compare equal work. The repeat request uses the previous response’s ETag when available.

The two previews and direct Node can serve the public pages from the build. A cookie forces a live loader. Alpha.18 and standalone rendered every page. The four Node configurations shared the same production build. Standalone compiled the same source separately.

## macOS ARM64 with Node v22.18.0

Host wall and monotonic clocks differed by 1 ms.

### First byte p50 / completion p50 / completion p95 in ms

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 64 KiB of a 2 MiB file | 8 | 1.194 / 2.008 / 3.615 | 1.022 / 2.092 / 3.939 | 0.137 / 0.169 / 0.819 | 0.137 / 0.168 / 0.765 | 0.877 / 2.461 / 3.825 | 10/10 |
| 64 KiB of a 4 MiB file | 8 | 0.497 / 22.333 / 26.154 | 1.309 / 4.187 / 6.242 | 0.273 / 0.321 / 0.883 | 0.826 / 0.893 / 2.841 | 0.654 / 4.966 / 8.351 | 10/10 |
| Small HTML | 32 | 0.535 / 0.550 / 1.157 | 0.507 / 0.524 / 1.119 | 0.540 / 0.556 / 1.138 | 0.608 / 0.621 / 1.281 | 0.353 / 0.365 / 0.712 | 2/10 |
| 256 KiB HTML | 16 | 5.208 / 15.120 / 16.309 | 3.219 / 7.392 / 8.787 | 3.302 / 7.538 / 8.513 | 6.347 / 6.431 / 11.097 | 2.251 / 2.328 / 3.212 | 5/10 |
| 256 KiB cached JSON | 16 | 0.569 / 4.401 / 6.104 | 0.576 / 1.284 / 2.390 | 0.584 / 1.303 / 2.408 | 0.711 / 0.792 / 2.041 | 0.700 / 0.783 / 1.813 | 5/10 |
| 256 KiB file | 16 | 0.568 / 0.657 / 1.729 | 0.601 / 0.697 / 1.812 | 0.618 / 0.712 / 1.811 | 0.634 / 0.715 / 1.812 | 0.586 / 0.729 / 1.764 | 4/10 |
| 2 MiB file | 8 | 1.178 / 2.064 / 3.621 | 1.009 / 2.149 / 3.651 | 1.022 / 2.098 / 3.692 | 1.184 / 2.007 / 3.639 | 0.891 / 2.342 / 3.805 | 5/10 |
| Repeat 256 KiB file | 16 | 0.579 / 0.673 / 1.738 | 0.164 / 0.187 / 0.469 | 0.161 / 0.183 / 0.450 | 0.278 / 0.301 / 0.568 | 0.549 / 0.751 / 1.815 | 5/10 |
| 4 MiB file | 8 | 0.527 / 22.939 / 27.023 | 1.362 / 4.176 / 6.632 | 1.392 / 4.038 / 6.622 | 1.479 / 6.316 / 8.994 | 0.792 / 4.648 / 8.134 | 6/10 |
| Public HTML | 32 | 1.071 / 1.088 / 2.335 | 0.278 / 0.289 / 0.679 | 0.273 / 0.282 / 0.674 | 0.522 / 0.536 / 1.173 | 0.339 / 0.349 / 0.695 | 5/10 |
| Public navigation | 32 | 0.611 / 0.627 / 1.408 | 0.281 / 0.291 / 0.708 | 0.278 / 0.288 / 0.682 | 0.458 / 0.471 / 0.937 | 0.361 / 0.371 / 0.695 | 4/10 |
| Same URL with cookie | 32 | 0.655 / 0.669 / 1.431 | 1.076 / 1.093 / 2.272 | 1.075 / 1.092 / 2.339 | 0.939 / 0.954 / 1.896 | 0.344 / 0.354 / 0.690 | 2/10 |

### Requests per second / server CPU in µs per request

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 64 KiB of a 2 MiB file | 8 | 2547 / 270.6 | 2481 / 271.1 | 23618 / 14.6 | 23136 / 29.5 | 2300 / 386.0 | 10/10 |
| 64 KiB of a 4 MiB file | 8 | 326 / 6082.4 | 1296 / 513.7 | 16797 / 47.9 | 6271 / 413.5 | 1135 / 779.0 | 10/10 |
| Small HTML | 32 | 46313 / 50.3 | 50701 / 49.6 | 50304 / 51.0 | 42211 / 38.6 | 76969 / 25.6 | 2/10 |
| 256 KiB HTML | 16 | 1046 / 1093.6 | 2099 / 591.1 | 2074 / 582.9 | 2284 / 468.9 | 6215 / 238.5 | 5/10 |
| 256 KiB cached JSON | 16 | 3466 / 507.7 | 10198 / 201.9 | 10013 / 217.2 | 14075 / 85.8 | 14219 / 85.0 | 5/10 |
| 256 KiB file | 16 | 14683 / 37.2 | 14645 / 35.1 | 14471 / 36.9 | 14406 / 63.0 | 14666 / 51.6 | 4/10 |
| 2 MiB file | 8 | 2525 / 263.5 | 2466 / 263.7 | 2524 / 244.3 | 2542 / 290.9 | 2350 / 385.1 | 5/10 |
| Repeat 256 KiB file | 16 | 14661 / 37.0 | 54873 / 7.7 | 55781 / 7.5 | 42652 / 41.6 | 14606 / 53.3 | 5/10 |
| 4 MiB file | 8 | 318 / 6692.3 | 1309 / 517.2 | 1334 / 501.7 | 959 / 2237.7 | 1183 / 743.5 | 6/10 |
| Public HTML | 32 | 24996 / 97.2 | 84177 / 8.8 | 85957 / 8.5 | 48681 / 37.9 | 78704 / 21.3 | 5/10 |
| Public navigation | 32 | 39361 / 55.3 | 82252 / 9.1 | 84039 / 8.7 | 56149 / 21.4 | 79217 / 22.3 | 4/10 |
| Same URL with cookie | 32 | 37528 / 53.3 | 25235 / 94.3 | 25021 / 95.0 | 29187 / 60.8 | 76869 / 22.7 | 2/10 |

### HTTP status / body bytes

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 64 KiB of a 2 MiB file | 8 | 200 / 2097152 | 200 / 2097152 | 206 / 65536 | 206 / 65536 | 200 / 2097152 | 10/10 |
| 64 KiB of a 4 MiB file | 8 | 200 / 4194304 | 200 / 4194304 | 206 / 65536 | 206 / 65536 | 200 / 4194304 | 10/10 |
| Small HTML | 32 | 200 / 202 | 200 / 202 | 200 / 202 | 200 / 202 | 200 / 202 | 2/10 |
| 256 KiB HTML | 16 | 200 / 262978 | 200 / 262978 | 200 / 262978 | 200 / 262978 | 200 / 262978 | 5/10 |
| 256 KiB cached JSON | 16 | 200 / 262375 | 200 / 262375 | 200 / 262375 | 200 / 262375 | 200 / 262375 | 5/10 |
| 256 KiB file | 16 | 200 / 262144 | 200 / 262144 | 200 / 262144 | 200 / 262144 | 200 / 262144 | 4/10 |
| 2 MiB file | 8 | 200 / 2097152 | 200 / 2097152 | 200 / 2097152 | 200 / 2097152 | 200 / 2097152 | 5/10 |
| Repeat 256 KiB file | 16 | 200 / 262144 | 304 / 0 | 304 / 0 | 304 / 0 | 200 / 262144 | 5/10 |
| 4 MiB file | 8 | 200 / 4194304 | 200 / 4194304 | 200 / 4194304 | 200 / 4194304 | 200 / 4194304 | 6/10 |
| Public HTML | 32 | 200 / 198 | 200 / 198 | 200 / 198 | 200 / 198 | 200 / 198 | 5/10 |
| Public navigation | 32 | 200 / 223 | 200 / 223 | 200 / 223 | 200 / 223 | 200 / 223 | 4/10 |
| Same URL with cookie | 32 | 200 / 200 | 200 / 200 | 200 / 200 | 200 / 200 | 200 / 200 | 2/10 |

### Memory with 48 paused 2 MiB downloads

The idle column uses the main test processes. The last three columns use separate servers, with resident memory summed across processes in MiB. Shared pages can count more than once.

| Server | Idle | Before | Paused | After |
| --- | ---: | ---: | ---: | ---: |
| alpha.18 | 116.4 | 116.6 | 216.2 | 216.2 |
| Earlier preview | 66.9 | 66.9 | 68.6 | 68.6 |
| Updated preview | 66.8 | 67.0 | 68.6 | 68.6 |
| Direct Node | 64.3 | 64.7 | 68.0 | 68.0 |
| Standalone | 28.7 | 28.7 | 30.3 | 30.3 |

## Linux ARM64 in Docker with Node v22.24.0

Host wall and monotonic clocks differed by 1 ms.

### First byte p50 / completion p50 / completion p95 in ms

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 64 KiB of a 2 MiB file | 8 | 1.162 / 2.446 / 4.132 | 0.868 / 2.080 / 7.122 | 0.162 / 0.198 / 1.007 | 0.164 / 0.200 / 0.932 | 1.088 / 2.543 / 4.117 | 10/10 |
| 64 KiB of a 4 MiB file | 8 | 1.116 / 7.576 / 11.210 | 1.349 / 4.744 / 7.523 | 0.165 / 0.197 / 0.925 | 0.787 / 0.840 / 1.391 | 1.277 / 4.698 / 7.042 | 10/10 |
| Small HTML | 32 | 0.610 / 0.625 / 1.257 | 0.610 / 0.625 / 1.302 | 0.620 / 0.635 / 1.320 | 0.579 / 0.593 / 1.228 | 0.320 / 0.332 / 0.734 | 3/10 |
| 256 KiB HTML | 16 | 7.715 / 14.011 / 20.882 | 5.035 / 8.782 / 14.660 | 4.946 / 8.346 / 14.048 | 7.529 / 7.644 / 14.560 | 2.504 / 2.604 / 3.673 | 7/10 |
| 256 KiB cached JSON | 16 | 1.482 / 2.702 / 5.071 | 0.774 / 1.027 / 2.401 | 0.766 / 1.022 / 2.100 | 0.702 / 0.941 / 1.999 | 0.751 / 0.901 / 2.071 | 5/10 |
| 256 KiB file | 16 | 0.629 / 0.936 / 1.913 | 0.626 / 0.908 / 1.923 | 0.654 / 0.947 / 1.911 | 0.669 / 0.966 / 1.903 | 0.668 / 0.808 / 2.077 | 5/10 |
| 2 MiB file | 8 | 1.113 / 2.362 / 4.053 | 0.809 / 2.076 / 6.310 | 0.977 / 2.235 / 4.639 | 1.138 / 2.480 / 4.108 | 1.062 / 2.483 / 4.210 | 2/10 |
| Repeat 256 KiB file | 16 | 0.604 / 0.911 / 1.922 | 0.200 / 0.226 / 0.531 | 0.205 / 0.231 / 0.546 | 0.259 / 0.288 / 0.589 | 0.667 / 0.808 / 2.072 | 3/10 |
| 4 MiB file | 8 | 1.149 / 7.692 / 11.867 | 1.328 / 4.793 / 7.507 | 1.328 / 4.823 / 7.731 | 2.053 / 5.975 / 9.327 | 1.279 / 4.919 / 7.170 | 4/10 |
| Public HTML | 32 | 1.314 / 1.333 / 2.662 | 0.273 / 0.284 / 0.663 | 0.275 / 0.286 / 0.653 | 0.456 / 0.470 / 1.085 | 0.320 / 0.330 / 0.733 | 5/10 |
| Public navigation | 32 | 0.747 / 0.764 / 1.572 | 0.280 / 0.292 / 0.674 | 0.277 / 0.288 / 0.675 | 0.385 / 0.398 / 0.800 | 0.338 / 0.351 / 0.737 | 6/10 |
| Same URL with cookie | 32 | 0.824 / 0.842 / 1.728 | 1.266 / 1.284 / 2.627 | 1.247 / 1.263 / 2.610 | 1.033 / 1.049 / 2.019 | 0.320 / 0.330 / 0.746 | 6/10 |

### Requests per second / server CPU in µs per request

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 64 KiB of a 2 MiB file | 8 | 2264 / 208.3 | 2230 / 182.3 | 21685 / 0.0 | 21190 / 52.1 | 2212 / 234.4 | 10/10 |
| 64 KiB of a 4 MiB file | 8 | 790 / 3476.6 | 1151 / 156.3 | 21326 / 0.0 | 8144 / 234.4 | 1164 / 546.9 | 10/10 |
| Small HTML | 32 | 41847 / 43.9 | 42354 / 53.7 | 42150 / 56.2 | 45029 / 37.8 | 80780 / 23.2 | 3/10 |
| 256 KiB HTML | 16 | 1126 / 986.3 | 1734 / 703.1 | 1778 / 693.4 | 1865 / 576.2 | 5605 / 253.9 | 7/10 |
| 256 KiB cached JSON | 16 | 4934 / 361.3 | 11619 / 205.1 | 12133 / 185.5 | 13278 / 78.1 | 13219 / 97.7 | 5/10 |
| 256 KiB file | 16 | 13678 / 39.1 | 13549 / 19.5 | 13432 / 19.5 | 13317 / 58.6 | 13342 / 39.1 | 5/10 |
| 2 MiB file | 8 | 2279 / 208.3 | 2234 / 182.3 | 2237 / 182.3 | 2245 / 208.3 | 2214 / 208.3 | 2/10 |
| Repeat 256 KiB file | 16 | 13463 / 19.5 | 47362 / 19.5 | 47264 / 9.8 | 42020 / 39.1 | 13425 / 39.1 | 3/10 |
| 4 MiB file | 8 | 801 / 3593.8 | 1140 / 156.3 | 1150 / 195.3 | 964 / 2695.3 | 1146 / 546.9 | 4/10 |
| Public HTML | 32 | 21345 / 107.4 | 84636 / 4.9 | 84480 / 4.9 | 55717 / 36.6 | 77873 / 22.0 | 5/10 |
| Public navigation | 32 | 34352 / 58.6 | 84533 / 7.3 | 84019 / 4.9 | 65958 / 19.5 | 78139 / 19.5 | 6/10 |
| Same URL with cookie | 32 | 31158 / 58.6 | 21812 / 105.0 | 22199 / 102.5 | 27171 / 64.7 | 76582 / 23.2 | 6/10 |

### HTTP status / body bytes

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 64 KiB of a 2 MiB file | 8 | 200 / 2097152 | 200 / 2097152 | 206 / 65536 | 206 / 65536 | 200 / 2097152 | 10/10 |
| 64 KiB of a 4 MiB file | 8 | 200 / 4194304 | 200 / 4194304 | 206 / 65536 | 206 / 65536 | 200 / 4194304 | 10/10 |
| Small HTML | 32 | 200 / 202 | 200 / 202 | 200 / 202 | 200 / 202 | 200 / 202 | 3/10 |
| 256 KiB HTML | 16 | 200 / 262978 | 200 / 262978 | 200 / 262978 | 200 / 262978 | 200 / 262978 | 7/10 |
| 256 KiB cached JSON | 16 | 200 / 262375 | 200 / 262375 | 200 / 262375 | 200 / 262375 | 200 / 262375 | 5/10 |
| 256 KiB file | 16 | 200 / 262144 | 200 / 262144 | 200 / 262144 | 200 / 262144 | 200 / 262144 | 5/10 |
| 2 MiB file | 8 | 200 / 2097152 | 200 / 2097152 | 200 / 2097152 | 200 / 2097152 | 200 / 2097152 | 2/10 |
| Repeat 256 KiB file | 16 | 200 / 262144 | 304 / 0 | 304 / 0 | 304 / 0 | 200 / 262144 | 3/10 |
| 4 MiB file | 8 | 200 / 4194304 | 200 / 4194304 | 200 / 4194304 | 200 / 4194304 | 200 / 4194304 | 4/10 |
| Public HTML | 32 | 200 / 198 | 200 / 198 | 200 / 198 | 200 / 198 | 200 / 198 | 5/10 |
| Public navigation | 32 | 200 / 223 | 200 / 223 | 200 / 223 | 200 / 223 | 200 / 223 | 6/10 |
| Same URL with cookie | 32 | 200 / 200 | 200 / 200 | 200 / 200 | 200 / 200 | 200 / 200 | 6/10 |

### Memory with 48 paused 2 MiB downloads

The idle column uses the main test processes. The last three columns use separate servers, with resident memory summed across processes in MiB. Shared pages can count more than once.

| Server | Idle | Before | Paused | After |
| --- | ---: | ---: | ---: | ---: |
| alpha.18 | 126.9 | 127.2 | 129.8 | 129.8 |
| Earlier preview | 71.1 | 70.4 | 70.6 | 70.6 |
| Updated preview | 70.0 | 70.4 | 70.7 | 70.7 |
| Direct Node | 71.3 | 71.4 | 74.5 | 74.5 |
| Standalone | 31.1 | 31.1 | 31.4 | 31.4 |
