# Compressed responses under load

The [five-way comparison](README.md) verified 1,241,600 timed responses. Cells show medians of ten rounds. Wins count rounds in which the updated default server had lower median completion latency than the earlier preview. In both previews Blood supervises one Node renderer. All responses use gzip. The updated preview can compress overlapping responses from 16 KiB asynchronously. Both previews send identical bytes for every workload.

All engines use the same app source, including the formatter change on the website. The three regular Vessel servers and direct Node share one build per fixture. Standalone uses a separate executable with its own V8. The two Mac runs vary the Node version for the regular servers.

## macOS ARM64 with Node v22.18.0

First byte p50 / completion p50 / completion p95 in milliseconds.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 KiB HTML | 16 | 1.530 / 1.560 / 3.097 | 1.263 / 1.295 / 2.642 | 1.223 / 1.252 / 2.613 | 1.328 / 1.359 / 2.656 | 1.078 / 1.105 / 1.494 | 6/10 |
| 16 KiB HTML | 16 | 2.135 / 2.166 / 3.990 | 1.780 / 1.808 / 3.367 | 1.135 / 1.169 / 1.897 | 1.168 / 1.201 / 1.914 | 1.282 / 1.312 / 1.689 | 10/10 |
| 64 KiB HTML | 1 | 0.414 / 0.432 / 0.557 | 0.306 / 0.321 / 0.443 | 0.312 / 0.329 / 0.427 | 0.285 / 0.300 / 0.442 | 0.241 / 0.255 / 0.324 | 5/10 |
| 64 KiB HTML | 16 | 5.088 / 5.121 / 9.166 | 3.646 / 3.679 / 6.760 | 1.731 / 1.760 / 2.626 | 1.832 / 1.865 / 2.635 | 2.974 / 3.008 / 3.326 | 10/10 |
| 192 records | 16 | 7.206 / 7.242 / 8.627 | 7.232 / 7.269 / 8.514 | 5.471 / 5.501 / 8.035 | 5.564 / 5.600 / 8.147 | 7.790 / 7.824 / 8.412 | 10/10 |
| 256 KiB HTML gzip | 16 | 11.991 / 12.024 / 17.153 | 6.425 / 6.468 / 10.291 | 6.253 / 6.290 / 10.358 | 6.788 / 6.824 / 11.181 | 10.112 / 10.153 / 10.776 | 6/10 |
| 256 KiB cached JSON gzip | 16 | 0.452 / 0.480 / 0.934 | 0.468 / 0.500 / 0.934 | 0.425 / 0.453 / 0.938 | 0.429 / 0.461 / 0.990 | 8.167 / 8.204 / 8.572 | 8/10 |

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public homepage | 16 | 4.363 / 8.642 / 10.649 | 0.192 / 0.215 / 0.499 | 0.215 / 0.237 / 0.545 | 0.361 / 0.390 / 0.807 | 6.714 / 6.755 / 8.013 | 0/10 |
| Homepage with cookie | 1 | 0.657 / 0.709 / 1.065 | 0.649 / 0.678 / 0.929 | 0.669 / 0.693 / 0.939 | 0.617 / 0.643 / 0.916 | 0.536 / 0.563 / 0.755 | 4/10 |
| Homepage with cookie | 2 | 0.951 / 1.250 / 1.687 | 0.914 / 0.946 / 1.593 | 0.948 / 0.979 / 1.682 | 0.968 / 1.001 / 1.895 | 0.748 / 0.773 / 1.096 | 5/10 |
| Homepage with cookie | 16 | 4.389 / 8.426 / 10.363 | 7.758 / 7.800 / 10.757 | 5.554 / 5.585 / 7.565 | 5.856 / 5.918 / 8.104 | 6.382 / 6.412 / 7.462 | 10/10 |
| Guide with cookie | 1 | 0.433 / 0.461 / 0.659 | 0.435 / 0.462 / 0.645 | 0.431 / 0.458 / 0.689 | 0.420 / 0.447 / 0.682 | 0.335 / 0.355 / 0.484 | 4/10 |
| Guide with cookie | 16 | 4.682 / 4.720 / 8.376 | 4.444 / 4.486 / 8.179 | 3.895 / 3.927 / 5.340 | 3.765 / 3.796 / 5.170 | 3.666 / 3.702 / 4.427 | 10/10 |

Completed requests per second / server CPU microseconds per request. Wins still count completion p50.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 KiB HTML | 16 | 8561 / 192.1 | 9993 / 170.1 | 10237 / 165.9 | 10013 / 156.1 | 13542 / 92.1 | 6/10 |
| 16 KiB HTML | 16 | 6432 / 239.2 | 7831 / 190.8 | 12381 / 243.2 | 12098 / 230.2 | 11452 / 103.0 | 10/10 |
| 64 KiB HTML | 1 | 2140 / 469.1 | 2838 / 344.8 | 2767 / 350.8 | 2920 / 337.4 | 3561 / 218.3 | 5/10 |
| 64 KiB HTML | 16 | 2920 / 419.5 | 4027 / 316.2 | 8572 / 350.9 | 8110 / 341.6 | 5234 / 206.3 | 10/10 |
| 192 records | 16 | 2097 / 570.0 | 2099 / 547.7 | 2777 / 614.2 | 2703 / 615.5 | 2029 / 517.5 | 10/10 |
| 256 KiB HTML gzip | 16 | 1228 / 1391.3 | 2291 / 1028.7 | 2283 / 998.2 | 2132 / 973.4 | 1553 / 677.9 | 6/10 |
| 256 KiB cached JSON gzip | 16 | 27478 / 105.5 | 26586 / 114.0 | 28447 / 97.0 | 27576 / 76.3 | 1934 / 540.5 | 8/10 |

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public homepage | 16 | 1852 / 668.3 | 48695 / 11.9 | 48084 / 12.6 | 31379 / 68.6 | 2323 / 470.8 | 0/10 |
| Homepage with cookie | 1 | 1255 / 717.6 | 1338 / 787.4 | 1336 / 784.7 | 1409 / 703.4 | 1632 / 515.5 | 4/10 |
| Homepage with cookie | 2 | 1506 / 736.8 | 1807 / 683.9 | 1817 / 692.0 | 1739 / 714.9 | 2357 / 466.1 | 5/10 |
| Homepage with cookie | 16 | 1869 / 631.6 | 1926 / 607.8 | 2732 / 624.5 | 2605 / 631.6 | 2428 / 442.5 | 10/10 |
| Guide with cookie | 1 | 1949 / 539.9 | 1954 / 538.8 | 1968 / 517.9 | 1989 / 524.0 | 2569 / 325.6 | 4/10 |
| Guide with cookie | 16 | 3150 / 394.4 | 3277 / 421.4 | 4046 / 444.6 | 4128 / 427.8 | 4162 / 279.3 | 10/10 |

Completion p99 in ms / server resident memory in MiB / compressed body bytes. Memory uses the larger sample before and after each block. It sums the server processes and can count shared pages twice. Wins still count completion p50.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 KiB HTML | 16 | 4.012 / 214.1 / 4892 | 3.525 / 168.5 / 4892 | 3.454 / 159.9 / 4892 | 3.322 / 177.0 / 4892 | 1.842 / 80.0 / 5287 | 6/10 |
| 16 KiB HTML | 16 | 5.141 / 178.4 / 5004 | 4.161 / 123.8 / 5004 | 2.710 / 140.7 / 5004 | 2.501 / 139.8 / 5004 | 1.934 / 78.5 / 5396 | 10/10 |
| 64 KiB HTML | 1 | 0.763 / 153.7 / 5478 | 0.662 / 91.6 / 5478 | 0.666 / 123.3 / 5478 | 0.660 / 121.2 / 5478 | 0.384 / 48.2 / 5878 | 5/10 |
| 64 KiB HTML | 16 | 10.706 / 173.3 / 5478 | 7.802 / 113.6 / 5478 | 3.448 / 132.3 / 5478 | 3.197 / 127.1 / 5478 | 3.574 / 49.8 / 5878 | 10/10 |
| 192 records | 16 | 14.756 / 173.7 / 4825 | 14.817 / 118.7 / 4825 | 9.514 / 132.9 / 4825 | 9.653 / 128.7 / 4825 | 8.729 / 63.7 / 4834 | 10/10 |
| 256 KiB HTML gzip | 16 | 20.515 / 227.4 / 7008 | 11.969 / 205.5 / 7008 | 12.885 / 189.5 / 7008 | 12.850 / 186.7 / 7008 | 11.991 / 79.7 / 7439 | 6/10 |
| 256 KiB cached JSON gzip | 16 | 1.719 / 227.2 / 6614 | 1.272 / 192.7 / 6614 | 1.559 / 182.1 / 6614 | 1.405 / 175.2 / 6614 | 8.879 / 79.9 / 7082 | 8/10 |

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public homepage | 16 | 12.439 / 191.9 / 11229 | 0.761 / 141.0 / 10918 | 0.798 / 152.2 / 10918 | 1.221 / 152.2 / 10918 | 8.348 / 89.6 / 10242 | 0/10 |
| Homepage with cookie | 1 | 1.308 / 187.3 / 11229 | 1.121 / 134.7 / 11229 | 1.106 / 146.7 / 11229 | 1.156 / 149.1 / 11229 | 0.859 / 89.6 / 10242 | 4/10 |
| Homepage with cookie | 2 | 2.073 / 187.0 / 11229 | 2.143 / 122.0 / 11229 | 2.419 / 120.5 / 11229 | 2.623 / 137.8 / 11229 | 1.312 / 88.7 / 10242 | 5/10 |
| Homepage with cookie | 16 | 11.902 / 185.7 / 11229 | 16.537 / 138.3 / 11229 | 9.395 / 146.3 / 11229 | 9.742 / 150.4 / 11229 | 8.168 / 88.3 / 10242 | 10/10 |
| Guide with cookie | 1 | 0.823 / 187.7 / 5824 | 0.797 / 139.1 / 5824 | 0.811 / 146.8 / 5824 | 0.878 / 151.5 / 5824 | 0.568 / 88.9 / 5817 | 4/10 |
| Guide with cookie | 16 | 10.545 / 189.5 / 5824 | 9.663 / 142.3 / 5824 | 6.194 / 152.4 / 5824 | 6.113 / 154.5 / 5824 | 4.741 / 89.4 / 5817 | 10/10 |

## Linux ARM64 with Node v22.24.0

First byte p50 / completion p50 / completion p95 in milliseconds.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 KiB HTML | 16 | 1.780 / 1.836 / 3.727 | 1.433 / 1.474 / 3.178 | 1.550 / 1.595 / 3.236 | 1.401 / 1.442 / 2.928 | 1.099 / 1.135 / 1.650 | 5/10 |
| 16 KiB HTML | 16 | 2.285 / 2.323 / 4.517 | 1.802 / 1.848 / 3.758 | 1.806 / 1.860 / 3.360 | 1.576 / 1.613 / 2.545 | 1.370 / 1.407 / 1.863 | 6/10 |
| 64 KiB HTML | 1 | 0.504 / 0.528 / 0.736 | 0.409 / 0.430 / 0.535 | 0.429 / 0.452 / 0.578 | 0.370 / 0.391 / 0.538 | 0.327 / 0.347 / 0.429 | 3/10 |
| 64 KiB HTML | 16 | 5.373 / 5.412 / 10.242 | 4.035 / 4.075 / 7.566 | 2.766 / 2.809 / 3.948 | 2.562 / 2.596 / 3.645 | 3.006 / 3.042 / 3.549 | 10/10 |
| 192 records | 16 | 8.399 / 8.451 / 11.541 | 8.040 / 8.085 / 12.283 | 7.135 / 7.186 / 10.380 | 7.089 / 7.139 / 10.662 | 8.080 / 8.145 / 8.928 | 10/10 |
| 256 KiB HTML gzip | 16 | 14.968 / 15.032 / 22.543 | 9.311 / 9.390 / 14.347 | 8.647 / 8.690 / 13.319 | 8.752 / 8.803 / 13.776 | 9.978 / 10.036 / 11.245 | 7/10 |
| 256 KiB cached JSON gzip | 16 | 0.541 / 0.580 / 1.335 | 0.690 / 0.734 / 1.586 | 0.562 / 0.592 / 1.232 | 0.443 / 0.473 / 1.051 | 7.763 / 7.824 / 8.424 | 9/10 |

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public homepage | 16 | 9.729 / 9.783 / 17.923 | 0.271 / 0.304 / 0.771 | 0.258 / 0.286 / 0.735 | 0.346 / 0.373 / 1.094 | 7.318 / 7.377 / 9.051 | 9/10 |
| Homepage with cookie | 1 | 0.914 / 0.951 / 1.202 | 0.816 / 0.854 / 1.224 | 0.889 / 0.928 / 1.310 | 0.841 / 0.876 / 1.130 | 0.650 / 0.684 / 0.986 | 3/10 |
| Homepage with cookie | 2 | 1.074 / 1.110 / 1.909 | 1.072 / 1.112 / 1.835 | 1.085 / 1.131 / 1.847 | 1.137 / 1.182 / 2.180 | 0.853 / 0.902 / 1.397 | 5/10 |
| Homepage with cookie | 16 | 9.406 / 9.464 / 17.436 | 9.362 / 9.411 / 17.229 | 7.172 / 7.217 / 10.142 | 7.058 / 7.103 / 10.976 | 7.437 / 7.493 / 9.314 | 10/10 |
| Guide with cookie | 1 | 0.505 / 0.538 / 0.790 | 0.606 / 0.644 / 0.848 | 0.606 / 0.643 / 0.840 | 0.439 / 0.465 / 0.744 | 0.454 / 0.491 / 0.674 | 4/10 |
| Guide with cookie | 16 | 5.087 / 5.146 / 10.045 | 5.494 / 5.542 / 10.210 | 4.808 / 4.849 / 6.613 | 4.584 / 4.628 / 6.661 | 4.001 / 4.055 / 4.949 | 9/10 |

Completed requests per second / server CPU microseconds per request. Wins still count completion p50.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 KiB HTML | 16 | 7308 / 224.6 | 8300 / 210.0 | 8141 / 195.3 | 9107 / 161.1 | 12848 / 102.5 | 5/10 |
| 16 KiB HTML | 16 | 5934 / 249.0 | 7296 / 214.8 | 8010 / 327.1 | 9065 / 268.6 | 10643 / 127.0 | 6/10 |
| 64 KiB HTML | 1 | 1677 / 546.9 | 2078 / 429.7 | 2043 / 424.8 | 2303 / 395.5 | 2592 / 263.7 | 3/10 |
| 64 KiB HTML | 16 | 2708 / 454.1 | 3551 / 371.1 | 5420 / 434.6 | 5969 / 395.5 | 5053 / 224.6 | 10/10 |
| 192 records | 16 | 1782 / 670.6 | 1863 / 644.5 | 2122 / 774.7 | 2129 / 742.2 | 1931 / 553.4 | 10/10 |
| 256 KiB HTML gzip | 16 | 993 / 1582.0 | 1595 / 1181.6 | 1697 / 1113.3 | 1670 / 1132.8 | 1556 / 683.6 | 7/10 |
| 256 KiB cached JSON gzip | 16 | 20044 / 117.2 | 17587 / 146.5 | 21020 / 136.7 | 24587 / 97.7 | 2010 / 537.1 | 9/10 |

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public homepage | 16 | 1528 / 800.8 | 35293 / 13.0 | 35308 / 13.0 | 30216 / 65.1 | 2092 / 540.4 | 9/10 |
| Homepage with cookie | 1 | 999 / 898.4 | 1081 / 911.5 | 1034 / 976.6 | 1079 / 989.6 | 1298 / 638.0 | 3/10 |
| Homepage with cookie | 2 | 1613 / 752.0 | 1575 / 791.0 | 1568 / 830.1 | 1485 / 830.1 | 1993 / 546.9 | 5/10 |
| Homepage with cookie | 16 | 1568 / 742.2 | 1585 / 755.2 | 2109 / 768.2 | 2078 / 794.3 | 2048 / 546.9 | 10/10 |
| Guide with cookie | 1 | 1687 / 612.0 | 1437 / 690.1 | 1433 / 677.1 | 1875 / 546.9 | 1837 / 455.7 | 4/10 |
| Guide with cookie | 16 | 2776 / 442.7 | 2679 / 494.8 | 3191 / 527.3 | 3240 / 507.8 | 3730 / 319.0 | 9/10 |

Completion p99 in ms / server resident memory in MiB / compressed body bytes. Memory uses the larger sample before and after each block. It sums the server processes and can count shared pages twice. Wins still count completion p50.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 KiB HTML | 16 | 4.842 / 211.8 / 4892 | 4.316 / 185.2 / 4892 | 3.932 / 164.1 / 4892 | 3.883 / 153.5 / 4892 | 2.066 / 77.9 / 5287 | 5/10 |
| 16 KiB HTML | 16 | 5.779 / 179.5 / 5004 | 4.543 / 118.2 / 5004 | 4.301 / 130.6 / 5004 | 3.067 / 131.3 / 5004 | 2.239 / 76.8 / 5396 | 6/10 |
| 64 KiB HTML | 1 | 0.863 / 168.8 / 5478 | 0.632 / 95.1 / 5478 | 0.674 / 123.0 / 5478 | 0.665 / 123.8 / 5478 | 0.508 / 49.3 / 5878 | 3/10 |
| 64 KiB HTML | 16 | 11.505 / 181.5 / 5478 | 9.112 / 115.6 / 5478 | 4.739 / 126.3 / 5478 | 4.545 / 127.2 / 5478 | 3.704 / 50.1 / 5878 | 10/10 |
| 192 records | 16 | 17.687 / 180.8 / 4825 | 16.817 / 127.0 / 4825 | 12.024 / 128.1 / 4825 | 12.185 / 126.4 / 4825 | 9.570 / 63.0 / 4834 | 10/10 |
| 256 KiB HTML gzip | 16 | 25.525 / 230.7 / 7008 | 16.279 / 196.2 / 7008 | 15.327 / 177.0 / 7008 | 16.044 / 172.0 / 7008 | 11.922 / 77.1 / 7439 | 7/10 |
| 256 KiB cached JSON gzip | 16 | 1.715 / 228.3 / 6614 | 1.998 / 197.4 / 6614 | 1.828 / 168.6 / 6614 | 1.685 / 162.4 / 6614 | 8.702 / 77.7 / 7082 | 9/10 |

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public homepage | 16 | 21.241 / 204.4 / 11229 | 1.431 / 144.6 / 10918 | 1.136 / 152.3 / 10918 | 1.675 / 157.0 / 10918 | 9.623 / 94.2 / 10242 | 9/10 |
| Homepage with cookie | 1 | 1.321 / 203.5 / 11229 | 1.381 / 144.7 / 11229 | 1.488 / 152.2 / 11229 | 1.326 / 146.3 / 11229 | 1.075 / 93.7 / 10242 | 3/10 |
| Homepage with cookie | 2 | 2.258 / 199.7 / 11229 | 2.280 / 135.3 / 11229 | 2.610 / 126.9 / 11229 | 2.766 / 139.4 / 11229 | 1.609 / 93.4 / 10242 | 5/10 |
| Homepage with cookie | 16 | 20.738 / 197.8 / 11229 | 20.764 / 143.4 / 11229 | 12.199 / 149.3 / 11229 | 18.529 / 156.9 / 11229 | 10.012 / 93.4 / 10242 | 10/10 |
| Guide with cookie | 1 | 0.975 / 200.8 / 5824 | 1.000 / 144.0 / 5824 | 0.949 / 151.4 / 5824 | 0.872 / 159.0 / 5824 | 0.780 / 93.9 / 5817 | 4/10 |
| Guide with cookie | 16 | 11.580 / 201.4 / 5824 | 11.934 / 150.5 / 5824 | 7.621 / 152.9 / 5824 | 7.839 / 159.2 / 5824 | 5.308 / 94.1 / 5817 | 9/10 |

## macOS ARM64 with Node v24.5.0

First byte p50 / completion p50 / completion p95 in milliseconds.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 KiB HTML | 16 | 1.389 / 1.416 / 2.829 | 1.266 / 1.290 / 2.665 | 1.210 / 1.232 / 2.620 | 1.292 / 1.316 / 2.659 | 1.108 / 1.129 / 1.500 | 7/10 |
| 16 KiB HTML | 16 | 1.663 / 1.685 / 3.298 | 1.617 / 1.641 / 3.233 | 0.931 / 0.953 / 1.576 | 1.025 / 1.049 / 1.759 | 1.310 / 1.335 / 1.678 | 10/10 |
| 64 KiB HTML | 1 | 0.323 / 0.335 / 0.410 | 0.322 / 0.337 / 0.424 | 0.324 / 0.337 / 0.428 | 0.305 / 0.317 / 0.389 | 0.259 / 0.272 / 0.339 | 6/10 |
| 64 KiB HTML | 16 | 3.847 / 3.873 / 6.930 | 3.813 / 3.835 / 6.924 | 1.895 / 1.926 / 2.936 | 2.033 / 2.060 / 3.088 | 2.924 / 2.951 / 3.464 | 10/10 |
| 192 records | 16 | 8.334 / 8.366 / 11.619 | 8.063 / 8.092 / 9.530 | 6.610 / 6.640 / 10.416 | 6.492 / 6.524 / 9.830 | 7.695 / 7.729 / 8.736 | 10/10 |
| 256 KiB HTML gzip | 16 | 7.161 / 7.216 / 11.451 | 7.332 / 7.368 / 11.312 | 6.962 / 7.016 / 11.251 | 6.832 / 6.878 / 11.642 | 10.723 / 10.756 / 11.712 | 7/10 |
| 256 KiB cached JSON gzip | 16 | 0.420 / 0.447 / 0.913 | 0.405 / 0.430 / 0.841 | 0.393 / 0.416 / 0.820 | 0.376 / 0.402 / 0.801 | 8.440 / 8.473 / 9.279 | 7/10 |

Completed requests per second / server CPU microseconds per request. Wins still count completion p50.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 KiB HTML | 16 | 9471 / 137.5 | 10026 / 127.2 | 10524 / 126.7 | 10248 / 107.5 | 13167 / 94.5 | 7/10 |
| 16 KiB HTML | 16 | 8197 / 153.3 | 8435 / 149.6 | 15196 / 182.6 | 13289 / 173.9 | 11150 / 104.1 | 10/10 |
| 64 KiB HTML | 1 | 2804 / 319.9 | 2769 / 310.2 | 2746 / 318.8 | 2970 / 297.0 | 3403 / 236.8 | 6/10 |
| 64 KiB HTML | 16 | 3848 / 290.7 | 3840 / 294.8 | 7828 / 321.3 | 7233 / 322.5 | 5255 / 207.2 | 10/10 |
| 192 records | 16 | 1802 / 593.6 | 1872 / 568.8 | 2332 / 647.5 | 2316 / 625.2 | 2037 / 512.8 | 10/10 |
| 256 KiB HTML gzip | 16 | 2042 / 1052.5 | 2012 / 1069.2 | 2080 / 1027.8 | 2092 / 996.0 | 1478 / 708.6 | 7/10 |
| 256 KiB cached JSON gzip | 16 | 29071 / 77.3 | 30285 / 73.0 | 32167 / 75.3 | 31464 / 56.4 | 1859 / 559.1 | 7/10 |

Completion p99 in ms / server resident memory in MiB / compressed body bytes. Memory uses the larger sample before and after each block. It sums the server processes and can count shared pages twice. Wins still count completion p50.

| Workload | Clients | alpha.18 | Earlier preview | Updated preview | Direct Node | Standalone | Wins |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 KiB HTML | 16 | 3.967 / 356.7 / 4892 | 3.863 / 290.4 / 4892 | 3.562 / 365.8 / 4892 | 3.607 / 357.0 / 4892 | 1.646 / 80.2 / 5287 | 7/10 |
| 16 KiB HTML | 16 | 4.025 / 258.2 / 5004 | 3.861 / 188.3 / 5004 | 2.120 / 232.3 / 5004 | 2.598 / 214.6 / 5004 | 2.097 / 78.5 / 5396 | 10/10 |
| 64 KiB HTML | 1 | 0.637 / 176.9 / 5478 | 0.657 / 108.6 / 5478 | 0.654 / 127.3 / 5478 | 0.675 / 126.2 / 5478 | 0.396 / 49.3 / 5878 | 6/10 |
| 64 KiB HTML | 16 | 8.385 / 241.4 / 5478 | 8.314 / 168.4 / 5478 | 3.611 / 216.6 / 5478 | 3.866 / 186.4 / 5478 | 3.687 / 50.4 / 5878 | 10/10 |
| 192 records | 16 | 17.470 / 241.8 / 4825 | 16.732 / 169.5 / 4825 | 12.126 / 287.0 / 4825 | 11.627 / 279.8 / 4825 | 9.173 / 63.7 / 4834 | 10/10 |
| 256 KiB HTML gzip | 16 | 13.505 / 351.0 / 7008 | 13.651 / 275.9 / 7008 | 13.266 / 378.2 / 7008 | 13.340 / 368.3 / 7008 | 12.431 / 79.7 / 7439 | 7/10 |
| 256 KiB cached JSON gzip | 16 | 1.081 / 354.0 / 6614 | 0.992 / 278.7 / 6614 | 1.015 / 357.9 / 6614 | 1.020 / 360.8 / 6614 | 9.362 / 80.0 / 7082 | 7/10 |

## Sustained recovery test

A separate 600 second macOS run served 19 public paths (41184742 uncompressed bytes). After killing the renderer, three public reads and identification of the new renderer took 203 ms together. The test observed exactly one restart.

Across 60 samples the listener held 23 to 25 file descriptors and used 33.390625 to 34.609375 MiB of resident memory.

All 58445 private reads used gzip. The server returned 20687638 body bytes over the wire. The client checked the request marker and content of each decoded response (30962 to 61697 bytes).

| Verified operation | Count |
| --- | ---: |
| Small public HTML | 11690 |
| Large public HTML or JSON | 1171 |
| Private or unlisted read | 58445 |
| Conditional file read | 11689 |
| Stale navigation | 11689 |
| Cancelled download | 1169 |
