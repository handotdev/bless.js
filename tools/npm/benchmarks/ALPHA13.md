# Vessel 0.2.0-alpha.13 on a personalized record

A native Save form **shipped no scripts** in Vessel. Adding an interactive counter brought the external script bodies to **70,447 bytes**, 48.6% below Next.js App Router 16.5.3 on the same page. The forms worked with JavaScript disabled in both apps.

[Explore the results](https://vesseljs.com/benchmarks#delivery) or [download both runs](../../../examples/docs/public/delivery.json). The JSON includes package integrity values, source hashes, browser requests and every timed block. The SDK archive matched the public npm tarball byte for byte.

## What a visitor downloads

| Page | Server | External JS bytes | Inline bytes | HTML bytes |
| --- | --- | ---: | ---: | ---: |
| Native form | Vessel | 0 | 0 | 398 |
| Native form | Next.js | 136,735 | 3,935 | 4,960 |
| Form and counter | Vessel | 70,447 | 27 | 795 |
| Form and counter | Next.js | 137,040 | 4,218 | 5,360 |

Each row held across two runs. All three Vessel configurations produced the same totals. Chrome reported external script response bodies via `encodedBodySize` on a fresh visit with scripting enabled. This includes React and application code and excludes HTTP headers. The HTML column counts decoded document bytes, including inline script contents and JSON. Adding the inline column again would double count it. The [earlier catalog chart](https://vesseljs.com/benchmarks#part-7) uses a separate gzip calculation and a different app.

Both apps read the same cookie and SQLite data. The [source generator](record-source.mjs) shares the query, JSX and native `POST /pick` endpoint. Next.js uses a dynamic Server Component with a client module for the counter. Vessel uses `load` and an isolated React control. This tests page delivery, with no framework-specific mutation API in the workload.

The [browser test](record-browser.mjs) made 96 visits in fresh Chrome contexts. For each page and server there were six with scripting enabled and six with it disabled. It compared rendered markup, saved the record, removed it and checked both redirects and counts. With scripting enabled, it also clicked the counter. Disabled visits test behavior only.

## Reading the record

The [HTTP driver](record-traffic.mjs) alternated anonymous and saved reads of the form page on loopback. It verified the complete uncompressed response for every read. Each server ran alone with reused connections. Each cell is the median of eight round results. Every block had 192 warmups and 1,536 measured reads. The two runs totaled 196,608 measured reads. Latency covers time to the last byte. The timed work excludes writes, browser execution, TLS and CDN caching.

### First run

| Clients | Server | Pages/s | p50 (ms) | p95 (ms) | p99 (ms) |
| --- | --- | --- | --- | --- | --- |
| 1 | Next.js | 416 | 2.068 | 4.359 | 6.811 |
| 1 | Vessel Node | 4,894 | 0.160 | 0.407 | 0.746 |
| 1 | Vessel Blood + Node | 3,909 | 0.191 | 0.481 | 0.972 |
| 1 | Vessel Blood + V8 | 8,297 | 0.091 | 0.239 | 0.464 |
| 16 | Next.js | 845 | 16.969 | 33.877 | 49.168 |
| 16 | Vessel Node | 9,416 | 1.390 | 3.270 | 4.852 |
| 16 | Vessel Blood + Node | 9,441 | 1.320 | 3.261 | 4.558 |
| 16 | Vessel Blood + V8 | 27,820 | 0.491 | 1.123 | 1.768 |

### Repeat

| Clients | Server | Pages/s | p50 (ms) | p95 (ms) | p99 (ms) |
| --- | --- | --- | --- | --- | --- |
| 1 | Next.js | 576 | 1.516 | 2.891 | 4.502 |
| 1 | Vessel Node | 4,592 | 0.169 | 0.477 | 0.874 |
| 1 | Vessel Blood + Node | 5,185 | 0.166 | 0.322 | 0.566 |
| 1 | Vessel Blood + V8 | 7,125 | 0.100 | 0.319 | 0.637 |
| 16 | Next.js | 969 | 15.052 | 24.973 | 41.577 |
| 16 | Vessel Node | 10,227 | 1.292 | 3.152 | 4.621 |
| 16 | Vessel Blood + Node | 12,068 | 1.065 | 2.515 | 3.547 |
| 16 | Vessel Blood + V8 | 21,164 | 0.670 | 1.587 | 2.289 |

The machine was shared and busy. At 16 clients, standalone throughput varied from 21,164 to 27,820 pages/s. At one client the default Blood and Node server trailed Node alone in one run and led in the other. Treat the timings as local observations of whole servers. Page size, renderer, routing and background load all affect the comparison.

We used an Apple M4 Pro on macOS ARM64 (Darwin 25.6.0), Chrome 159.0.8154.113 and Node.js 22.18.0 on December 25, 2026 UTC. Both apps installed React and React DOM 19.3.1 and TypeScript 6.0.3. Next.js also bundled React `19.3.0-canary-89d7b2b4-20261123`. Vessel used either Node alone, Blood for HTTP with Node rendering, or a standalone Blood host with one V8 worker. The default install uses the second configuration.

## SDK download

| Published npm tarball | Compressed bytes | Unpacked bytes |
| --- | ---: | ---: |
| `vessel-react@0.2.0-alpha.12` | 56,782,081 | 157,796,537 |
| `vessel-react@0.2.0-alpha.13` | 908,085 | 1,943,346 |

The SDK tarball shrank **98.4%**. These sizes exclude the generator, dependencies and optional standalone runtimes. The first standalone build downloads a verified host for the chosen target, unless it is already cached or supplied locally. This study used `vessel-react-runtime-darwin-arm64@0.2.0-alpha.2` (17,293,416 compressed bytes). See [runtime packages](../README.md#release-prerequisites) for other targets. The npm download and browser payload measure different costs.

## Reproduce the study

To check the saved observations against the fixtures, use `node --test tests/record-comparison.test.mjs`. To collect new results, use a full checkout at `v0.2.0-alpha.13` with Node.js, npm and Chrome. Run the following from the repository root on the same architecture. The comparison installs Next.js offline from the cache populated in the second step.

```sh
export npm_config_cache="$PWD/.work/npm"
npm ci --ignore-scripts --include=dev --include=optional
npm ci --prefix bench/next --ignore-scripts --include=dev --include=optional
VESSEL_NPM_VERSION=0.2.0-alpha.13 npm run pack:npm
node tools/npm/benchmarks/record-comparison.mjs > .work/record-first.json
node tools/npm/benchmarks/record-comparison.mjs > .work/record-repeat.json
```

Compare the `sdk.integrity` field to `npm view vessel-react@0.2.0-alpha.13 dist.integrity`. Print the tables for either new run with the following command.

```sh
node --input-type=module -e '
  import { readFileSync } from "node:fs"
  import { recordTables } from "./tools/npm/benchmarks/delivery-summary.mjs"
  const { browser, server } = recordTables(JSON.parse(readFileSync(process.argv[1])))
  console.log(browser + "\n\n" + server)
' .work/record-first.json
```
