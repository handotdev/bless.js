# How the load generator affects throughput

A gain with more drivers shows that the result depends on how traffic is generated. Request spacing, scheduling and CPU contention can all change. Both tests measure local loopback traffic.

Read the paired comparisons within each operating system. The number of load threads (① and ④) is independent of the number of server workers. Only Linux includes an optional two-worker Vessel row.

## macOS on Apple silicon

[Method and commands](README.md) · [Full summary](../../evidence/bench/drivers-mac-study-01/summary.json) · [Original production results](../../evidence/bench/vessel-production-01/summary.json)

**32 active clients throughout.** ① and ④ mark the number of load-generating JavaScript threads. The first tables compare four drivers against one for each server. Values are medians over 12 rounds per setting. Paired changes use adjacent rounds. Each p95 is computed on one block. CPU time is per request. Cores include all threads in the respective process trees. The four drivers share one load process.

5,760,000 measured responses at 10,000 per block. No errors, timeouts or disconnects. Median host CPU utilization was 36.8% during blocks. The release executable matched the original macOS build, SHA-256 c993423af9a43690ea2f301b53cf19bfdedc5e1d5a1402dc9b4daf6e694cf8fa.

### Fresh React HTML

| Server | Req/s ① | Req/s ④ | Paired change | Faster ④ | p95 ① ms | p95 ④ ms | Lower p95 ④ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 35,145 | 45,858 | +30.6% | 12/12 | 1.565 | 0.853 | 12/12 |
| Direct Node | 25,800 | 25,180 | -2.9% | 4/12 | 2.017 | 2.105 | 3/12 |
| TanStack Start | 11,973 | 11,881 | -0.8% | 4/12 | 4.017 | 4.065 | 6/12 |
| React Router Node | 3,633 | 3,551 | -2.3% | 4/12 | 12.865 | 12.973 | 4/12 |
| React Router | 3,134 | 3,031 | -2.8% | 2/12 | 11.927 | 12.059 | 4/12 |
| Next.js App | 2,149 | 2,083 | -3.1% | 2/12 | 17.638 | 17.831 | 6/12 |

#### CPU use for fresh react html

| Server | Client cores ① | Client cores ④ | Server cores ① | Server cores ④ | Client µs ① | Client µs ④ | Server µs ① | Server µs ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 1.03 | 3.63 | 1.30 | 1.66 | 29.42 | 79.97 | 37.34 | 36.01 |
| Next.js App | 0.11 | 0.24 | 1.39 | 1.39 | 49.90 | 114.88 | 651.98 | 664.57 |
| React Router | 0.16 | 0.37 | 1.33 | 1.33 | 52.15 | 123.20 | 424.55 | 437.20 |
| TanStack Start | 0.45 | 1.03 | 1.47 | 1.48 | 36.62 | 87.05 | 122.79 | 124.78 |
| React Router Node | 0.16 | 0.36 | 1.28 | 1.29 | 44.86 | 101.43 | 353.13 | 361.74 |
| Direct Node | 0.85 | 2.00 | 1.26 | 1.23 | 33.43 | 81.68 | 47.76 | 48.37 |

#### One-worker Vessel versus peers on fresh react html

The multiple is Vessel throughput divided by peer throughput in each matching round, then summarized by median. Counts are rounds where Vessel had higher throughput, lower p95 or lower server CPU per request. Compare within the same driver count.

| Peer | Rate ① | Faster ① | Lower p95 ① | Less CPU ① | Rate ④ | Faster ④ | Lower p95 ④ | Less CPU ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Next.js App | 16.257× | 12/12 | 12/12 | 12/12 | 21.904× | 12/12 | 12/12 | 12/12 |
| React Router | 11.132× | 12/12 | 12/12 | 12/12 | 15.137× | 12/12 | 12/12 | 12/12 |
| TanStack Start | 2.933× | 12/12 | 12/12 | 12/12 | 3.864× | 12/12 | 12/12 | 12/12 |
| React Router Node | 9.739× | 12/12 | 12/12 | 12/12 | 12.913× | 12/12 | 12/12 | 12/12 |
| Direct Node | 1.371× | 12/12 | 12/12 | 12/12 | 1.835× | 12/12 | 12/12 | 12/12 |

### Fresh JSON

| Server | Req/s ① | Req/s ④ | Paired change | Faster ④ | p95 ① ms | p95 ④ ms | Lower p95 ④ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 41,773 | 99,310 | +136.1% | 12/12 | 1.308 | 0.520 | 12/12 |
| TanStack Start | 42,634 | 37,295 | -7.0% | 2/12 | 1.302 | 1.585 | 2/12 |
| Direct Node | 39,175 | 35,872 | -9.8% | 0/12 | 1.392 | 1.517 | 2/12 |
| React Router Node | 11,680 | 11,275 | -2.1% | 4/12 | 3.185 | 3.277 | 3/12 |
| Next.js App | 10,329 | 9,826 | -4.5% | 2/12 | 4.440 | 4.695 | 4/12 |
| React Router | 8,421 | 7,893 | -6.8% | 1/12 | 4.410 | 4.728 | 2/12 |

#### CPU use for fresh json

| Server | Client cores ① | Client cores ④ | Server cores ① | Server cores ④ | Client µs ① | Client µs ④ | Server µs ① | Server µs ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 1.02 | 5.22 | 1.06 | 1.93 | 24.46 | 52.53 | 25.56 | 19.45 |
| Next.js App | 0.35 | 0.81 | 1.34 | 1.33 | 34.63 | 81.77 | 132.76 | 136.11 |
| React Router | 0.32 | 0.73 | 1.27 | 1.27 | 37.87 | 93.01 | 150.02 | 160.91 |
| TanStack Start | 0.97 | 2.60 | 1.41 | 1.41 | 23.29 | 69.48 | 33.92 | 37.55 |
| React Router Node | 0.37 | 0.82 | 1.12 | 1.13 | 31.68 | 72.04 | 96.12 | 99.42 |
| Direct Node | 0.96 | 2.39 | 1.38 | 1.38 | 24.37 | 66.30 | 36.23 | 39.64 |

#### One-worker Vessel versus peers on fresh json

The multiple is Vessel throughput divided by peer throughput in each matching round, then summarized by median. Counts are rounds where Vessel had higher throughput, lower p95 or lower server CPU per request. Compare within the same driver count.

| Peer | Rate ① | Faster ① | Lower p95 ① | Less CPU ① | Rate ④ | Faster ④ | Lower p95 ④ | Less CPU ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Next.js App | 4.108× | 12/12 | 12/12 | 12/12 | 10.055× | 12/12 | 12/12 | 12/12 |
| React Router | 4.950× | 12/12 | 12/12 | 12/12 | 12.469× | 12/12 | 12/12 | 12/12 |
| TanStack Start | 1.007× | 6/12 | 7/12 | 12/12 | 2.587× | 12/12 | 12/12 | 12/12 |
| React Router Node | 3.565× | 12/12 | 12/12 | 12/12 | 8.766× | 12/12 | 12/12 | 12/12 |
| Direct Node | 1.071× | 11/12 | 10/12 | 12/12 | 2.759× | 12/12 | 12/12 | 12/12 |

### Small SVG

| Server | Req/s ① | Req/s ④ | Paired change | Faster ④ | p95 ① ms | p95 ④ ms | Lower p95 ④ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 45,577 | 108,474 | +138.2% | 12/12 | 1.045 | 0.496 | 12/12 |
| React Router Node | 44,936 | 81,363 | +80.5% | 12/12 | 1.135 | 0.638 | 12/12 |
| Direct Node | 45,418 | 75,314 | +66.0% | 12/12 | 1.091 | 0.700 | 11/12 |
| TanStack Start | 42,242 | 43,349 | +5.7% | 8/12 | 1.178 | 1.029 | 11/12 |
| React Router | 24,660 | 23,937 | -2.1% | 4/12 | 1.823 | 1.752 | 10/12 |
| Next.js App | 23,037 | 21,726 | -5.8% | 3/12 | 2.049 | 2.244 | 3/12 |

#### CPU use for small svg

| Server | Client cores ① | Client cores ④ | Server cores ① | Server cores ④ | Client µs ① | Client µs ④ | Server µs ① | Server µs ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 1.01 | 5.33 | 0.31 | 0.75 | 22.13 | 48.80 | 6.89 | 6.79 |
| Next.js App | 0.66 | 1.66 | 2.83 | 2.87 | 28.26 | 76.33 | 122.26 | 130.26 |
| React Router | 0.71 | 1.82 | 2.95 | 3.06 | 28.61 | 74.16 | 120.22 | 129.82 |
| TanStack Start | 1.00 | 3.07 | 3.29 | 4.48 | 23.60 | 70.16 | 78.50 | 101.59 |
| React Router Node | 1.01 | 4.54 | 0.74 | 1.24 | 22.51 | 55.50 | 16.35 | 15.59 |
| Direct Node | 1.02 | 4.33 | 0.80 | 1.21 | 22.37 | 57.27 | 17.01 | 16.69 |

#### One-worker Vessel versus peers on small svg

The multiple is Vessel throughput divided by peer throughput in each matching round, then summarized by median. Counts are rounds where Vessel had higher throughput, lower p95 or lower server CPU per request. Compare within the same driver count.

| Peer | Rate ① | Faster ① | Lower p95 ① | Less CPU ① | Rate ④ | Faster ④ | Lower p95 ④ | Less CPU ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Next.js App | 2.004× | 12/12 | 12/12 | 12/12 | 5.011× | 12/12 | 12/12 | 12/12 |
| React Router | 1.862× | 12/12 | 12/12 | 12/12 | 4.524× | 12/12 | 12/12 | 12/12 |
| TanStack Start | 1.096× | 12/12 | 10/12 | 12/12 | 2.525× | 12/12 | 12/12 | 12/12 |
| React Router Node | 1.008× | 9/12 | 10/12 | 12/12 | 1.342× | 12/12 | 12/12 | 12/12 |
| Direct Node | 1.008× | 8/12 | 9/12 | 12/12 | 1.439× | 12/12 | 12/12 | 12/12 |

### Large SVG

| Server | Req/s ① | Req/s ④ | Paired change | Faster ④ | p95 ① ms | p95 ④ ms | Lower p95 ④ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 39,407 | 94,639 | +142.2% | 12/12 | 1.214 | 0.569 | 12/12 |
| React Router Node | 39,616 | 76,554 | +94.5% | 12/12 | 1.239 | 0.679 | 12/12 |
| Direct Node | 39,125 | 69,107 | +73.9% | 12/12 | 1.301 | 0.769 | 12/12 |
| TanStack Start | 37,102 | 41,641 | +12.1% | 12/12 | 1.462 | 1.054 | 12/12 |
| React Router | 23,523 | 22,761 | -1.7% | 3/12 | 1.957 | 1.838 | 8/12 |
| Next.js App | 21,875 | 21,149 | -3.5% | 4/12 | 2.200 | 2.241 | 4/12 |

#### CPU use for large svg

| Server | Client cores ① | Client cores ④ | Server cores ① | Server cores ④ | Client µs ① | Client µs ④ | Server µs ① | Server µs ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 1.02 | 5.46 | 0.30 | 0.68 | 26.12 | 58.13 | 7.56 | 7.10 |
| Next.js App | 0.77 | 1.69 | 2.74 | 2.78 | 34.98 | 79.99 | 124.64 | 131.27 |
| React Router | 0.77 | 1.82 | 2.89 | 2.95 | 31.78 | 80.24 | 121.70 | 129.72 |
| TanStack Start | 1.01 | 3.21 | 2.58 | 4.18 | 27.09 | 77.08 | 69.81 | 100.35 |
| React Router Node | 1.03 | 4.85 | 0.65 | 1.21 | 25.81 | 63.32 | 16.85 | 15.74 |
| Direct Node | 1.02 | 4.60 | 0.78 | 1.24 | 26.39 | 65.44 | 19.91 | 18.61 |

#### One-worker Vessel versus peers on large svg

The multiple is Vessel throughput divided by peer throughput in each matching round, then summarized by median. Counts are rounds where Vessel had higher throughput, lower p95 or lower server CPU per request. Compare within the same driver count.

| Peer | Rate ① | Faster ① | Lower p95 ① | Less CPU ① | Rate ④ | Faster ④ | Lower p95 ④ | Less CPU ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Next.js App | 1.815× | 12/12 | 12/12 | 12/12 | 4.414× | 12/12 | 12/12 | 12/12 |
| React Router | 1.683× | 12/12 | 12/12 | 12/12 | 4.136× | 12/12 | 12/12 | 12/12 |
| TanStack Start | 1.076× | 10/12 | 11/12 | 12/12 | 2.254× | 12/12 | 12/12 | 12/12 |
| React Router Node | 0.985× | 5/12 | 6/12 | 12/12 | 1.223× | 12/12 | 12/12 | 12/12 |
| Direct Node | 1.011× | 7/12 | 7/12 | 12/12 | 1.356× | 12/12 | 12/12 | 12/12 |

## Linux on Apple silicon

[Method and commands](README.md) · [Full summary](../../evidence/bench/drivers-study-01/summary.json) · [Original production results](../../evidence/bench/vessel-linux-01/summary.json)

**32 active clients throughout.** ① and ④ mark the number of load-generating JavaScript threads. The first tables compare four drivers against one for each server. Values are medians over 16 rounds per setting. Paired changes use adjacent rounds. Each p95 is computed on one block. CPU time is per request. Cores include all threads in the respective process trees. The four drivers share one load process.

7,680,000 measured responses at 10,000 per block. No errors, timeouts or disconnects. The native arm64 VM ran on the same Mac as the other studies. Median guest CPU utilization was 16.3% during blocks. Host utilization averaged 22.7% over the test. The release executable matched the original Linux build, SHA-256 e75e063bd5e907220cd60bec0c8a60bff662f885ab7858428ce8c5fcb51a6bb0.

### Fresh React HTML

| Server | Req/s ① | Req/s ④ | Paired change | Faster ④ | p95 ① ms | p95 ④ ms | Lower p95 ④ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel ×2 | 43,916 | 69,270 | +58.4% | 16/16 | 1.288 | 0.797 | 16/16 |
| Vessel | 42,471 | 42,473 | +0.5% | 8/16 | 1.165 | 0.915 | 14/16 |
| Blood + Node | 23,760 | 23,245 | -3.7% | 6/16 | 2.284 | 2.351 | 6/16 |
| Direct Node | 23,322 | 23,172 | +2.1% | 10/16 | 2.100 | 2.235 | 6/16 |
| TanStack Start | 10,920 | 10,866 | -2.2% | 7/16 | 4.429 | 4.508 | 7/16 |
| React Router Node | 3,151 | 3,162 | +0.0% | 8/16 | 14.769 | 14.682 | 10/16 |
| React Router | 2,578 | 2,541 | -1.8% | 5/16 | 14.768 | 14.634 | 10/16 |
| Next.js App | 1,905 | 1,935 | -0.4% | 7/16 | 20.927 | 20.253 | 10/16 |

#### CPU use for fresh react html

| Server | Client cores ① | Client cores ④ | Server cores ① | Server cores ④ | Client µs ① | Client µs ④ | Server µs ① | Server µs ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 1.03 | 2.27 | 1.47 | 1.56 | 24.43 | 53.34 | 34.00 | 37.00 |
| Direct Node | 0.79 | 1.35 | 1.21 | 1.25 | 33.32 | 57.14 | 52.50 | 54.50 |
| Blood + Node | 0.79 | 1.49 | 1.60 | 1.61 | 31.77 | 63.30 | 66.50 | 68.50 |
| Vessel ×2 | 1.03 | 3.44 | 2.14 | 2.87 | 23.63 | 49.46 | 49.00 | 41.00 |
| Next.js App | 0.09 | 0.16 | 1.38 | 1.38 | 46.10 | 81.39 | 712.50 | 718.00 |
| TanStack Start | 0.44 | 0.66 | 1.46 | 1.45 | 40.09 | 60.02 | 133.50 | 134.50 |
| React Router Node | 0.15 | 0.24 | 1.27 | 1.28 | 47.15 | 74.56 | 398.00 | 403.00 |
| React Router | 0.14 | 0.25 | 1.32 | 1.31 | 53.39 | 99.76 | 507.00 | 521.00 |

#### One-worker Vessel versus peers on fresh react html

The multiple is Vessel throughput divided by peer throughput in each matching round, then summarized by median. Counts are rounds where Vessel had higher throughput, lower p95 or lower server CPU per request. Compare within the same driver count.

| Peer | Rate ① | Faster ① | Lower p95 ① | Less CPU ① | Rate ④ | Faster ④ | Lower p95 ④ | Less CPU ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Direct Node | 1.795× | 16/16 | 16/16 | 16/16 | 1.811× | 16/16 | 16/16 | 16/16 |
| Blood + Node | 1.764× | 16/16 | 16/16 | 16/16 | 1.820× | 16/16 | 16/16 | 16/16 |
| Vessel ×2 | 0.963× | 4/16 | 13/16 | 16/16 | 0.611× | 0/16 | 0/16 | 14/16 |
| Next.js App | 22.399× | 16/16 | 16/16 | 16/16 | 21.984× | 16/16 | 16/16 | 16/16 |
| TanStack Start | 3.879× | 16/16 | 16/16 | 16/16 | 3.899× | 16/16 | 16/16 | 16/16 |
| React Router Node | 13.407× | 16/16 | 16/16 | 16/16 | 13.292× | 16/16 | 16/16 | 16/16 |
| React Router | 16.537× | 16/16 | 16/16 | 16/16 | 16.801× | 16/16 | 16/16 | 16/16 |

### Fresh JSON

| Server | Req/s ① | Req/s ④ | Paired change | Faster ④ | p95 ① ms | p95 ④ ms | Lower p95 ④ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel ×2 | 54,349 | 115,837 | +112.7% | 16/16 | 1.047 | 0.631 | 16/16 |
| Vessel | 54,593 | 99,065 | +80.0% | 16/16 | 1.033 | 0.552 | 16/16 |
| TanStack Start | 45,098 | 39,930 | -12.3% | 7/16 | 1.361 | 1.539 | 7/16 |
| Direct Node | 39,665 | 36,706 | -6.6% | 1/16 | 1.461 | 1.576 | 3/16 |
| Blood + Node | 36,938 | 35,018 | -5.3% | 6/16 | 1.612 | 1.646 | 7/16 |
| React Router Node | 10,521 | 10,476 | -0.6% | 7/16 | 3.521 | 3.447 | 9/16 |
| Next.js App | 9,259 | 9,075 | -2.0% | 3/16 | 4.925 | 4.941 | 7/16 |
| React Router | 6,886 | 6,354 | -6.9% | 0/16 | 5.370 | 5.865 | 0/16 |

#### CPU use for fresh json

| Server | Client cores ① | Client cores ④ | Server cores ① | Server cores ④ | Client µs ① | Client µs ④ | Server µs ① | Server µs ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 1.03 | 3.87 | 1.21 | 1.77 | 19.07 | 39.19 | 23.00 | 18.00 |
| Direct Node | 0.81 | 1.71 | 1.40 | 1.41 | 20.39 | 46.91 | 35.00 | 39.50 |
| Blood + Node | 0.83 | 1.82 | 1.83 | 1.89 | 22.79 | 52.23 | 50.50 | 54.00 |
| Vessel ×2 | 1.03 | 4.51 | 1.70 | 2.50 | 19.35 | 39.14 | 31.50 | 22.00 |
| Next.js App | 0.34 | 0.52 | 1.34 | 1.33 | 36.25 | 56.56 | 144.50 | 148.50 |
| TanStack Start | 0.86 | 1.81 | 1.56 | 1.48 | 18.31 | 43.34 | 36.00 | 38.00 |
| React Router Node | 0.37 | 0.56 | 1.12 | 1.11 | 34.98 | 53.60 | 106.50 | 106.00 |
| React Router | 0.27 | 0.50 | 1.29 | 1.28 | 39.55 | 78.72 | 187.00 | 201.00 |

#### One-worker Vessel versus peers on fresh json

The multiple is Vessel throughput divided by peer throughput in each matching round, then summarized by median. Counts are rounds where Vessel had higher throughput, lower p95 or lower server CPU per request. Compare within the same driver count.

| Peer | Rate ① | Faster ① | Lower p95 ① | Less CPU ① | Rate ④ | Faster ④ | Lower p95 ④ | Less CPU ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Direct Node | 1.369× | 16/16 | 16/16 | 16/16 | 2.748× | 16/16 | 16/16 | 16/16 |
| Blood + Node | 1.458× | 16/16 | 16/16 | 16/16 | 2.843× | 16/16 | 16/16 | 16/16 |
| Vessel ×2 | 0.995× | 7/16 | 7/16 | 16/16 | 0.860× | 0/16 | 16/16 | 16/16 |
| Next.js App | 5.891× | 16/16 | 16/16 | 16/16 | 11.034× | 16/16 | 16/16 | 16/16 |
| TanStack Start | 1.195× | 14/16 | 16/16 | 16/16 | 2.453× | 16/16 | 16/16 | 16/16 |
| React Router Node | 5.072× | 16/16 | 16/16 | 16/16 | 9.406× | 16/16 | 16/16 | 16/16 |
| React Router | 7.868× | 16/16 | 16/16 | 16/16 | 15.628× | 16/16 | 16/16 | 16/16 |

### Small SVG

| Server | Req/s ① | Req/s ④ | Paired change | Faster ④ | p95 ① ms | p95 ④ ms | Lower p95 ④ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel ×2 | 62,957 | 152,610 | +137.4% | 16/16 | 0.862 | 0.418 | 16/16 |
| Blood + Node | 60,416 | 152,065 | +147.2% | 16/16 | 0.882 | 0.421 | 16/16 |
| Vessel | 62,153 | 146,408 | +140.6% | 16/16 | 0.862 | 0.427 | 16/16 |
| React Router Node | 68,400 | 116,898 | +72.5% | 16/16 | 0.800 | 0.522 | 16/16 |
| Direct Node | 68,700 | 103,566 | +51.2% | 16/16 | 0.807 | 0.561 | 16/16 |
| TanStack Start | 38,096 | 34,815 | -9.7% | 0/16 | 1.111 | 1.232 | 0/16 |
| React Router | 15,821 | 15,015 | -4.7% | 0/16 | 2.605 | 2.817 | 1/16 |
| Next.js App | 15,209 | 14,330 | -5.3% | 1/16 | 2.994 | 3.097 | 5/16 |

#### CPU use for small svg

| Server | Client cores ① | Client cores ④ | Server cores ① | Server cores ④ | Client µs ① | Client µs ④ | Server µs ① | Server µs ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 1.04 | 5.02 | 0.39 | 0.58 | 16.76 | 34.03 | 6.00 | 4.00 |
| Direct Node | 1.03 | 3.77 | 0.97 | 1.27 | 15.12 | 36.35 | 14.50 | 13.00 |
| Blood + Node | 1.03 | 5.19 | 0.41 | 0.61 | 17.34 | 34.32 | 7.00 | 4.00 |
| Vessel ×2 | 1.03 | 5.25 | 0.38 | 0.62 | 16.59 | 35.03 | 6.00 | 4.00 |
| Next.js App | 0.33 | 0.77 | 1.70 | 1.66 | 21.11 | 54.22 | 110.50 | 115.50 |
| TanStack Start | 0.65 | 1.50 | 1.74 | 1.67 | 17.27 | 43.68 | 45.50 | 48.50 |
| React Router Node | 1.03 | 4.05 | 0.88 | 1.17 | 15.28 | 34.37 | 13.00 | 10.50 |
| React Router | 0.34 | 0.81 | 1.74 | 1.70 | 21.18 | 53.86 | 110.00 | 114.00 |

#### One-worker Vessel versus peers on small svg

The multiple is Vessel throughput divided by peer throughput in each matching round, then summarized by median. Counts are rounds where Vessel had higher throughput, lower p95 or lower server CPU per request. Compare within the same driver count.

| Peer | Rate ① | Faster ① | Lower p95 ① | Less CPU ① | Rate ④ | Faster ④ | Lower p95 ④ | Less CPU ④ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Direct Node | 0.913× | 2/16 | 4/16 | 16/16 | 1.385× | 16/16 | 16/16 | 16/16 |
| Blood + Node | 1.035× | 13/16 | 14/16 | 6/16 | 0.966× | 6/16 | 7/16 | 3/16 |
| Vessel ×2 | 0.983× | 7/16 | 9/16 | 5/16 | 0.990× | 6/16 | 8/16 | 6/16 |
| Next.js App | 4.077× | 16/16 | 16/16 | 16/16 | 10.436× | 16/16 | 16/16 | 16/16 |
| TanStack Start | 1.616× | 16/16 | 16/16 | 16/16 | 4.178× | 16/16 | 16/16 | 16/16 |
| React Router Node | 0.901× | 2/16 | 5/16 | 16/16 | 1.248× | 16/16 | 16/16 | 16/16 |
| React Router | 3.891× | 16/16 | 16/16 | 16/16 | 9.942× | 16/16 | 16/16 | 16/16 |
