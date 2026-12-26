# Live reads after public traffic

The [test](README.md) verified 5,529,600 timed responses on five servers. Counting timed and warmup API reads together, 2,764,800 replies had unique call numbers within their blocks. Each API reply echoed the request cookie.

Each cell shows the median of ten rounds. The earlier preview is the [download build](../ranges/README.md). The updated preview constructs a single header collection for live reads. Wins compare the updated and earlier previews on completion p50 unless stated otherwise. Server CPU includes all processes. Memory sums their resident sets and takes the larger sample before and after the block. Shared pages can count more than once.

## macOS ARM64 with Node v22.18.0

First private request after the public blocks, in ms. Each server made ten starts. These separate probes include opening the loopback connection. Wins here count lower first request times.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| First private request | 1 | 0.646 | 8.617 | 8.477 | 5.564 | 0.406 | 6/10 |

First byte p50 / completion p50 / completion p95 in ms. The host clocks differed by 0 ms over the run.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public HTML | 32 | 1.213 / 1.230 / 2.504 | 0.334 / 0.346 / 0.621 | 0.327 / 0.338 / 0.645 | 0.646 / 0.659 / 1.375 | 0.346 / 0.357 / 0.662 | 5/10 |
| Public navigation | 32 | 0.621 / 0.638 / 1.390 | 0.275 / 0.286 / 0.710 | 0.279 / 0.289 / 0.732 | 0.473 / 0.487 / 1.039 | 0.350 / 0.361 / 0.684 | 3/10 |
| First private block | 32 | 0.653 / 0.669 / 1.363 | 1.124 / 1.141 / 2.358 | 1.076 / 1.092 / 2.401 | 0.964 / 0.979 / 1.944 | 0.346 / 0.357 / 0.673 | 9/10 |
| Repeat private block | 32 | 0.580 / 0.595 / 1.210 | 0.632 / 0.647 / 1.443 | 0.620 / 0.637 / 1.367 | 0.614 / 0.627 / 1.270 | 0.350 / 0.360 / 0.731 | 6/10 |
| Private, more headers | 32 | 0.704 / 0.716 / 1.455 | 0.632 / 0.643 / 1.312 | 0.570 / 0.581 / 1.227 | 0.699 / 0.710 / 1.420 | 0.338 / 0.346 / 0.602 | 10/10 |
| Private, one client | 1 | 0.069 / 0.077 / 0.110 | 0.068 / 0.076 / 0.103 | 0.067 / 0.075 / 0.104 | 0.054 / 0.061 / 0.079 | 0.052 / 0.059 / 0.078 | 3/10 |
| Read cookie | 32 | 0.715 / 0.726 / 1.530 | 0.667 / 0.679 / 1.510 | 0.640 / 0.651 / 1.446 | 0.767 / 0.778 / 1.526 | 0.279 / 0.287 / 0.580 | 9/10 |
| API, more headers | 32 | 0.812 / 0.824 / 1.639 | 0.755 / 0.767 / 1.526 | 0.688 / 0.698 / 1.405 | 0.819 / 0.830 / 1.638 | 0.324 / 0.332 / 0.617 | 10/10 |
| Small HTML | 32 | 0.504 / 0.520 / 1.053 | 0.484 / 0.496 / 1.020 | 0.483 / 0.498 / 1.027 | 0.545 / 0.558 / 1.175 | 0.351 / 0.362 / 0.722 | 5/10 |

Completed requests per second / CPU microseconds per request.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public HTML | 32 | 22412 / 98.0 | 82850 / 8.8 | 83071 / 9.4 | 40334 / 43.8 | 79522 / 21.3 | 5/10 |
| Public navigation | 32 | 40371 / 57.0 | 84736 / 9.1 | 81756 / 9.4 | 53553 / 26.9 | 80001 / 22.3 | 3/10 |
| First private block | 32 | 38739 / 50.8 | 24124 / 95.1 | 24864 / 92.3 | 28503 / 62.5 | 77641 / 22.7 | 9/10 |
| Repeat private block | 32 | 42515 / 38.1 | 39832 / 58.3 | 41108 / 58.2 | 40618 / 29.4 | 75577 / 27.7 | 6/10 |
| Private, more headers | 32 | 35504 / 43.4 | 39183 / 42.3 | 42939 / 40.3 | 36782 / 28.6 | 82174 / 22.4 | 10/10 |
| Private, one client | 1 | 11088 / 49.6 | 11223 / 48.1 | 11378 / 47.3 | 14000 / 33.1 | 14304 / 27.4 | 3/10 |
| Read cookie | 32 | 35307 / 49.5 | 36706 / 49.8 | 37894 / 50.5 | 33879 / 37.0 | 95294 / 19.6 | 9/10 |
| API, more headers | 32 | 31753 / 47.0 | 34214 / 46.6 | 37280 / 44.6 | 32638 / 32.6 | 83036 / 22.4 | 10/10 |
| Small HTML | 32 | 49030 / 42.5 | 52590 / 44.9 | 52635 / 44.5 | 46583 / 31.1 | 77493 / 23.1 | 5/10 |

Completion p99 in ms / resident memory in MiB / body bytes.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public HTML | 32 | 3.422 / 150.7 / 198 | 0.843 / 68.2 / 198 | 0.887 / 68.2 / 198 | 1.788 / 74.4 / 198 | 0.855 / 44.1 / 198 | 5/10 |
| Public navigation | 32 | 1.898 / 172.1 / 223 | 1.030 / 68.6 / 223 | 1.064 / 68.7 / 223 | 1.469 / 75.6 / 223 | 0.886 / 50.0 / 223 | 3/10 |
| First private block | 32 | 1.876 / 181.4 / 200 | 3.269 / 101.6 / 200 | 3.097 / 101.1 / 200 | 2.575 / 101.8 / 200 | 0.861 / 50.4 / 200 | 9/10 |
| Repeat private block | 32 | 1.759 / 188.7 / 200 | 2.015 / 122.4 / 200 | 1.902 / 122.0 / 200 | 1.751 / 119.9 / 200 | 1.143 / 51.5 / 200 | 6/10 |
| Private, more headers | 32 | 2.107 / 219.7 / 200 | 1.889 / 158.9 / 200 | 1.753 / 156.3 / 200 | 1.952 / 154.3 / 200 | 0.841 / 55.1 / 200 | 10/10 |
| Private, one client | 1 | 0.176 / 201.1 / 200 | 0.174 / 143.7 / 200 | 0.182 / 142.5 / 200 | 0.155 / 135.9 / 200 | 0.120 / 52.8 / 200 | 3/10 |
| Read cookie | 32 | 2.075 / 205.7 / 28 | 2.255 / 149.6 / 28 | 2.111 / 150.8 / 28 | 2.077 / 151.3 / 28 | 0.762 / 55.5 / 28 | 9/10 |
| API, more headers | 32 | 2.223 / 221.7 / 28 | 2.074 / 157.5 / 28 | 1.966 / 162.4 / 28 | 2.078 / 160.6 / 28 | 0.877 / 55.5 / 28 | 10/10 |
| Small HTML | 32 | 1.504 / 224.2 / 202 | 1.442 / 158.9 / 202 | 1.516 / 161.5 / 202 | 1.576 / 156.3 / 202 | 1.030 / 55.5 / 202 | 5/10 |

## Linux ARM64 with Node v22.24.0

First private request after the public blocks, in ms. Each server made ten starts. These separate probes include opening the loopback connection. Wins here count lower first request times.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| First private request | 1 | 0.612 | 8.141 | 7.989 | 5.461 | 0.498 | 7/10 |

First byte p50 / completion p50 / completion p95 in ms. The host clocks differed by 1 ms over the run.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public HTML | 32 | 1.438 / 1.456 / 2.899 | 0.275 / 0.286 / 0.672 | 0.274 / 0.285 / 0.676 | 0.607 / 0.621 / 1.298 | 0.313 / 0.324 / 0.721 | 4/10 |
| Public navigation | 32 | 0.791 / 0.807 / 1.703 | 0.278 / 0.289 / 0.676 | 0.278 / 0.289 / 0.663 | 0.387 / 0.400 / 0.834 | 0.312 / 0.325 / 0.713 | 5/10 |
| First private block | 32 | 0.805 / 0.823 / 1.677 | 1.368 / 1.388 / 2.797 | 1.309 / 1.329 / 2.728 | 1.050 / 1.067 / 1.961 | 0.317 / 0.327 / 0.706 | 10/10 |
| Repeat private block | 32 | 0.723 / 0.739 / 1.472 | 0.792 / 0.809 / 1.682 | 0.758 / 0.775 / 1.649 | 0.605 / 0.618 / 1.251 | 0.316 / 0.328 / 0.714 | 8/10 |
| Private, more headers | 32 | 0.885 / 0.899 / 1.789 | 0.804 / 0.817 / 1.633 | 0.715 / 0.727 / 1.460 | 0.702 / 0.713 / 1.412 | 0.330 / 0.339 / 0.545 | 10/10 |
| Private, one client | 1 | 0.119 / 0.130 / 0.155 | 0.113 / 0.124 / 0.148 | 0.116 / 0.127 / 0.159 | 0.078 / 0.088 / 0.104 | 0.096 / 0.107 / 0.125 | 5/10 |
| Read cookie | 32 | 0.888 / 0.900 / 1.796 | 0.807 / 0.819 / 1.703 | 0.761 / 0.773 / 1.599 | 0.774 / 0.786 / 1.526 | 0.271 / 0.279 / 0.481 | 9/10 |
| API, more headers | 32 | 1.017 / 1.031 / 2.039 | 0.948 / 0.962 / 1.897 | 0.853 / 0.866 / 1.718 | 0.842 / 0.855 / 1.649 | 0.322 / 0.330 / 0.521 | 10/10 |
| Small HTML | 32 | 0.606 / 0.621 / 1.288 | 0.565 / 0.580 / 1.178 | 0.558 / 0.573 / 1.160 | 0.506 / 0.519 / 1.032 | 0.315 / 0.326 / 0.705 | 7/10 |

Completed requests per second / CPU microseconds per request.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public HTML | 32 | 19523 / 107.4 | 83647 / 4.9 | 84047 / 7.3 | 43105 / 42.7 | 81838 / 20.8 | 4/10 |
| Public navigation | 32 | 33020 / 64.7 | 83124 / 4.9 | 84559 / 4.9 | 65804 / 24.4 | 80698 / 19.5 | 5/10 |
| First private block | 32 | 32246 / 54.9 | 20674 / 106.2 | 21410 / 102.5 | 26880 / 65.9 | 79806 / 19.5 | 10/10 |
| Repeat private block | 32 | 35462 / 41.5 | 33159 / 65.9 | 34739 / 63.5 | 42048 / 29.3 | 80801 / 24.4 | 8/10 |
| Private, more headers | 32 | 30031 / 48.8 | 32443 / 48.8 | 35825 / 45.2 | 37255 / 30.5 | 85301 / 20.8 | 10/10 |
| Private, one client | 1 | 6887 / 78.1 | 7133 / 68.4 | 6873 / 75.7 | 9910 / 48.8 | 8418 / 43.9 | 5/10 |
| Read cookie | 32 | 29477 / 54.9 | 31426 / 56.2 | 33325 / 54.9 | 34733 / 37.0 | 103912 / 17.1 | 9/10 |
| API, more headers | 32 | 26645 / 54.9 | 28243 / 54.9 | 31175 / 50.9 | 32678 / 32.6 | 88923 / 20.3 | 10/10 |
| Small HTML | 32 | 41454 / 46.4 | 45007 / 47.6 | 45967 / 46.4 | 52051 / 28.1 | 83185 / 19.5 | 7/10 |

Completion p99 in ms / resident memory in MiB / body bytes.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public HTML | 32 | 3.869 / 163.1 / 198 | 0.989 / 70.8 / 198 | 0.989 / 71.1 / 198 | 1.704 / 83.1 / 198 | 0.987 / 44.5 / 198 | 4/10 |
| Public navigation | 32 | 2.200 / 186.1 / 223 | 0.986 / 70.8 / 223 | 0.988 / 71.1 / 223 | 1.034 / 84.3 / 223 | 1.088 / 49.8 / 223 | 5/10 |
| First private block | 32 | 2.096 / 195.5 / 200 | 3.579 / 109.0 / 200 | 3.503 / 107.9 / 200 | 2.723 / 108.3 / 200 | 1.033 / 50.0 / 200 | 10/10 |
| Repeat private block | 32 | 1.858 / 202.1 / 200 | 2.215 / 131.0 / 200 | 2.123 / 132.7 / 200 | 1.605 / 128.3 / 200 | 1.075 / 50.4 / 200 | 8/10 |
| Private, more headers | 32 | 2.183 / 231.2 / 200 | 2.016 / 162.7 / 200 | 1.922 / 171.9 / 200 | 1.868 / 173.2 / 200 | 0.727 / 53.0 / 200 | 10/10 |
| Private, one client | 1 | 0.236 / 219.3 / 200 | 0.227 / 158.4 / 200 | 0.237 / 156.2 / 200 | 0.171 / 142.6 / 200 | 0.169 / 50.8 / 200 | 5/10 |
| Read cookie | 32 | 2.290 / 233.3 / 28 | 2.281 / 157.9 / 28 | 2.190 / 164.9 / 28 | 2.000 / 164.8 / 28 | 0.681 / 53.2 / 28 | 9/10 |
| API, more headers | 32 | 2.460 / 239.3 / 28 | 2.304 / 166.9 / 28 | 2.091 / 170.6 / 28 | 1.955 / 168.0 / 28 | 0.691 / 53.7 / 28 | 10/10 |
| Small HTML | 32 | 1.568 / 232.8 / 202 | 1.472 / 171.4 / 202 | 1.471 / 173.5 / 202 | 1.291 / 169.3 / 202 | 1.073 / 53.8 / 202 | 7/10 |

## Production builds on macOS ARM64

Each cell shows median elapsed / bundle / type check times in milliseconds across twelve rounds. Elapsed time includes launching the CLI. Bundling and type checking overlap. Change is the median of paired differences in elapsed time as a percentage of alpha.18. Negative values mean a shorter build. Wins count rounds where the preview finished sooner.

| Routes | Build | alpha.18 | Updated preview | Change | Wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| 101 | clean | 546.3 / 165.0 / 474.0 | 553.9 / 167.0 / 480.5 | 0.3% | 5/12 |
| 101 | repeat | 443.3 / 166.0 / 365.0 | 442.6 / 167.0 / 364.5 | -0.4% | 6/12 |
| 201 | clean | 574.0 / 169.5 / 500.0 | 577.5 / 180.0 / 503.5 | 0.2% | 5/12 |
| 201 | repeat | 477.7 / 170.0 / 381.0 | 472.8 / 187.0 / 384.5 | -0.3% | 7/12 |

Both packages rejected a type error before the measurements. Each pair used a clean directory and then rebuilt without changes. After each pair, the test started default Vessel and checked every route, for 7,248 responses in total. All builds reported 232,030 uncompressed initial JavaScript bytes on the homepage.

## Sustained recovery test

A separate 600 second macOS run served 19 public paths (41184742 uncompressed bytes). After killing the renderer, four public reads and identification of the new renderer took 200 ms together. The test observed exactly one restart.

Across 60 samples the listener held 24 to 26 file descriptors and used 34.515625 to 34.703125 MiB of resident memory.

All 58420 private reads used gzip. The server returned 20744885 body bytes over the wire. The client checked the request marker and content of each decoded response (30962 to 61697 bytes).

| Verified operation | Count |
| --- | ---: |
| Small public HTML | 11685 |
| Large public HTML or JSON | 1171 |
| Private or unlisted read | 58420 |
| Conditional file read | 11684 |
| Resumed file read | 11685 |
| Stale navigation | 11684 |
| Cancelled download | 1169 |
