# Benchmarks

Compare server response times, browser downloads and the time it takes to see an edit.

[Interactive report](https://vesseljs.com/benchmarks) · [All guides](https://vesseljs.com/llms.txt)

The charts show medians for the listed versions. Lower is better for times, memory and bytes. Throughput counts completed requests per second.

## Server

100-page catalog · Apple M4 Pro · 12 rounds

### Response time · p50

Linux ARM64 VM · 32 concurrent clients

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.1 | 0.69 |
| TanStack Start | 1.170.3 | 2.53 |
| React Router | 8.5.5 | 9.18 |
| Next.js App Router | 16.5.3 | 15.27 |

### Compare workloads

[Compare workloads and individual rounds](https://vesseljs.com/benchmarks#part-2)

### CPU time per request

Linux ARM64 VM · 94.6% less than Next.js App Router

| Framework | Version | µs |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.1 | 37.0 |
| TanStack Start | 1.170.3 | 132.5 |
| React Router | 8.5.5 | 386.0 |
| Next.js App Router | 16.5.3 | 690.5 |

### Server memory · RSS

Linux ARM64 VM · 88.6% less than Next.js App Router

| Framework | Version | MiB |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.1 | 46.7 |
| TanStack Start | 1.170.3 | 254.7 |
| React Router | 8.5.5 | 306.8 |
| Next.js App Router | 16.5.3 | 408.8 |

### Fresh HTML

macOS · Median response time

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.1 | 0.86 |
| TanStack Start | 1.170.3 | 2.31 |
| React Router | 8.5.5 | 8.20 |
| Next.js App Router | 16.5.3 | 14.21 |

### Server memory

macOS · Resident memory for fresh HTML

| Framework | Version | MiB |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.1 | 46.7 |
| TanStack Start | 1.170.3 | 260.7 |
| React Router | 8.5.5 | 316.5 |
| Next.js App Router | 16.5.3 | 419.2 |

### Throughput on a record page

Each request reads a cookie and queries SQLite. Readers alternate between anonymous visits and visits with a saved record. Compare servers within each run. Background work varied between runs.

| Run | Clients | Server | Pages/s | p50 ms | p95 ms | p99 ms |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 16 | Blood + V8 | 27,820 | 0.491 | 1.123 | 1.768 |
| 1 | 16 | Blood + Node | 9,441 | 1.320 | 3.261 | 4.558 |
| 1 | 16 | Node only | 9,416 | 1.390 | 3.270 | 4.852 |
| 1 | 16 | Next.js | 845 | 16.969 | 33.877 | 49.168 |
| 1 | 1 | Blood + V8 | 8,297 | 0.091 | 0.239 | 0.464 |
| 1 | 1 | Blood + Node | 3,909 | 0.191 | 0.481 | 0.972 |
| 1 | 1 | Node only | 4,894 | 0.160 | 0.407 | 0.746 |
| 1 | 1 | Next.js | 416 | 2.068 | 4.359 | 6.811 |
| 2 | 16 | Blood + V8 | 21,164 | 0.670 | 1.587 | 2.289 |
| 2 | 16 | Blood + Node | 12,068 | 1.065 | 2.515 | 3.547 |
| 2 | 16 | Node only | 10,227 | 1.292 | 3.152 | 4.621 |
| 2 | 16 | Next.js | 969 | 15.052 | 24.973 | 41.577 |
| 2 | 1 | Blood + V8 | 7,125 | 0.100 | 0.319 | 0.637 |
| 2 | 1 | Blood + Node | 5,185 | 0.166 | 0.322 | 0.566 |
| 2 | 1 | Node only | 4,592 | 0.169 | 0.477 | 0.874 |
| 2 | 1 | Next.js | 576 | 1.516 | 2.891 | 4.502 |

## Browser

Fresh visits in Chrome · Lower is better

### Initial JavaScript

Gzip · 47.6% less than Next.js App Router

| Framework | Version | kB |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.6 | 73.8 |
| React Router | 8.5.5 | 112.8 |
| TanStack Start | 1.170.3 | 118.6 |
| Next.js Pages Router | 16.5.3 | 125.5 |
| Next.js App Router | 16.5.3 | 140.9 |

### First interaction

Process launch to a working click

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.1 | 65.6 |
| TanStack Start | 1.170.3 | 126.4 |
| React Router | 8.5.5 | 137.5 |
| Next.js App Router | 16.5.3 | 296.3 |

### First HTML

Process launch to verified HTML

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.1 | 24.9 |
| TanStack Start | 1.170.3 | 83.4 |
| React Router | 8.5.5 | 97.6 |
| Next.js App Router | 16.5.3 | 259.0 |

### Client navigation

Time to open the next page

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.1 | 32.3 |
| TanStack Start | 1.170.3 | 38.6 |
| React Router | 8.5.5 | 39.1 |
| Next.js App Router | 16.5.3 | 39.8 |

### How much JavaScript does a form need?

Both apps save a record with a native form. Adding a React counter changes what each app sends to the browser.

#### Native form

Initial JavaScript for a page with a Save button

| Framework | Version | B |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.13 | 0 |
| Next.js App Router | 16.5.3 | 136,735 |

#### Form with a counter

Initial JavaScript after adding a React counter

| Framework | Version | B |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.13 | 70,447 |
| Next.js App Router | 16.5.3 | 137,040 |

The form tests measure external script transfers. The catalog test above compresses each script with gzip. [Try an HTML-only form](https://vesseljs.com/data#forms) or [hydrate a single control](https://vesseljs.com/rendering#islands).

### External scripts, inline code and HTML

Vessel `0.2.0-alpha.13` sent no scripts on the form page. With a counter it sent 70,447 external script bytes, 48.6% less than Next.js App Router `16.5.3`. All three Vessel servers delivered the same script sizes.

| Page | Framework | External JS (B) | Inline (B) | HTML (B) |
| --- | --- | --- | --- | --- |
| Native form | Vessel 0.2.0-alpha.13 | 0 | 0 | 398 |
| Native form | Next.js 16.5.3 | 136,735 | 3,935 | 4,960 |
| Form with a counter | Vessel 0.2.0-alpha.13 | 70,447 | 27 | 795 |
| Form with a counter | Next.js 16.5.3 | 137,040 | 4,218 | 5,360 |

External scripts use compressed response sizes. Uncompressed HTML includes the inline bytes.

## Development

100 pages · Dependencies installed · Lower is better

### Edit to paint

Save to two frames with state intact

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.1 | 26.9 |
| Next.js App Router | 16.5.3 | 42.8 |
| TanStack Start | 1.170.3 | 44.9 |
| React Router | 8.5.5 | 60.5 |

### Dev server startup

Launch to first working click

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.1 | 488.9 |
| React Router | 8.5.5 | 785.1 |
| Next.js App Router | 16.5.3 | 1,118.9 |
| TanStack Start | 1.170.3 | 1,552.1 |

### Clean build

100 pages · Dependencies installed

| Framework | Version | s |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.1 | 1.335 |
| React Router | 8.5.5 | 1.849 |
| TanStack Start | 1.170.3 | 2.186 |
| Next.js App Router | 16.5.3 | 3.188 |

### Rebuild after an edit

Same project with one change

| Framework | Version | s |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.1 | 0.912 |
| React Router | 8.5.5 | 1.575 |
| TanStack Start | 1.170.3 | 2.438 |
| Next.js App Router | 16.5.3 | 2.852 |

### SDK download size

Starting with `0.2.0-alpha.13`, the SDK downloads a separate runtime for standalone builds. That reduced the compressed `vessel-react` package size by 98.4%. These sizes exclude dependencies, the generator and the optional runtime.

| vessel-react | Compressed bytes |
| --- | --- |
| 0.2.0-alpha.12 | 56,782,081 |
| 0.2.0-alpha.13 | 908,085 |

[Upgrade an app](https://vesseljs.com/start#upgrade) · [Choose a deployment](https://vesseljs.com/deployment)

## Methodology

December 2026 · Local measurements

### Server and hardware

The fastest server varies with the workload. On macOS at 32 clients, TanStack Start handled more JSON requests per second and React Router served more large SVGs. The separate Next.js Pages Router run used the same Vessel executable.

The main studies used a local Vessel 0.2.0-alpha.1 build, Next.js 16.5.3, TanStack Start 1.170.3 with Nitro and React Router 8.5.5. The charts use one React Router series. The detailed results also show React Router Serve where both servers ran the same application build. Projects pinned React 19.3.1. Next.js App Router bundled its own React canary.

Vessel ran Blood with one embedded V8 worker. Other production servers ran on Node.js 26.15.1. The Node.js 22.18.0 client ran on the same 14-core M4 Pro with macOS 26.6.2. Linux tests ran in an ARM64 virtual machine. The driver reused HTTP connections on loopback, without TLS or a CDN.

Within each round, p50 and p95 measure how long it took 50% and 95% of requests to reach the last byte. Summary tables show the median across rounds. We calculated the Linux reductions from the unrounded medians using Next.js App Router as the baseline.

CPU time and resident memory (RSS) cover the server process tree. Summing RSS can count shared memory twice. The load generator shares the CPU with the servers and can limit throughput.

### Browser and build tests

For the browser timings, Chrome 159 opened the same record and clicked a counter across 12 fresh process launches per configuration. First HTML and first interaction include process startup. Navigation measures the next client-side page change.

For the catalog’s initial JavaScript chart, we tested Vessel 0.2.0-alpha.6 in 12 fresh Chrome sessions per build after warming the server. We compressed each external script separately at gzip level 6 and added the sizes. The totals include React and app code but exclude inline scripts and HTTP headers.

Build times cover eight runs with dependencies installed. The Vessel production build emitted a standalone executable. Development used Blood with Node.js. For each framework we measured 12 dev launches and 120 edits. Each edit had to preserve the counter, the search and the current document through two animation frames.

### Record page and form tests

Both apps submit the same native form to `POST /pick`. The test saves and removes a record, checks the count after each redirect and clicks the counter when scripting is enabled. We made 96 visits in fresh Chrome 159 contexts across two runs. Each page and server had six visits with JavaScript enabled and six with it disabled. All forms worked in both cases.

We timed complete, uncompressed form pages over reused local connections on December 25, 2026 (UTC). We excluded writes, TLS and CDN caching. Each cell is the median of eight rounds with 192 warmups and 1,536 timed reads per server and client count.

The tests ran on macOS ARM64 with Node.js 22.18.0. Both apps installed React 19.3.1. Next.js also bundles a React canary. Standalone Vessel used Blood and one V8 worker. The default server used Blood for HTTP and Node.js to render React.

With 16 clients, standalone Vessel served 27,820 pages per second in the first run and 21,164 in the repeat. At one client the default server and Node alone changed places. These results cannot isolate the effect of Blood.

### Fresh React HTML on Linux

In the earlier 100-page catalog test with 32 concurrent clients, standalone Vessel `0.2.0-alpha.1` had 95.5% lower median response time (p50) than Next.js App Router. The median time to receive the full response was 0.69 ms for Vessel and 15.27 ms for Next.js. Vessel had a lower p50 in all 12 rounds.

Vessel also used 94.6% less CPU time per request and 88.6% less resident memory across the server processes. At p95, response times were 1.19 ms for Vessel and 24.21 ms for Next.js.

On December 24, 2026, we tested a 100-page React catalog in a Linux ARM64 virtual machine on an Apple M4 Pro. Each request rendered fresh HTML with a unique ID. Each client checked the response before sending another request.

| Server | Req/s | p50 ms | p95 ms | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.1 | 42,130 | 0.69 | 1.19 | 37.0 | 46.7 |
| TanStack Start 1.170.3 | 11,252 | 2.53 | 4.67 | 132.5 | 254.7 |
| React Router 8.5.5 | 3,220 | 9.18 | 14.39 | 386.0 | 306.8 |
| React Router Serve 8.5.5 | 2,623 | 11.65 | 14.76 | 497.5 | 277.8 |
| Next.js App Router 16.5.3 | 1,857 | 15.27 | 24.21 | 690.5 | 408.8 |

32 clients · 12 rounds · 10,000 requests per server per round

### Fresh React HTML on macOS

On macOS, median response time was 0.86 ms for Vessel and 14.21 ms for Next.js App Router. Vessel served 33,388 requests per second and Next.js served 2,214. Each row summarizes the same 12 rounds on macOS.

| Server | Req/s | p50 ms | p95 ms | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.1 | 33,388 | 0.86 | 1.65 | 40.2 | 46.7 |
| TanStack Start 1.170.3 | 12,443 | 2.31 | 4.04 | 126.1 | 260.7 |
| React Router 8.5.5 | 3,691 | 8.20 | 13.06 | 350.1 | 316.5 |
| React Router Serve 8.5.5 | 3,199 | 9.71 | 11.58 | 419.1 | 299.8 |
| Next.js App Router 16.5.3 | 2,214 | 14.21 | 17.24 | 631.8 | 419.2 |

32 clients · 12 rounds · 10,000 requests per server per round

### Signed-in record shop

Each shopper searched the catalog, opened record pages, saved a record and removed it. Every ten requests included six fresh pages, two JSON reads and two SQLite writes. Each client had its own session. The test checked its final saved list against the database.

Both Next.js routers ran in this study. The Pages Router used `getServerSideProps` for HTML. Both used an App Router handler for JSON.

| Server | Req/s | p50 ms | p95 ms | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.1 | 12,592 | 2.49 | 3.00 | 93.8 | 67.5 |
| TanStack Start 1.170.3 | 5,822 | 5.13 | 7.37 | 208.2 | 257.3 |
| React Router 8.5.5 | 4,690 | 6.37 | 9.54 | 253.0 | 255.4 |
| Next.js Pages Router 16.5.3 | 3,395 | 8.94 | 12.52 | 346.2 | 324.4 |
| Next.js App Router 16.5.3 | 2,019 | 20.64 | 27.51 | 637.7 | 375.4 |

32 clients · 12 rounds · 10,240 requests per server per round

### Preview on a shared Mac

We repeated the shop test with the 0.2.0-alpha.2 standalone preview. A separate Linux x64 test ran on the same Mac. Compare servers within this table. The different background load makes it unsuitable for measuring the change between releases.

| Server | Req/s | p50 ms | p95 ms | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.2 | 10,712 | 2.91 | 3.62 | 109.5 | 67.0 |
| TanStack Start 1.170.3 | 4,074 | 7.31 | 11.68 | 282.1 | 252.7 |
| React Router 8.5.5 | 3,251 | 9.27 | 13.68 | 346.9 | 246.2 |
| Next.js Pages Router 16.5.3 | 2,169 | 13.61 | 21.47 | 521.6 | 296.9 |
| Next.js App Router 16.5.3 | 1,501 | 27.29 | 37.43 | 822.5 | 377.8 |

32 clients · 14 rounds · 10,240 requests per server per round

[Download catalog data (JSON)](https://vesseljs.com/benchmarks.json) · [Download record data (JSON)](https://vesseljs.com/delivery.json)

## Historical studies

- [Vessel 0.2.0-alpha.15 · From server to browser](https://vesseljs.com/benchmarks/alpha-15) Compare 30 server pairs on AWS and Google Cloud, then explore local tests of a catalog, a signed-in shop and development tools. [Data](https://vesseljs.com/studies/alpha-15.json) [Cloud data](https://vesseljs.com/studies/alpha-15-cloud.json)
- [Vessel 0.2.0-alpha.13 · The cost of a Save button](https://vesseljs.com/benchmarks/alpha-13) See what a native form sends to the browser and how that changes when you add a React counter. [Data](https://vesseljs.com/delivery.json)
- [Vessel 0.2.0-alpha.6 · Two ways to serve React](https://vesseljs.com/benchmarks/alpha-6) Compare Vessel’s standalone and default servers on fresh HTML, JSON and static files, then follow a visit through the first click. [Data](https://vesseljs.com/studies/alpha-6.json)
