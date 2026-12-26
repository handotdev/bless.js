# Phase 1 preview on the Vessel site and controlled fixtures

The four private blocks repeat the same 200-byte cookie request on one fresh server per configuration and round. Each block includes its own warmup and 4,096 timed requests. The mixed fixture row includes other workloads on the same processes.

The [delivery tests](README.md) checked 2,146,304 timed responses. Each cell shows the median of eight rounds. Wins always count rounds with lower median completion on Phase 1 than alpha.18. The [live catalog](../peers/UPDATED.md) and [API benchmark](../api/RESULTS.md) used the same SDK.

The site requested gzip with proxy headers. Controlled fixtures used identity encoding. On the repeat file request, Phase 1 and direct Node returned 304. The other two servers sent the full file. Only Phase 1 and direct Node served public snapshots. A cookie forced all four servers to run the loader. Standalone used a separate build with a smaller inline script on the homepage.

CPU and memory include all server processes. Memory samples can count shared pages twice and miss transient peaks. Each timed block used the larger of its before and after samples. Idle measurements preceded the first block on each fresh server.

## macOS ARM64 with Node v22.18.0

Host wall and monotonic clocks differed by 1 ms on the site, 1 ms on the fixtures and 2 ms in the private-only experiment.

### First byte p50 / completion p50 / completion p95 in ms

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Public homepage | 16 | 4.002 / 7.894 / 9.746 | 0.204 / 0.227 / 0.533 | 0.359 / 0.385 / 0.819 | 6.043 / 6.070 / 6.878 | 8/8 |
| Homepage with cookie | 16 | 3.910 / 7.718 / 9.192 | 5.450 / 5.485 / 7.938 | 5.536 / 5.571 / 8.139 | 6.056 / 6.083 / 6.832 | 8/8 |
| Guide with cookie | 16 | 4.421 / 4.453 / 8.203 | 3.699 / 3.728 / 4.920 | 3.810 / 3.842 / 5.352 | 3.512 / 3.540 / 4.132 | 8/8 |
| Homepage with cookie | 1 | 0.593 / 0.626 / 0.889 | 0.554 / 0.576 / 0.777 | 0.563 / 0.588 / 0.827 | 0.445 / 0.467 / 0.604 | 7/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 256 KiB file | 16 | 0.595 / 0.685 / 1.774 | 0.578 / 0.681 / 1.800 | 0.637 / 0.731 / 1.896 | 0.592 / 0.747 / 1.902 | 5/8 |
| Repeat 256 KiB file | 16 | 0.595 / 0.704 / 1.657 | 0.159 / 0.181 / 0.458 | 0.283 / 0.306 / 0.610 | 0.566 / 0.734 / 1.761 | 8/8 |
| 4 MiB file | 8 | 0.516 / 23.200 / 27.523 | 1.349 / 4.035 / 6.306 | 1.494 / 6.229 / 8.709 | 0.792 / 4.850 / 8.413 | 8/8 |
| Public HTML | 32 | 1.096 / 1.113 / 2.455 | 0.268 / 0.278 / 0.693 | 0.517 / 0.532 / 1.149 | 0.325 / 0.335 / 0.678 | 8/8 |
| Public navigation | 32 | 0.607 / 0.622 / 1.425 | 0.286 / 0.296 / 0.697 | 0.468 / 0.483 / 1.066 | 0.356 / 0.368 / 0.695 | 8/8 |
| Same URL with cookie | 32 | 0.687 / 0.704 / 1.443 | 1.107 / 1.125 / 2.362 | 0.985 / 0.998 / 1.961 | 0.350 / 0.360 / 0.697 | 1/8 |
| 256 KiB HTML | 16 | 5.381 / 15.066 / 17.537 | 3.179 / 7.175 / 8.573 | 6.204 / 6.293 / 10.419 | 2.230 / 2.305 / 3.253 | 8/8 |
| 256 KiB cached JSON | 16 | 0.531 / 4.413 / 6.362 | 0.558 / 1.291 / 2.361 | 0.766 / 0.862 / 2.118 | 0.712 / 0.801 / 1.994 | 8/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Private block 1 | 32 | 1.219 / 1.235 / 2.641 | 1.133 / 1.149 / 2.437 | 1.213 / 1.227 / 2.398 | 0.360 / 0.371 / 0.695 | 8/8 |
| Private block 2 | 32 | 0.725 / 0.740 / 1.580 | 0.642 / 0.657 / 1.480 | 0.733 / 0.749 / 1.485 | 0.345 / 0.356 / 0.759 | 8/8 |
| Private block 3 | 32 | 0.584 / 0.599 / 1.229 | 0.511 / 0.525 / 1.134 | 0.641 / 0.654 / 1.336 | 0.334 / 0.344 / 0.683 | 8/8 |
| Private block 4 | 32 | 0.579 / 0.592 / 1.217 | 0.522 / 0.536 / 1.103 | 0.635 / 0.648 / 1.317 | 0.369 / 0.380 / 0.728 | 7/8 |

### Requests per second / server CPU in µs per request

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Public homepage | 16 | 2008 / 611.5 | 44802 / 11.7 | 30830 / 67.7 | 2584 / 418.8 | 8/8 |
| Homepage with cookie | 16 | 2042 / 590.8 | 2757 / 639.4 | 2727 / 626.6 | 2579 / 426.2 | 8/8 |
| Guide with cookie | 16 | 3305 / 419.3 | 4222 / 468.2 | 4065 / 460.2 | 4385 / 261.6 | 8/8 |
| Homepage with cookie | 1 | 1451 / 681.1 | 1607 / 589.2 | 1537 / 624.8 | 1975 / 434.6 | 7/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 256 KiB file | 16 | 14883 / 40.3 | 14413 / 37.3 | 14406 / 70.5 | 14403 / 52.1 | 5/8 |
| Repeat 256 KiB file | 16 | 14893 / 39.3 | 55618 / 7.7 | 44093 / 35.6 | 14692 / 52.1 | 8/8 |
| 4 MiB file | 8 | 311 / 6504.4 | 1342 / 507.0 | 971 / 2251.6 | 1148 / 749.7 | 8/8 |
| Public HTML | 32 | 24262 / 99.0 | 84606 / 8.9 | 48222 / 38.8 | 80066 / 20.9 | 8/8 |
| Public navigation | 32 | 40472 / 56.1 | 82928 / 9.2 | 52493 / 21.6 | 79076 / 22.2 | 8/8 |
| Same URL with cookie | 32 | 35877 / 53.2 | 23921 / 95.7 | 28085 / 63.8 | 76709 / 22.7 | 1/8 |
| 256 KiB HTML | 16 | 1039 / 1112.1 | 2165 / 585.3 | 2344 / 490.9 | 6275 / 228.8 | 8/8 |
| 256 KiB cached JSON | 16 | 3418 / 475.7 | 10055 / 217.5 | 13131 / 88.7 | 14176 / 94.4 | 8/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Private block 1 | 32 | 22188 / 98.2 | 23960 / 95.4 | 22845 / 82.4 | 74469 / 22.4 | 8/8 |
| Private block 2 | 32 | 35471 / 62.4 | 39325 / 59.1 | 35814 / 39.9 | 74868 / 25.8 | 8/8 |
| Private block 3 | 32 | 42140 / 38.5 | 46949 / 36.3 | 37001 / 34.5 | 78056 / 22.7 | 8/8 |
| Private block 4 | 32 | 42034 / 38.5 | 46734 / 36.2 | 40008 / 26.3 | 74209 / 31.6 | 7/8 |

### Body bytes / completion p99 in ms / sampled RSS in MiB

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Public homepage | 16 | 11229 / 10.851 / 184.6 | 10918 / 1.336 / 130.8 | 10918 / 1.765 / 130.1 | 10242 / 7.368 / 88.9 | 8/8 |
| Homepage with cookie | 16 | 11229 / 11.048 / 185.9 | 11229 / 9.354 / 143.4 | 11229 / 9.436 / 149.7 | 10242 / 7.538 / 88.6 | 8/8 |
| Guide with cookie | 16 | 5824 / 9.480 / 187.7 | 5824 / 5.911 / 146.4 | 5824 / 6.394 / 152.3 | 5817 / 4.669 / 89.5 | 8/8 |
| Homepage with cookie | 1 | 11229 / 1.086 / 185.4 | 11229 / 0.949 / 145.6 | 11229 / 1.066 / 146.8 | 10242 / 0.746 / 89.3 | 7/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 256 KiB file | 16 | 262144 / 3.210 / 205.2 | 262144 / 3.285 / 134.9 | 262144 / 3.314 / 130.4 | 262144 / 3.271 / 70.3 | 5/8 |
| Repeat 256 KiB file | 16 | 262144 / 3.234 / 181.4 | 0 / 0.615 / 132.8 | 0 / 0.762 / 127.7 | 262144 / 3.218 / 67.8 | 8/8 |
| 4 MiB file | 8 | 4194304 / 29.429 / 178.3 | 4194304 / 7.503 / 104.1 | 4194304 / 9.768 / 166.8 | 4194304 / 9.177 / 63.8 | 8/8 |
| Public HTML | 32 | 198 / 3.262 / 212.1 | 198 / 0.942 / 73.3 | 198 / 1.597 / 156.3 | 198 / 0.878 / 61.0 | 8/8 |
| Public navigation | 32 | 223 / 2.298 / 216.1 | 223 / 0.985 / 69.4 | 223 / 1.510 / 154.9 | 223 / 0.935 / 50.2 | 8/8 |
| Same URL with cookie | 32 | 200 / 2.075 / 220.0 | 200 / 3.220 / 102.6 | 200 / 2.615 / 179.2 | 200 / 0.955 / 50.4 | 1/8 |
| 256 KiB HTML | 16 | 262978 / 22.010 / 224.9 | 262978 / 9.126 / 141.3 | 262978 / 13.072 / 167.2 | 262978 / 4.011 / 67.0 | 8/8 |
| 256 KiB cached JSON | 16 | 262375 / 8.135 / 225.5 | 262375 / 3.112 / 142.1 | 262375 / 3.444 / 132.8 | 262375 / 3.176 / 71.9 | 8/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Private block 1 | 32 | 200 / 3.502 / 150.0 | 200 / 3.199 / 101.3 | 200 / 3.359 / 98.1 | 200 / 0.967 / 44.2 | 8/8 |
| Private block 2 | 32 | 200 / 2.233 / 172.4 | 200 / 1.987 / 122.5 | 200 / 1.999 / 118.9 | 200 / 1.166 / 50.2 | 8/8 |
| Private block 3 | 32 | 200 / 1.752 / 180.6 | 200 / 1.580 / 130.3 | 200 / 2.962 / 126.6 | 200 / 0.871 / 50.5 | 8/8 |
| Private block 4 | 32 | 200 / 1.758 / 187.7 | 200 / 1.580 / 137.2 | 200 / 1.847 / 129.6 | 200 / 0.969 / 52.0 | 7/8 |

### Idle server tree in MiB

| Fixture | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| Website | 127.6 | 80.3 | 79.1 | 46.7 |
| Files and pages | 116.5 | 66.9 | 64.2 | 28.6 |

## Linux ARM64 in Docker with Node v22.24.0

Host wall and monotonic clocks differed by 2 ms on the site, 2 ms on the fixtures and 1 ms in the private-only experiment.

### First byte p50 / completion p50 / completion p95 in ms

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Public homepage | 16 | 8.634 / 8.677 / 15.938 | 0.252 / 0.279 / 0.669 | 0.421 / 0.452 / 1.205 | 6.583 / 6.617 / 7.543 | 8/8 |
| Homepage with cookie | 16 | 8.059 / 8.093 / 15.348 | 7.062 / 7.097 / 10.022 | 7.011 / 7.045 / 10.049 | 6.619 / 6.652 / 7.650 | 8/8 |
| Guide with cookie | 16 | 4.898 / 4.933 / 9.525 | 4.886 / 4.923 / 6.560 | 4.832 / 4.874 / 6.584 | 3.815 / 3.851 / 4.503 | 6/8 |
| Homepage with cookie | 1 | 0.690 / 0.720 / 0.972 | 0.734 / 0.766 / 1.003 | 0.680 / 0.711 / 1.018 | 0.552 / 0.579 / 0.761 | 2/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 256 KiB file | 16 | 0.610 / 0.954 / 1.953 | 0.629 / 0.937 / 1.934 | 0.688 / 0.886 / 1.975 | 0.672 / 0.803 / 2.154 | 4/8 |
| Repeat 256 KiB file | 16 | 0.658 / 0.956 / 1.916 | 0.200 / 0.229 / 0.523 | 0.249 / 0.274 / 0.629 | 0.683 / 0.806 / 2.043 | 8/8 |
| 4 MiB file | 8 | 1.204 / 8.186 / 13.436 | 1.367 / 4.844 / 7.581 | 1.887 / 6.233 / 9.410 | 1.267 / 4.820 / 7.150 | 8/8 |
| Public HTML | 32 | 1.357 / 1.376 / 2.735 | 0.274 / 0.285 / 0.652 | 0.442 / 0.456 / 1.143 | 0.322 / 0.333 / 0.741 | 8/8 |
| Public navigation | 32 | 0.742 / 0.759 / 1.548 | 0.279 / 0.289 / 0.672 | 0.392 / 0.405 / 0.839 | 0.331 / 0.342 / 0.737 | 8/8 |
| Same URL with cookie | 32 | 0.848 / 0.867 / 1.779 | 1.352 / 1.371 / 2.774 | 1.096 / 1.112 / 2.202 | 0.323 / 0.334 / 0.740 | 1/8 |
| 256 KiB HTML | 16 | 7.910 / 13.782 / 24.745 | 4.866 / 8.081 / 13.985 | 8.158 / 8.275 / 16.022 | 2.545 / 2.646 / 3.861 | 8/8 |
| 256 KiB cached JSON | 16 | 1.405 / 2.640 / 4.779 | 0.801 / 1.075 / 2.305 | 0.838 / 1.027 / 2.046 | 0.821 / 0.964 / 2.088 | 8/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Private block 1 | 32 | 1.470 / 1.485 / 3.046 | 1.370 / 1.389 / 2.832 | 1.363 / 1.382 / 2.639 | 0.338 / 0.351 / 0.811 | 7/8 |
| Private block 2 | 32 | 0.900 / 0.919 / 1.908 | 0.802 / 0.818 / 1.737 | 0.725 / 0.739 / 1.534 | 0.332 / 0.343 / 0.855 | 8/8 |
| Private block 3 | 32 | 0.715 / 0.730 / 1.530 | 0.625 / 0.640 / 1.285 | 0.624 / 0.638 / 1.293 | 0.329 / 0.340 / 0.849 | 8/8 |
| Private block 4 | 32 | 0.713 / 0.728 / 1.507 | 0.624 / 0.640 / 1.322 | 0.625 / 0.641 / 1.328 | 0.346 / 0.358 / 0.904 | 8/8 |

### Requests per second / server CPU in µs per request

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Public homepage | 16 | 1720 / 696.6 | 38622 / 6.5 | 25259 / 78.1 | 2340 / 468.8 | 8/8 |
| Homepage with cookie | 16 | 1820 / 651.0 | 2134 / 761.7 | 2115 / 768.2 | 2342 / 468.8 | 8/8 |
| Guide with cookie | 16 | 2929 / 468.8 | 3225 / 553.4 | 3264 / 553.4 | 4018 / 299.5 | 6/8 |
| Homepage with cookie | 1 | 1279 / 820.3 | 1201 / 768.2 | 1273 / 807.3 | 1609 / 533.9 | 2/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 256 KiB file | 16 | 13153 / 29.3 | 13430 / 39.1 | 13389 / 68.4 | 12954 / 29.3 | 4/8 |
| Repeat 256 KiB file | 16 | 13305 / 29.3 | 47794 / 0.0 | 44117 / 39.1 | 13365 / 39.1 | 8/8 |
| 4 MiB file | 8 | 720 / 3671.9 | 1142 / 156.3 | 943 / 2734.4 | 1146 / 507.8 | 8/8 |
| Public HTML | 32 | 21153 / 106.2 | 83706 / 4.9 | 56010 / 35.4 | 77697 / 20.8 | 8/8 |
| Public navigation | 32 | 34775 / 57.4 | 84062 / 7.3 | 64501 / 18.3 | 77536 / 20.8 | 8/8 |
| Same URL with cookie | 32 | 30482 / 59.8 | 20636 / 105.0 | 25272 / 70.8 | 76858 / 23.2 | 1/8 |
| 256 KiB HTML | 16 | 1105 / 1054.7 | 1814 / 683.6 | 1739 / 644.5 | 5483 / 253.9 | 8/8 |
| 256 KiB cached JSON | 16 | 5447 / 302.7 | 11675 / 205.1 | 12675 / 117.2 | 12581 / 117.2 | 8/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Private block 1 | 32 | 18907 / 109.9 | 20302 / 111.1 | 20642 / 87.9 | 71806 / 23.2 | 7/8 |
| Private block 2 | 32 | 29314 / 72.0 | 32376 / 65.9 | 35580 / 40.3 | 72606 / 26.9 | 8/8 |
| Private block 3 | 32 | 34985 / 43.9 | 40385 / 39.1 | 41383 / 26.9 | 72785 / 22.0 | 8/8 |
| Private block 4 | 32 | 35180 / 41.5 | 40117 / 37.8 | 37915 / 30.5 | 70746 / 31.7 | 8/8 |

### Body bytes / completion p99 in ms / sampled RSS in MiB

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Public homepage | 16 | 11229 / 18.731 / 197.3 | 10918 / 0.984 / 135.2 | 10918 / 1.716 / 135.0 | 10242 / 7.997 / 93.6 | 8/8 |
| Homepage with cookie | 16 | 11229 / 17.228 / 198.2 | 11229 / 11.715 / 150.0 | 11229 / 11.964 / 155.1 | 10242 / 7.852 / 93.4 | 8/8 |
| Guide with cookie | 16 | 5824 / 10.853 / 198.8 | 5824 / 7.514 / 151.7 | 5824 / 7.917 / 153.1 | 5817 / 4.939 / 94.1 | 6/8 |
| Homepage with cookie | 1 | 11229 / 1.179 / 197.1 | 11229 / 1.156 / 152.2 | 11229 / 1.111 / 148.9 | 10242 / 0.877 / 92.7 | 2/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 256 KiB file | 16 | 262144 / 2.393 / 222.5 | 262144 / 2.271 / 132.4 | 262144 / 2.394 / 134.5 | 262144 / 2.635 / 68.7 | 4/8 |
| Repeat 256 KiB file | 16 | 262144 / 2.342 / 182.3 | 0 / 0.789 / 130.7 | 0 / 1.046 / 127.9 | 262144 / 2.561 / 67.2 | 8/8 |
| 4 MiB file | 8 | 4194304 / 14.243 / 175.6 | 4194304 / 8.561 / 106.1 | 4194304 / 10.590 / 136.7 | 4194304 / 9.432 / 63.8 | 8/8 |
| Public HTML | 32 | 198 / 3.523 / 208.4 | 198 / 0.988 / 77.6 | 198 / 1.529 / 133.5 | 198 / 1.040 / 60.1 | 8/8 |
| Public navigation | 32 | 223 / 2.042 / 213.5 | 223 / 0.981 / 72.6 | 223 / 1.117 / 130.5 | 223 / 1.065 / 49.9 | 8/8 |
| Same URL with cookie | 32 | 200 / 2.268 / 216.9 | 200 / 3.637 / 109.7 | 200 / 2.942 / 154.1 | 200 / 1.006 / 50.1 | 1/8 |
| 256 KiB HTML | 16 | 262978 / 26.810 / 237.5 | 262978 / 16.530 / 137.4 | 262978 / 17.846 / 163.6 | 262978 / 4.292 / 65.1 | 8/8 |
| 256 KiB cached JSON | 16 | 262375 / 5.413 / 249.4 | 262375 / 2.904 / 135.8 | 262375 / 2.468 / 149.3 | 262375 / 2.690 / 69.8 | 8/8 |

| Workload | Clients | alpha.18 | Phase 1 | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Private block 1 | 32 | 200 / 3.968 / 160.2 | 200 / 3.722 / 107.8 | 200 / 3.658 / 105.9 | 200 / 1.178 / 45.2 | 7/8 |
| Private block 2 | 32 | 200 / 2.435 / 185.3 | 200 / 2.273 / 132.6 | 200 / 2.085 / 126.2 | 200 / 1.215 / 50.6 | 8/8 |
| Private block 3 | 32 | 200 / 1.965 / 192.5 | 200 / 1.735 / 139.8 | 200 / 1.619 / 133.3 | 200 / 1.153 / 50.8 | 8/8 |
| Private block 4 | 32 | 200 / 1.976 / 199.5 | 200 / 1.776 / 146.7 | 200 / 2.214 / 137.9 | 200 / 1.228 / 51.3 | 8/8 |

### Idle server tree in MiB

| Fixture | alpha.18 | Phase 1 | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: |
| Website | 137.4 | 83.5 | 85.3 | 49.2 |
| Files and pages | 127.0 | 70.4 | 71.3 | 31.1 |
