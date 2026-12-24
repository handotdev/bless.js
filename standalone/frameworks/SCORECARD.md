# Vessel performance scorecard

[Interactive charts](results.html) · [Reproduce the tests](README.md) · [What changes with four load drivers?](../lab/drivers/results.html#mac/json/rate/vessel/four) · [Run the app](../START-HERE.md) · [Verification](../vessel/VERIFICATION.md)

**Local alpha, 2026-12-24.** On a 100-page React app at 32 clients, the default Vessel executable served **33,388 requests/s** with a 1.65 ms p95. It won 12/12 paired rounds against the same app on direct Node. At one client its median paired throughput was 1.07× direct Node. Server CPU per response at 32 clients was 22.7% lower.

36,869,120 timed HTTP requests, 0 errors, 462 fresh Chrome visits and 900 state-preserving edits. Counts cover these completed studies. The [separate Linux write failure](../vessel/VERIFICATION.md#concurrent-saves) still matters.

The load generator shares the host with the server. Small gaps can reverse on another machine. This is one Apple M4 Pro with 14 cores running macOS 26.6.2. Linux used a VM on that Mac. These results establish no universal ranking.

## Fresh React HTML at 32 clients

[Primary study](../evidence/bench/vessel-production-01/summary.json) · 12 rounds × 10,000 timed requests per configuration for each workload. Each number is the median of block statistics. The range spans the slowest and fastest blocks. The last column counts rounds where Vessel served more requests per second.

| Server | Requests/s (range) | p50 ms | p95 ms | p99 ms | CPU µs/req | RSS MiB | Vessel wins |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 33,388 (27,764–34,477) | 0.863 | 1.65 | 1.95 | 40.2 | 46.7 | — |
| Direct Node | 26,099 (24,640–29,065) | 1.08 | 2.01 | 2.69 | 52.8 | 173.5 | 12/12 |
| TanStack Start | 12,443 (11,442–13,198) | 2.31 | 4.04 | 5.51 | 126.1 | 260.7 | 12/12 |
| React Router Node | 3,691 (3,516–3,770) | 8.20 | 13.1 | 17.2 | 350.1 | 316.5 | 12/12 |
| React Router Serve | 3,199 (3,062–3,289) | 9.71 | 11.6 | 15.8 | 419.1 | 299.8 | 12/12 |
| Next.js App | 2,214 (2,093–2,294) | 14.2 | 17.2 | 23.6 | 631.8 | 419.2 | 12/12 |

[Separate Pages Router study](../evidence/bench/vessel-pages-01/summary.json) · The page uses per-request data. The Vessel executable has the same digest in both studies.

| Server | Requests/s (range) | p50 ms | p95 ms | p99 ms | CPU µs/req | RSS MiB | Vessel wins |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 33,163 (32,362–33,696) | 0.877 | 1.65 | 1.95 | 40.4 | 47.3 | — |
| Next.js Pages | 6,571 (6,259–6,863) | 4.50 | 7.06 | 9.97 | 228.0 | 352.7 | 12/12 |

### Same-round comparisons

Ratios divide Vessel by the comparison server **within each round**, then take the median. Higher is better for requests/s in SSR, JSON and static columns. Lower is better for p95, CPU per request and resident memory. The [charts](results.html#http-ssr-32/rate/next) show ratios of the two medians instead. That distinction matters when runs vary.

| Compared with | SSR 1 | SSR 32 | Wins at 32 | p95 at 32 | CPU at 32 | RSS at 32 | JSON 32 | Static 32 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Next.js App | 8.09× | 14.93× | 12/12 | 0.10× | 0.06× | 0.11× | 3.73× | 1.83× |
| React Router Serve | 4.94× | 10.35× | 12/12 | 0.14× | 0.10× | 0.16× | 4.64× | 1.78× |
| TanStack Start | 1.67× | 2.69× | 12/12 | 0.41× | 0.32× | 0.18× | 0.99× | 1.07× |
| React Router Node | 4.19× | 9.04× | 12/12 | 0.13× | 0.11× | 0.15× | 3.29× | 1.00× |
| Direct Node | 1.07× | 1.24× | 12/12 | 0.82× | 0.77× | 0.28× | 1.02× | 1.00× |
| Next.js Pages | 2.78× | 5.03× | 12/12 | 0.24× | 0.18× | 0.14× | 2.36× | 1.86× |

## Goals against direct Node

The reference is the same code with the direct Node adapter, except for saves, which use the preserved earlier development server. The memory row includes the complete warm process tree during uncached SSR. The cold goal measures launch through the first working click.

| Goal | Observation | Detail |
| --- | --- | --- |
| Higher fresh SSR at 32 clients | 1.24× in paired rounds | 12/12 wins |
| 30% less steady memory on that route | 72.2% lower | 12/12 lower |
| Halve the time to first working click | 0.31× the time on record detail | 65.6 vs 212.3 ms |
| 2× throughput and p95 no worse in the same round | Fresh SSR 0/12, JSON 0/12 | 32 clients, one worker |
| 2× with four drivers, 32 clients | API with one worker 12/12, SSR with two 12/12 | 2.71× and 2.90× median paired throughput |
| Preserve client weight | 1.00× external JS gzip | 73,570 bytes |
| Keep saves fast and state intact | 26.9 vs 26.8 ms | 900 edits verified across the two studies |

## Cold browser and development

Fresh process to verified record HTML and a working counter, then a client-side navigation. Sizes include the external JS column within the initial gzip total. Each project pins React 19.3.1. Next.js App Router includes React 19.3.0-canary-89d7b2b4-20261123. Node controls ran 26.15.1. Chrome ran 159.0.8154.113.

| Server | HTML ms | Click ms | Navigation ms | JS gzip B | All gzip B | Startup MiB | Idle CPU % |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 24.9 | 65.6 | 32.3 | 73,570 | 75,088 | 20.9 | 0.024 |
| Next.js App | 259.0 | 296.3 | 39.8 | 140,865 | 143,497 | 99.5 | 0.002 |
| React Router Serve | 123.7 | 165.7 | 41.6 | 112,790 | 114,870 | 89.3 | 0.005 |
| TanStack Start | 83.4 | 126.4 | 38.6 | 118,583 | 120,085 | 67.1 | 0.000 |
| React Router Node | 97.6 | 137.5 | 39.1 | 112,790 | 114,870 | 81.0 | 0.000 |
| Direct Node | 166.7 | 212.3 | 36.7 | 73,570 | 75,088 | 76.0 | 0.053 |
| Vessel (Pages run) | 25.3 | 67.6 | 32.1 | 73,570 | 75,089 | 21.7 | 0.024 |
| Next.js Pages | 194.8 | 252.3 | 44.0 | 125,526 | 126,975 | 99.9 | 0.005 |

Vessel emits a standalone executable in the [build study](../evidence/bench/vessel-builds-01/summary.json). The regular development server uses Blood and Node. Every measured save preserved the selected counter, search and current document through two animation frames. The browser measured a paint opportunity. A dash means the test was outside that configuration’s scope.

| Server | Clean s | Repeat s | Changed s | Edit ms | Edit p95 ms | 1,000-page edit ms |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel | 1.335 | 0.810 | 0.912 | 26.9 | 43.3 | 28.1 |
| Next.js App | 3.188 | 2.716 | 2.852 | 42.8 | 58.4 | — |
| React Router Serve | 1.849 | 1.435 | 1.575 | 60.5 | 174.1 | — |
| TanStack Start | 2.186 | 2.085 | 2.438 | 44.9 | 61.4 | — |
| Earlier local server | — | — | — | 26.8 | 44.6 | 26.2 |
| Direct Node | — | — | — | 26.9 | 43.9 | 27.0 |

## Signed-in record shop

[Cross-framework shop](../evidence/bench/vessel-store-01/summary.json) · All six servers run the shop’s React UI, SQLite functions and API handlers. Every ten timed requests include six fresh HTML responses, two JSON reads and two committed changes. Clients use separate cookie jars. Each row includes all operations. The path columns show selected p95 times at 32 clients in milliseconds.

| Server | 1 client req/s | 32 clients req/s | All p95 ms | Search p95 | Catalog p95 | Saved p95 | Add p95 | Remove p95 | CPU µs/req | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel | 7,476 | 12,592 | 3.00 | 3.01 | 3.08 | 3.02 | 3.00 | 3.02 | 93.8 | 67.5 |
| Direct Node | 5,951 | 8,625 | 5.07 | 5.05 | 5.27 | 5.04 | 4.99 | 5.13 | 130.8 | 187.1 |
| TanStack Start | 4,534 | 5,822 | 7.37 | 7.43 | 7.52 | 7.50 | 7.43 | 7.34 | 208.2 | 257.3 |
| React Router Node | 3,586 | 4,690 | 9.54 | 9.68 | 9.64 | 9.51 | 9.43 | 9.51 | 253.0 | 255.4 |
| Next.js Pages | 2,796 | 3,395 | 12.5 | 12.6 | 12.7 | 12.1 | 12.3 | 12.3 | 346.2 | 324.4 |
| Next.js App | 1,507 | 2,019 | 27.5 | 27.6 | 27.6 | 29.9 | 6.38 | 6.38 | 637.7 | 375.4 |

294,912 timed changes. Independent reads after shutdown checked 2,376 final private lists. Before timing, two real browser sessions on each configuration also checked the initial HTML, list view, navigation, saves and reloads. For this mix, Vessel’s median paired throughput was 1.48× direct Node at 32 clients, with 0.59× the p95. The [other shop workload](#scale-data-and-the-shop) includes cache hits and Vessel’s own navigation protocol. Use each comparison independently.

## Scale, data and the shop

Requests per second at 32 clients unless marked otherwise. Extra V8 workers are opt-in. Ratios use the single worker. The final column counts rounds with at least twice direct Node throughput and no worse p95. The 1,000-page app reached 46,745 requests/s with a 0.850 ms p95 at 32 clients. [Build inventory](../evidence/bench/vessel-catalog-01/summary.json).

| Workload | Vessel | Direct Node | Blood + Node | Vessel × 2 | Vessel × 4 | Vs Node | p95 vs Node | CPU vs Node | 2× + p95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [One driver, SSR](../evidence/bench/vessel-direct-01/summary.json) | 32,996 | 26,263 | 27,632 | 32,391 | 32,185 | 1.26× | 0.82× | 0.79× | 0/10 |
| [Four drivers, SSR](../evidence/bench/vessel-pool-01/summary.json) | 46,117 | 25,516 | 27,803 | 74,121 | 78,605 | 1.80× | 0.41× | 0.72× | 0/12 |
| [Four drivers, API](../evidence/bench/vessel-pool-01/summary.json) | 99,460 | 36,565 | 42,716 | 101,047 | 96,514 | 2.71× | 0.35× | 0.53× | 12/12 |
| [1,000 pages](../evidence/bench/vessel-large-01/summary.json) | 46,745 | 26,499 | 28,793 | 74,201 | 76,567 | 1.80× | 0.42× | 0.76× | 0/10 |
| [1,000 pages, one client](../evidence/bench/vessel-large-01/summary.json) | 13,606 | 13,071 | 11,361 | 13,540 | 12,993 | 1.04× | 0.91× | 0.78× | 0/10 |
| [One driver, API](../evidence/bench/vessel-direct-01/summary.json) | 38,553 | 38,616 | 37,237 | 38,709 | 38,664 | 1.02× | 1.03× | 0.71× | 0/10 |
| [Cached data](../evidence/bench/vessel-cache-01/summary.json) | 40,894 | 30,545 | 32,176 | 40,249 | 39,749 | 1.34× | 0.78× | 0.74× | 0/10 |
| [Cache miss](../evidence/bench/vessel-cache-01/summary.json) | 39,479 | 23,614 | 24,410 | 38,395 | 37,887 | 1.72× | 0.65× | 0.68× | 0/10 |
| [Mixed shop](../evidence/bench/vessel-shop-01/summary.json) | 20,791 | 12,584 | 13,345 | 28,017 | 29,766 | 1.64× | 0.53× | 0.65× | 0/12 |
| [Shop, one client](../evidence/bench/vessel-shop-01/summary.json) | 10,488 | 8,219 | 7,808 | 9,647 | 8,740 | 1.24× | 0.78× | 0.68× | 0/12 |
| [Linux arm64](../evidence/bench/vessel-linux-01/summary.json) | 42,130 | 24,595 | 23,428 | 44,887 | — | 1.68× | 0.59× | 0.69× | 0/12 |

At 32 clients, the single-driver and four-driver tests use the same 100-page executable. With four drivers, one worker reached 46,117 fresh pages/s and 99,460 API responses/s. A second worker raised the median paired SSR ratio against direct Node to 2.90×, with 0.77× the CPU per request and 0.35× the resident memory. Worker counts, scheduling and the load generator matter when comparing capacities.

The SQLite shop does actual per-session writes. The concurrent API call completed before the 900 ms delayed response in 12 of 12 single-worker trials. Median API completion took 0.411 ms. The [chart](results.html#shop-shop-32/rate/node) includes eight workers.

| Test | Vessel req/s | Fastest other configuration | Other req/s | Vessel p95 ms | Other p95 ms |
| --- | --- | --- | --- | --- | --- |
| [JSON, one client](../evidence/bench/vessel-assets-01/summary.json) | 17,494 | TanStack Start | 15,834 | 0.062 | 0.073 |
| [Small SVG, one client](../evidence/bench/vessel-assets-01/summary.json) | 27,967 | React Router Node | 22,408 | 0.039 | 0.049 |
| [Large SVG](../evidence/bench/vessel-assets-01/summary.json) | 45,942 | React Router Node | 46,978 | 1.05 | 1.06 |
| [Four drivers, SSR](../evidence/bench/vessel-stress-01/summary.json) | 46,007 | Direct Node | 25,504 | 0.839 | 2.06 |
| [Four drivers, API](../evidence/bench/vessel-stress-01/summary.json) | 98,340 | TanStack Start | 39,828 | 0.526 | 1.43 |
| [Linux API](../evidence/bench/vessel-linux-01/summary.json) | 57,408 | TanStack Start | 45,469 | 1.01 | 1.47 |
| [Linux static](../evidence/bench/vessel-linux-01/summary.json) | 63,379 | React Router Node | 70,587 | 0.847 | 0.781 |

## Four workers and four independent servers

[Matched replica study](../evidence/bench/vessel-replicas-01/summary.json) · [Compare four workers](results.html#replicas-ssr-32/rate/node-group/four) · [Compare four processes](results.html#replicas-ssr-32/rate/node-group/vessel-group) · Eight clients per driver, four drivers, 32 clients total. Single-process Vessel × 4 gives each worker a V8 isolate. The four-server groups use four separate ports with no load balancer. Each driver connects to one server in that group. Baselines with one JS worker take all 32 clients on a single port. The right column counts throughput wins for Vessel × 4 against each row, comparing the same round. Extra processes may count shared resident pages multiple times.

| Server | SSR req/s | p95 ms | CPU µs/req | RSS MiB | JSON req/s | JSON p95 ms | 4-worker wins, SSR |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel · four servers | 98,344 | 0.578 | 53.9 | 181.2 | 116,278 | 0.472 | 7/16 |
| Vessel × 4 | 97,867 | 0.556 | 40.8 | 80.6 | 102,852 | 0.458 | — |
| Direct Node · four servers | 75,533 | 0.901 | 61.7 | 635.8 | 92,408 | 0.836 | 16/16 |
| Vessel | 48,144 | 0.799 | 33.8 | 49.6 | 118,387 | 0.440 | 16/16 |
| Start · four servers | 40,099 | 1.73 | 144.2 | 995.9 | 97,740 | 0.773 | 16/16 |
| Direct Node | 27,449 | 1.89 | 42.8 | 229.3 | 41,200 | 1.38 | 16/16 |
| React Router Node · four servers | 12,504 | 4.64 | 414.1 | 1,013.6 | 41,178 | 1.31 | 16/16 |
| Next App · four servers | 5,756 | 7.50 | 890.5 | 1,576.4 | 34,835 | 1.88 | 16/16 |

**Equal numbers of rendering workers.** With four JS workers on each side, the single Vessel listener served 1.29× as many fresh pages per second as the four direct Node processes. The p95 time was 38.2% lower and CPU per request was 32.8% lower. It won 16/16 rounds on throughput and 16/16 on p95. With [four listeners on both sides](results.html#replicas-ssr-32/rate/node-group/vessel-group), the paired throughput ratio was 1.30×.

**Worker tradeoff.** Relative to the one-worker default in this same run, four workers delivered 2.04× the fresh HTML throughput at 22.3% higher CPU per response. For [JSON](results.html#replicas-json-32/rate/vessel/four), throughput was 13.3% lower and CPU per response was 79.7% higher. Check a representative mix before changing the worker count.

## The same arrival schedule

[Fixed-rate study](../evidence/bench/vessel-arrival-01/summary.json) · These are milliseconds from the scheduled arrival to the end of an uncached HTML response. A slow request cannot push back the clock for the next one. The first two schedules offer the same 1,000 requests/s, either one every millisecond or twenty every 20 ms. Higher rates cover smaller groups, chosen in advance from the throughput studies. A dash means the configuration was outside that comparison.

| Server | 1k/s p95 ms | 1k/s p99 ms | Burst p95 ms | Burst p99 ms | 8k/s p95 ms | 20k/s p95 ms |
| --- | --- | --- | --- | --- | --- | --- |
| Vessel | 0.162 | 0.234 | 0.863 | 1.06 | 0.099 | 0.194 |
| Next.js App | 1.85 | 3.13 | 11.5 | 13.1 | — | — |
| TanStack Start | 0.271 | 0.439 | 2.76 | 3.54 | 0.698 | — |
| Direct Node | 0.174 | 0.273 | 1.26 | 1.56 | 0.163 | 2.08 |
| React Router Node | 0.511 | 0.752 | 7.34 | 8.58 | — | — |
| Blood + Node | 0.207 | 0.320 | 1.29 | 1.63 | 0.225 | — |
| Next.js Pages | 0.393 | 0.598 | 3.79 | 4.51 | — | — |
| React Router Serve | 0.569 | 0.900 | 6.82 | 7.78 | — | — |

How often did a page take more than 1 ms? Across 160,000 requests **per server** in bursts, Vessel missed that example deadline 2,594 times, direct Node 30,187 and Next.js App 160,000. At 20,000 arrivals/s, 2,185 of the 2,798 late Vessel requests were already over 1 ms when the load driver sent them. [Change the deadline](results.html#arrival-burst/end95/node) or [inspect the slowest 1%](ARRIVALS.md).

Any delay on the client counts, including a wait for one of 32 connections. Compare [driver delay](results.html#arrival-even/lag95/next) and [latency after dispatch](results.html#arrival-burst/sent95/next) when interpreting the tail. Each value is the median of 16 block percentiles. The measurements cover a finite train of 10,000 arrivals per block.

## Linux arm64

One native guest on this Mac, offline and unprivileged. Host CPU averaged 22.6% across the study. The HTTP blocks recorded 12.1% median guest CPU. Idle CPU is limited by the guest clock resolution. There is no native x64 timing claim.

| Server | Requests/s (range) | p50 ms | p95 ms | p99 ms | CPU µs/req | RSS MiB | Vessel wins |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vessel × 2 | 44,887 (30,765–49,473) | 0.602 | 1.25 | 1.57 | 45.5 | 57.4 | 5/12 |
| Vessel | 42,130 (35,111–46,259) | 0.690 | 1.19 | 1.64 | 37.0 | 46.7 | — |
| Direct Node | 24,595 (23,163–27,861) | 1.14 | 2.08 | 2.97 | 53.0 | 167.6 | 12/12 |
| Blood + Node | 23,428 (18,480–25,979) | 1.16 | 2.21 | 3.20 | 72.0 | 232.5 | 12/12 |
| TanStack Start | 11,252 (9,966–11,984) | 2.53 | 4.67 | 6.10 | 132.5 | 254.7 | 12/12 |
| React Router Node | 3,220 (2,842–3,404) | 9.18 | 14.4 | 19.5 | 386.0 | 306.8 | 12/12 |
| React Router Serve | 2,623 (2,294–2,848) | 11.7 | 14.8 | 19.5 | 497.5 | 277.8 | 12/12 |
| Next.js App | 1,857 (1,694–2,098) | 15.3 | 24.2 | 54.4 | 690.5 | 408.8 | 12/12 |

The one-client Linux run gave Vessel 8,266 fresh pages/s and direct Node 8,756. At 32 clients the preloaded static SVG reached 63,379 on Vessel, 69,982 on direct Node and 70,587 on React Router Node. The API comparison also changes across platforms. With one load driver, Start reached 39,921 on the Mac versus Vessel’s 38,496. In the Linux guest, the same two servers delivered 45,469 and 57,408, respectively.

## Evidence

| Run | HTTP blocks | Median CPU busy | Requests | Cold visits | Checked edits |
| --- | --- | --- | --- | --- | --- |
| [main](../evidence/bench/vessel-production-01/summary.json) | 288 | 30.2% | 2,880,000 | 144 | 0 |
| [pages](../evidence/bench/vessel-pages-01/summary.json) | 96 | 31.4% | 960,000 | 48 | 0 |
| [build](../evidence/bench/vessel-builds-01/summary.json) | 0 | — | 0 | 96 | 0 |
| [dev](../evidence/bench/vessel-dev-01/summary.json) | — | — | 0 | 0 | 720 |
| [linux](../evidence/bench/vessel-linux-01/summary.json) | 384 | 12.1% | 3,840,000 | 0 | 0 |
| [pool](../evidence/bench/vessel-pool-01/summary.json) | 216 | 51.2% | 2,160,000 | 24 | 0 |
| [direct](../evidence/bench/vessel-direct-01/summary.json) | 200 | 23.9% | 2,000,000 | 100 | 0 |
| [cache](../evidence/bench/vessel-cache-01/summary.json) | 200 | 26.9% | 2,000,000 | 0 | 0 |
| [stress](../evidence/bench/vessel-stress-01/summary.json) | 144 | 49.3% | 1,440,000 | 0 | 0 |
| [replicas](../evidence/bench/vessel-replicas-01/summary.json) | 256 | 64.6% | 10,240,000 | 0 | 0 |
| [arrival](../evidence/bench/vessel-arrival-01/summary.json) | 352 | 14.0% | 3,520,000 | 0 | 0 |
| [shop](../evidence/bench/vessel-shop-01/summary.json) | 144 | 21.0% | 1,474,560 | 0 | 0 |
| [store](../evidence/bench/vessel-store-01/summary.json) | 144 | 18.3% | 1,474,560 | 0 | 0 |
| [catalog](../evidence/bench/vessel-catalog-01/summary.json) | — | — | 0 | 0 | 0 |
| [large](../evidence/bench/vessel-large-01/summary.json) | 200 | 50.3% | 2,000,000 | 50 | 0 |
| [assets](../evidence/bench/vessel-assets-01/summary.json) | 288 | 24.6% | 2,880,000 | 0 | 0 |
| [devlarge](../evidence/bench/vessel-devlarge-01/summary.json) | — | — | 0 | 0 | 180 |

The main executable is 48,526,528 bytes, 17,565,245 bytes compressed. Its SHA-256 is c993423af9a43690ea2f301b53cf19bfdedc5e1d5a1402dc9b4daf6e694cf8fa. SDK SHA-256 5394705c642034f2a1e1b9447c43e55fa77f6c999d13a29222a9bdc110feff29. Each summary links by digest to the run record alongside it. See [protocol and limitations](README.md) for environment, warmups, caches, clocks, process accounting, raw samples and earlier experiments.

Regenerate with `node standalone/frameworks/score.mjs`. Verify all release studies and this report with `npm run bench:vessel -- --check`.
