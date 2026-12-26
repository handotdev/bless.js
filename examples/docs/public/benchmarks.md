# Benchmarks

Compare server response times, browser downloads and the time it takes to see an edit.

[Interactive report](https://vesseljs.com/benchmarks) · [All guides](https://vesseljs.com/llms.txt)

The charts show medians for the listed versions. Lower is better for times, memory and bytes. Throughput counts completed requests per second.

## Vessel alpha.18

Server performance on Linux and macOS

### Median response time

Time from sending a request to receiving the full HTML page.

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.18 | 1.08 |
| SvelteKit | 3.7.0 | 1.94 |
| TanStack Start | 1.170.3 | 2.79 |
| Astro + React | 7.5.3 | 4.78 |
| React Router | 8.5.5 | 10.58 |
| Nuxt | 4.7.1 | 16.21 |
| Next.js App Router | 16.5.3 | 19.02 |

### Compare server tests on Linux

With 32 clients, Vessel’s median response time was 1.078 ms. Next.js App Router took 19.019 ms. We took the median time in each round, then the median across 12 rounds on Linux. The homepage compares these values before rounding. When we left out one matched round at a time, the reduction ranged from 94.26% to 94.40%.

Vessel had a lower median response time than Next.js App Router in 12 of 12 rounds. The within-round reduction ranged from 92.6% to 94.7%. These are repeated runs on one machine.

Alpha.18 had a lower median response time than alpha.15 in 6 of 12 rounds. Across paired rounds, the median change was 0.1% higher. Individual results ranged from 13.6% higher to 21.5% lower.

The two overall medians put alpha.18 4.2% lower than alpha.15. The paired result goes the other way because it compares the releases in each round first. These rounds show no consistent advantage for either release.

The server and the program sending requests shared a Linux virtual machine on an Apple M4 Pro (ARM64). Each round started with 1,024 warmup requests per server, followed by 10,000 measured requests. All 4,320,000 measured responses across these Linux tests passed validation.

The virtual machine disconnected during the first attempt. We excluded all 399 completed blocks and reran the full 576-block schedule from the beginning. The download identifies both runs.

The [cloud study](https://vesseljs.com/benchmarks#cloud) tested alpha.15 on separate servers and clients.

#### Render a page

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 1.078 | 2.254 | 3.153 | 24,486 | 73.000 | 243.2 |
| Next.js App Router 16.5.3 | 19.019 | 24.259 | 35.268 | 1,636 | 834.500 | 399.9 |
| Next.js Pages Router 16.5.3 | 5.625 | 9.365 | 15.125 | 5,188 | 288.000 | 336.2 |
| TanStack Start 1.170.3 | 2.793 | 5.140 | 6.917 | 9,960 | 150.000 | 255.0 |
| React Router Node 8.5.5 | 10.575 | 16.457 | 22.430 | 2,864 | 451.000 | 305.0 |
| Vessel 0.2.0-alpha.15 | 1.126 | 2.266 | 3.079 | 23,848 | 70.000 | 235.6 |
| Astro + React 7.5.3 | 4.785 | 6.595 | 10.783 | 6,316 | 223.000 | 266.1 |
| SvelteKit 3.7.0 | 1.938 | 3.735 | 5.689 | 14,033 | 106.500 | 236.9 |
| Nuxt 4.7.1 | 16.205 | 23.991 | 28.955 | 1,866 | 856.500 | 301.1 |

#### Render a page · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.138 | 0.229 | 0.329 | 6,042 | 109.000 | 222.2 |
| Next.js App Router 16.5.3 | 0.687 | 1.482 | 2.592 | 1,163 | 1,013.500 | 373.7 |
| Next.js Pages Router 16.5.3 | 0.236 | 0.403 | 1.250 | 3,491 | 317.000 | 325.0 |
| TanStack Start 1.170.3 | 0.154 | 0.245 | 0.526 | 5,396 | 177.000 | 242.4 |
| React Router Node 8.5.5 | 0.377 | 0.715 | 1.346 | 2,162 | 503.000 | 263.8 |
| Vessel 0.2.0-alpha.15 | 0.132 | 0.190 | 0.275 | 6,604 | 99.500 | 217.9 |
| Astro + React 7.5.3 | 0.242 | 0.413 | 0.917 | 3,311 | 274.500 | 251.2 |
| SvelteKit 3.7.0 | 0.120 | 0.193 | 0.301 | 6,773 | 130.500 | 227.4 |
| Nuxt 4.7.1 | 0.524 | 1.219 | 2.975 | 1,448 | 974.000 | 296.5 |

#### Call a JSON API

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.802 | 1.796 | 2.529 | 32,538 | 57.000 | 238.4 |
| Next.js App Router 16.5.3 | 3.430 | 6.046 | 8.529 | 8,167 | 161.000 | 378.2 |
| Next.js Pages Router 16.5.3 | 1.835 | 3.611 | 4.366 | 14,983 | 87.000 | 323.2 |
| TanStack Start 1.170.3 | 0.695 | 1.599 | 2.723 | 38,412 | 40.000 | 241.6 |
| React Router Node 8.5.5 | 3.154 | 4.268 | 6.673 | 9,546 | 117.500 | 261.6 |
| Vessel 0.2.0-alpha.15 | 0.753 | 1.681 | 2.369 | 34,266 | 56.000 | 233.5 |
| Astro + React 7.5.3 | 1.755 | 3.110 | 4.110 | 16,228 | 94.000 | 255.0 |
| SvelteKit 3.7.0 | 0.840 | 2.236 | 3.128 | 30,093 | 51.500 | 225.0 |
| Nuxt 4.7.1 | 0.504 | 0.920 | 1.984 | 57,819 | 21.500 | 266.1 |

#### Serve a small SVG

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.145 | 0.446 | 0.680 | 153,279 | 4.000 | 218.9 |
| Next.js App Router 16.5.3 | 2.055 | 3.409 | 4.296 | 14,434 | 124.500 | 361.5 |
| Next.js Pages Router 16.5.3 | 1.969 | 3.018 | 3.884 | 15,456 | 116.000 | 307.4 |
| TanStack Start 1.170.3 | 0.856 | 1.258 | 1.793 | 35,088 | 50.500 | 231.0 |
| React Router Node 8.5.5 | 0.237 | 0.522 | 0.736 | 111,455 | 11.000 | 192.1 |
| Vessel 0.2.0-alpha.15 | 0.143 | 0.433 | 0.647 | 160,712 | 4.000 | 213.4 |
| Astro + React 7.5.3 | 1.878 | 2.326 | 2.551 | 16,591 | 106.000 | 251.5 |
| SvelteKit 3.7.0 | 0.544 | 0.811 | 1.016 | 55,086 | 34.000 | 220.1 |
| Nuxt 4.7.1 | 0.991 | 1.419 | 2.724 | 30,279 | 53.500 | 218.5 |

[Download alpha.18 measurements on Linux (JSON)](https://vesseljs.com/benchmarks-linux-18.json)

### CPU time per request

CPU time the server used to generate one page.

| Framework | Version | µs |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.18 | 73.0 |
| SvelteKit | 3.7.0 | 106.5 |
| TanStack Start | 1.170.3 | 150.0 |
| Astro + React | 7.5.3 | 223.0 |
| React Router | 8.5.5 | 451.0 |
| Next.js App Router | 16.5.3 | 834.5 |
| Nuxt | 4.7.1 | 856.5 |

### Server memory

RAM used by the server and its child processes.

| Framework | Version | MiB |
| --- | --- | --- |
| SvelteKit | 3.7.0 | 236.9 |
| Vessel | 0.2.0-alpha.18 | 243.2 |
| TanStack Start | 1.170.3 | 255.0 |
| Astro + React | 7.5.3 | 266.1 |
| Nuxt | 4.7.1 | 301.1 |
| React Router | 8.5.5 | 305.0 |
| Next.js App Router | 16.5.3 | 399.9 |

### Compare tests on macOS

The tables show alpha.18, alpha.15 and seven other configurations over 12 rounds on one Apple M4 Pro (2026-12-26 UTC). The [30-pair cloud study](https://vesseljs.com/benchmarks#cloud) tested alpha.15.

In the shop test with signed-in users, alpha.18 recorded 1.3% higher median response time (4 of 12 rounds faster) compared with alpha.15. On the in-memory catalog it recorded 0.9% higher median response time (6 of 12 rounds faster). Each figure is the median percentage change within matched rounds at 32 clients.

With 32 clients in the shop, Vessel’s median response time was 3.11 ms and SvelteKit’s was 3.94 ms. At p95, SvelteKit took 6.27 ms, TanStack Start 8.75 ms and Vessel 9.82 ms. One in five requests wrote to SQLite.

With 1,024 records, the drop in median response time from alpha.15 to alpha.18 ranged from 10.5% to 16.0% across the HTML and navigation tests with and without gzip. On the first of 256 routes, alpha.18 recorded 8.5% higher median response time (2 of 12 rounds faster) compared with alpha.15.

The npm archive for `vessel-react` went from 912,391 to 837,453 bytes.

Each follow-up includes its own alpha.15 measurements. Compare releases within a session. Machine conditions can change between sessions.

#### Render a page

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.953 | 2.257 | 3.248 | 26,226 | 67.070 | 260.6 |
| Next.js App Router 16.5.3 | 17.770 | 22.862 | 30.203 | 1,740 | 781.483 | 426.8 |
| Next.js Pages Router 16.5.3 | 5.304 | 8.734 | 12.144 | 5,629 | 258.204 | 354.4 |
| TanStack Start 1.170.3 | 2.546 | 4.723 | 6.300 | 10,823 | 137.558 | 263.5 |
| React Router Node 8.5.5 | 9.503 | 15.147 | 20.620 | 3,149 | 413.957 | 310.2 |
| Vessel 0.2.0-alpha.15 | 0.947 | 2.151 | 3.151 | 26,586 | 66.664 | 258.3 |
| Astro + React 7.5.3 | 4.384 | 7.675 | 9.935 | 6,816 | 205.602 | 285.7 |
| SvelteKit 3.7.0 | 1.771 | 3.768 | 5.284 | 14,765 | 102.221 | 255.8 |
| Nuxt 4.7.1 | 15.567 | 20.627 | 24.212 | 2,001 | 803.139 | 328.7 |

#### Call a JSON API

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.635 | 1.541 | 2.509 | 38,524 | 53.704 | 245.4 |
| Next.js App Router 16.5.3 | 3.285 | 6.270 | 8.710 | 8,439 | 159.820 | 383.4 |
| Next.js Pages Router 16.5.3 | 1.728 | 3.500 | 4.624 | 15,421 | 89.159 | 324.0 |
| TanStack Start 1.170.3 | 0.705 | 1.877 | 2.736 | 34,270 | 43.736 | 243.7 |
| React Router Node 8.5.5 | 2.816 | 4.155 | 6.099 | 10,595 | 110.016 | 232.0 |
| Vessel 0.2.0-alpha.15 | 0.690 | 1.633 | 2.535 | 37,586 | 52.678 | 242.0 |
| Astro + React 7.5.3 | 1.688 | 3.362 | 4.615 | 16,674 | 87.574 | 260.9 |
| SvelteKit 3.7.0 | 0.817 | 2.387 | 3.762 | 29,223 | 53.640 | 237.9 |
| Nuxt 4.7.1 | 0.627 | 1.181 | 2.102 | 45,795 | 26.855 | 253.7 |

#### Browse and save records

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 3.112 | 9.819 | 12.231 | 7,558 | 167.684 | 252.8 |
| Next.js App Router 16.5.3 | 24.927 | 32.590 | 37.591 | 1,677 | 753.913 | 375.6 |
| Next.js Pages Router 16.5.3 | 11.069 | 16.743 | 23.827 | 2,739 | 418.004 | 352.1 |
| TanStack Start 1.170.3 | 6.167 | 8.750 | 13.337 | 4,904 | 244.515 | 255.2 |
| React Router Node 8.5.5 | 7.165 | 10.749 | 15.945 | 4,161 | 281.118 | 251.7 |
| Vessel 0.2.0-alpha.15 | 3.043 | 9.685 | 11.858 | 7,780 | 163.852 | 246.3 |
| Astro + React 7.5.3 | 8.431 | 13.944 | 16.954 | 3,566 | 327.899 | 278.3 |
| SvelteKit 3.7.0 | 3.939 | 6.272 | 8.709 | 7,444 | 169.738 | 257.0 |
| Nuxt 4.7.1 | 11.609 | 16.984 | 21.478 | 3,186 | 427.542 | 279.5 |

#### Open a record page

| Configuration | Page JS kB | HTML kB | Cold click ms |
| --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 73.908 | 0.898 | 268.060 |
| Next.js App Router 16.5.3 | 140.865 | 2.279 | 359.501 |
| Next.js Pages Router 16.5.3 | 125.526 | 1.095 | 310.468 |
| TanStack Start 1.170.3 | 118.583 | 1.148 | 148.599 |
| React Router Node 8.5.5 | 112.790 | 1.454 | 162.905 |
| Vessel 0.2.0-alpha.15 | 73.789 | 0.898 | 272.340 |
| Astro + React 7.5.3 | 75.085 | 3.238 | 176.757 |
| SvelteKit 3.7.0 | 38.424 | 1.076 | 116.348 |
| Nuxt 4.7.1 | 80.586 | 1.107 | 167.348 |

#### Open a page on a running server

| Configuration | First click ms | FCP ms |
| --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 64.598 | 44.000 |
| Next.js App Router 16.5.3 | 60.165 | 48.000 |
| Next.js Pages Router 16.5.3 | 62.007 | 52.000 |
| TanStack Start 1.170.3 | 71.117 | 44.000 |
| React Router Node 8.5.5 | 65.296 | 46.000 |
| Vessel 0.2.0-alpha.15 | 65.901 | 50.000 |
| Astro + React 7.5.3 | 60.609 | 40.000 |
| SvelteKit 3.7.0 | 61.070 | 44.000 |
| Nuxt 4.7.1 | 77.180 | 48.000 |

#### Build for production

| Configuration | Seconds | Output MB |
| --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 1.346 | 0.587 |
| Next.js App Router 16.5.3 | 5.350 | 10.093 |
| Next.js Pages Router 16.5.3 | 5.256 | 10.156 |
| TanStack Start 1.170.3 | 4.856 | 1.674 |
| React Router Node 8.5.5 | 4.093 | 0.538 |
| Vessel 0.2.0-alpha.15 | 1.776 | 0.587 |
| Astro + React 7.5.3 | 4.850 | 1.006 |
| SvelteKit 3.7.0 | 3.604 | 1.832 |
| Nuxt 4.7.1 | 6.010 | 1.963 |

#### Rebuild after an edit

| Configuration | Seconds |
| --- | --- |
| Vessel 0.2.0-alpha.18 | 0.657 |
| Next.js App Router 16.5.3 | 2.115 |
| Next.js Pages Router 16.5.3 | 1.865 |
| TanStack Start 1.170.3 | 2.265 |
| React Router Node 8.5.5 | 1.606 |
| Vessel 0.2.0-alpha.15 | 0.666 |
| Astro + React 7.5.3 | 0.817 |
| SvelteKit 3.7.0 | 1.573 |
| Nuxt 4.7.1 | 2.537 |

#### Render a page · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.087 | 0.146 | 0.269 | 9,265 | 78.069 | 251.0 |
| Next.js App Router 16.5.3 | 0.930 | 1.727 | 2.705 | 936 | 1,096.192 | 379.5 |
| Next.js Pages Router 16.5.3 | 0.238 | 0.449 | 1.096 | 3,388 | 305.191 | 328.8 |
| TanStack Start 1.170.3 | 0.132 | 0.243 | 0.435 | 6,059 | 157.802 | 236.9 |
| React Router Node 8.5.5 | 0.372 | 0.731 | 1.193 | 2,218 | 463.578 | 229.7 |
| Vessel 0.2.0-alpha.15 | 0.089 | 0.155 | 0.305 | 8,939 | 80.871 | 245.6 |
| Astro + React 7.5.3 | 0.205 | 0.402 | 0.796 | 3,736 | 246.755 | 258.2 |
| SvelteKit 3.7.0 | 0.108 | 0.208 | 0.357 | 6,961 | 124.768 | 243.3 |
| Nuxt 4.7.1 | 0.617 | 1.279 | 2.822 | 1,316 | 933.901 | 318.2 |

#### Call a JSON API · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.076 | 0.131 | 0.207 | 11,083 | 64.900 | 261.9 |
| Next.js App Router 16.5.3 | 0.152 | 0.264 | 0.480 | 5,556 | 181.896 | 407.7 |
| Next.js Pages Router 16.5.3 | 0.102 | 0.181 | 0.314 | 8,054 | 105.530 | 338.6 |
| TanStack Start 1.170.3 | 0.062 | 0.106 | 0.158 | 13,145 | 48.795 | 249.4 |
| React Router Node 8.5.5 | 0.130 | 0.209 | 0.330 | 6,629 | 120.981 | 242.3 |
| Vessel 0.2.0-alpha.15 | 0.074 | 0.121 | 0.213 | 11,410 | 61.684 | 252.6 |
| Astro + React 7.5.3 | 0.096 | 0.164 | 0.276 | 8,639 | 94.597 | 267.3 |
| SvelteKit 3.7.0 | 0.064 | 0.101 | 0.151 | 12,948 | 56.288 | 238.6 |
| Nuxt 4.7.1 | 0.056 | 0.090 | 0.122 | 14,869 | 33.930 | 266.0 |

#### Browse and save records · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.183 | 0.371 | 0.613 | 4,475 | 188.345 | 235.5 |
| Next.js App Router 16.5.3 | 0.918 | 1.868 | 2.665 | 979 | 1,036.762 | 360.5 |
| Next.js Pages Router 16.5.3 | 0.405 | 0.745 | 1.089 | 2,123 | 451.525 | 338.3 |
| TanStack Start 1.170.3 | 0.263 | 0.489 | 0.754 | 3,385 | 259.437 | 237.9 |
| React Router Node 8.5.5 | 0.322 | 0.614 | 0.907 | 2,768 | 322.581 | 231.9 |
| Vessel 0.2.0-alpha.15 | 0.186 | 0.360 | 0.595 | 4,539 | 188.494 | 226.8 |
| Astro + React 7.5.3 | 0.371 | 0.710 | 1.042 | 2,411 | 374.083 | 240.8 |
| SvelteKit 3.7.0 | 0.164 | 0.291 | 0.536 | 5,183 | 178.645 | 234.3 |
| Nuxt 4.7.1 | 0.464 | 0.938 | 1.937 | 1,983 | 520.055 | 256.6 |

#### Serve a small SVG · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.036 | 0.061 | 0.080 | 22,739 | 8.733 | 247.2 |
| Next.js App Router 16.5.3 | 0.119 | 0.187 | 0.268 | 7,320 | 133.944 | 398.2 |
| Next.js Pages Router 16.5.3 | 0.124 | 0.214 | 0.309 | 6,878 | 135.377 | 335.8 |
| TanStack Start 1.170.3 | 0.087 | 0.137 | 0.222 | 10,085 | 73.264 | 242.3 |
| React Router Node 8.5.5 | 0.046 | 0.074 | 0.099 | 18,562 | 22.518 | 230.9 |
| Vessel 0.2.0-alpha.15 | 0.035 | 0.056 | 0.080 | 23,554 | 8.488 | 245.0 |
| Astro + React 7.5.3 | 0.121 | 0.196 | 0.276 | 7,293 | 120.608 | 260.0 |
| SvelteKit 3.7.0 | 0.083 | 0.129 | 0.187 | 10,593 | 62.620 | 236.6 |
| Nuxt 4.7.1 | 0.094 | 0.151 | 0.253 | 9,419 | 79.226 | 292.2 |

#### Serve a small SVG

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.260 | 0.718 | 1.079 | 90,919 | 7.900 | 243.6 |
| Next.js App Router 16.5.3 | 1.628 | 3.292 | 5.173 | 17,238 | 130.856 | 388.8 |
| Next.js Pages Router 16.5.3 | 1.569 | 2.879 | 3.701 | 18,413 | 129.794 | 331.2 |
| TanStack Start 1.170.3 | 0.777 | 1.256 | 2.002 | 37,973 | 75.891 | 239.1 |
| React Router Node 8.5.5 | 0.371 | 0.915 | 1.530 | 68,066 | 17.285 | 226.3 |
| Vessel 0.2.0-alpha.15 | 0.256 | 0.661 | 1.013 | 93,817 | 7.772 | 242.3 |
| Astro + React 7.5.3 | 1.430 | 1.892 | 2.388 | 21,592 | 113.989 | 258.9 |
| SvelteKit 3.7.0 | 0.688 | 1.391 | 2.238 | 41,012 | 68.112 | 233.2 |
| Nuxt 4.7.1 | 0.919 | 1.664 | 2.503 | 30,940 | 77.989 | 254.4 |

#### Serve a large SVG

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.309 | 0.861 | 1.409 | 75,798 | 8.919 | 251.4 |
| Next.js App Router 16.5.3 | 1.675 | 3.076 | 4.082 | 17,712 | 130.468 | 411.8 |
| Next.js Pages Router 16.5.3 | 1.698 | 3.045 | 4.254 | 17,407 | 131.326 | 341.6 |
| TanStack Start 1.170.3 | 0.825 | 1.535 | 2.445 | 34,113 | 78.815 | 260.6 |
| React Router Node 8.5.5 | 0.404 | 0.980 | 1.690 | 63,618 | 17.738 | 240.0 |
| Vessel 0.2.0-alpha.15 | 0.314 | 0.888 | 1.447 | 73,552 | 9.222 | 250.5 |
| Astro + React 7.5.3 | 1.495 | 1.989 | 2.607 | 20,587 | 114.947 | 268.3 |
| SvelteKit 3.7.0 | 0.636 | 1.294 | 2.413 | 43,697 | 71.177 | 271.6 |
| Nuxt 4.7.1 | 0.940 | 1.913 | 2.927 | 29,038 | 82.234 | 287.0 |

#### Start the server

| Configuration | TCP ready ms | RSS MiB |
| --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 285.715 | 144.9 |
| Next.js App Router 16.5.3 | 443.228 | 119.5 |
| Next.js Pages Router 16.5.3 | 252.549 | 115.3 |
| TanStack Start 1.170.3 | 72.884 | 67.2 |
| React Router Node 8.5.5 | 126.869 | 80.8 |
| Vessel 0.2.0-alpha.15 | 500.359 | 142.9 |
| Astro + React 7.5.3 | 173.292 | 92.2 |
| SvelteKit 3.7.0 | 323.896 | 76.3 |
| Nuxt 4.7.1 | 83.917 | 73.7 |

#### Open the catalog

| Configuration | Page JS kB | HTML kB | Cold click ms |
| --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 73.908 | 0.895 | 286.918 |
| Next.js App Router 16.5.3 | 140.865 | 2.198 | 341.969 |
| Next.js Pages Router 16.5.3 | 125.516 | 1.094 | 312.535 |
| TanStack Start 1.170.3 | 118.583 | 1.134 | 147.626 |
| React Router Node 8.5.5 | 112.790 | 1.429 | 149.963 |
| Vessel 0.2.0-alpha.15 | 73.789 | 0.895 | 266.217 |
| Astro + React 7.5.3 | 75.085 | 3.239 | 186.858 |
| SvelteKit 3.7.0 | 38.424 | 1.068 | 126.068 |
| Nuxt 4.7.1 | 80.540 | 1.106 | 175.505 |

#### Rebuild without changes

| Configuration | Seconds |
| --- | --- |
| Vessel 0.2.0-alpha.18 | 0.580 |
| Next.js App Router 16.5.3 | 2.051 |
| Next.js Pages Router 16.5.3 | 1.739 |
| TanStack Start 1.170.3 | 1.866 |
| React Router Node 8.5.5 | 1.417 |
| Vessel 0.2.0-alpha.15 | 0.561 |
| Astro + React 7.5.3 | 1.240 |
| SvelteKit 3.7.0 | 1.895 |
| Nuxt 4.7.1 | 2.885 |

#### HTML · 8 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 1.505 | 3.120 | 4.012 | 81.763 |
| Vessel 0.2.0-alpha.15 | 1.605 | 3.304 | 4.318 | 94.267 |

#### HTML · 8 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 2.287 | 4.433 | 5.281 | 135.102 |
| Vessel 0.2.0-alpha.15 | 2.238 | 4.629 | 5.622 | 132.647 |

#### Navigation · 8 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 1.168 | 2.537 | 3.291 | 67.427 |
| Vessel 0.2.0-alpha.15 | 1.207 | 2.756 | 3.936 | 74.101 |

#### Navigation · 8 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 1.797 | 3.911 | 4.763 | 114.758 |
| Vessel 0.2.0-alpha.15 | 1.879 | 3.947 | 5.063 | 116.571 |

#### HTML · 128 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 6.153 | 7.849 | 9.339 | 231.314 |
| Vessel 0.2.0-alpha.15 | 7.008 | 8.697 | 10.098 | 264.499 |

#### HTML · 128 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 7.602 | 12.164 | 14.828 | 340.540 |
| Vessel 0.2.0-alpha.15 | 7.804 | 12.622 | 16.132 | 342.069 |

#### Navigation · 128 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 4.666 | 6.619 | 7.236 | 189.352 |
| Vessel 0.2.0-alpha.15 | 5.805 | 7.779 | 8.976 | 224.095 |

#### Navigation · 128 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 6.120 | 9.956 | 11.865 | 282.292 |
| Vessel 0.2.0-alpha.15 | 6.658 | 10.739 | 13.145 | 294.863 |

#### HTML · 1,024 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 40.963 | 47.370 | 61.224 | 1,476.408 |
| Vessel 0.2.0-alpha.15 | 46.120 | 62.815 | 76.493 | 1,679.686 |

#### HTML · 1,024 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 46.482 | 62.327 | 62.991 | 1,541.699 |
| Vessel 0.2.0-alpha.15 | 51.109 | 62.053 | 62.200 | 1,708.831 |

#### Navigation · 1,024 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 31.623 | 40.878 | 53.661 | 1,176.998 |
| Vessel 0.2.0-alpha.15 | 37.748 | 51.418 | 62.701 | 1,417.864 |

#### Navigation · 1,024 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 38.814 | 48.134 | 51.061 | 1,291.857 |
| Vessel 0.2.0-alpha.15 | 43.804 | 53.324 | 54.931 | 1,459.241 |

#### First of 256 routes

32 clients on the same computer. Each round used 1,024 warmups and 8,192 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.512 | 1.191 | 1.603 | 50,528 | 40.041 | 357.8 |
| Vessel 0.2.0-alpha.15 | 0.510 | 1.112 | 1.598 | 51,017 | 39.000 | 346.0 |

#### Last of 256 routes

32 clients on the same computer. Each round used 1,024 warmups and 8,192 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.489 | 1.070 | 1.517 | 53,800 | 37.552 | 354.6 |
| Vessel 0.2.0-alpha.15 | 0.500 | 1.122 | 1.520 | 51,846 | 38.181 | 341.2 |

#### Form submission and 303 response

16 clients on the same computer. Each round used 512 warmups and 4,096 checked requests for each release. Both responses returned HTTP 303.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.474 | 1.193 | 1.753 | 24,924 | 72.893 | 358.0 |
| Vessel 0.2.0-alpha.15 | 0.458 | 1.202 | 1.872 | 25,550 | 70.892 | 347.9 |

#### Cached navigation · 8 KiB gzip

32 clients on the same computer. Each round used 512 warmups and 4,096 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.609 | 1.327 | 2.041 | 42,066 | 43.316 | 363.7 |
| Vessel 0.2.0-alpha.15 | 0.588 | 1.329 | 1.861 | 44,362 | 44.948 | 361.3 |

#### Cached navigation · 64 KiB gzip

32 clients on the same computer. Each round used 512 warmups and 2,048 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.672 | 1.438 | 1.900 | 40,711 | 47.804 | 348.3 |
| Vessel 0.2.0-alpha.15 | 0.670 | 1.437 | 2.242 | 39,871 | 48.020 | 351.1 |

#### Cached navigation · 64 KiB plain

32 clients on the same computer. Each round used 512 warmups and 2,048 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 2.522 | 3.983 | 5.110 | 11,770 | 149.263 | 336.4 |
| Vessel 0.2.0-alpha.15 | 2.396 | 3.823 | 4.803 | 12,088 | 142.948 | 351.8 |

#### Render a page · 64 KiB plain

16 clients on the same computer. Each round used 128 warmups and 1,024 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 2.070 | 3.005 | 3.758 | 7,228 | 205.517 | 369.3 |
| Vessel 0.2.0-alpha.15 | 2.079 | 3.237 | 4.078 | 7,126 | 209.420 | 348.3 |

#### Render a page · 256 KiB plain

16 clients on the same computer. Each round used 64 warmups and 512 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 6.934 | 8.976 | 10.326 | 2,205 | 649.862 | 339.8 |
| Vessel 0.2.0-alpha.15 | 6.982 | 9.698 | 11.520 | 2,160 | 666.713 | 328.5 |

#### Render a page · 256 KiB gzip

16 clients on the same computer. Each round used 64 warmups and 512 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 4.843 | 7.943 | 9.427 | 3,110 | 905.773 | 349.5 |
| Vessel 0.2.0-alpha.15 | 4.456 | 7.755 | 8.669 | 3,266 | 874.061 | 363.2 |

#### Static file · 256 KiB

16 clients on the same computer. Each round used 64 warmups and 512 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.778 | 1.938 | 2.823 | 14,927 | 51.120 | 341.1 |
| Vessel 0.2.0-alpha.15 | 0.802 | 2.054 | 2.950 | 13,867 | 50.310 | 325.3 |

#### Repeat file request · 256 KiB

16 clients on the same computer. Each round used 64 warmups and 512 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 0.779 | 1.849 | 2.677 | 14,556 | 51.004 | 292.7 |
| Vessel 0.2.0-alpha.15 | 0.809 | 1.986 | 2.830 | 14,234 | 50.357 | 294.8 |

#### Static file · 4 MiB

8 clients on the same computer. Each round used 16 warmups and 128 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.18 | 27.668 | 33.857 | 36.232 | 258 | 7,741.037 | 329.0 |
| Vessel 0.2.0-alpha.15 | 28.371 | 34.104 | 35.736 | 258 | 7,739.979 | 345.1 |

[Download alpha.18 measurements on macOS (JSON)](https://vesseljs.com/benchmarks-alpha-18.json)

[How we ran Vessel](https://vesseljs.com/benchmarks#server-modes) or [see the earlier follow-up](https://vesseljs.com/benchmarks#alpha-17).

### When 256 clients connect at once

In a separate macOS test, 20 of 20 launches had warmup failures at 256 clients. Vessel alpha.18 returned 7,476 HTTP 502 responses in 40,960 warmup attempts (18.3%). All of them came on new connections. The seven other framework configurations completed the same test without errors.

We opened fresh connections at each client count. Each row covers 40,960 warmup attempts and 409,600 timed attempts, with no retries. The last column shows the median p95 across launches for successful timed requests.

After each 256-client test we opened 32 fresh connections to check recovery. We counted 0 failures in 40,960 attempts. The load generator and server shared one Apple M4 Pro. The [homepage comparison](https://vesseljs.com/benchmarks#latest-results) used 32 clients in a Linux virtual machine.

[Download results for all 10 configurations (JSON)](https://vesseljs.com/benchmarks-stress-18.json)

| Clients | Warmup failures | Timed failures | p95 (ms) |
| --- | --- | --- | --- |
| 32 | 0 | 0 | 1.69 |
| 64 | 0 | 0 | 3.26 |
| 128 | 0 | 0 | 5.45 |
| 256 | 7,476 | 0 | 9.94 |

We repeated the connection check in 16 pairs of fresh Vessel launches on the same Mac. Opening all 256 connections at once produced 1,975 failures in 4,096 first requests. Opening them in groups of 32 produced 0 failures in the same number of requests. Both groups then sent seven waves of 256 concurrent requests, with 0 failures in 57,344 attempts. This test does not establish a production connection limit.

## In the browser

Alpha.18 · A first visit in Chrome on macOS

### Initial JavaScript

Size of external scripts on the first page load, compressed with gzip.

| Framework | Version | kB |
| --- | --- | --- |
| SvelteKit | 3.7.0 | 38.4 |
| Vessel | 0.2.0-alpha.18 | 73.9 |
| Astro + React | 7.5.3 | 75.1 |
| Nuxt | 4.7.1 | 80.6 |
| React Router | 8.5.5 | 112.8 |
| TanStack Start | 1.170.3 | 118.6 |
| Next.js App Router | 16.5.3 | 140.9 |

### First click after startup

Time from starting the server until a click changes the counter.

| Framework | Version | ms |
| --- | --- | --- |
| SvelteKit | 3.7.0 | 116.3 |
| TanStack Start | 1.170.3 | 148.6 |
| React Router | 8.5.5 | 162.9 |
| Nuxt | 4.7.1 | 167.3 |
| Astro + React | 7.5.3 | 176.8 |
| Vessel | 0.2.0-alpha.18 | 268.1 |
| Next.js App Router | 16.5.3 | 359.5 |

### Opening a page on a running server

#### First contentful paint

Time until the browser first shows text or an image.

| Framework | Version | ms |
| --- | --- | --- |
| Astro + React | 7.5.3 | 40.0 |
| Vessel | 0.2.0-alpha.18 | 44.0 |
| TanStack Start | 1.170.3 | 44.0 |
| SvelteKit | 3.7.0 | 44.0 |
| React Router | 8.5.5 | 46.0 |
| Next.js App Router | 16.5.3 | 48.0 |
| Nuxt | 4.7.1 | 48.0 |

#### First click on a running server

Time from opening the page until a click changes the counter.

| Framework | Version | ms |
| --- | --- | --- |
| Next.js App Router | 16.5.3 | 60.2 |
| Astro + React | 7.5.3 | 60.6 |
| SvelteKit | 3.7.0 | 61.1 |
| Vessel | 0.2.0-alpha.18 | 64.6 |
| React Router | 8.5.5 | 65.3 |
| TanStack Start | 1.170.3 | 71.1 |
| Nuxt | 4.7.1 | 77.2 |

We opened the page in a new browser session each time. [See more macOS tests](https://vesseljs.com/benchmarks#alpha-18).

### How much JavaScript does a form need?

In a separate test on alpha.15, we built a page with a Save button, then added a React counter.

#### Save button only

External JavaScript sent for a standard HTML form.

| Framework | Version | B |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 0 |
| Next.js App Router | 16.5.3 | 136,735 |

#### Save button and counter

External JavaScript sent after adding an interactive React counter.

| Framework | Version | B |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 70,447 |
| Next.js App Router | 16.5.3 | 137,040 |

These charts count the script bytes that Chrome received. [Try the HTML form](https://vesseljs.com/data#forms) or [add one interactive component](https://vesseljs.com/rendering#islands).

### See the form tests with and without JavaScript

Vessel `0.2.0-alpha.15` sent zero bytes of JavaScript for a record page with a native Save form. Adding a React counter brought the external scripts to 70,447 bytes, 48.6% less than Next.js App Router `16.5.3` on the same page. All three Vessel servers delivered the same script sizes.

Both apps read a cookie, query SQLite and handle a native POST to the same endpoint. Each visit saved and removed a record, checked both redirects and clicked the counter when scripting was enabled. Server Actions are outside this comparison.

| Page | Framework | External JS (B) | Inline (B) | HTML (B) |
| --- | --- | --- | --- | --- |
| Save button only | Vessel 0.2.0-alpha.15 | 0 | 0 | 398 |
| Save button only | Next.js 16.5.3 | 136,735 | 3,935 | 4,960 |
| Save button and counter | Vessel 0.2.0-alpha.15 | 70,447 | 27 | 795 |
| Save button and counter | Next.js 16.5.3 | 137,040 | 4,218 | 5,360 |

External scripts use compressed response sizes. Uncompressed HTML includes the inline bytes.

We made 48 visits in fresh Chrome 159 contexts across two runs. Each page and server had six visits with scripting enabled and six with it disabled. All forms worked in both cases. [Try an HTML-only form](https://vesseljs.com/data#forms) or [hydrate a single control](https://vesseljs.com/rendering#islands).

## Development and builds

Alpha.18 · The same 100-page app on macOS

### Production build time

Time to build the app after installing dependencies.

| Framework | Version | s |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.18 | 1.346 |
| SvelteKit | 3.7.0 | 3.604 |
| React Router | 8.5.5 | 4.093 |
| Astro + React | 7.5.3 | 4.850 |
| TanStack Start | 1.170.3 | 4.856 |
| Next.js App Router | 16.5.3 | 5.350 |
| Nuxt | 4.7.1 | 6.010 |

### Production build size

Size of the output folder for the same 100-page app on macOS.

| Framework | Version | MB |
| --- | --- | --- |
| React Router | 8.5.5 | 0.54 |
| Vessel | 0.2.0-alpha.18 | 0.59 |
| Astro + React | 7.5.3 | 1.01 |
| TanStack Start | 1.170.3 | 1.67 |
| SvelteKit | 3.7.0 | 1.83 |
| Nuxt | 4.7.1 | 1.96 |
| Next.js App Router | 16.5.3 | 10.09 |

Each framework bundles different dependencies. [Compare installed sizes on alpha.15](https://vesseljs.com/benchmarks#sizes).

### Development server startup

Time from starting the development server until the counter responds.

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.18 | 1,233.6 |
| SvelteKit | 3.7.0 | 2,483.3 |
| React Router | 8.5.5 | 2,600.7 |
| Next.js App Router | 16.5.3 | 3,691.0 |
| TanStack Start | 1.170.3 | 3,942.3 |
| Astro + React | 7.5.3 | 4,364.4 |
| Nuxt | 4.7.1 | 4,626.1 |

### Time to see an edit

Time from saving a change to seeing it in the browser.

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.18 | 26.6 |
| Next.js App Router | 16.5.3 | 43.1 |
| Astro + React | 7.5.3 | 43.4 |
| TanStack Start | 1.170.3 | 43.6 |
| React Router | 8.5.5 | 59.5 |

The edit chart includes only complete runs that kept the counter and search filter intact. [See the checks](https://vesseljs.com/benchmarks#dev-18).

### Development startup and edits

Each launch starts from a clean project with dependencies installed. Startup includes the first working click in Chrome. Edit time runs from saving a heading to seeing its replacement after two animation frames.

We made up to 10 edits per launch. We calculated the median edit time for each launch, then took the median across 12 launches. Ranking requires a clean shutdown every time and all 120 edits to keep the page, counter and search filter intact. Startup requires all 12 clicks.

SvelteKit kept state on 0 of 120 edits. We left its edit time unranked (state reset in 12 launches).

Nuxt kept state on 120 of 120 edits. We left its edit time unranked (shutdown check failed in 1 launch). The test runner hit an operating system permission error during cleanup after recording the edits.

[Download the alpha.18 development measurements (JSON)](https://vesseljs.com/benchmarks-dev-18.json)

| Configuration | Startup (ms) | Edit (ms) | Kept state |
| --- | --- | --- | --- |
| Vessel v0.2.0-alpha.18 | 1,233.6 | 26.6 | 120 / 120 |
| Vessel v0.2.0-alpha.15 | 1,665.2 | 26.4 | 120 / 120 |
| Next.js App Router v16.5.3 | 3,691.0 | 43.1 | 120 / 120 |
| Next.js Pages Router v16.5.3 | 3,257.5 | 42.4 | 120 / 120 |
| React Router v8.5.5 | 2,600.7 | 59.5 | 120 / 120 |
| TanStack Start v1.170.3 | 3,942.3 | 43.6 | 120 / 120 |
| Astro + React v7.5.3 | 4,364.4 | 43.4 | 120 / 120 |
| SvelteKit v3.7.0 | 2,483.3 | Incomplete | 0 / 120 |
| Nuxt v4.7.1 | 4,626.1 | Incomplete | 120 / 120 |

## Cloud performance

Alpha.15 · AWS and Google Cloud

We tested the catalog on 30 pairs of machines. In each pair, one served the app and the other sent requests from 32 clients in the same cloud zone.

### Median response time

The middle response time for a page served in the cloud.

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 5.78 |
| TanStack Start | 1.170.3 | 12.57 |
| Next.js Pages Router | 16.5.3 | 20.86 |
| React Router | 8.5.5 | 33.61 |
| Next.js App Router | 16.5.3 | 57.82 |

### 95th percentile response time

The time by which 95% of requests finished in a test round.

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 11.03 |
| TanStack Start | 1.170.3 | 18.42 |
| Next.js Pages Router | 16.5.3 | 30.41 |
| React Router | 8.5.5 | 46.57 |
| Next.js App Router | 16.5.3 | 62.73 |

Each chart shows the median across machine pairs. Each pair counts equally. [See the calculation](https://vesseljs.com/benchmarks#cloud-method).

### Compare providers and server types

Across pairs, Vessel alpha.15 reduced median response time by 90.2% compared with Next.js App Router and 83.0% compared with React Router. These percentages compare the servers within each round.

#### React servers

30 pairs · 12 rounds · 60 seconds per server per round

| Server | p50 ms | p95 ms | p99 ms | Req/s |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.15 | 5.778 | 11.025 | 12.627 | 5,033 |
| Next.js App Router 16.5.3 | 57.821 | 62.733 | 77.097 | 551 |
| Next.js Pages Router 16.5.3 | 20.864 | 30.409 | 44.283 | 1,425 |
| TanStack Start 1.170.3 | 12.572 | 18.423 | 26.291 | 2,376 |
| React Router Node 8.5.5 | 33.607 | 46.570 | 67.665 | 912 |

#### Additional frameworks

30 pairs · 6 rounds · 10 seconds per server per round

| Server | p50 ms | p95 ms | p99 ms | Req/s |
| --- | --- | --- | --- | --- |
| Astro + React 7.5.3 | 20.103 | 22.627 | 28.595 | 1,554 |
| SvelteKit 3.7.0 | 9.581 | 17.491 | 20.937 | 3,037 |
| Nuxt 4.7.1 | 56.575 | 76.687 | 80.242 | 553 |

#### Vessel by release

30 pairs · 4 rounds · 10 seconds per server per round

| Server | p50 ms | p95 ms | p99 ms | Req/s |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.15 | 5.894 | 11.254 | 12.894 | 4,971 |
| Vessel 0.2.0-alpha.14 | 6.105 | 11.651 | 13.423 | 4,810 |

[Download anonymous cloud results (JSON)](https://vesseljs.com/benchmark-cloud.json)

### Cloud setup and calculations

We chose these comparisons after collecting the data. The original study tested a different server configuration. Its pass criterion does not apply here. We ran both Next.js routers, TanStack Start and React Router with the Node adapter.

We used 30 server and load generator pairs, 17 on AWS and 13 on Google Cloud. Each pair had a four-vCPU application server and a separate load generator in the same zone. Hosts may share physical infrastructure. Each pair completed 12 matched rounds across two boots on one day, with 30 seconds of warmup followed by 60 seconds of measurement per server.

The React comparison includes 267,261,677 checked responses with 0 errors across the five configurations shown. We kept all 16 timing warnings across 5 pairs. These blocks differed by more than 20% in p50 between their first and last ten seconds.

For each round we divide Vessel’s p50 by the other server’s p50, subtract that ratio from one and express it as a percentage. We take the median across rounds for each pair, then across pairs. A ratio of the displayed time medians can give a different answer.

The bounds use the eighth and twenty-third ordered changes among 30 pairs. For smaller groups, we show the observed range. Groups overlap. Each pair counts once within a group, regardless of request volume.

The other frameworks ran separately for 6 rounds. That comparison has no matched Vessel result. We tested alpha.15 against alpha.14 over 4 rounds. Both shorter tests used a five-second warmup and ten measured seconds per server.

## Vessel releases

Package sizes and changes between versions

### npm downloads through alpha.18

The `vessel-react` archive for 0.2.0-alpha.18 is 74,938 bytes smaller than alpha.15 (8.2%). These are the compressed files on npm, before installing dependencies.

The generator creates the app. These downloads exclude dependencies. Browser JavaScript is measured separately.

| Release | SDK (bytes) | Generator (bytes) |
| --- | --- | --- |
| 0.2.0-alpha.18 | 837,453 | 80,292 |
| 0.2.0-alpha.17 | 882,674 | 80,089 |
| 0.2.0-alpha.16 | 912,554 | 80,085 |
| 0.2.0-alpha.15 | 912,391 | 80,085 |

### Alpha.17 on Linux

With 32 clients, Vessel’s median response time was 1.122 ms. Next.js App Router took 20.852 ms. We took the median time in each round, then the median across 12 rounds on Linux.

Vessel had a lower median response time than Next.js App Router in 12 of 12 rounds. The within-round reduction ranged from 91.2% to 95.2%. These are repeated runs on one machine.

Alpha.17 had a lower median response time than alpha.15 in 7 of 12 rounds. Across paired rounds, the median change was 2.7% lower. Individual results ranged from 61.2% higher to 37.0% lower.

The server and the program sending requests shared a Linux virtual machine on an Apple M4 Pro (ARM64). Each round started with 1,024 warmup requests per server, followed by 10,000 measured requests. All 4,320,000 measured responses across these Linux tests passed validation.

The [cloud study](https://vesseljs.com/benchmarks#cloud) tested alpha.15 on separate servers and clients.

#### Render a page

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 1.122 | 2.356 | 3.641 | 23,319 | 75.500 | 240.3 |
| Next.js App Router 16.5.3 | 20.852 | 30.962 | 44.454 | 1,462 | 934.000 | 401.6 |
| Next.js Pages Router 16.5.3 | 6.450 | 11.854 | 17.887 | 4,384 | 323.500 | 340.1 |
| TanStack Start 1.170.3 | 2.923 | 5.686 | 7.899 | 9,141 | 158.500 | 253.9 |
| React Router Node 8.5.5 | 11.685 | 20.470 | 27.733 | 2,476 | 523.500 | 304.4 |
| Vessel 0.2.0-alpha.15 | 1.200 | 2.707 | 3.625 | 22,303 | 75.500 | 237.8 |
| Astro + React 7.5.3 | 5.537 | 8.865 | 14.035 | 5,258 | 262.500 | 264.6 |
| SvelteKit 3.7.0 | 2.018 | 4.297 | 7.567 | 12,774 | 117.000 | 237.1 |
| Nuxt 4.7.1 | 19.203 | 29.564 | 35.654 | 1,555 | 1,009.000 | 299.2 |

#### Render a page · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.145 | 0.222 | 0.306 | 5,926 | 108.500 | 220.4 |
| Next.js App Router 16.5.3 | 1.153 | 2.541 | 4.145 | 704 | 1,538.000 | 354.4 |
| Next.js Pages Router 16.5.3 | 0.250 | 0.508 | 1.602 | 3,105 | 348.000 | 328.1 |
| TanStack Start 1.170.3 | 0.180 | 0.380 | 0.956 | 4,109 | 224.000 | 240.3 |
| React Router Node 8.5.5 | 0.486 | 1.055 | 1.811 | 1,668 | 621.000 | 233.1 |
| Vessel 0.2.0-alpha.15 | 0.167 | 0.284 | 0.451 | 4,974 | 137.500 | 220.2 |
| Astro + React 7.5.3 | 0.328 | 0.616 | 1.211 | 2,409 | 345.000 | 253.0 |
| SvelteKit 3.7.0 | 0.135 | 0.265 | 0.585 | 5,515 | 157.000 | 227.2 |
| Nuxt 4.7.1 | 0.791 | 1.902 | 3.832 | 987 | 1,294.500 | 292.0 |

#### Call a JSON API

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.822 | 1.930 | 2.976 | 30,864 | 60.500 | 237.2 |
| Next.js App Router 16.5.3 | 3.901 | 7.265 | 10.447 | 7,149 | 179.500 | 379.9 |
| Next.js Pages Router 16.5.3 | 2.036 | 3.917 | 5.350 | 13,691 | 95.000 | 322.5 |
| TanStack Start 1.170.3 | 0.779 | 2.289 | 4.168 | 30,351 | 49.500 | 242.4 |
| React Router Node 8.5.5 | 3.297 | 4.864 | 7.186 | 8,983 | 122.500 | 239.7 |
| Vessel 0.2.0-alpha.15 | 0.805 | 2.026 | 3.570 | 30,502 | 61.500 | 238.1 |
| Astro + React 7.5.3 | 1.964 | 3.675 | 5.574 | 14,452 | 106.000 | 254.6 |
| SvelteKit 3.7.0 | 0.864 | 2.506 | 3.901 | 27,479 | 55.000 | 226.3 |
| Nuxt 4.7.1 | 0.538 | 1.266 | 2.352 | 52,423 | 26.000 | 259.6 |

#### Serve a small SVG

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.162 | 0.541 | 0.868 | 135,407 | 5.000 | 217.3 |
| Next.js App Router 16.5.3 | 2.146 | 3.470 | 4.556 | 14,186 | 122.500 | 354.1 |
| Next.js Pages Router 16.5.3 | 2.178 | 3.486 | 4.335 | 13,918 | 126.500 | 304.8 |
| TanStack Start 1.170.3 | 0.908 | 1.557 | 2.356 | 31,607 | 57.000 | 226.1 |
| React Router Node 8.5.5 | 0.255 | 0.864 | 1.653 | 89,961 | 13.000 | 193.4 |
| Vessel 0.2.0-alpha.15 | 0.181 | 0.731 | 1.445 | 116,951 | 5.000 | 216.5 |
| Astro + React 7.5.3 | 1.931 | 2.734 | 3.935 | 16,054 | 112.500 | 251.7 |
| SvelteKit 3.7.0 | 0.544 | 0.967 | 1.548 | 53,501 | 35.000 | 221.7 |
| Nuxt 4.7.1 | 1.048 | 2.206 | 3.825 | 26,742 | 58.000 | 212.7 |

[Download alpha.17 measurements on Linux (JSON)](https://vesseljs.com/benchmarks-linux-17.json)

### Alpha.17 on macOS

The tables show alpha.17, alpha.15 and seven other configurations over 12 rounds on one Apple M4 Pro (2026-12-26 UTC). The [30-pair cloud study](https://vesseljs.com/benchmarks#cloud) tested alpha.15.

In the shop test with signed-in users, alpha.17 recorded 5.3% lower median response time (7 of 12 rounds faster) compared with alpha.15. On the in-memory catalog it recorded 5.4% lower median response time (8 of 12 rounds faster). Each figure is the median percentage change within matched rounds at 32 clients.

The npm archive for `vessel-react` went from 912,391 to 882,674 bytes.

Each follow-up includes its own alpha.15 measurements. Compare releases within a session. Machine conditions can change between sessions.

#### Render a page

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.916 | 2.043 | 2.832 | 28,129 | 62.771 | 252.0 |
| Next.js App Router 16.5.3 | 17.369 | 22.635 | 31.655 | 1,762 | 771.866 | 423.3 |
| Next.js Pages Router 16.5.3 | 5.274 | 8.759 | 12.010 | 5,610 | 257.157 | 353.2 |
| TanStack Start 1.170.3 | 2.658 | 5.214 | 7.193 | 10,489 | 139.212 | 262.2 |
| React Router Node 8.5.5 | 9.528 | 15.915 | 20.746 | 3,129 | 410.551 | 309.7 |
| Vessel 0.2.0-alpha.15 | 1.004 | 2.335 | 3.743 | 25,559 | 67.149 | 255.8 |
| Astro + React 7.5.3 | 4.419 | 7.256 | 9.291 | 6,897 | 198.721 | 283.0 |
| SvelteKit 3.7.0 | 1.789 | 3.866 | 5.713 | 14,411 | 103.272 | 254.1 |
| Nuxt 4.7.1 | 15.045 | 20.340 | 25.615 | 2,043 | 767.860 | 371.2 |

#### Call a JSON API

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.651 | 1.618 | 2.634 | 38,633 | 54.229 | 243.2 |
| Next.js App Router 16.5.3 | 3.242 | 5.860 | 8.079 | 8,720 | 150.190 | 381.9 |
| Next.js Pages Router 16.5.3 | 1.759 | 3.726 | 4.884 | 15,227 | 90.937 | 324.0 |
| TanStack Start 1.170.3 | 0.743 | 1.953 | 2.966 | 33,841 | 43.514 | 246.5 |
| React Router Node 8.5.5 | 2.920 | 4.103 | 6.338 | 10,350 | 109.902 | 226.4 |
| Vessel 0.2.0-alpha.15 | 0.725 | 1.776 | 2.544 | 35,479 | 53.425 | 242.6 |
| Astro + React 7.5.3 | 1.660 | 3.168 | 4.180 | 17,094 | 88.148 | 256.1 |
| SvelteKit 3.7.0 | 0.822 | 2.375 | 3.699 | 28,855 | 54.098 | 244.1 |
| Nuxt 4.7.1 | 0.617 | 1.366 | 2.025 | 44,349 | 24.793 | 257.8 |

#### Browse and save records

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 3.222 | 10.412 | 13.078 | 7,272 | 170.913 | 248.6 |
| Next.js App Router 16.5.3 | 24.985 | 34.041 | 41.852 | 1,631 | 760.066 | 384.4 |
| Next.js Pages Router 16.5.3 | 12.126 | 19.229 | 26.710 | 2,472 | 458.818 | 332.4 |
| TanStack Start 1.170.3 | 6.555 | 10.507 | 15.429 | 4,543 | 258.691 | 254.2 |
| React Router Node 8.5.5 | 8.246 | 13.877 | 21.064 | 3,463 | 315.492 | 249.2 |
| Vessel 0.2.0-alpha.15 | 3.420 | 11.507 | 14.716 | 6,472 | 177.329 | 248.3 |
| Astro + React 7.5.3 | 9.179 | 15.385 | 19.748 | 3,272 | 346.663 | 277.0 |
| SvelteKit 3.7.0 | 4.305 | 7.360 | 10.644 | 6,828 | 190.855 | 253.0 |
| Nuxt 4.7.1 | 12.382 | 19.576 | 25.609 | 2,845 | 444.854 | 277.5 |

#### Open a record page

| Configuration | Page JS kB | HTML kB | Cold click ms |
| --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 73.789 | 0.897 | 279.064 |
| Next.js App Router 16.5.3 | 140.865 | 2.277 | 335.336 |
| Next.js Pages Router 16.5.3 | 125.526 | 1.095 | 294.678 |
| TanStack Start 1.170.3 | 118.583 | 1.147 | 147.723 |
| React Router Node 8.5.5 | 112.790 | 1.453 | 148.935 |
| Vessel 0.2.0-alpha.15 | 73.789 | 0.897 | 261.922 |
| Astro + React 7.5.3 | 75.085 | 3.237 | 179.179 |
| SvelteKit 3.7.0 | 38.424 | 1.076 | 114.818 |
| Nuxt 4.7.1 | 80.586 | 1.106 | 165.771 |

#### Open a page on a running server

| Configuration | First click ms | FCP ms |
| --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 64.026 | 48.000 |
| Next.js App Router 16.5.3 | 60.888 | 46.000 |
| Next.js Pages Router 16.5.3 | 49.081 | 54.000 |
| TanStack Start 1.170.3 | 66.296 | 40.000 |
| React Router Node 8.5.5 | 63.033 | 40.000 |
| Vessel 0.2.0-alpha.15 | 65.779 | 48.000 |
| Astro + React 7.5.3 | 60.576 | 42.000 |
| SvelteKit 3.7.0 | 61.708 | 44.000 |
| Nuxt 4.7.1 | 79.656 | 48.000 |

#### Build for production

| Configuration | Seconds | Output MB |
| --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 1.259 | 0.587 |
| Next.js App Router 16.5.3 | 5.743 | 10.093 |
| Next.js Pages Router 16.5.3 | 5.391 | 10.156 |
| TanStack Start 1.170.3 | 4.644 | 1.674 |
| React Router Node 8.5.5 | 4.236 | 0.538 |
| Vessel 0.2.0-alpha.15 | 1.991 | 0.587 |
| Astro + React 7.5.3 | 4.586 | 1.006 |
| SvelteKit 3.7.0 | 3.743 | 1.832 |
| Nuxt 4.7.1 | 6.118 | 1.963 |

#### Rebuild after an edit

| Configuration | Seconds |
| --- | --- |
| Vessel 0.2.0-alpha.17 | 0.674 |
| Next.js App Router 16.5.3 | 2.209 |
| Next.js Pages Router 16.5.3 | 1.774 |
| TanStack Start 1.170.3 | 2.109 |
| React Router Node 8.5.5 | 1.612 |
| Vessel 0.2.0-alpha.15 | 0.674 |
| Astro + React 7.5.3 | 0.718 |
| SvelteKit 3.7.0 | 1.640 |
| Nuxt 4.7.1 | 2.978 |

#### Render a page · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.086 | 0.158 | 0.334 | 9,036 | 79.005 | 245.6 |
| Next.js App Router 16.5.3 | 0.890 | 1.651 | 2.662 | 980 | 1,048.941 | 390.1 |
| Next.js Pages Router 16.5.3 | 0.224 | 0.396 | 1.115 | 3,677 | 288.697 | 332.9 |
| TanStack Start 1.170.3 | 0.129 | 0.246 | 0.445 | 6,015 | 151.810 | 236.0 |
| React Router Node 8.5.5 | 0.388 | 0.720 | 1.210 | 2,171 | 466.690 | 227.6 |
| Vessel 0.2.0-alpha.15 | 0.089 | 0.157 | 0.309 | 8,904 | 80.320 | 246.1 |
| Astro + React 7.5.3 | 0.204 | 0.391 | 0.802 | 3,759 | 241.015 | 256.8 |
| SvelteKit 3.7.0 | 0.102 | 0.199 | 0.331 | 7,342 | 122.983 | 246.3 |
| Nuxt 4.7.1 | 0.589 | 1.216 | 2.685 | 1,398 | 875.466 | 256.4 |

#### Call a JSON API · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.075 | 0.128 | 0.211 | 11,274 | 63.407 | 247.9 |
| Next.js App Router 16.5.3 | 0.160 | 0.279 | 0.511 | 5,375 | 188.498 | 405.8 |
| Next.js Pages Router 16.5.3 | 0.103 | 0.197 | 0.323 | 7,871 | 105.287 | 341.0 |
| TanStack Start 1.170.3 | 0.060 | 0.105 | 0.153 | 13,439 | 50.560 | 249.8 |
| React Router Node 8.5.5 | 0.127 | 0.191 | 0.293 | 7,036 | 119.834 | 232.8 |
| Vessel 0.2.0-alpha.15 | 0.076 | 0.141 | 0.274 | 10,497 | 63.975 | 250.5 |
| Astro + React 7.5.3 | 0.097 | 0.163 | 0.260 | 8,526 | 99.161 | 267.5 |
| SvelteKit 3.7.0 | 0.064 | 0.119 | 0.216 | 12,240 | 60.468 | 241.7 |
| Nuxt 4.7.1 | 0.055 | 0.089 | 0.126 | 15,106 | 31.922 | 267.1 |

#### Browse and save records · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.199 | 0.383 | 0.668 | 4,170 | 195.949 | 221.7 |
| Next.js App Router 16.5.3 | 1.064 | 2.017 | 2.843 | 872 | 1,098.182 | 355.5 |
| Next.js Pages Router 16.5.3 | 0.487 | 0.862 | 1.329 | 1,797 | 512.930 | 300.7 |
| TanStack Start 1.170.3 | 0.281 | 0.562 | 0.812 | 3,063 | 281.625 | 236.0 |
| React Router Node 8.5.5 | 0.338 | 0.680 | 1.042 | 2,493 | 331.647 | 230.2 |
| Vessel 0.2.0-alpha.15 | 0.197 | 0.381 | 0.648 | 4,223 | 192.450 | 230.5 |
| Astro + React 7.5.3 | 0.389 | 0.756 | 1.040 | 2,247 | 389.025 | 246.8 |
| SvelteKit 3.7.0 | 0.182 | 0.399 | 0.775 | 4,382 | 201.526 | 232.4 |
| Nuxt 4.7.1 | 0.530 | 1.164 | 2.204 | 1,611 | 582.640 | 254.3 |

#### Serve a small SVG · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.035 | 0.056 | 0.077 | 23,629 | 8.355 | 245.6 |
| Next.js App Router 16.5.3 | 0.119 | 0.188 | 0.306 | 7,431 | 131.315 | 394.0 |
| Next.js Pages Router 16.5.3 | 0.119 | 0.187 | 0.266 | 7,391 | 127.260 | 335.4 |
| TanStack Start 1.170.3 | 0.088 | 0.158 | 0.243 | 9,555 | 72.829 | 243.7 |
| React Router Node 8.5.5 | 0.045 | 0.076 | 0.105 | 18,811 | 22.624 | 228.0 |
| Vessel 0.2.0-alpha.15 | 0.036 | 0.063 | 0.102 | 22,489 | 8.642 | 244.5 |
| Astro + React 7.5.3 | 0.116 | 0.184 | 0.250 | 7,641 | 114.120 | 258.6 |
| SvelteKit 3.7.0 | 0.084 | 0.143 | 0.220 | 9,987 | 64.792 | 242.2 |
| Nuxt 4.7.1 | 0.092 | 0.147 | 0.207 | 9,560 | 76.095 | 257.9 |

#### Serve a small SVG

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.293 | 0.832 | 1.351 | 80,858 | 8.371 | 244.2 |
| Next.js App Router 16.5.3 | 1.542 | 2.926 | 3.791 | 18,240 | 130.685 | 396.5 |
| Next.js Pages Router 16.5.3 | 1.597 | 2.793 | 3.727 | 18,662 | 129.704 | 335.5 |
| TanStack Start 1.170.3 | 0.838 | 1.573 | 2.329 | 34,748 | 81.911 | 242.0 |
| React Router Node 8.5.5 | 0.380 | 0.957 | 1.469 | 66,897 | 17.363 | 223.3 |
| Vessel 0.2.0-alpha.15 | 0.303 | 0.906 | 1.529 | 77,924 | 8.489 | 243.4 |
| Astro + React 7.5.3 | 1.515 | 2.111 | 2.706 | 20,363 | 115.359 | 257.4 |
| SvelteKit 3.7.0 | 0.729 | 1.644 | 2.406 | 37,457 | 70.844 | 238.5 |
| Nuxt 4.7.1 | 0.944 | 1.884 | 2.680 | 29,908 | 80.564 | 254.0 |

#### Serve a large SVG

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.307 | 0.828 | 1.374 | 76,611 | 9.286 | 245.8 |
| Next.js App Router 16.5.3 | 1.606 | 2.895 | 3.838 | 18,405 | 127.085 | 391.2 |
| Next.js Pages Router 16.5.3 | 1.595 | 2.833 | 3.791 | 18,228 | 127.852 | 343.6 |
| TanStack Start 1.170.3 | 0.867 | 1.614 | 2.548 | 32,716 | 78.290 | 257.7 |
| React Router Node 8.5.5 | 0.383 | 0.888 | 1.410 | 68,142 | 16.837 | 259.9 |
| Vessel 0.2.0-alpha.15 | 0.338 | 0.982 | 1.605 | 70,658 | 9.446 | 243.7 |
| Astro + React 7.5.3 | 1.440 | 1.923 | 2.673 | 21,092 | 114.656 | 267.0 |
| SvelteKit 3.7.0 | 0.685 | 1.517 | 2.814 | 39,399 | 73.137 | 276.3 |
| Nuxt 4.7.1 | 0.945 | 2.024 | 2.830 | 29,133 | 80.293 | 270.6 |

#### Start the server

| Configuration | TCP ready ms | RSS MiB |
| --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 709.351 | 143.1 |
| Next.js App Router 16.5.3 | 426.387 | 119.3 |
| Next.js Pages Router 16.5.3 | 433.707 | 115.0 |
| TanStack Start 1.170.3 | 299.614 | 67.2 |
| React Router Node 8.5.5 | 373.826 | 80.8 |
| Vessel 0.2.0-alpha.15 | 705.938 | 143.1 |
| Astro + React 7.5.3 | 367.668 | 92.3 |
| SvelteKit 3.7.0 | 320.591 | 76.3 |
| Nuxt 4.7.1 | 326.515 | 73.9 |

#### Open the catalog

| Configuration | Page JS kB | HTML kB | Cold click ms |
| --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 73.789 | 0.896 | 250.107 |
| Next.js App Router 16.5.3 | 140.865 | 2.197 | 333.925 |
| Next.js Pages Router 16.5.3 | 125.516 | 1.093 | 285.977 |
| TanStack Start 1.170.3 | 118.583 | 1.134 | 147.362 |
| React Router Node 8.5.5 | 112.790 | 1.429 | 147.293 |
| Vessel 0.2.0-alpha.15 | 73.789 | 0.896 | 264.654 |
| Astro + React 7.5.3 | 75.085 | 3.240 | 170.262 |
| SvelteKit 3.7.0 | 38.424 | 1.069 | 122.670 |
| Nuxt 4.7.1 | 80.540 | 1.104 | 164.438 |

#### Rebuild without changes

| Configuration | Seconds |
| --- | --- |
| Vessel 0.2.0-alpha.17 | 0.582 |
| Next.js App Router 16.5.3 | 2.177 |
| Next.js Pages Router 16.5.3 | 1.887 |
| TanStack Start 1.170.3 | 1.876 |
| React Router Node 8.5.5 | 1.759 |
| Vessel 0.2.0-alpha.15 | 0.613 |
| Astro + React 7.5.3 | 0.939 |
| SvelteKit 3.7.0 | 1.935 |
| Nuxt 4.7.1 | 3.017 |

#### HTML · 8 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 1.562 | 3.225 | 4.296 | 86.081 |
| Vessel 0.2.0-alpha.15 | 1.586 | 3.236 | 4.486 | 91.590 |

#### HTML · 8 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 2.365 | 4.358 | 5.561 | 136.753 |
| Vessel 0.2.0-alpha.15 | 2.240 | 4.352 | 5.288 | 126.557 |

#### Navigation · 8 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 1.162 | 2.461 | 3.020 | 71.427 |
| Vessel 0.2.0-alpha.15 | 1.285 | 2.757 | 4.075 | 72.373 |

#### Navigation · 8 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 1.765 | 3.744 | 4.346 | 110.925 |
| Vessel 0.2.0-alpha.15 | 1.950 | 3.903 | 5.310 | 114.933 |

#### HTML · 128 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 6.163 | 8.342 | 9.738 | 240.023 |
| Vessel 0.2.0-alpha.15 | 6.702 | 8.809 | 10.146 | 246.612 |

#### HTML · 128 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 7.286 | 11.657 | 14.084 | 325.609 |
| Vessel 0.2.0-alpha.15 | 7.917 | 11.863 | 15.742 | 335.797 |

#### Navigation · 128 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 4.775 | 6.631 | 7.613 | 187.942 |
| Vessel 0.2.0-alpha.15 | 5.438 | 7.256 | 8.642 | 207.599 |

#### Navigation · 128 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 6.041 | 10.374 | 12.431 | 275.510 |
| Vessel 0.2.0-alpha.15 | 6.515 | 10.271 | 12.571 | 283.656 |

#### HTML · 1,024 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 38.769 | 46.947 | 62.665 | 1,434.813 |
| Vessel 0.2.0-alpha.15 | 43.012 | 53.635 | 70.376 | 1,563.129 |

#### HTML · 1,024 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 46.747 | 62.077 | 68.662 | 1,578.382 |
| Vessel 0.2.0-alpha.15 | 50.223 | 60.501 | 62.396 | 1,664.849 |

#### Navigation · 1,024 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 31.916 | 40.993 | 50.703 | 1,158.744 |
| Vessel 0.2.0-alpha.15 | 35.584 | 42.683 | 58.875 | 1,318.432 |

#### Navigation · 1,024 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 37.231 | 49.782 | 53.935 | 1,269.937 |
| Vessel 0.2.0-alpha.15 | 42.249 | 51.916 | 55.164 | 1,388.260 |

#### First of 256 routes

32 clients on the same computer. Each round used 1,024 warmups and 8,192 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.882 | 2.475 | 3.878 | 29,228 | 51.730 | 367.8 |
| Vessel 0.2.0-alpha.15 | 0.905 | 2.284 | 3.211 | 29,322 | 50.984 | 355.1 |

#### Last of 256 routes

32 clients on the same computer. Each round used 1,024 warmups and 8,192 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.867 | 2.388 | 3.736 | 29,606 | 47.901 | 333.0 |
| Vessel 0.2.0-alpha.15 | 0.875 | 2.234 | 3.305 | 29,934 | 48.106 | 336.7 |

#### Form submission and 303 response

16 clients on the same computer. Each round used 512 warmups and 4,096 checked requests for each release. Both responses returned HTTP 303.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 0.822 | 2.867 | 4.189 | 13,909 | 99.038 | 332.1 |
| Vessel 0.2.0-alpha.15 | 0.812 | 2.657 | 4.208 | 14,601 | 94.865 | 344.0 |

#### Cached navigation · 8 KiB gzip

32 clients on the same computer. Each round used 512 warmups and 4,096 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 1.033 | 2.840 | 4.520 | 24,305 | 57.755 | 347.3 |
| Vessel 0.2.0-alpha.15 | 1.010 | 2.704 | 4.080 | 25,035 | 57.371 | 338.0 |

#### Cached navigation · 64 KiB gzip

32 clients on the same computer. Each round used 512 warmups and 2,048 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 1.407 | 3.280 | 4.413 | 19,026 | 62.643 | 352.9 |
| Vessel 0.2.0-alpha.15 | 1.198 | 3.173 | 5.351 | 19,948 | 63.868 | 347.6 |

#### Cached navigation · 64 KiB plain

32 clients on the same computer. Each round used 512 warmups and 2,048 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 4.561 | 8.148 | 11.949 | 6,431 | 210.268 | 346.4 |
| Vessel 0.2.0-alpha.15 | 3.509 | 7.473 | 10.865 | 7,741 | 172.945 | 338.6 |

#### Render a page · 64 KiB plain

16 clients on the same computer. Each round used 128 warmups and 1,024 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 3.507 | 6.798 | 9.004 | 3,928 | 258.989 | 343.4 |
| Vessel 0.2.0-alpha.15 | 2.939 | 5.435 | 7.223 | 4,916 | 279.197 | 343.5 |

#### Render a page · 256 KiB plain

16 clients on the same computer. Each round used 64 warmups and 512 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 11.017 | 16.100 | 19.038 | 1,391 | 821.025 | 323.5 |
| Vessel 0.2.0-alpha.15 | 10.191 | 15.295 | 20.424 | 1,459 | 800.147 | 331.6 |

#### Render a page · 256 KiB gzip

16 clients on the same computer. Each round used 64 warmups and 512 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 7.253 | 13.618 | 16.096 | 1,960 | 1,150.407 | 369.7 |
| Vessel 0.2.0-alpha.15 | 7.170 | 12.744 | 16.167 | 2,087 | 1,117.878 | 363.8 |

#### Static file · 256 KiB

16 clients on the same computer. Each round used 64 warmups and 512 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 1.533 | 4.008 | 5.686 | 7,366 | 62.751 | 327.7 |
| Vessel 0.2.0-alpha.15 | 1.398 | 3.712 | 5.177 | 7,763 | 60.353 | 335.1 |

#### Repeat file request · 256 KiB

16 clients on the same computer. Each round used 64 warmups and 512 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 1.480 | 4.156 | 6.154 | 7,339 | 61.170 | 278.2 |
| Vessel 0.2.0-alpha.15 | 1.586 | 4.746 | 6.184 | 7,033 | 60.694 | 289.2 |

#### Static file · 4 MiB

8 clients on the same computer. Each round used 16 warmups and 128 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.17 | 46.213 | 74.058 | 78.195 | 152 | 8,915.080 | 343.7 |
| Vessel 0.2.0-alpha.15 | 50.936 | 78.630 | 87.738 | 140 | 9,239.414 | 326.4 |

[Download alpha.17 measurements on macOS (JSON)](https://vesseljs.com/benchmarks-alpha-17.json)

[How we ran Vessel](https://vesseljs.com/benchmarks#server-modes) or [see the earlier follow-up](https://vesseljs.com/benchmarks#alpha-16).

### Alpha.17 development startup and edits

Each launch starts from a clean project with dependencies installed. Startup includes the first working click in Chrome. Edit time runs from saving a heading to seeing its replacement after two animation frames.

We made up to 10 edits per launch. We calculated the median edit time for each launch, then took the median across 12 launches. Ranking requires a clean shutdown every time and all 120 edits to keep the page, counter and search filter intact. Startup requires all 12 clicks.

SvelteKit kept state on 0 of 110 edits. We left its edit time unranked (state reset in 11 launches, initial visit incomplete in 1 launch).

Nuxt kept state on 120 of 120 edits. We left its edit time unranked (shutdown check failed in 1 launch). The test runner hit an operating system permission error during cleanup after recording the edits.

[Download the alpha.17 development measurements (JSON)](https://vesseljs.com/benchmarks-dev-17.json)

| Configuration | Startup (ms) | Edit (ms) | Kept state |
| --- | --- | --- | --- |
| Vessel v0.2.0-alpha.17 | 1,200.8 | 27.4 | 120 / 120 |
| Vessel v0.2.0-alpha.15 | 1,807.6 | 27.3 | 120 / 120 |
| Next.js App Router v16.5.3 | 3,583.5 | 43.6 | 120 / 120 |
| Next.js Pages Router v16.5.3 | 3,186.1 | 43.4 | 120 / 120 |
| React Router v8.5.5 | 2,358.6 | 60.3 | 120 / 120 |
| TanStack Start v1.170.3 | 4,102.9 | 43.6 | 120 / 120 |
| Astro + React v7.5.3 | 4,393.6 | 44.2 | 120 / 120 |
| SvelteKit v3.7.0 | Incomplete | Incomplete | 0 / 110 |
| Nuxt v4.7.1 | 4,682.1 | Incomplete | 120 / 120 |

### Alpha.16 on macOS

The tables show alpha.16, alpha.15 and seven other configurations over 12 rounds on one Apple M4 Pro (2026-12-26 UTC). The [30-pair cloud study](https://vesseljs.com/benchmarks#cloud) tested alpha.15.

In the shop test with signed-in users, alpha.16 recorded 1.5% lower median response time (6 of 12 rounds faster) compared with alpha.15. On the in-memory catalog it recorded 8.8% lower median response time (9 of 12 rounds faster). Each figure is the median percentage change within matched rounds at 32 clients.

The npm archive for `vessel-react` went from 912,391 to 912,554 bytes.

Two synthetic users alternate requests for the same page in the list tests. The server bypasses shared caching and returns all records for the right user. HTML initially shows eight list items. These tests omit login services and databases.

#### Render a page

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 1.021 | 2.421 | 3.642 | 25,156 | 72.935 | 254.1 |
| Next.js App Router 16.5.3 | 17.945 | 22.721 | 29.608 | 1,742 | 780.380 | 421.6 |
| Next.js Pages Router 16.5.3 | 5.380 | 9.089 | 12.480 | 5,403 | 257.300 | 350.1 |
| TanStack Start 1.170.3 | 2.655 | 5.121 | 6.864 | 10,504 | 138.468 | 262.6 |
| React Router Node 8.5.5 | 9.630 | 15.513 | 21.191 | 3,058 | 422.793 | 310.2 |
| Vessel 0.2.0-alpha.15 | 1.200 | 3.133 | 4.728 | 21,222 | 71.775 | 251.5 |
| Astro + React 7.5.3 | 4.467 | 7.888 | 10.526 | 6,468 | 209.447 | 287.8 |
| SvelteKit 3.7.0 | 1.796 | 4.183 | 5.734 | 14,066 | 106.242 | 261.0 |
| Nuxt 4.7.1 | 15.873 | 22.522 | 30.991 | 1,933 | 813.856 | 528.0 |

#### Call a JSON API

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 0.691 | 1.747 | 2.724 | 37,097 | 54.247 | 238.8 |
| Next.js App Router 16.5.3 | 3.244 | 5.794 | 8.327 | 8,752 | 154.268 | 377.9 |
| Next.js Pages Router 16.5.3 | 1.717 | 3.504 | 4.720 | 15,364 | 88.980 | 324.9 |
| TanStack Start 1.170.3 | 0.766 | 2.186 | 3.108 | 31,770 | 43.478 | 244.6 |
| React Router Node 8.5.5 | 2.848 | 4.780 | 6.485 | 10,164 | 110.588 | 232.7 |
| Vessel 0.2.0-alpha.15 | 0.699 | 1.770 | 2.633 | 37,129 | 52.412 | 241.9 |
| Astro + React 7.5.3 | 1.740 | 3.411 | 4.495 | 16,488 | 91.007 | 254.5 |
| SvelteKit 3.7.0 | 0.829 | 2.338 | 3.963 | 29,251 | 50.965 | 240.8 |
| Nuxt 4.7.1 | 0.626 | 1.346 | 2.289 | 44,617 | 27.844 | 245.3 |

#### Browse and save records

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 3.113 | 10.172 | 12.207 | 7,393 | 166.405 | 248.2 |
| Next.js App Router 16.5.3 | 23.499 | 31.030 | 36.279 | 1,775 | 722.381 | 380.1 |
| Next.js Pages Router 16.5.3 | 10.808 | 14.962 | 22.525 | 2,832 | 406.630 | 353.4 |
| TanStack Start 1.170.3 | 5.603 | 8.426 | 12.586 | 5,166 | 226.302 | 255.5 |
| React Router Node 8.5.5 | 7.370 | 10.599 | 15.571 | 4,090 | 285.964 | 252.2 |
| Vessel 0.2.0-alpha.15 | 3.040 | 9.894 | 12.240 | 7,704 | 163.730 | 251.7 |
| Astro + React 7.5.3 | 8.377 | 13.980 | 16.881 | 3,536 | 326.782 | 275.6 |
| SvelteKit 3.7.0 | 3.972 | 6.740 | 8.941 | 7,398 | 176.378 | 255.7 |
| Nuxt 4.7.1 | 11.672 | 17.489 | 21.355 | 3,143 | 428.223 | 274.8 |

#### Open a record page

| Configuration | Page JS kB | HTML kB | Cold click ms |
| --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 73.789 | 0.897 | 260.218 |
| Next.js App Router 16.5.3 | 140.865 | 2.278 | 327.836 |
| Next.js Pages Router 16.5.3 | 125.526 | 1.095 | 280.849 |
| TanStack Start 1.170.3 | 118.583 | 1.149 | 137.702 |
| React Router Node 8.5.5 | 112.790 | 1.453 | 154.387 |
| Vessel 0.2.0-alpha.15 | 73.789 | 0.898 | 258.359 |
| Astro + React 7.5.3 | 75.085 | 3.236 | 178.921 |
| SvelteKit 3.7.0 | 38.424 | 1.076 | 125.065 |
| Nuxt 4.7.1 | 80.586 | 1.108 | 155.662 |

#### Open a page on a running server

| Configuration | First click ms | FCP ms |
| --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 57.429 | 28.000 |
| Next.js App Router 16.5.3 | 48.273 | 32.000 |
| Next.js Pages Router 16.5.3 | 42.019 | 36.000 |
| TanStack Start 1.170.3 | 61.880 | 34.000 |
| React Router Node 8.5.5 | 54.804 | 36.000 |
| Vessel 0.2.0-alpha.15 | 56.309 | 32.000 |
| Astro + React 7.5.3 | 45.930 | 30.000 |
| SvelteKit 3.7.0 | 47.353 | 32.000 |
| Nuxt 4.7.1 | 62.759 | 36.000 |

#### Build for production

| Configuration | Seconds | Output MB |
| --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 1.289 | 0.587 |
| Next.js App Router 16.5.3 | 6.226 | 10.093 |
| Next.js Pages Router 16.5.3 | 5.671 | 10.156 |
| TanStack Start 1.170.3 | 4.922 | 1.674 |
| React Router Node 8.5.5 | 4.585 | 0.538 |
| Vessel 0.2.0-alpha.15 | 1.765 | 0.587 |
| Astro + React 7.5.3 | 5.243 | 1.006 |
| SvelteKit 3.7.0 | 3.591 | 1.832 |
| Nuxt 4.7.1 | 6.779 | 1.963 |

#### Rebuild after an edit

| Configuration | Seconds |
| --- | --- |
| Vessel 0.2.0-alpha.16 | 0.775 |
| Next.js App Router 16.5.3 | 2.469 |
| Next.js Pages Router 16.5.3 | 1.996 |
| TanStack Start 1.170.3 | 2.503 |
| React Router Node 8.5.5 | 1.995 |
| Vessel 0.2.0-alpha.15 | 0.715 |
| Astro + React 7.5.3 | 0.799 |
| SvelteKit 3.7.0 | 1.961 |
| Nuxt 4.7.1 | 2.807 |

#### Render a page · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 0.094 | 0.161 | 0.300 | 8,516 | 83.518 | 246.0 |
| Next.js App Router 16.5.3 | 1.016 | 1.866 | 2.863 | 865 | 1,159.036 | 381.5 |
| Next.js Pages Router 16.5.3 | 0.251 | 0.494 | 1.110 | 3,202 | 324.918 | 333.9 |
| TanStack Start 1.170.3 | 0.154 | 0.282 | 0.611 | 5,189 | 170.909 | 235.3 |
| React Router Node 8.5.5 | 0.419 | 0.806 | 1.284 | 2,010 | 503.430 | 230.9 |
| Vessel 0.2.0-alpha.15 | 0.100 | 0.173 | 0.301 | 8,003 | 91.172 | 246.0 |
| Astro + React 7.5.3 | 0.239 | 0.473 | 0.945 | 3,187 | 282.544 | 262.7 |
| SvelteKit 3.7.0 | 0.120 | 0.251 | 0.444 | 6,186 | 136.140 | 240.6 |
| Nuxt 4.7.1 | 0.711 | 1.460 | 3.028 | 1,152 | 1,021.021 | 266.4 |

#### Call a JSON API · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 0.080 | 0.140 | 0.224 | 10,435 | 65.833 | 248.6 |
| Next.js App Router 16.5.3 | 0.163 | 0.313 | 0.576 | 4,886 | 203.640 | 408.1 |
| Next.js Pages Router 16.5.3 | 0.109 | 0.190 | 0.301 | 7,727 | 111.917 | 334.2 |
| TanStack Start 1.170.3 | 0.066 | 0.119 | 0.161 | 12,105 | 51.892 | 249.1 |
| React Router Node 8.5.5 | 0.143 | 0.260 | 0.370 | 5,724 | 131.172 | 241.8 |
| Vessel 0.2.0-alpha.15 | 0.081 | 0.138 | 0.232 | 10,320 | 67.689 | 247.6 |
| Astro + React 7.5.3 | 0.108 | 0.181 | 0.283 | 7,836 | 106.836 | 264.8 |
| SvelteKit 3.7.0 | 0.068 | 0.116 | 0.188 | 12,028 | 60.721 | 245.6 |
| Nuxt 4.7.1 | 0.058 | 0.097 | 0.137 | 14,400 | 34.567 | 243.5 |

#### Browse and save records · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 0.191 | 0.372 | 0.562 | 4,220 | 191.511 | 222.0 |
| Next.js App Router 16.5.3 | 0.929 | 1.617 | 2.419 | 1,049 | 975.947 | 355.4 |
| Next.js Pages Router 16.5.3 | 0.404 | 0.732 | 1.035 | 2,154 | 437.947 | 308.9 |
| TanStack Start 1.170.3 | 0.252 | 0.472 | 0.683 | 3,524 | 252.142 | 238.0 |
| React Router Node 8.5.5 | 0.313 | 0.574 | 0.793 | 2,893 | 306.813 | 232.7 |
| Vessel 0.2.0-alpha.15 | 0.179 | 0.342 | 0.583 | 4,794 | 177.187 | 232.8 |
| Astro + React 7.5.3 | 0.363 | 0.683 | 0.901 | 2,487 | 363.041 | 254.8 |
| SvelteKit 3.7.0 | 0.156 | 0.285 | 0.488 | 5,436 | 176.370 | 229.2 |
| Nuxt 4.7.1 | 0.461 | 0.922 | 1.878 | 1,939 | 521.377 | 249.7 |

#### Serve a small SVG · 1 client

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 0.038 | 0.064 | 0.086 | 21,961 | 9.284 | 243.3 |
| Next.js App Router 16.5.3 | 0.129 | 0.215 | 0.291 | 6,727 | 140.156 | 394.6 |
| Next.js Pages Router 16.5.3 | 0.134 | 0.216 | 0.316 | 6,648 | 141.218 | 336.5 |
| TanStack Start 1.170.3 | 0.095 | 0.152 | 0.212 | 9,076 | 77.199 | 242.8 |
| React Router Node 8.5.5 | 0.049 | 0.080 | 0.106 | 17,340 | 24.851 | 232.0 |
| Vessel 0.2.0-alpha.15 | 0.039 | 0.066 | 0.099 | 21,192 | 9.742 | 244.4 |
| Astro + React 7.5.3 | 0.129 | 0.208 | 0.285 | 6,866 | 127.166 | 264.8 |
| SvelteKit 3.7.0 | 0.087 | 0.136 | 0.182 | 10,150 | 66.445 | 240.4 |
| Nuxt 4.7.1 | 0.102 | 0.167 | 0.223 | 8,631 | 88.434 | 254.0 |

#### Serve a small SVG

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 0.299 | 0.860 | 1.364 | 79,574 | 8.605 | 237.2 |
| Next.js App Router 16.5.3 | 1.642 | 3.091 | 4.110 | 17,689 | 128.280 | 396.5 |
| Next.js Pages Router 16.5.3 | 1.603 | 2.794 | 3.971 | 18,206 | 127.845 | 336.3 |
| TanStack Start 1.170.3 | 0.878 | 1.797 | 2.871 | 32,179 | 80.128 | 238.9 |
| React Router Node 8.5.5 | 0.409 | 1.031 | 1.583 | 62,215 | 17.523 | 223.0 |
| Vessel 0.2.0-alpha.15 | 0.345 | 1.047 | 1.588 | 68,778 | 8.953 | 242.8 |
| Astro + React 7.5.3 | 1.553 | 2.152 | 2.863 | 19,779 | 114.893 | 255.6 |
| SvelteKit 3.7.0 | 0.658 | 1.438 | 2.177 | 40,172 | 70.197 | 233.8 |
| Nuxt 4.7.1 | 0.976 | 1.832 | 2.671 | 29,548 | 80.312 | 241.6 |

#### Serve a large SVG

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 0.337 | 0.937 | 1.470 | 70,753 | 9.626 | 246.7 |
| Next.js App Router 16.5.3 | 1.664 | 3.384 | 4.728 | 16,411 | 138.201 | 394.5 |
| Next.js Pages Router 16.5.3 | 1.699 | 3.050 | 4.142 | 17,663 | 133.641 | 332.7 |
| TanStack Start 1.170.3 | 0.820 | 1.807 | 2.817 | 32,895 | 77.908 | 260.2 |
| React Router Node 8.5.5 | 0.427 | 1.161 | 2.012 | 59,224 | 18.216 | 236.1 |
| Vessel 0.2.0-alpha.15 | 0.337 | 0.972 | 1.556 | 70,215 | 9.636 | 247.1 |
| Astro + React 7.5.3 | 1.585 | 2.317 | 3.405 | 18,922 | 119.828 | 273.1 |
| SvelteKit 3.7.0 | 0.697 | 1.626 | 2.940 | 37,875 | 72.102 | 275.5 |
| Nuxt 4.7.1 | 1.038 | 2.366 | 3.563 | 24,520 | 83.256 | 255.7 |

#### Start the server

| Configuration | TCP ready ms | RSS MiB |
| --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 288.108 | 143.2 |
| Next.js App Router 16.5.3 | 276.854 | 119.4 |
| Next.js Pages Router 16.5.3 | 236.745 | 115.4 |
| TanStack Start 1.170.3 | 265.569 | 67.3 |
| React Router Node 8.5.5 | 285.937 | 80.9 |
| Vessel 0.2.0-alpha.15 | 718.792 | 143.3 |
| Astro + React 7.5.3 | 183.966 | 92.1 |
| SvelteKit 3.7.0 | 319.440 | 76.4 |
| Nuxt 4.7.1 | 84.416 | 73.8 |

#### Open the catalog

| Configuration | Page JS kB | HTML kB | Cold click ms |
| --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 73.789 | 0.896 | 257.525 |
| Next.js App Router 16.5.3 | 140.865 | 2.197 | 312.160 |
| Next.js Pages Router 16.5.3 | 125.516 | 1.094 | 276.197 |
| TanStack Start 1.170.3 | 118.583 | 1.137 | 137.176 |
| React Router Node 8.5.5 | 112.790 | 1.429 | 144.343 |
| Vessel 0.2.0-alpha.15 | 73.789 | 0.896 | 262.372 |
| Astro + React 7.5.3 | 75.085 | 3.239 | 164.550 |
| SvelteKit 3.7.0 | 38.424 | 1.069 | 123.085 |
| Nuxt 4.7.1 | 80.540 | 1.106 | 164.548 |

#### Rebuild without changes

| Configuration | Seconds |
| --- | --- |
| Vessel 0.2.0-alpha.16 | 0.635 |
| Next.js App Router 16.5.3 | 2.466 |
| Next.js Pages Router 16.5.3 | 1.816 |
| TanStack Start 1.170.3 | 2.142 |
| React Router Node 8.5.5 | 1.854 |
| Vessel 0.2.0-alpha.15 | 0.649 |
| Astro + React 7.5.3 | 1.160 |
| SvelteKit 3.7.0 | 2.105 |
| Nuxt 4.7.1 | 3.273 |

#### HTML · 8 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 1.653 | 3.418 | 4.609 | 95.851 |
| Vessel 0.2.0-alpha.15 | 1.915 | 4.290 | 5.483 | 103.376 |

#### HTML · 8 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 2.491 | 5.101 | 6.553 | 145.239 |
| Vessel 0.2.0-alpha.15 | 2.556 | 5.083 | 6.635 | 143.975 |

#### Navigation · 8 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 1.201 | 2.744 | 4.191 | 74.392 |
| Vessel 0.2.0-alpha.15 | 1.486 | 3.291 | 4.360 | 80.897 |

#### Navigation · 8 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 1.890 | 4.075 | 5.374 | 123.907 |
| Vessel 0.2.0-alpha.15 | 2.188 | 4.911 | 6.267 | 130.531 |

#### HTML · 128 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 6.268 | 8.704 | 10.082 | 249.536 |
| Vessel 0.2.0-alpha.15 | 7.028 | 9.193 | 10.759 | 261.867 |

#### HTML · 128 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 8.190 | 13.402 | 16.506 | 369.836 |
| Vessel 0.2.0-alpha.15 | 8.708 | 13.214 | 17.374 | 378.351 |

#### Navigation · 128 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 5.597 | 9.209 | 11.220 | 227.681 |
| Vessel 0.2.0-alpha.15 | 5.472 | 7.485 | 9.073 | 220.580 |

#### Navigation · 128 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 6.571 | 12.549 | 14.272 | 289.625 |
| Vessel 0.2.0-alpha.15 | 7.037 | 11.617 | 14.197 | 319.744 |

#### HTML · 1,024 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 46.898 | 66.081 | 78.213 | 1,674.800 |
| Vessel 0.2.0-alpha.15 | 45.713 | 64.358 | 76.771 | 1,677.741 |

#### HTML · 1,024 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 48.172 | 68.028 | 71.722 | 1,656.317 |
| Vessel 0.2.0-alpha.15 | 54.702 | 67.571 | 70.035 | 1,818.037 |

#### Navigation · 1,024 records · plain

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 36.512 | 50.892 | 61.446 | 1,343.741 |
| Vessel 0.2.0-alpha.15 | 37.977 | 49.698 | 66.565 | 1,393.942 |

#### Navigation · 1,024 records · gzip

| Configuration | p50 ms | p95 ms | p99 ms | CPU µs/req |
| --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 42.459 | 55.056 | 57.800 | 1,415.853 |
| Vessel 0.2.0-alpha.15 | 46.011 | 59.206 | 66.632 | 1,550.289 |

#### First of 256 routes

32 clients on the same computer. Each round used 1,024 warmups and 8,192 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 0.674 | 1.751 | 2.667 | 38,321 | 46.230 | 359.4 |
| Vessel 0.2.0-alpha.15 | 0.625 | 1.603 | 2.398 | 41,150 | 41.854 | 357.1 |

#### Last of 256 routes

32 clients on the same computer. Each round used 1,024 warmups and 8,192 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 0.590 | 1.350 | 2.074 | 46,491 | 40.832 | 344.1 |
| Vessel 0.2.0-alpha.15 | 0.579 | 1.346 | 2.047 | 45,343 | 41.844 | 324.8 |

#### Form submission and 303 response

16 clients on the same computer. Each round used 512 warmups and 4,096 checked requests for each release. Both responses returned HTTP 303.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 0.619 | 1.745 | 2.622 | 19,258 | 82.007 | 343.3 |
| Vessel 0.2.0-alpha.15 | 0.522 | 1.362 | 2.217 | 22,707 | 76.409 | 336.7 |

#### Cached navigation · 8 KiB gzip

32 clients on the same computer. Each round used 512 warmups and 4,096 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 0.713 | 1.634 | 2.402 | 36,260 | 47.670 | 354.7 |
| Vessel 0.2.0-alpha.15 | 0.690 | 1.687 | 2.745 | 38,692 | 48.409 | 347.7 |

#### Cached navigation · 64 KiB gzip

32 clients on the same computer. Each round used 512 warmups and 2,048 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 0.864 | 2.277 | 3.625 | 27,382 | 54.092 | 352.9 |
| Vessel 0.2.0-alpha.15 | 0.764 | 1.949 | 2.884 | 32,426 | 51.438 | 343.5 |

#### Cached navigation · 64 KiB plain

32 clients on the same computer. Each round used 512 warmups and 2,048 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 2.930 | 5.574 | 8.801 | 9,292 | 152.421 | 363.5 |
| Vessel 0.2.0-alpha.15 | 2.675 | 4.914 | 6.793 | 10,582 | 145.626 | 355.9 |

#### Render a page · 64 KiB plain

16 clients on the same computer. Each round used 128 warmups and 1,024 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 2.462 | 4.478 | 6.641 | 5,796 | 235.612 | 361.5 |
| Vessel 0.2.0-alpha.15 | 2.219 | 3.613 | 5.199 | 6,559 | 228.996 | 331.9 |

#### Render a page · 256 KiB plain

16 clients on the same computer. Each round used 64 warmups and 512 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 7.373 | 10.891 | 13.336 | 2,036 | 665.307 | 331.5 |
| Vessel 0.2.0-alpha.15 | 7.114 | 10.793 | 12.588 | 2,005 | 689.299 | 327.1 |

#### Render a page · 256 KiB gzip

16 clients on the same computer. Each round used 64 warmups and 512 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 5.618 | 9.528 | 11.024 | 2,640 | 969.636 | 356.1 |
| Vessel 0.2.0-alpha.15 | 5.438 | 9.040 | 12.264 | 2,791 | 930.838 | 350.3 |

#### Static file · 256 KiB

16 clients on the same computer. Each round used 64 warmups and 512 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 1.031 | 2.811 | 3.694 | 10,501 | 54.334 | 322.3 |
| Vessel 0.2.0-alpha.15 | 0.928 | 2.358 | 3.314 | 12,553 | 52.021 | 323.4 |

#### Repeat file request · 256 KiB

16 clients on the same computer. Each round used 64 warmups and 512 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 1.011 | 2.547 | 3.779 | 11,491 | 53.341 | 300.6 |
| Vessel 0.2.0-alpha.15 | 0.911 | 2.393 | 3.516 | 12,775 | 53.620 | 283.1 |

#### Static file · 4 MiB

8 clients on the same computer. Each round used 16 warmups and 128 checked requests for each release. Both responses returned HTTP 200.

| Configuration | p50 ms | p95 ms | p99 ms | Valid req/s | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.16 | 31.040 | 57.379 | 61.281 | 221 | 7,975.041 | 357.1 |
| Vessel 0.2.0-alpha.15 | 32.678 | 42.372 | 43.843 | 222 | 8,036.240 | 351.5 |

[Download alpha.16 measurements on macOS (JSON)](https://vesseljs.com/benchmarks-alpha-16.json)

[How we ran Vessel](https://vesseljs.com/benchmarks#server-modes) or [read the alpha.16 release notes](https://vesseljs.com/changelog#v0.2.0-alpha.16).

### What changed from alpha.14 to alpha.15

Alpha.15 can reuse compressed responses. With 32 clients requesting a cached 64 KiB catalog over gzip, the default server took 88.7% less time at p50 in Linux and 89.6% less time on macOS.

The gain depended on reuse. Cycling through 32 records took 90.6% less time in Linux. Cycling through 512 took 2.5% less time. Generating 256 KiB of uncompressed HTML took 9.0% more time.

With 64 clients requesting pages that include a 256 KiB base64 field, the default server on Linux took 42.0% less time at p50 and 134.0% more at p95. The p95 time was higher in all 12 rounds. The same macOS test took 8.8% more time at p95.

At 32 clients the p95 result varied. It took 34.0% more time in the first gzip test and 15.7% less in the longer follow-up. Choose Concurrency for the longer tests.

Each row covers 12 matched rounds. Savings use the median percentage change within rounds. Positive savings mean less time or CPU per request.

[Explore matched release comparisons](https://vesseljs.com/benchmarks#release)

### SDK downloads through alpha.15

The `vessel-react` archive grew by 2,845 bytes from alpha.14 to alpha.15. It is 98.4% smaller than alpha.12. From alpha.13, the SDK no longer includes platform runtimes.

The table compares compressed SDK downloads. Installing an application also downloads its dependencies.

| vessel-react | Compressed bytes |
| --- | --- |
| 0.2.0-alpha.12 | 56,782,081 |
| 0.2.0-alpha.13 | 908,085 |
| 0.2.0-alpha.14 | 909,546 |
| 0.2.0-alpha.15 | 912,391 |

[Upgrade an app](https://vesseljs.com/start#upgrade) · [Choose a deployment](https://vesseljs.com/deployment)

### Installing the starter

Creating the alpha.15 starter downloaded 24,929,845 bytes of npm archives, including dependencies. We tested 12 projects per release on Apple silicon with Node.js 22.18.0 and npm 10.9.3, using a local mirror and an empty npm cache.

On the same Mac, the alpha.15 generator failed with `EEXIST` while copying the template on Node.js 24.24.0 and 26.15.1. The copy succeeded on 22.18.0, 22.24.0 and 24.5.0. This check covers new and empty folders. The [catalog data](https://vesseljs.com/benchmarks#downloads) includes the Node.js checks, transfers and timings for all four releases.

### Exporting 257 static pages

A static export renders one page at a time by default. With a simulated 4 ms delay in each record loader, alpha.15 took 1,847 ms at the default setting and 533 ms with `vessel export --concurrency 16`. When loaders returned immediately, parallelism made little difference.

We timed the full command on macOS over 12 rounds per setting. Each export produced an index and 256 record pages. The delay models independent requests. A real service may limit how many requests it can handle at once.

| Release | At once | Immediate | 4 ms wait |
| --- | --- | --- | --- |
| α14 | 1 | 543 ms | 1,847 ms |
| α15 | 1 | 523 ms | 1,847 ms |
| α15 | 8 | 523 ms | 608 ms |
| α15 | 16 | 529 ms | 533 ms |

[Deploy a static site](https://vesseljs.com/deployment#export)

## Earlier catalog tests

Alpha.15 · Individual rounds and additional tests

### Compare server tests

Try a page, a shop with a database, a JSON API or a static image. Each client sends one request at a time.

[Compare server tests and individual rounds](https://vesseljs.com/benchmarks#part-2)

[How we ran Vessel](https://vesseljs.com/benchmarks#server-modes) · [Test setup](https://vesseljs.com/benchmarks#part-6)

### Page response time, CPU and memory on Linux

#### Median response time

Time from sending a request to receiving the full HTML page.

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 1.11 |
| SvelteKit | 3.7.0 | 2.01 |
| TanStack Start | 1.170.3 | 2.83 |
| Astro + React | 7.5.3 | 4.95 |
| Next.js Pages Router | 16.5.3 | 5.89 |
| React Router | 8.5.5 | 10.98 |
| Nuxt | 4.7.1 | 17.15 |
| Next.js App Router | 16.5.3 | 19.99 |

#### CPU time per request

CPU time the server used to generate one page.

| Framework | Version | µs |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 72.5 |
| SvelteKit | 3.7.0 | 119.0 |
| TanStack Start | 1.170.3 | 151.0 |
| Astro + React | 7.5.3 | 237.5 |
| Next.js Pages Router | 16.5.3 | 287.0 |
| React Router | 8.5.5 | 469.0 |
| Next.js App Router | 16.5.3 | 875.0 |
| Nuxt | 4.7.1 | 883.5 |

#### Server memory

RAM used by the server and its child processes.

| Framework | Version | MiB |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 239.2 |
| SvelteKit | 3.7.0 | 241.0 |
| TanStack Start | 1.170.3 | 255.7 |
| Astro + React | 7.5.3 | 267.3 |
| React Router | 8.5.5 | 307.4 |
| Next.js Pages Router | 16.5.3 | 340.7 |
| Nuxt | 4.7.1 | 347.7 |
| Next.js App Router | 16.5.3 | 397.0 |

### How we measured response time

We ran each framework on the same Linux ARM64 virtual machine on an Apple M4 Pro. The server generated a record page for each request using data in memory. We timed the request through the last byte of HTML, before the browser drew the page.

32 clients sent requests at the same time. For each framework, we ran 12 rounds of 10,000 measured requests after 1,024 warmups per round. We took the median response time in each round, then the median of those results.

Vessel `0.2.0-alpha.15` took 1.110 ms and Next.js App Router took 19.990 ms. We calculated the 94.4% reduction from the unrounded values. Vessel had a lower median in 12 of 12 rounds.

At the 95th percentile, response times were 2.447 ms and 26.194 ms, respectively. Vessel used 91.7% less CPU time per request and 39.8% less server memory.

| Server | Median (ms) | p95 (ms) | Requests/s | CPU (µs/req) | Memory (MiB) |
| --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.15 | 1.11 | 2.45 | 22,939 | 72.5 | 239.2 |
| Next.js App Router 16.5.3 | 19.99 | 26.19 | 1,555 | 875.0 | 397.0 |
| Next.js Pages Router 16.5.3 | 5.89 | 9.46 | 4,949 | 287.0 | 340.7 |
| TanStack Start 1.170.3 | 2.83 | 5.17 | 9,802 | 151.0 | 255.7 |
| React Router Node 8.5.5 | 10.98 | 17.08 | 2,752 | 469.0 | 307.4 |
| React Router Serve 8.5.5 | 14.21 | 17.84 | 2,188 | 606.0 | 281.7 |
| Astro + React 7.5.3 | 4.95 | 7.62 | 5,792 | 237.5 | 267.3 |
| Nuxt 4.7.1 | 17.15 | 23.59 | 1,785 | 883.5 | 347.7 |
| SvelteKit 3.7.0 | 2.01 | 4.33 | 12,920 | 119.0 | 241.0 |

32 clients · 12 rounds · 10,000 requests per server per round

[See individual runs](https://vesseljs.com/benchmarks#part-2) · [Check the test environment](https://vesseljs.com/benchmarks#part-6)

### Page requests and memory on macOS

We repeated the page test on macOS. At 32 clients, Vessel served 28,583 requests per second with a median response time of 0.887 ms. Next.js App Router served 1,872 requests per second at 16.988 ms.

#### Response time on macOS

Median time to receive the same page when the server runs on macOS.

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 0.89 |
| SvelteKit | 3.7.0 | 1.61 |
| TanStack Start | 1.170.3 | 2.41 |
| Astro + React | 7.5.3 | 4.16 |
| Next.js Pages Router | 16.5.3 | 4.85 |
| React Router | 8.5.5 | 9.08 |
| Nuxt | 4.7.1 | 14.72 |
| Next.js App Router | 16.5.3 | 16.99 |

#### Server memory on macOS

RAM used by the same server processes during the macOS test.

| Framework | Version | MiB |
| --- | --- | --- |
| SvelteKit | 3.7.0 | 256.4 |
| Vessel | 0.2.0-alpha.15 | 260.6 |
| TanStack Start | 1.170.3 | 264.9 |
| Astro + React | 7.5.3 | 288.6 |
| React Router | 8.5.5 | 311.4 |
| Nuxt | 4.7.1 | 324.9 |
| Next.js Pages Router | 16.5.3 | 349.5 |
| Next.js App Router | 16.5.3 | 426.7 |

| Server | Median (ms) | p95 (ms) | Requests/s | CPU (µs/req) | Memory (MiB) |
| --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.15 | 0.89 | 1.85 | 28,583 | 60.4 | 260.6 |
| Next.js App Router 16.5.3 | 16.99 | 20.13 | 1,872 | 734.1 | 426.7 |
| Next.js Pages Router 16.5.3 | 4.85 | 7.56 | 6,095 | 235.3 | 349.5 |
| TanStack Start 1.170.3 | 2.41 | 4.39 | 11,478 | 129.0 | 264.9 |
| React Router Node 8.5.5 | 9.08 | 13.81 | 3,340 | 388.9 | 311.4 |
| React Router Serve 8.5.5 | 11.01 | 13.21 | 2,832 | 470.2 | 309.0 |
| Astro + React 7.5.3 | 4.16 | 6.88 | 7,316 | 188.0 | 288.6 |
| Nuxt 4.7.1 | 14.72 | 19.38 | 2,142 | 743.7 | 324.9 |
| SvelteKit 3.7.0 | 1.61 | 3.43 | 16,101 | 93.5 | 256.4 |

32 clients · 12 rounds · 10,000 requests per server per round

### Reading saved records from a database

At 16 clients, Vessel served 10,098 pages per second in the first run and 9,747 in the repeat. Background work varied on the shared Apple M4 Pro. Compare complete servers within each run. These measurements cannot isolate the effect of Blood.

Readers alternated between anonymous and saved visits. We timed complete, uncompressed pages over reused local connections. We excluded writes, TLS and CDN caching. Each cell is the median of eight rounds with 192 warmups and 1,536 timed reads per server and client count.

| Run | Clients | Server | Pages/s | p50 ms | p95 ms | p99 ms |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 16 | Vessel | 10,098 | 1.242 | 3.222 | 4.251 |
| 1 | 16 | Next.js | 804 | 19.019 | 30.574 | 42.897 |
| 1 | 1 | Vessel | 3,167 | 0.224 | 0.780 | 1.311 |
| 1 | 1 | Next.js | 381 | 2.200 | 4.670 | 6.851 |
| 2 | 16 | Vessel | 9,747 | 1.212 | 3.267 | 5.100 |
| 2 | 16 | Next.js | 769 | 18.377 | 30.064 | 50.031 |
| 2 | 1 | Vessel | 3,625 | 0.214 | 0.573 | 1.224 |
| 2 | 1 | Next.js | 458 | 1.930 | 3.637 | 5.746 |

Both runs used macOS ARM64 and Node.js 22.18.0. Both apps installed React 19.3.1. Next.js App Router bundles its own React canary.

### Page loads and navigation in Chrome

#### Initial JavaScript

Size of external scripts on the first page load, compressed with gzip.

| Framework | Version | kB |
| --- | --- | --- |
| SvelteKit | 3.7.0 | 38.4 |
| Vessel | 0.2.0-alpha.15 | 73.8 |
| Astro + React | 7.5.3 | 75.1 |
| Nuxt | 4.7.1 | 80.6 |
| React Router | 8.5.5 | 112.8 |
| TanStack Start | 1.170.3 | 118.6 |
| Next.js Pages Router | 16.5.3 | 125.5 |
| Next.js App Router | 16.5.3 | 140.9 |

#### First click after startup

Time from starting the server until a click changes the counter.

| Framework | Version | ms |
| --- | --- | --- |
| SvelteKit | 3.7.0 | 120.5 |
| React Router | 8.5.5 | 146.1 |
| TanStack Start | 1.170.3 | 151.2 |
| Nuxt | 4.7.1 | 157.0 |
| Astro + React | 7.5.3 | 166.5 |
| Vessel | 0.2.0-alpha.15 | 253.0 |
| Next.js Pages Router | 16.5.3 | 272.4 |
| Next.js App Router | 16.5.3 | 326.1 |

#### First page after startup

Time from starting the server until the browser receives the page’s HTML.

| Framework | Version | ms |
| --- | --- | --- |
| SvelteKit | 3.7.0 | 78.8 |
| TanStack Start | 1.170.3 | 99.1 |
| React Router | 8.5.5 | 103.4 |
| Nuxt | 4.7.1 | 103.7 |
| Astro + React | 7.5.3 | 134.7 |
| Next.js Pages Router | 16.5.3 | 208.8 |
| Vessel | 0.2.0-alpha.15 | 210.9 |
| Next.js App Router | 16.5.3 | 285.5 |

#### Page navigation

Time to return from a record to the catalog without reloading the site.

| Framework | Version | ms |
| --- | --- | --- |
| React Router | 8.5.5 | 33.3 |
| Vessel | 0.2.0-alpha.15 | 34.1 |
| TanStack Start | 1.170.3 | 34.4 |
| SvelteKit | 3.7.0 | 34.6 |
| Next.js Pages Router | 16.5.3 | 35.8 |
| Next.js App Router | 16.5.3 | 39.9 |
| Nuxt | 4.7.1 | 43.7 |
| Astro + React | 7.5.3 | 50.5 |

#### First contentful paint

Time until the browser first shows text or an image.

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 32.0 |
| Next.js App Router | 16.5.3 | 32.0 |
| Next.js Pages Router | 16.5.3 | 32.0 |
| TanStack Start | 1.170.3 | 32.0 |
| Astro + React | 7.5.3 | 32.0 |
| Nuxt | 4.7.1 | 32.0 |
| SvelteKit | 3.7.0 | 32.0 |
| React Router | 8.5.5 | 36.0 |

#### First click on a running server

Time from opening the page until a click changes the counter.

| Framework | Version | ms |
| --- | --- | --- |
| Next.js Pages Router | 16.5.3 | 38.6 |
| Astro + React | 7.5.3 | 47.0 |
| Next.js App Router | 16.5.3 | 47.5 |
| Vessel | 0.2.0-alpha.15 | 47.8 |
| SvelteKit | 3.7.0 | 47.9 |
| React Router | 8.5.5 | 49.0 |
| TanStack Start | 1.170.3 | 59.4 |
| Nuxt | 4.7.1 | 63.8 |

### Development, builds and rebuilds

#### Production build time

Time to build the app after installing dependencies.

| Framework | Version | s |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 1.719 |
| SvelteKit | 3.7.0 | 3.241 |
| React Router | 8.5.5 | 3.842 |
| TanStack Start | 1.170.3 | 4.440 |
| Astro + React | 7.5.3 | 4.645 |
| Next.js Pages Router | 16.5.3 | 4.844 |
| Next.js App Router | 16.5.3 | 5.366 |
| Nuxt | 4.7.1 | 6.154 |

#### Production build size

Size of the output folder for the same 100-page app on macOS.

| Framework | Version | MB |
| --- | --- | --- |
| React Router | 8.5.5 | 0.54 |
| Vessel | 0.2.0-alpha.15 | 0.59 |
| Astro + React | 7.5.3 | 1.00 |
| TanStack Start | 1.170.3 | 1.67 |
| SvelteKit | 3.7.0 | 1.83 |
| Nuxt | 4.7.1 | 1.90 |
| Next.js App Router | 16.5.3 | 10.09 |
| Next.js Pages Router | 16.5.3 | 10.16 |

#### Development server startup

Time from starting the development server until the counter responds.

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 1,886.9 |
| SvelteKit | 3.7.0 | 2,164.0 |
| React Router | 8.5.5 | 2,715.3 |
| Next.js Pages Router | 16.5.3 | 3,124.2 |
| Next.js App Router | 16.5.3 | 3,995.9 |
| TanStack Start | 1.170.3 | 4,006.3 |
| Astro + React | 7.5.3 | 4,600.4 |
| Nuxt | 4.7.1 | 4,613.9 |

#### Time to see an edit

Time from saving a change to seeing it in the browser.

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 26.9 |
| Nuxt | 4.7.1 | 27.1 |
| Next.js Pages Router | 16.5.3 | 27.8 |
| Next.js App Router | 16.5.3 | 34.1 |
| TanStack Start | 1.170.3 | 43.3 |
| Astro + React | 7.5.3 | 43.4 |
| React Router | 8.5.5 | 43.8 |

#### Rebuild after an edit

Time to rebuild the production app after changing one heading.

| Framework | Version | s |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 0.673 |
| Astro + React | 7.5.3 | 0.735 |
| SvelteKit | 3.7.0 | 1.433 |
| React Router | 8.5.5 | 1.739 |
| Next.js Pages Router | 16.5.3 | 1.759 |
| Next.js App Router | 16.5.3 | 1.990 |
| TanStack Start | 1.170.3 | 2.049 |
| Nuxt | 4.7.1 | 2.410 |

### Compare page downloads, installed packages and builds

The browser measurements cover a first visit. The installation and build measurements cover the same 100-page app on disk.

#### Browser · Record detail

| Configuration | Scripts kB | HTML kB | Other kB | Total kB |
| --- | --- | --- | --- | --- |
| Vessel | 73.789 | 0.898 | 0.618 | 75.305 |
| Next.js App Router | 140.865 | 2.278 | 0.355 | 143.498 |
| Next.js Pages Router | 125.526 | 1.095 | 0.355 | 126.976 |
| TanStack Start | 118.583 | 1.149 | 0.355 | 120.087 |
| React Router Node | 112.790 | 1.454 | 0.626 | 114.870 |
| React Router Serve | 112.790 | 1.454 | 0.626 | 114.870 |
| Astro + React | 75.085 | 3.238 | 0.000 | 78.323 |
| Nuxt | 80.586 | 1.107 | 0.355 | 82.048 |
| SvelteKit | 38.424 | 1.076 | 0.355 | 39.855 |

#### Browser · Catalog home

| Configuration | Scripts kB | HTML kB | Other kB | Total kB |
| --- | --- | --- | --- | --- |
| Vessel | 73.789 | 0.896 | 0.618 | 75.303 |
| Next.js App Router | 140.865 | 2.197 | 0.355 | 143.417 |
| Next.js Pages Router | 125.516 | 1.093 | 0.355 | 126.964 |
| TanStack Start | 118.583 | 1.136 | 0.355 | 120.074 |
| React Router Node | 112.790 | 1.429 | 0.629 | 114.848 |
| React Router Serve | 112.790 | 1.429 | 0.629 | 114.848 |
| Astro + React | 75.085 | 3.239 | 0.000 | 78.324 |
| Nuxt | 80.540 | 1.105 | 0.355 | 82.000 |
| SvelteKit | 38.424 | 1.069 | 0.355 | 39.848 |

#### Project · macOS ARM64

| Configuration | Package MB | All archives MB | Installed MB | Build MB |
| --- | --- | --- | --- | --- |
| Vessel | 0.912 | 17.637 | 70.920 | 0.588 |
| Next.js App Router | 45.598 | 102.038 | 366.526 | 10.092 |
| Next.js Pages Router | 45.598 | 102.038 | 366.526 | 10.155 |
| TanStack Start | 0.032 | 34.972 | 126.783 | 1.669 |
| React Router Serve | 0.685 | 26.440 | 96.075 | 0.538 |
| Astro + React | 0.921 | 50.793 | 153.988 | 1.001 |
| Nuxt | 0.639 | 51.669 | 166.533 | 1.899 |
| SvelteKit | 0.442 | 16.876 | 44.542 | 1.832 |

#### Project · Linux ARM64

| Configuration | Package MB | All archives MB | Installed MB | Build MB |
| --- | --- | --- | --- | --- |
| Vessel | 0.912 | 21.217 | 79.889 | 0.586 |
| Next.js App Router | 45.598 | 144.538 | 477.712 | 10.092 |
| Next.js Pages Router | 45.598 | 144.538 | 477.712 | 10.154 |
| TanStack Start | 0.032 | 35.438 | 127.641 | 1.666 |
| React Router Serve | 0.685 | 26.906 | 96.934 | 0.538 |
| Astro + React | 0.921 | 52.250 | 157.182 | 0.997 |
| Nuxt | 0.639 | 52.343 | 167.880 | 1.963 |
| SvelteKit | 0.442 | 17.341 | 45.401 | 1.831 |

## How we tested

Setup, versions and calculations

Each framework served the same catalog page from data in memory. We timed each request until the full response arrived. The median (p50) is the middle time. At p95, 95% of responses arrived in that time or less.

The headline compares Vessel with Next.js App Router using 32 clients on the same Linux machine. We calculated each median per round, then took the median across rounds. The alpha.18 charts show one setup per framework. The tables also show Next.js Pages Router and the earlier Vessel release.

For alpha.18, see the [Linux tests](https://vesseljs.com/benchmarks#linux-18), [macOS tests](https://vesseljs.com/benchmarks#alpha-18) and [development tests](https://vesseljs.com/benchmarks#dev-18). Each includes raw measurements. The [cloud study](https://vesseljs.com/benchmarks#cloud-method) used separate machines and alpha.15.

### How we ran Vessel

We built the app with `npm run build` and started it with `npm start`. Vessel uses Blood for HTTP. A separate Node.js process runs loaders and renders React. The charts include both processes.

[See deployment options](https://vesseljs.com/deployment#builds)

### Alpha.15 test environment and calculations

We installed Vessel `0.2.0-alpha.15` from npm and tested it on 2026-12-25 UTC. We used a 14-core Apple M4 Pro running macOS 26.6.2. The test clients ran Node.js 22.18.0 on macOS and 26.15.1 on Linux. The catalog and shop servers ran Node.js 26.15.1.

Vessel used Blood and Node. TanStack Start used Nitro. React Router Serve and the Node adapter used the same application build. The summary charts show the Node adapter. The tables show both servers. React projects installed React 19.3.1.

Astro used its Node adapter, a React island hydrated on load and its client router. SvelteKit used adapter-node. Nuxt used Nitro and Vue.

We varied the order of the servers in each round and sent warmup requests before timing them. The test client reused local HTTP connections and checked every response. Four driver threads handled the 32 clients in the catalog test. They shared a computer with the server, which can limit throughput.

A round tests each framework once under the same conditions. The median (p50) is the middle response time. For p95 and p99, 95% and 99% of requests finished within the reported time in that round. We take the median of each statistic across rounds. The results describe this setup on one computer.

CPU time and resident memory (RSS) cover the process tree. We took the larger RSS reading from before and after each timed block. Shared pages may count twice. Linux CPU measurements have clock-tick resolution.

### Alpha.15 browser, build and edit tests

Chrome 159 opened the same record in 12 isolated sessions per server. We measured time from server launch until the browser received the full HTML and until a click changed the counter. Chrome was already open. Navigation measured the return to the catalog.

For the running server tests, we started timing when the browser requested the page. After 32 warmup pages, each of 12 server processes handled three new visits. We took the median within each set of visits, then across sets. Chrome recorded first contentful paint.

For the catalog, we compressed each external script separately at gzip level 6. The total includes React or the corresponding runtime and application code. It excludes inline scripts, headers and HTML. The form study above uses the actual transferred response bodies.

We timed 12 clean builds with dependencies already installed. Each edited build followed a rebuild with no changes. Vessel, Next.js, React Router and TanStack Start included type checks. The other build commands omitted a separate check.

In the first development run, one Astro page failed to connect after a temporary port opened. We repeated the entire run for every framework. The charts use that second run, including the time spent waiting for Astro and Nuxt to report readiness. The download keeps both sets of launches.

Each of 12 development launches included up to 10 edits. Every save had to update the heading and preserve the counter, search filter and document for two animation frames. We took the median within each launch and then across launches. Only complete runs qualified.

SvelteKit retained state on 0 of 120 observed edits and completed 0 of 12 sequences. The download includes the full edit coverage.

### Alpha.15 shop test on macOS

Shoppers searched the catalog, opened records, saved a record and removed it. Every ten requests included six page views, two JSON reads and two SQLite writes. Each shopper had a separate session. The test checked the final list for every shopper against the database.

The main shop comparison used 16 rounds. The Pages Router used getServerSideProps for HTML. Both Next.js builds used an App Router handler for JSON. A separate 12-round test added Astro, SvelteKit and Nuxt. Choose the expanded shop in [server tests](https://vesseljs.com/benchmarks#part-2) to see those results.

| Server | Median (ms) | p95 (ms) | Requests/s | CPU (µs/req) | Memory (MiB) |
| --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.15 | 3.30 | 10.73 | 7,061 | 176.2 | 248.0 |
| Next.js App Router 16.5.3 | 24.88 | 33.87 | 1,679 | 749.5 | 374.9 |
| Next.js Pages Router 16.5.3 | 11.60 | 16.81 | 2,622 | 442.8 | 328.8 |
| TanStack Start 1.170.3 | 6.03 | 8.57 | 4,969 | 239.1 | 254.0 |
| React Router Node 8.5.5 | 8.14 | 12.22 | 3,691 | 309.7 | 250.1 |

32 clients · 16 rounds · 10,240 requests per server per round

### Alpha.15 shop test on Linux

The Linux ARM64 virtual machine ran the same shop with a fresh SQLite database for each launch. One load generator drove both the single-client and 32-client workloads. Both client counts are available in [server tests](https://vesseljs.com/benchmarks#part-2).

| Server | Median (ms) | p95 (ms) | Requests/s | CPU (µs/req) | Memory (MiB) |
| --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.15 | 3.47 | 6.32 | 8,306 | 165.5 | 239.6 |
| Next.js App Router 16.5.3 | 27.52 | 37.25 | 1,503 | 854.0 | 362.4 |
| Next.js Pages Router 16.5.3 | 11.57 | 16.25 | 2,616 | 446.3 | 331.9 |
| TanStack Start 1.170.3 | 5.63 | 9.00 | 5,164 | 238.8 | 248.1 |
| React Router Node 8.5.5 | 7.58 | 11.69 | 3,845 | 309.1 | 243.5 |

32 clients · 16 rounds · 10,240 requests per server per round

[Download catalog data (JSON)](https://vesseljs.com/benchmarks.json) · [Download record data (JSON)](https://vesseljs.com/delivery.json)

## Earlier studies

- [Vessel 0.2.0-alpha.15 · From server to browser](https://vesseljs.com/benchmarks/alpha-15) Compare 30 server pairs on AWS and Google Cloud, then explore local tests of a catalog, a signed-in shop and development tools. [Data](https://vesseljs.com/studies/alpha-15.json) [Cloud data](https://vesseljs.com/studies/alpha-15-cloud.json)
- [Vessel 0.2.0-alpha.13 · The cost of a Save button](https://vesseljs.com/benchmarks/alpha-13) See what a native form sends to the browser and how that changes when you add a React counter. [Data](https://vesseljs.com/studies/alpha-13.json)
- [Vessel 0.2.0-alpha.6 · A 100-page React catalog](https://vesseljs.com/benchmarks/alpha-6) Compare how quickly each framework serves a page, returns JSON and sends an image. Then follow a visit through the first click. [Data](https://vesseljs.com/studies/alpha-6.json)
