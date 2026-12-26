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
| Vessel | 0.2.0-alpha.15 | 1.11 |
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

[How we ran Vessel](https://vesseljs.com/benchmarks#server-modes)

### CPU time per request

Linux ARM64 VM · 91.7% less than Next.js App Router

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

### Server memory · RSS

Linux ARM64 VM · 39.8% less than Next.js App Router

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

### Fresh HTML

macOS · Median response time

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

### Server memory

macOS · Resident memory for fresh HTML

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

### Reading the saved record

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

## Cloud servers

Alpha.15 · 30 pairs · 32 clients

### Fresh HTML on AWS and Google Cloud

For alpha.15, we tested Vessel against four configurations of three React frameworks across 30 server and load generator pairs. We used both routers in Next.js, TanStack Start and React Router with its Node adapter.

Vessel’s median paired reduction in response time was 90.2% against Next.js App Router and 83.0% against React Router. Each request rendered a fresh record from memory for one of 32 concurrent clients.

These figures describe one workload. We selected this comparison after collecting the results. The original study’s pass criterion covered a different server configuration. It does not apply to these comparisons.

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

### How we measured across machines

We used 17 AWS and 13 Google Cloud pairs. Each pair had a four-vCPU application server and a separate load generator in the same zone. Hosts may share physical infrastructure. Each pair completed 12 matched rounds across two boots on one day, with 30 seconds of warmup followed by 60 seconds of measurement per server.

The React comparison includes 267,261,677 checked responses with 0 errors across the five configurations shown. We kept all 16 timing warnings across 5 pairs. These blocks differed by more than 20% in p50 between their first and last ten seconds.

For each round we divide Vessel’s p50 by the other server’s p50, subtract that ratio from one and express it as a percentage. We take the median across rounds for each pair, then across pairs. A ratio of the displayed time medians can give a different answer.

The bounds use the eighth and twenty-third ordered changes among 30 pairs. For smaller groups, we show the observed range. Groups overlap. Each pair counts once within a group, regardless of request volume.

The additional frameworks ran in a separate six-round comparison without a matched Vessel result in this report. The release comparison measured alpha.15 against alpha.14 across four rounds. Each of these shorter tests used a five-second warmup and ten measured seconds per server. We keep their results separate.

## Browser

Fresh visits in Chrome · Lower is better

### Initial JavaScript

Gzip · 47.6% less than Next.js App Router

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

### First interaction

Server launch to a working click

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

### First HTML

Server launch to verified HTML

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

### Client navigation

Record detail to the catalog home page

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

### First contentful paint

Warm server · From navigation to first paint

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

### Interaction on a warm server

From navigation to a working click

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

### How much JavaScript does a form need?

Both apps save a record with a native form. Adding a React counter changes what each app sends to the browser.

#### Native form

Initial JavaScript for a page with a Save button

| Framework | Version | B |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 0 |
| Next.js App Router | 16.5.3 | 136,735 |

#### Form with a counter

Initial JavaScript after adding a React counter

| Framework | Version | B |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 70,447 |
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

We made 48 visits in fresh Chrome 159 contexts across two runs. Each page and server had six visits with scripting enabled and six with it disabled. All forms worked in both cases. [Try an HTML-only form](https://vesseljs.com/data#forms) or [hydrate a single control](https://vesseljs.com/rendering#islands).

## Development

100 pages · Dependencies installed · Lower is better

### Edit to paint

Save to two frames with state intact

| Framework | Version | ms |
| --- | --- | --- |
| Vessel | 0.2.0-alpha.15 | 26.9 |
| Nuxt | 4.7.1 | 27.1 |
| Next.js Pages Router | 16.5.3 | 27.8 |
| Next.js App Router | 16.5.3 | 34.1 |
| TanStack Start | 1.170.3 | 43.3 |
| Astro + React | 7.5.3 | 43.4 |
| React Router | 8.5.5 | 43.8 |

### Dev server startup

Launch to first working click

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

### Clean build

100 pages · Dependencies installed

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

### Rebuild after an edit

One heading change after an unchanged build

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

The edit chart includes only complete sequences with state preserved. [Read the test conditions](https://vesseljs.com/benchmarks#part-7).

### Project and page sizes

The 100-page catalog has a search field, a counter and client navigation. Choose a browser view to compare what a visitor needs. Choose a project view to see what the developer downloads, installs and builds.

Output can include copies of dependencies and browser assets. Adding these columns would count some files twice.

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

### npm downloads through alpha.18

The `vessel-react` archive for 0.2.0-alpha.18 is 74,938 bytes smaller than alpha.15 (8.2%). These are the compressed files on npm, before installing dependencies.

The generator creates the app. These downloads exclude dependencies. Browser JavaScript is measured separately.

| Release | SDK (bytes) | Generator (bytes) |
| --- | --- | --- |
| 0.2.0-alpha.18 | 837,453 | 80,292 |
| 0.2.0-alpha.17 | 882,674 | 80,089 |
| 0.2.0-alpha.16 | 912,554 | 80,085 |
| 0.2.0-alpha.15 | 912,391 | 80,085 |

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

Matched rounds · Same workload

### What changed since alpha.14

Alpha.15 can reuse compressed responses. With 32 clients requesting a cached 64 KiB catalog over gzip, the default server took 88.7% less time at p50 in Linux and 89.6% less time on macOS.

The gain depended on reuse. Cycling through 32 records took 90.6% less time in Linux. Cycling through 512 took 2.5% less time. Fresh, uncompressed 256 KiB HTML took 9.0% more time.

With 64 clients requesting fresh HTML containing a 256 KiB base64 field, the default server on Linux took 42.0% less time at p50 and 134.0% more at p95. The p95 time was higher in all 12 rounds. The same macOS test took 8.8% more time at p95.

At 32 clients the p95 result varied. It took 34.0% more time in the first gzip test and 15.7% less in the longer follow-up. Choose Concurrency for the longer tests.

Each row covers 12 matched rounds. Savings use the median percentage change calculated within rounds. Positive savings mean less time or CPU per request.

[Explore matched release comparisons](https://vesseljs.com/benchmarks#release)

## Method and detailed results

Individual rounds are available in the downloads

### How we ran Vessel

We built the app with `npm run build` and started it with `npm start`. Vessel uses Blood for HTTP. A separate Node.js process runs loaders and renders React. The charts include both processes.

[See deployment options](https://vesseljs.com/deployment#builds)

### How we measured

We tested alpha.15 from npm on December 25, 2026 UTC. The local machine was a 14-core Apple M4 Pro with macOS 26.6.2. The macOS catalog and shop used a Node.js 22.18.0 client. Linux used Node.js 26.15.1. All Node production servers in the catalog and shop used 26.15.1.

Vessel used Blood and Node. TanStack Start used Nitro. React Router Serve and the Node adapter used the same application build. The summary charts show the Node adapter. The tables show both servers. React projects installed React 19.3.1.

Astro used its Node adapter, a React island hydrated on load and its client router. SvelteKit used adapter-node. Nuxt used Nitro and Vue.

For each workload we rotated server order and warmed each block. Clients reused HTTP connections on loopback and validated every response. Four driver threads shared the 32-client catalog. The server and driver shared the host, which can limit throughput.

Each round reports time through the last byte at the 50th, 95th and 99th percentiles. The tables take the median of each statistic across rounds. The Linux headline uses the unrounded medians with Next.js App Router as the baseline. These repeated rounds on one computer describe the tested setup.

CPU time and resident memory (RSS) cover the process tree. We took the larger RSS reading from before and after each timed block. Shared pages may count twice. Linux CPU measurements have clock-tick resolution.

### Browser and development

Chrome 159 opened the same record in 12 isolated contexts per configuration. The clock ran from production server launch to verified HTML and then to a working click. Chrome was already open. Client navigation timed the move back to the catalog.

The warm-server test started the clock at navigation. After 32 valid warmup pages, each of 12 processes served three new Chrome contexts. The charts show the median across the 12 sets of three visits. First contentful paint uses the browser clock. The click test waits for the counter to change.

For the catalog, we compressed each external script separately at gzip level 6. The total includes React or the corresponding runtime and application code. It excludes inline scripts, headers and HTML. The form study above uses the actual transferred response bodies.

Build timings include 12 clean builds with dependencies already installed. Each edited build follows an unchanged rebuild. Vessel, Next.js, React Router and TanStack Start include type checks. The other build commands omit a separate check.

In the first development run, one Astro page failed to connect after a temporary port opened. We repeated the entire run for every framework. The charts use that second run, including the time spent waiting for Astro and Nuxt to report readiness. The download keeps both sets of launches.

Each of 12 development launches attempts ten edits. An edit must update the heading and preserve the counter, search filter and document through two animation frames. We take the median of ten edits within a launch, then the median across launches. Only complete sets of 12 sequences qualify.

SvelteKit retained state on 0 of 120 observed edits and completed 0 of 12 sequences. The download includes the full edit coverage.

### Fresh HTML on Linux

At 32 clients, Vessel `0.2.0-alpha.15` had 94.4% lower median response time than Next.js App Router. A full response took 1.110 ms for Vessel and 19.990 ms for Next.js at p50. Vessel had the lower p50 in 12 of 12 rounds.

Vessel used 91.7% less CPU time per request and 39.8% less resident memory across the server processes. At p95, responses took 2.447 ms for Vessel and 26.194 ms for Next.js.

These are local results for a 100-page catalog in a Linux ARM64 virtual machine on an Apple M4 Pro. Each request rendered fresh HTML using in-memory data and a new identifier. A different workload, deployment or client count can change the order.

| Server | Req/s | p50 ms | p95 ms | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.15 | 22,939 | 1.11 | 2.45 | 72.5 | 239.2 |
| Next.js App Router 16.5.3 | 1,555 | 19.99 | 26.19 | 875.0 | 397.0 |
| Next.js Pages Router 16.5.3 | 4,949 | 5.89 | 9.46 | 287.0 | 340.7 |
| TanStack Start 1.170.3 | 9,802 | 2.83 | 5.17 | 151.0 | 255.7 |
| React Router Node 8.5.5 | 2,752 | 10.98 | 17.08 | 469.0 | 307.4 |
| React Router Serve 8.5.5 | 2,188 | 14.21 | 17.84 | 606.0 | 281.7 |
| Astro + React 7.5.3 | 5,792 | 4.95 | 7.62 | 237.5 | 267.3 |
| Nuxt 4.7.1 | 1,785 | 17.15 | 23.59 | 883.5 | 347.7 |
| SvelteKit 3.7.0 | 12,920 | 2.01 | 4.33 | 119.0 | 241.0 |

32 clients · 12 rounds · 10,000 requests per server per round

### Fresh HTML on macOS

At 32 clients, Vessel served 28,583 requests per second with a median response time of 0.887 ms. Next.js App Router served 1,872 requests per second at 16.988 ms.

| Server | Req/s | p50 ms | p95 ms | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.15 | 28,583 | 0.89 | 1.85 | 60.4 | 260.6 |
| Next.js App Router 16.5.3 | 1,872 | 16.99 | 20.13 | 734.1 | 426.7 |
| Next.js Pages Router 16.5.3 | 6,095 | 4.85 | 7.56 | 235.3 | 349.5 |
| TanStack Start 1.170.3 | 11,478 | 2.41 | 4.39 | 129.0 | 264.9 |
| React Router Node 8.5.5 | 3,340 | 9.08 | 13.81 | 388.9 | 311.4 |
| React Router Serve 8.5.5 | 2,832 | 11.01 | 13.21 | 470.2 | 309.0 |
| Astro + React 7.5.3 | 7,316 | 4.16 | 6.88 | 188.0 | 288.6 |
| Nuxt 4.7.1 | 2,142 | 14.72 | 19.38 | 743.7 | 324.9 |
| SvelteKit 3.7.0 | 16,101 | 1.61 | 3.43 | 93.5 | 256.4 |

32 clients · 12 rounds · 10,000 requests per server per round

### Signed-in shop on macOS

Shoppers searched the catalog, opened records, saved a record and removed it. Every ten requests included six fresh pages, two JSON reads and two SQLite writes. Each shopper had a separate session. The test checked the final list for every shopper against the database.

The Pages Router used getServerSideProps for HTML. Both Next.js builds used an App Router handler for JSON. An additional 12-round comparison added Astro, SvelteKit and Nuxt. Choose Extended shop in the trial explorer to see it separately.

| Server | Req/s | p50 ms | p95 ms | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.15 | 7,061 | 3.30 | 10.73 | 176.2 | 248.0 |
| Next.js App Router 16.5.3 | 1,679 | 24.88 | 33.87 | 749.5 | 374.9 |
| Next.js Pages Router 16.5.3 | 2,622 | 11.60 | 16.81 | 442.8 | 328.8 |
| TanStack Start 1.170.3 | 4,969 | 6.03 | 8.57 | 239.1 | 254.0 |
| React Router Node 8.5.5 | 3,691 | 8.14 | 12.22 | 309.7 | 250.1 |

32 clients · 16 rounds · 10,240 requests per server per round

### Signed-in shop on Linux

The Linux ARM64 virtual machine ran the same shop with a fresh SQLite database for each launch. One load generator drove both the single-client and 32-client workloads. The trial explorer includes both.

| Server | Req/s | p50 ms | p95 ms | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- |
| Vessel 0.2.0-alpha.15 | 8,306 | 3.47 | 6.32 | 165.5 | 239.6 |
| Next.js App Router 16.5.3 | 1,503 | 27.52 | 37.25 | 854.0 | 362.4 |
| Next.js Pages Router 16.5.3 | 2,616 | 11.57 | 16.25 | 446.3 | 331.9 |
| TanStack Start 1.170.3 | 5,164 | 5.63 | 9.00 | 238.8 | 248.1 |
| React Router Node 8.5.5 | 3,845 | 7.58 | 11.69 | 309.1 | 243.5 |

32 clients · 16 rounds · 10,240 requests per server per round

[Download catalog data (JSON)](https://vesseljs.com/benchmarks.json) · [Download record data (JSON)](https://vesseljs.com/delivery.json)

## Historical studies

- [Vessel 0.2.0-alpha.15 · From server to browser](https://vesseljs.com/benchmarks/alpha-15) Compare 30 server pairs on AWS and Google Cloud, then explore local tests of a catalog, a signed-in shop and development tools. [Data](https://vesseljs.com/studies/alpha-15.json) [Cloud data](https://vesseljs.com/studies/alpha-15-cloud.json)
- [Vessel 0.2.0-alpha.13 · The cost of a Save button](https://vesseljs.com/benchmarks/alpha-13) See what a native form sends to the browser and how that changes when you add a React counter. [Data](https://vesseljs.com/studies/alpha-13.json)
- [Vessel 0.2.0-alpha.6 · A 100-page React catalog](https://vesseljs.com/benchmarks/alpha-6) Compare the frameworks on fresh HTML, JSON and static files, then follow a visit through the first click. [Data](https://vesseljs.com/studies/alpha-6.json)
