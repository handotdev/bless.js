# Benchmarks

Compare server response times, browser downloads and the time it takes to see an edit.

[Interactive report](https://vesseljs.com/benchmarks) · [All guides](https://vesseljs.com/llms.txt)

The charts show medians for the listed versions. Lower is better for times, memory and bytes. Throughput counts completed requests per second.

## Server

Alpha.15 · 100-page catalog · Apple M4 Pro · 12 rounds

### Response time · p50

Linux ARM64 VM · 32 concurrent clients

| Framework | Version | ms |
| --- | --- | --- |
| Vite + custom SSR | 8.4.6 | 0.58 |
| Vessel standalone | 0.2.0-alpha.15 | 0.77 |
| Vessel default | 0.2.0-alpha.15 | 1.11 |
| SvelteKit | 3.7.0 | 2.01 |
| TanStack Start | 1.170.3 | 2.83 |
| Astro + React | 7.5.3 | 4.95 |
| Next.js Pages Router | 16.5.3 | 5.89 |
| React Router | 8.5.5 | 10.98 |
| Nuxt | 4.7.1 | 17.15 |
| Next.js App Router | 16.5.3 | 19.99 |

### Compare workloads

Choose a workload, a measurement and a comparison server. Select a round to inspect the underlying results. Each bar starts at the median across rounds. The dots show individual rounds.

The percentage beside the chart compares the two displayed values. Paired change compares the two servers within each round first, then takes the median. The Pages Router view isolates two rows from the macOS catalog.

[Compare workloads and individual rounds](https://vesseljs.com/benchmarks#part-2)

[What do the Vessel rows mean?](https://vesseljs.com/benchmarks#server-modes)

### CPU time per request

Linux ARM64 VM · 95.1% less than Next.js App Router

| Framework | Version | µs |
| --- | --- | --- |
| Vite + custom SSR | 8.4.6 | 28.5 |
| Vessel standalone | 0.2.0-alpha.15 | 43.0 |
| Vessel default | 0.2.0-alpha.15 | 72.5 |
| SvelteKit | 3.7.0 | 119.0 |
| TanStack Start | 1.170.3 | 151.0 |
| Astro + React | 7.5.3 | 237.5 |
| Next.js Pages Router | 16.5.3 | 287.0 |
| React Router | 8.5.5 | 469.0 |
| Next.js App Router | 16.5.3 | 875.0 |
| Nuxt | 4.7.1 | 883.5 |

### Server memory · RSS

Linux ARM64 VM · 88.2% less than Next.js App Router

| Framework | Version | MiB |
| --- | --- | --- |
| Vessel standalone | 0.2.0-alpha.15 | 46.7 |
| Vite + custom SSR | 8.4.6 | 96.0 |
| Vessel default | 0.2.0-alpha.15 | 239.2 |
| SvelteKit | 3.7.0 | 241.0 |
| TanStack Start | 1.170.3 | 255.7 |
| Astro + React | 7.5.3 | 267.3 |
| React Router | 8.5.5 | 307.4 |
| Next.js Pages Router | 16.5.3 | 340.7 |
| Nuxt | 4.7.1 | 347.7 |
| Next.js App Router | 16.5.3 | 397.0 |

### Fresh HTML

macOS · Median response time

| Framework | Version | ms |
| --- | --- | --- |
| Vite + custom SSR | 8.4.6 | 0.62 |
| Vessel standalone | 0.2.0-alpha.15 | 0.68 |
| Vessel default | 0.2.0-alpha.15 | 0.89 |
| SvelteKit | 3.7.0 | 1.61 |
| TanStack Start | 1.170.3 | 2.41 |
| Astro + React | 7.5.3 | 4.16 |
| Next.js Pages Router | 16.5.3 | 4.85 |
| React Router | 8.5.5 | 9.08 |
| Nuxt | 4.7.1 | 14.72 |
| Next.js App Router | 16.5.3 | 16.99 |

### Server memory

macOS · Resident memory for fresh HTML

| Framework | Version | MiB |
| --- | --- | --- |
| Vessel standalone | 0.2.0-alpha.15 | 48.0 |
| Vite + custom SSR | 8.4.6 | 95.0 |
| SvelteKit | 3.7.0 | 256.4 |
| Vessel default | 0.2.0-alpha.15 | 260.6 |
| TanStack Start | 1.170.3 | 264.9 |
| Astro + React | 7.5.3 | 288.6 |
| React Router | 8.5.5 | 311.4 |
| Nuxt | 4.7.1 | 324.9 |
| Next.js Pages Router | 16.5.3 | 349.5 |
| Next.js App Router | 16.5.3 | 426.7 |

### Reading the saved record

At 16 clients, standalone Vessel served 24,139 pages per second in the first run and 22,400 in the repeat. Background work varied on the shared Apple M4 Pro. Compare complete servers within each run. These measurements cannot isolate the effect of Blood.

Readers alternated between anonymous and saved visits. We timed complete, uncompressed pages over reused local connections. We excluded writes, TLS and CDN caching. Each cell is the median of eight rounds with 192 warmups and 1,536 timed reads per server and client count.

| Run | Clients | Server | Pages/s | p50 ms | p95 ms | p99 ms |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 16 | Blood + V8 | 24,139 | 0.505 | 1.501 | 2.220 |
| 1 | 16 | Blood + Node | 10,098 | 1.242 | 3.222 | 4.251 |
| 1 | 16 | Node only | 9,621 | 1.417 | 3.578 | 5.252 |
| 1 | 16 | Next.js | 804 | 19.019 | 30.574 | 42.897 |
| 1 | 1 | Blood + V8 | 5,815 | 0.123 | 0.385 | 0.677 |
| 1 | 1 | Blood + Node | 3,167 | 0.224 | 0.780 | 1.311 |
| 1 | 1 | Node only | 3,551 | 0.200 | 0.672 | 1.322 |
| 1 | 1 | Next.js | 381 | 2.200 | 4.670 | 6.851 |
| 2 | 16 | Blood + V8 | 22,400 | 0.527 | 1.520 | 2.201 |
| 2 | 16 | Blood + Node | 9,747 | 1.212 | 3.267 | 5.100 |
| 2 | 16 | Node only | 9,900 | 1.298 | 3.279 | 4.757 |
| 2 | 16 | Next.js | 769 | 18.377 | 30.064 | 50.031 |
| 2 | 1 | Blood + V8 | 8,166 | 0.096 | 0.225 | 0.363 |
| 2 | 1 | Blood + Node | 3,625 | 0.214 | 0.573 | 1.224 |
| 2 | 1 | Node only | 3,714 | 0.184 | 0.599 | 1.030 |
| 2 | 1 | Next.js | 458 | 1.930 | 3.637 | 5.746 |

Both runs used macOS ARM64 and Node.js 22.18.0. Both apps installed React 19.3.1. Next.js App Router bundles its own React canary. Vessel standalone used Blood and one V8 worker. The default server used Blood for HTTP and Node.js to render React.

## Cloud servers

Alpha.15 · 30 pairs · 32 clients

### AWS and Google Cloud

Vessel standalone reduced median response time by more than 10% against each of four React configurations on 30 of 30 server and driver pairs. The study met its preselected target of at least 21 pairs. All 563,555,817 timed responses passed validation.

Each server rendered a fresh record from memory for 32 concurrent clients on a separate machine in the same zone. Each pair ran 12 matched rounds across two boots on December 25, 2026. We warmed each server for 30 seconds, then measured 60 seconds of traffic. The table gives each pair equal weight.

Filter by architecture, provider or both. The paired view shows how much time Vessel saved or lost on the same machines. The additional frameworks and previous release ran in separate, shorter comparisons.

The comparison with a custom Vite + React server depended on the machine group. Using the median of within-pair changes, standalone latency was 21.9% lower on ARM64 (faster on 16 of 16 pairs) and 22.2% higher on x64 (faster on 1 of 14 pairs). The groups used different VM families and regions, so we can’t attribute that difference to the CPU architecture alone.

#### React servers

30 pairs · 12 rounds · 60 seconds per server per round

| Server | p50 ms | p95 ms | p99 ms | Req/s |
| --- | --- | --- | --- | --- |
| Vessel standalone 0.2.0-alpha.15 | 2.583 | 3.016 | 3.209 | 12,133 |
| Vessel default 0.2.0-alpha.15 | 5.778 | 11.025 | 12.627 | 5,033 |
| Next.js App Router 16.5.3 | 57.821 | 62.733 | 77.097 | 551 |
| Next.js Pages Router 16.5.3 | 20.864 | 30.409 | 44.283 | 1,425 |
| TanStack Start 1.170.3 | 12.572 | 18.423 | 26.291 | 2,376 |
| React Router Node 8.5.5 | 33.607 | 46.570 | 67.665 | 912 |

#### Additional frameworks

30 pairs · 6 rounds · 10 seconds per server per round

| Server | p50 ms | p95 ms | p99 ms | Req/s |
| --- | --- | --- | --- | --- |
| Vessel standalone 0.2.0-alpha.15 | 2.637 | 2.993 | 3.134 | 11,900 |
| Vessel standalone 0.2.0-alpha.14 | 2.642 | 3.028 | 3.175 | 11,925 |
| Astro + React 7.5.3 | 20.103 | 22.627 | 28.595 | 1,554 |
| SvelteKit 3.7.0 | 9.581 | 17.491 | 20.937 | 3,037 |
| Nuxt 4.7.1 | 56.575 | 76.687 | 80.242 | 553 |
| Vite + custom SSR 8.4.6 | 3.178 | 6.131 | 6.701 | 8,952 |

#### Vessel default by release

30 pairs · 4 rounds · 10 seconds per server per round

| Server | p50 ms | p95 ms | p99 ms | Req/s |
| --- | --- | --- | --- | --- |
| Vessel default 0.2.0-alpha.15 | 5.894 | 11.254 | 12.894 | 4,971 |
| Vessel default 0.2.0-alpha.14 | 6.105 | 11.651 | 13.423 | 4,810 |

[Download anonymous cloud results (JSON)](https://vesseljs.com/benchmark-cloud.json)

### Reading the cloud results

The four comparisons were Next.js App Router, Next.js Pages Router, React Router on Node and TanStack Start. For each pair we calculated the percentage reduction in p50 time within each round, then took the median for each comparison. The smallest of the four had to exceed 10%. Any delivery or validation error counted against the pair.

The exact 95% interval for the probability of clearing that margin was 88.4% to 100.0% (two-sided binomial test against 50%, p < 0.0001). This assumes independent draws from this machine mix. The sample is 30 application VMs. The millions of individual requests are repeated observations on those machines.

The paired view compares both servers within each round. We first take the median change for each machine, then the median across machines. We calculate percentages and milliseconds separately. The pair count shows how often the median percentage favored Vessel by any amount. Only the joint React result uses the 10% margin.

For all 30 pairs, the bounds on the median reduction use the eighth and twenty-third ordered changes. Under the same independence assumption, the intervals cover all eight React comparisons together with at least 95.8% confidence. For the six shorter comparisons the corresponding figure is 96.8%. Smaller groups show the observed range.

We kept all 33 warnings across 11 pairs in the score. In 33 blocks, median latency changed by more than 20% between the first and last ten seconds. Google Cloud T2A accounted for 29 warnings. Across all machines, 17 were on standalone and 11 on default. Counting every pair with a warning as a failure leaves 19 passes, below the target of 21.

After scoring, we tried two checks. Removing all six measurements in each of the 30 affected rounds left 30 of 30 pairs above the margin. Comparing standalone’s slower ten-second window against each peer’s faster window across all rounds gave 30 of 30. Neither check explains the variation or changes the original test.

We used 17 AWS and 13 Google Cloud pairs across x64 and ARM64, with four virtual CPUs per server. We reused the VM allocations from a paused alpha.12 test and started fresh sessions. All reported timings use alpha.15 and the comparison builds. VM identity does not guarantee distinct physical hosts. Shared infrastructure may affect independence. The test excludes databases, external services, TLS and CDNs. It cannot predict a particular deployment or isolate the effect of Blood.

The additional framework test covered 30 pairs in six rounds per pair. The separate comparison of the default servers covered 30 pairs in four rounds. Each used five seconds of warmup and ten seconds of measurement. These comparisons are exploratory. The statistical test applies only to the joint React comparison above.

## Browser

Fresh visits in Chrome · Lower is better

### Initial JavaScript

Gzip · 47.6% less than Next.js App Router

| Framework | Version | kB |
| --- | --- | --- |
| SvelteKit | 3.7.0 | 38.4 |
| Vite + custom SSR | 8.4.6 | 73.3 |
| Vessel standalone | 0.2.0-alpha.15 | 73.8 |
| Vessel default | 0.2.0-alpha.15 | 73.8 |
| Astro + React | 7.5.3 | 75.1 |
| Nuxt | 4.7.1 | 80.6 |
| React Router | 8.5.5 | 112.8 |
| TanStack Start | 1.170.3 | 118.6 |
| Next.js Pages Router | 16.5.3 | 125.5 |
| Next.js App Router | 16.5.3 | 140.9 |

### First interaction

Server launch to a working click

| Framework | Version | ms |
| --- | --- | --- |
| SvelteKit | 3.7.0 | 120.5 |
| Vite + custom SSR | 8.4.6 | 123.7 |
| React Router | 8.5.5 | 146.1 |
| TanStack Start | 1.170.3 | 151.2 |
| Nuxt | 4.7.1 | 157.0 |
| Astro + React | 7.5.3 | 166.5 |
| Vessel standalone | 0.2.0-alpha.15 | 202.7 |
| Vessel default | 0.2.0-alpha.15 | 253.0 |
| Next.js Pages Router | 16.5.3 | 272.4 |
| Next.js App Router | 16.5.3 | 326.1 |

### First HTML

Server launch to verified HTML

| Framework | Version | ms |
| --- | --- | --- |
| SvelteKit | 3.7.0 | 78.8 |
| Vite + custom SSR | 8.4.6 | 81.7 |
| TanStack Start | 1.170.3 | 99.1 |
| React Router | 8.5.5 | 103.4 |
| Nuxt | 4.7.1 | 103.7 |
| Astro + React | 7.5.3 | 134.7 |
| Vessel standalone | 0.2.0-alpha.15 | 162.7 |
| Next.js Pages Router | 16.5.3 | 208.8 |
| Vessel default | 0.2.0-alpha.15 | 210.9 |
| Next.js App Router | 16.5.3 | 285.5 |

### Client navigation

Record detail to the catalog home page

| Framework | Version | ms |
| --- | --- | --- |
| Vessel standalone | 0.2.0-alpha.15 | 26.1 |
| Vite + custom SSR | 8.4.6 | 31.4 |
| React Router | 8.5.5 | 33.3 |
| Vessel default | 0.2.0-alpha.15 | 34.1 |
| TanStack Start | 1.170.3 | 34.4 |
| SvelteKit | 3.7.0 | 34.6 |
| Next.js Pages Router | 16.5.3 | 35.8 |
| Next.js App Router | 16.5.3 | 39.9 |
| Nuxt | 4.7.1 | 43.7 |
| Astro + React | 7.5.3 | 50.5 |

### First contentful paint

Warm server · From navigation to first paint

| Framework | Version | ms |
| --- | --- | --- |
| Vessel standalone | 0.2.0-alpha.15 | 32.0 |
| Vessel default | 0.2.0-alpha.15 | 32.0 |
| Next.js App Router | 16.5.3 | 32.0 |
| Next.js Pages Router | 16.5.3 | 32.0 |
| TanStack Start | 1.170.3 | 32.0 |
| Astro + React | 7.5.3 | 32.0 |
| Nuxt | 4.7.1 | 32.0 |
| SvelteKit | 3.7.0 | 32.0 |
| Vite + custom SSR | 8.4.6 | 32.0 |
| React Router | 8.5.5 | 36.0 |

### Interaction on a warm server

From navigation to a working click

| Framework | Version | ms |
| --- | --- | --- |
| Next.js Pages Router | 16.5.3 | 38.6 |
| Vite + custom SSR | 8.4.6 | 46.3 |
| Astro + React | 7.5.3 | 47.0 |
| Next.js App Router | 16.5.3 | 47.5 |
| Vessel default | 0.2.0-alpha.15 | 47.8 |
| SvelteKit | 3.7.0 | 47.9 |
| Vessel standalone | 0.2.0-alpha.15 | 49.0 |
| React Router | 8.5.5 | 49.0 |
| TanStack Start | 1.170.3 | 59.4 |
| Nuxt | 4.7.1 | 63.8 |

### How much JavaScript does a form need?

Both apps save a record with a native form. Adding a React counter changes what each app sends to the browser.

#### Native form

Initial JavaScript for a page with a Save button

| Framework | Version | B |
| --- | --- | --- |
| Vessel standalone | 0.2.0-alpha.15 | 0 |
| Next.js App Router | 16.5.3 | 136,735 |

#### Form with a counter

Initial JavaScript after adding a React counter

| Framework | Version | B |
| --- | --- | --- |
| Vessel standalone | 0.2.0-alpha.15 | 70,447 |
| Next.js App Router | 16.5.3 | 137,040 |

The form tests measure external script transfers. The catalog test compresses each script with gzip. [Try an HTML-only form](https://vesseljs.com/data#forms) or [hydrate a single control](https://vesseljs.com/rendering#islands).

### External scripts, inline code and HTML

Vessel `0.2.0-alpha.15` sent zero bytes of JavaScript for a record page with a native Save form. Adding a React counter brought the external scripts to 70,447 bytes, 48.6% less than Next.js App Router `16.5.3` on the same page. All three Vessel servers delivered the same script sizes.

Both apps read a cookie, query SQLite and handle a native POST to the same endpoint. Each visit saved and removed a record, checked both redirects and clicked the counter when scripting was enabled. Server Actions are outside this comparison.

| Page | Framework | External JS (B) | Inline (B) | HTML (B) |
| --- | --- | --- | --- | --- |
| Native form | Vessel 0.2.0-alpha.15 | 0 | 0 | 398 |
| Native form | Next.js 16.5.3 | 136,735 | 3,935 | 4,960 |
| Form with a counter | Vessel 0.2.0-alpha.15 | 70,447 | 27 | 795 |
| Form with a counter | Next.js 16.5.3 | 137,040 | 4,218 | 5,360 |

External scripts use compressed response sizes. Uncompressed HTML includes the inline bytes.

We made 96 visits in fresh Chrome 159 contexts across two runs. Each page and server had six visits with scripting enabled and six with it disabled. All forms worked in both cases. [Try an HTML-only form](https://vesseljs.com/data#forms) or [hydrate a single control](https://vesseljs.com/rendering#islands).

## Development

100 pages · Dependencies installed · Lower is better

### Edit to paint

Save to two frames with state intact

| Framework | Version | ms |
| --- | --- | --- |
| Vessel default | 0.2.0-alpha.15 | 26.9 |
| Vessel on Node | 0.2.0-alpha.15 | 27.0 |
| Nuxt | 4.7.1 | 27.1 |
| Next.js Pages Router | 16.5.3 | 27.8 |
| Next.js App Router | 16.5.3 | 34.1 |
| Vite + custom SSR | 8.4.6 | 42.5 |
| TanStack Start | 1.170.3 | 43.3 |
| Astro + React | 7.5.3 | 43.4 |
| React Router | 8.5.5 | 43.8 |

### Dev server startup

Launch to first working click

| Framework | Version | ms |
| --- | --- | --- |
| Vite + custom SSR | 8.4.6 | 1,515.7 |
| Vessel on Node | 0.2.0-alpha.15 | 1,799.8 |
| Vessel default | 0.2.0-alpha.15 | 1,886.9 |
| SvelteKit | 3.7.0 | 2,164.0 |
| React Router | 8.5.5 | 2,715.3 |
| Next.js Pages Router | 16.5.3 | 3,124.2 |
| Next.js App Router | 16.5.3 | 3,995.9 |
| TanStack Start | 1.170.3 | 4,006.3 |
| Astro + React | 7.5.3 | 4,600.4 |
| Nuxt | 4.7.1 | 4,613.9 |

### Clean build

100 pages · Dependencies installed

| Framework | Version | s |
| --- | --- | --- |
| Vessel default | 0.2.0-alpha.15 | 1.719 |
| Vite + custom SSR | 8.4.6 | 2.072 |
| Vessel standalone | 0.2.0-alpha.15 | 2.136 |
| SvelteKit | 3.7.0 | 3.241 |
| React Router | 8.5.5 | 3.842 |
| TanStack Start | 1.170.3 | 4.440 |
| Astro + React | 7.5.3 | 4.645 |
| Next.js Pages Router | 16.5.3 | 4.844 |
| Next.js App Router | 16.5.3 | 5.366 |
| Nuxt | 4.7.1 | 6.154 |

### Rebuild after an edit

One heading change after an unchanged build

| Framework | Version | s |
| --- | --- | --- |
| Vite + custom SSR | 8.4.6 | 0.441 |
| Vessel default | 0.2.0-alpha.15 | 0.673 |
| Astro + React | 7.5.3 | 0.735 |
| Vessel standalone | 0.2.0-alpha.15 | 0.903 |
| SvelteKit | 3.7.0 | 1.433 |
| React Router | 8.5.5 | 1.739 |
| Next.js Pages Router | 16.5.3 | 1.759 |
| Next.js App Router | 16.5.3 | 1.990 |
| TanStack Start | 1.170.3 | 2.049 |
| Nuxt | 4.7.1 | 2.410 |

The edit chart includes only complete sequences with state preserved. [Read the test conditions](https://vesseljs.com/benchmarks#part-7).

### Project and page sizes

The 100-page catalog has a search field, a counter and client navigation. Choose a browser view to compare what a visitor needs. Choose a project view to see what the developer downloads, installs and builds.

The default and standalone Vessel builds share the same dependencies. Standalone bundles its server runtime into one executable. Most other builds need a separate Node.js installation and some also need packages at runtime. Build size alone cannot tell you the total cost of deployment.

#### Browser · Record detail

| Configuration | Scripts kB | HTML kB | Other kB | Total kB |
| --- | --- | --- | --- | --- |
| Vessel standalone | 73.789 | 0.898 | 0.618 | 75.305 |
| Vessel default | 73.789 | 0.898 | 0.618 | 75.305 |
| Next.js App Router | 140.865 | 2.278 | 0.355 | 143.498 |
| Next.js Pages Router | 125.526 | 1.095 | 0.355 | 126.976 |
| TanStack Start | 118.583 | 1.149 | 0.355 | 120.087 |
| React Router Node | 112.790 | 1.454 | 0.626 | 114.870 |
| React Router Serve | 112.790 | 1.454 | 0.626 | 114.870 |
| Astro + React | 75.085 | 3.238 | 0.000 | 78.323 |
| Nuxt | 80.586 | 1.107 | 0.355 | 82.048 |
| SvelteKit | 38.424 | 1.076 | 0.355 | 39.855 |
| Vite + custom SSR | 73.263 | 0.684 | 0.355 | 74.302 |

#### Browser · Catalog home

| Configuration | Scripts kB | HTML kB | Other kB | Total kB |
| --- | --- | --- | --- | --- |
| Vessel standalone | 73.789 | 0.896 | 0.618 | 75.303 |
| Vessel default | 73.789 | 0.896 | 0.618 | 75.303 |
| Next.js App Router | 140.865 | 2.197 | 0.355 | 143.417 |
| Next.js Pages Router | 125.516 | 1.093 | 0.355 | 126.964 |
| TanStack Start | 118.583 | 1.136 | 0.355 | 120.074 |
| React Router Node | 112.790 | 1.429 | 0.629 | 114.848 |
| React Router Serve | 112.790 | 1.429 | 0.629 | 114.848 |
| Astro + React | 75.085 | 3.239 | 0.000 | 78.324 |
| Nuxt | 80.540 | 1.105 | 0.355 | 82.000 |
| SvelteKit | 38.424 | 1.069 | 0.355 | 39.848 |
| Vite + custom SSR | 73.269 | 0.686 | 0.355 | 74.310 |

#### Project · macOS ARM64

| Configuration | Package MB | All archives MB | Installed MB | Build MB |
| --- | --- | --- | --- | --- |
| Vessel standalone | 0.912 | 17.637 | 70.920 | 48.567 |
| Vessel default | 0.912 | 17.637 | 70.920 | 0.588 |
| Next.js App Router | 45.598 | 102.038 | 366.526 | 10.092 |
| Next.js Pages Router | 45.598 | 102.038 | 366.526 | 10.155 |
| TanStack Start | 0.032 | 34.972 | 126.783 | 1.669 |
| React Router Serve | 0.685 | 26.440 | 96.075 | 0.538 |
| Astro + React | 0.921 | 50.793 | 153.988 | 1.001 |
| Nuxt | 0.639 | 51.669 | 166.533 | 1.899 |
| SvelteKit | 0.442 | 16.876 | 44.542 | 1.832 |
| Vite + custom SSR | 0.658 | 16.429 | 45.195 | 0.330 |

#### Project · Linux ARM64

| Configuration | Package MB | All archives MB | Installed MB | Build MB |
| --- | --- | --- | --- | --- |
| Vessel standalone | 0.912 | 21.217 | 79.889 | 54.182 |
| Vessel default | 0.912 | 21.217 | 79.889 | 0.586 |
| Next.js App Router | 45.598 | 144.538 | 477.712 | 10.092 |
| Next.js Pages Router | 45.598 | 144.538 | 477.712 | 10.154 |
| TanStack Start | 0.032 | 35.438 | 127.641 | 1.666 |
| React Router Serve | 0.685 | 26.906 | 96.934 | 0.538 |
| Astro + React | 0.921 | 52.250 | 157.182 | 0.997 |
| Nuxt | 0.639 | 52.343 | 167.880 | 1.963 |
| SvelteKit | 0.442 | 17.341 | 45.401 | 1.831 |
| Vite + custom SSR | 0.658 | 16.895 | 46.054 | 0.330 |

### npm downloads through alpha.17

The `vessel-react` archive for 0.2.0-alpha.17 is 29,717 bytes smaller than alpha.15, a 3.3% reduction. These are the compressed files on npm, before installing dependencies.

The starter generator runs when creating an app. Only standalone builds fetch the platform runtime. The table shows bytes for Apple silicon. Browser JavaScript is measured separately.

| Release | SDK (bytes) | Generator (bytes) | Mac ARM64 runtime (bytes) |
| --- | --- | --- | --- |
| 0.2.0-alpha.17 | 882,674 | 80,089 | 17,312,133 |
| 0.2.0-alpha.16 | 912,554 | 80,085 | 17,293,416 |
| 0.2.0-alpha.15 | 912,391 | 80,085 | 17,293,416 |

### SDK downloads through alpha.15

The `vessel-react` archive grew by 2,845 bytes from alpha.14 to alpha.15. It is 98.4% smaller than alpha.12. Starting with alpha.13, standalone builds fetch a separate runtime for the chosen platform.

These are compressed SDK downloads from npm. Dependencies, the starter generator and optional runtime are separate downloads. For example, the alpha.15 Apple silicon runtime added 17,293,416 bytes on the first standalone build. Browser JavaScript is a separate cost.

| vessel-react | Compressed bytes |
| --- | --- |
| 0.2.0-alpha.12 | 56,782,081 |
| 0.2.0-alpha.13 | 908,085 |
| 0.2.0-alpha.14 | 909,546 |
| 0.2.0-alpha.15 | 912,391 |

[Upgrade an app](https://vesseljs.com/start#upgrade) · [Choose a deployment](https://vesseljs.com/deployment)

### From install to first build

Creating the alpha.15 starter downloaded 24,929,845 bytes of npm archives, including dependencies. With the first standalone build the total was 42,223,261 bytes. The resulting macOS executable was 48,569,840 bytes. The starter sent 75,789 bytes of external JavaScript to Chrome.

We tested 12 fresh projects per release on Apple silicon with Node.js 22.18.0 and npm 10.9.3. The alpha.15 median was 3.01 seconds from project creation through the first build. A local npm mirror removes internet download time. The repeat build worked offline and produced an identical executable.

On the same Mac, the alpha.15 generator failed with `EEXIST` while copying the template on Node.js 24.24.0 and 26.15.1. The copy succeeded on 22.18.0, 22.24.0 and 24.5.0. This check covers new and empty folders. The [downloadable observations](https://vesseljs.com/benchmarks#part-6) include the Node.js checks, transfers and timings for all four releases.

### Exporting 257 static pages

A static export renders one page at a time by default. With a simulated 4 ms delay in each record loader, alpha.15 took 1,847 ms at the default setting and 533 ms with `vessel export --concurrency 16`. When loaders returned immediately, parallelism made little difference.

We timed the full command on macOS across 12 rounds per setting. Every export produced one index and 256 record pages with the same visible content. The wait models independent data requests. A real service may limit how many requests it can handle at once.

| Release | At once | Immediate | 4 ms wait |
| --- | --- | --- | --- |
| α14 | 1 | 543 ms | 1,847 ms |
| α15 | 1 | 523 ms | 1,847 ms |
| α15 | 8 | 523 ms | 608 ms |
| α15 | 16 | 529 ms | 533 ms |

[Deploy a static site](https://vesseljs.com/deployment#export)

## Release comparisons

Matched rounds · Same workload and server mode

### What changed since alpha.14

Alpha.15 can reuse compressed responses. With 32 clients requesting a cached 64 KiB catalog over gzip, the default server took 88.7% less time at p50 in Linux and 89.6% less time on macOS.

The gain depended on reuse. Cycling through 32 records took 90.6% less time in Linux. Cycling through 512 took 2.5% less time. Fresh, uncompressed 256 KiB HTML took 9.0% more time.

With 64 clients requesting fresh HTML containing a 256 KiB base64 field, the default server on Linux took 42.0% less time at p50 and 134.0% more at p95. The p95 time was higher in all 12 rounds. The same macOS test took 8.8% more time at p95.

At 32 clients the p95 result varied. It took 34.0% more time in the first gzip test and 15.7% less in the longer follow-up. Choose Concurrency for the longer tests.

Each row covers 12 matched rounds. Savings use the median percentage change calculated within rounds. Positive savings mean less time or CPU per request.

[Explore matched release comparisons](https://vesseljs.com/benchmarks#release)

## Method and detailed results

Individual rounds are available in the downloads

### What the Vessel rows mean

Both builds run the same React app and use Blood for HTTP. They differ in how they run your server code.

Vessel default runs loaders and renders React in a separate Node.js process. Use `npm run build` and `npm start`. This mode supports the full routing feature set and native Node addons.

Vessel standalone bundles the app, public assets and an embedded V8 engine in one executable. Our tests used one worker. It renders pages and runs APIs without a Node.js installation on the host. Build it with `npm run build -- --standalone`. This experimental mode supports fewer Node APIs and routing features.

The direct Node control also uses the regular build. It lets Node handle HTTP as well as rendering. We measured each complete configuration, so differences include the cost of moving requests between processes.

[Compare deployment options](https://vesseljs.com/deployment#builds) or [build a standalone server](https://vesseljs.com/deployment#part-4).

### How we measured

We tested alpha.15 from npm on December 25, 2026 UTC. The local machine was a 14-core Apple M4 Pro with macOS 26.6.2. The macOS catalog and shop used a Node.js 22.18.0 client. Linux used Node.js 26.15.1. All Node production servers in the catalog and shop used 26.15.1.

Vessel standalone ran one embedded V8 worker. Vessel default used Blood and Node. TanStack Start used Nitro. React Router Serve and the Node adapter used the same application build. The summary charts show the Node adapter. The tables show both servers. React projects installed React 19.3.1.

Astro used its Node adapter, a React island hydrated on load and its client router. SvelteKit used adapter-node. Nuxt used Nitro and Vue. The custom Vite server used React renderToString and hydrateRoot. The implementations produced the same interactive catalog with different routing and hydration strategies.

For each workload we rotated server order and warmed each block. Clients reused HTTP connections on loopback and validated every response. Four driver threads shared the 32-client catalog. The server and driver shared the host, which can limit throughput.

Each round reports time through the last byte at the 50th, 95th and 99th percentiles. The tables take the median of each statistic across rounds. The Linux headline uses the unrounded medians with Next.js App Router as the baseline. These repeated rounds on one computer describe the tested setup.

CPU time and resident memory (RSS) cover the process tree. We took the larger RSS reading from before and after each timed block. Shared pages may count twice. Linux CPU measurements have clock-tick resolution.

### Browser and development

Chrome 159 opened the same record in 12 isolated contexts per configuration. The clock ran from production server launch to verified HTML and then to a working click. Chrome was already open. Client navigation timed the move back to the catalog.

The warm-server test started the clock at navigation. After 32 valid warmup pages, each of 12 processes served three new Chrome contexts. The charts show the median across the 12 sets of three visits. First contentful paint uses the browser clock. The click test waits for the counter to change.

For the catalog, we compressed each external script separately at gzip level 6. The total includes React or the corresponding runtime and application code. It excludes inline scripts, headers and HTML. The form study above uses the actual transferred response bodies.

Build timings include 12 clean builds with dependencies and any standalone runtime already installed. Each edited build follows an unchanged rebuild. Vessel, Next.js, React Router and TanStack Start include type checks. The other build commands omit a separate check. Vite builds the client and server separately.

In the first development run, one Astro page failed to connect after a temporary port opened. We repeated the entire run for every framework. The charts use that second run, including the time spent waiting for Astro and Nuxt to report readiness. The download keeps both sets of launches.

Each of 12 development launches attempts ten edits. An edit must update the heading and preserve the counter, search filter and document through two animation frames. We take the median of ten edits within a launch, then the median across launches. Only complete sets of 12 sequences qualify.

SvelteKit retained state on 0 of 120 observed edits and completed 0 of 12 sequences. The download includes the full edit coverage.

### Fresh HTML on Linux

At 32 clients, standalone Vessel `0.2.0-alpha.15` had 96.2% lower median response time than Next.js App Router. A full response took 0.768 ms for Vessel and 19.990 ms for Next.js at p50. Vessel had the lower p50 in 12 of 12 rounds.

Vessel used 95.1% less CPU time per request and 88.2% less resident memory across the server processes. At p95, responses took 1.219 ms for Vessel and 26.194 ms for Next.js.

The smallest median in this test was 0.577 ms for a custom React server built with Vite. Vite supplies the build tools. This small server implements routing, server rendering and hydration for the catalog, with fewer features than a full framework.

These are local results for a 100-page catalog in a Linux ARM64 virtual machine on an Apple M4 Pro. Each request rendered fresh HTML using in-memory data and a new identifier. A different workload, deployment or client count can change the order.

| Server | Req/s | p50 ms | p95 ms | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- |
| Vessel standalone 0.2.0-alpha.15 | 37,931 | 0.77 | 1.22 | 43.0 | 46.7 |
| Vessel default 0.2.0-alpha.15 | 22,939 | 1.11 | 2.45 | 72.5 | 239.2 |
| Next.js App Router 16.5.3 | 1,555 | 19.99 | 26.19 | 875.0 | 397.0 |
| Next.js Pages Router 16.5.3 | 4,949 | 5.89 | 9.46 | 287.0 | 340.7 |
| TanStack Start 1.170.3 | 9,802 | 2.83 | 5.17 | 151.0 | 255.7 |
| React Router Node 8.5.5 | 2,752 | 10.98 | 17.08 | 469.0 | 307.4 |
| React Router Serve 8.5.5 | 2,188 | 14.21 | 17.84 | 606.0 | 281.7 |
| Astro + React 7.5.3 | 5,792 | 4.95 | 7.62 | 237.5 | 267.3 |
| Nuxt 4.7.1 | 1,785 | 17.15 | 23.59 | 883.5 | 347.7 |
| SvelteKit 3.7.0 | 12,920 | 2.01 | 4.33 | 119.0 | 241.0 |
| Vite + custom SSR 8.4.6 | 43,602 | 0.58 | 1.34 | 28.5 | 96.0 |

32 clients · 12 rounds · 10,000 requests per server per round

### Fresh HTML on macOS

Standalone Vessel served 42,788 requests per second with a median response time of 0.682 ms. The default server served 28,583 requests per second at 0.887 ms. Next.js App Router served 1,872 requests per second at 16.988 ms.

| Server | Req/s | p50 ms | p95 ms | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- |
| Vessel standalone 0.2.0-alpha.15 | 42,788 | 0.68 | 1.03 | 40.8 | 48.0 |
| Vessel default 0.2.0-alpha.15 | 28,583 | 0.89 | 1.85 | 60.4 | 260.6 |
| Next.js App Router 16.5.3 | 1,872 | 16.99 | 20.13 | 734.1 | 426.7 |
| Next.js Pages Router 16.5.3 | 6,095 | 4.85 | 7.56 | 235.3 | 349.5 |
| TanStack Start 1.170.3 | 11,478 | 2.41 | 4.39 | 129.0 | 264.9 |
| React Router Node 8.5.5 | 3,340 | 9.08 | 13.81 | 388.9 | 311.4 |
| React Router Serve 8.5.5 | 2,832 | 11.01 | 13.21 | 470.2 | 309.0 |
| Astro + React 7.5.3 | 7,316 | 4.16 | 6.88 | 188.0 | 288.6 |
| Nuxt 4.7.1 | 2,142 | 14.72 | 19.38 | 743.7 | 324.9 |
| SvelteKit 3.7.0 | 16,101 | 1.61 | 3.43 | 93.5 | 256.4 |
| Vite + custom SSR 8.4.6 | 43,283 | 0.62 | 1.25 | 27.8 | 95.0 |

32 clients · 12 rounds · 10,000 requests per server per round

### Signed-in shop on macOS

Shoppers searched the catalog, opened records, saved a record and removed it. Every ten requests included six fresh pages, two JSON reads and two SQLite writes. Each shopper had a separate session. The test checked the final list for every shopper against the database.

The Pages Router used getServerSideProps for HTML. Both Next.js builds used an App Router handler for JSON. An additional 12-round comparison added Astro, SvelteKit, Nuxt and the custom Vite server. Choose Extended shop in the trial explorer to see it separately.

| Server | Req/s | p50 ms | p95 ms | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- |
| Vessel standalone 0.2.0-alpha.15 | 11,058 | 2.66 | 3.30 | 102.4 | 67.2 |
| Vessel default 0.2.0-alpha.15 | 7,061 | 3.30 | 10.73 | 176.2 | 248.0 |
| Vessel on Node 0.2.0-alpha.15 | 6,441 | 4.56 | 6.96 | 165.6 | 185.8 |
| Next.js App Router 16.5.3 | 1,679 | 24.88 | 33.87 | 749.5 | 374.9 |
| Next.js Pages Router 16.5.3 | 2,622 | 11.60 | 16.81 | 442.8 | 328.8 |
| TanStack Start 1.170.3 | 4,969 | 6.03 | 8.57 | 239.1 | 254.0 |
| React Router Node 8.5.5 | 3,691 | 8.14 | 12.22 | 309.7 | 250.1 |

32 clients · 16 rounds · 10,240 requests per server per round

### Signed-in shop on Linux

The Linux ARM64 virtual machine ran the same shop with a fresh SQLite database for each launch. One load generator drove both the single-client and 32-client workloads. The trial explorer includes both.

| Server | Req/s | p50 ms | p95 ms | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- |
| Vessel standalone 0.2.0-alpha.15 | 13,235 | 2.35 | 2.95 | 99.1 | 63.5 |
| Vessel default 0.2.0-alpha.15 | 8,306 | 3.47 | 6.32 | 165.5 | 239.6 |
| Vessel on Node 0.2.0-alpha.15 | 8,529 | 3.28 | 5.52 | 138.7 | 181.9 |
| Next.js App Router 16.5.3 | 1,503 | 27.52 | 37.25 | 854.0 | 362.4 |
| Next.js Pages Router 16.5.3 | 2,616 | 11.57 | 16.25 | 446.3 | 331.9 |
| TanStack Start 1.170.3 | 5,164 | 5.63 | 9.00 | 238.8 | 248.1 |
| React Router Node 8.5.5 | 3,845 | 7.58 | 11.69 | 309.1 | 243.5 |

32 clients · 16 rounds · 10,240 requests per server per round

[Download catalog data (JSON)](https://vesseljs.com/benchmarks.json) · [Download record data (JSON)](https://vesseljs.com/delivery.json)

## Historical studies

- [Vessel 0.2.0-alpha.15 · From server to browser](https://vesseljs.com/benchmarks/alpha-15) Compare 30 server pairs on AWS and Google Cloud, then explore local tests of a catalog, a signed-in shop and development tools. [Data](https://vesseljs.com/studies/alpha-15.json) [Cloud data](https://vesseljs.com/studies/alpha-15-cloud.json)
- [Vessel 0.2.0-alpha.13 · The cost of a Save button](https://vesseljs.com/benchmarks/alpha-13) See what a native form sends to the browser and how that changes when you add a React counter. [Data](https://vesseljs.com/studies/alpha-13.json)
- [Vessel 0.2.0-alpha.6 · Two ways to serve React](https://vesseljs.com/benchmarks/alpha-6) Compare Vessel’s standalone and default servers on fresh HTML, JSON and static files, then follow a visit through the first click. [Data](https://vesseljs.com/studies/alpha-6.json)
