# Fresh JSON responses

The [API study](README.md) verified 5,222,400 timed responses and 652,800 warmup responses. Each carried a unique call number within its block. All five servers returned identical JSON for each workload.

Each cell shows the median of ten rounds. Wins always count rounds with a lower completion p50 for the updated preview than for the earlier preview. CPU includes all server processes. Memory sums their resident sets and takes the larger sample before and after the block. This can count shared pages twice and miss temporary peaks.

## macOS ARM64 with Node v22.18.0

First byte p50 / completion p50 / completion p95 in ms. The wall clock and monotonic clock on the host differed by 0 ms over this run.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| JSON | 32 | 0.700 / 0.712 / 1.511 | 0.667 / 0.680 / 1.470 | 0.588 / 0.600 / 1.224 | 0.702 / 0.713 / 1.426 | 0.359 / 0.370 / 0.848 | 10/10 |
| JSON, one client | 1 | 0.076 / 0.084 / 0.143 | 0.084 / 0.094 / 0.147 | 0.076 / 0.086 / 0.149 | 0.058 / 0.067 / 0.101 | 0.057 / 0.065 / 0.105 | 7/10 |
| Async list | 32 | 0.804 / 0.818 / 1.681 | 0.781 / 0.793 / 1.647 | 0.702 / 0.716 / 1.457 | 0.815 / 0.828 / 1.660 | 0.369 / 0.380 / 0.868 | 9/10 |
| Route parameter | 32 | 0.727 / 0.740 / 1.577 | 0.714 / 0.727 / 1.539 | 0.676 / 0.690 / 1.453 | 0.763 / 0.777 / 1.589 | 0.343 / 0.353 / 0.796 | 9/10 |
| Read cookie | 32 | 0.719 / 0.732 / 1.612 | 0.681 / 0.693 / 1.472 | 0.706 / 0.720 / 1.576 | 0.826 / 0.840 / 1.784 | 0.347 / 0.356 / 0.800 | 4/10 |

Completed requests per second / CPU microseconds per request.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| JSON | 32 | 35683 / 45.6 | 37829 / 44.1 | 43692 / 40.5 | 37584 / 27.5 | 74017 / 19.9 | 10/10 |
| JSON, one client | 1 | 9862 / 63.3 | 9004 / 69.5 | 9728 / 59.5 | 12566 / 38.6 | 12588 / 33.4 | 7/10 |
| Async list | 32 | 31878 / 50.6 | 32227 / 51.3 | 37689 / 45.0 | 32456 / 32.0 | 69501 / 22.6 | 9/10 |
| Route parameter | 32 | 33979 / 48.9 | 34856 / 48.8 | 38524 / 44.4 | 34138 / 30.9 | 77504 / 20.9 | 9/10 |
| Read cookie | 32 | 34801 / 49.3 | 36755 / 47.0 | 36341 / 49.9 | 31001 / 41.2 | 76880 / 21.6 | 4/10 |

Completion p99 in ms / resident memory in MiB / JSON body bytes.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| JSON | 32 | 2.145 / 213.7 / 40 | 2.024 / 162.2 / 40 | 1.791 / 130.8 / 40 | 1.846 / 127.8 / 40 | 1.209 / 50.4 / 40 | 10/10 |
| JSON, one client | 1 | 0.226 / 194.0 / 40 | 0.249 / 147.5 / 40 | 0.240 / 129.8 / 40 | 0.183 / 126.7 / 40 | 0.147 / 48.8 / 40 | 7/10 |
| Async list | 32 | 2.364 / 197.1 / 1550 | 2.353 / 149.5 / 1550 | 1.930 / 98.3 / 1550 | 2.083 / 95.0 / 1550 | 1.217 / 48.3 / 1550 | 9/10 |
| Route parameter | 32 | 2.335 / 199.4 / 15 | 2.213 / 149.5 / 15 | 1.949 / 99.3 / 15 | 2.116 / 94.3 / 15 | 1.134 / 48.8 / 15 | 9/10 |
| Read cookie | 32 | 2.382 / 214.6 / 28 | 2.181 / 164.6 / 28 | 2.246 / 129.9 / 28 | 2.664 / 127.3 / 28 | 1.162 / 50.1 / 28 | 4/10 |

## Linux ARM64 with Node v22.24.0

First byte p50 / completion p50 / completion p95 in ms. The wall clock and monotonic clock on the host differed by 1 ms over this run.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| JSON | 32 | 0.871 / 0.885 / 1.849 | 0.817 / 0.829 / 1.683 | 0.679 / 0.691 / 1.399 | 0.686 / 0.698 / 1.389 | 0.268 / 0.276 / 0.694 | 10/10 |
| JSON, one client | 1 | 0.136 / 0.149 / 0.237 | 0.139 / 0.152 / 0.221 | 0.131 / 0.144 / 0.207 | 0.086 / 0.098 / 0.150 | 0.101 / 0.113 / 0.165 | 8/10 |
| Async list | 32 | 0.995 / 1.010 / 2.092 | 0.972 / 0.986 / 2.039 | 0.831 / 0.844 / 1.708 | 0.826 / 0.840 / 1.656 | 0.302 / 0.311 / 0.706 | 10/10 |
| Route parameter | 32 | 0.908 / 0.921 / 1.861 | 0.910 / 0.924 / 1.947 | 0.761 / 0.774 / 1.625 | 0.760 / 0.772 / 1.504 | 0.282 / 0.290 / 0.667 | 10/10 |
| Read cookie | 32 | 0.898 / 0.911 / 1.889 | 0.849 / 0.864 / 1.814 | 0.849 / 0.863 / 1.810 | 0.829 / 0.841 / 1.717 | 0.287 / 0.296 / 0.660 | 5/10 |

Completed requests per second / CPU microseconds per request.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| JSON | 32 | 29319 / 52.1 | 31177 / 50.0 | 37892 / 42.3 | 38661 / 27.3 | 91254 / 17.5 | 10/10 |
| JSON, one client | 1 | 5804 / 100.9 | 5668 / 100.9 | 6078 / 86.3 | 8459 / 53.7 | 7545 / 48.8 | 8/10 |
| Async list | 32 | 25612 / 59.8 | 26352 / 60.2 | 31877 / 48.4 | 32220 / 32.1 | 83488 / 19.1 | 10/10 |
| Route parameter | 32 | 27945 / 57.0 | 28646 / 54.9 | 34493 / 46.4 | 35976 / 30.1 | 89970 / 18.7 | 10/10 |
| Read cookie | 32 | 28728 / 55.3 | 29679 / 54.9 | 31020 / 54.9 | 31157 / 41.1 | 87670 / 19.5 | 5/10 |

Completion p99 in ms / resident memory in MiB / JSON body bytes.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| JSON | 32 | 2.538 / 224.9 / 40 | 2.281 / 167.7 / 40 | 1.827 / 139.8 / 40 | 1.729 / 139.9 / 40 | 1.030 / 49.7 / 40 | 10/10 |
| JSON, one client | 1 | 0.337 / 211.8 / 40 | 0.318 / 155.2 / 40 | 0.283 / 137.1 / 40 | 0.230 / 136.3 / 40 | 0.242 / 49.2 / 40 | 8/10 |
| Async list | 32 | 2.860 / 204.8 / 1550 | 2.842 / 156.6 / 1550 | 2.151 / 106.4 / 1550 | 2.163 / 106.1 / 1550 | 1.032 / 48.4 / 1550 | 10/10 |
| Route parameter | 32 | 2.500 / 212.8 / 15 | 2.618 / 157.9 / 15 | 1.986 / 108.7 / 15 | 1.869 / 109.1 / 15 | 0.998 / 48.7 / 15 | 10/10 |
| Read cookie | 32 | 2.467 / 224.7 / 28 | 2.523 / 172.0 / 28 | 2.363 / 137.3 / 28 | 2.380 / 138.4 / 28 | 0.963 / 49.0 / 28 | 5/10 |
