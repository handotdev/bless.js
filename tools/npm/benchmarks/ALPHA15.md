# Vessel 0.2.0-alpha.15 on a personalized record

A native Save form used **zero bytes of JavaScript** on first load in Vessel. A counter brought the external scripts to 70,447 bytes, 48.6% less than Next.js App Router 16.5.3. All three Vessel configurations agreed. These figures are unchanged from [alpha.13](ALPHA13.md).

## What reached Chrome

Both apps read a cookie, retrieve the record from SQLite, and handle a native POST to `/pick`. Each visit saves the record and removes it again, checking both redirects and their resulting counts. We checked 96 visits in total, half with scripting disabled. The counter was tested with scripting enabled.

| Page | Server | JS files | JS body bytes | Inline bytes | HTML bytes | HTML on wire |
| --- | --- | --- | --- | --- | --- | --- |
| Form | Next.js | 5 | 136,735 | 3,935 | 4,960 | 1,952 |
| Form | Vessel Node | 0 | 0 | 0 | 398 | 398 |
| Form | Vessel Blood + Node | 0 | 0 | 0 | 398 | 398 |
| Form | Vessel Blood + V8 | 0 | 0 | 0 | 398 | 398 |
| Counter | Next.js | 6 | 137,040 | 4,218 | 5,360 | 2,041 |
| Counter | Vessel Node | 4 | 70,447 | 27 | 795 | 795 |
| Counter | Vessel Blood + Node | 4 | 70,447 | 27 | 795 | 795 |
| Counter | Vessel Blood + V8 | 4 | 70,447 | 27 | 795 | 795 |

The table shows the first visit with JavaScript enabled. External JavaScript and HTML on the wire use Chrome’s encoded body sizes, excluding headers. The decoded HTML includes the inline data. Transfer compression can change the HTML wire length. The separate catalog test compresses each script at gzip level 6.

## Reading the page

We sent 192 warmups followed by 1,536 timed reads per block. The tables take the median across eight blocks for each server and concurrency level. The 196,608 timed requests exclude writes, browser execution, TLS and CDN caching.

### First run

| Clients | Server | Pages/s | p50 (ms) | p95 (ms) | p99 (ms) |
| --- | --- | --- | --- | --- | --- |
| 1 | Next.js | 381 | 2.200 | 4.670 | 6.851 |
| 1 | Vessel Node | 3,551 | 0.200 | 0.672 | 1.322 |
| 1 | Vessel Blood + Node | 3,167 | 0.224 | 0.780 | 1.311 |
| 1 | Vessel Blood + V8 | 5,815 | 0.123 | 0.385 | 0.677 |
| 16 | Next.js | 804 | 19.019 | 30.574 | 42.897 |
| 16 | Vessel Node | 9,621 | 1.417 | 3.578 | 5.252 |
| 16 | Vessel Blood + Node | 10,098 | 1.242 | 3.222 | 4.251 |
| 16 | Vessel Blood + V8 | 24,139 | 0.505 | 1.501 | 2.220 |

### Repeat

| Clients | Server | Pages/s | p50 (ms) | p95 (ms) | p99 (ms) |
| --- | --- | --- | --- | --- | --- |
| 1 | Next.js | 458 | 1.930 | 3.637 | 5.746 |
| 1 | Vessel Node | 3,714 | 0.184 | 0.599 | 1.030 |
| 1 | Vessel Blood + Node | 3,625 | 0.214 | 0.573 | 1.224 |
| 1 | Vessel Blood + V8 | 8,166 | 0.096 | 0.225 | 0.363 |
| 16 | Next.js | 769 | 18.377 | 30.064 | 50.031 |
| 16 | Vessel Node | 9,900 | 1.298 | 3.279 | 4.757 |
| 16 | Vessel Blood + Node | 9,747 | 1.212 | 3.267 | 5.100 |
| 16 | Vessel Blood + V8 | 22,400 | 0.527 | 1.520 | 2.201 |

At 16 clients the standalone server handled 24,139 and 22,400 pages/s. At one client its median rates were 5,815 and 8,166 pages/s. This spread on a shared Mac is one reason to keep both runs. These measurements compare the complete configurations on this fixture.

Both trials ran on 25 December 2026 UTC using an Apple M4 Pro, macOS ARM64, Chrome 159.0.8154.113 and Node.js 22.18.0. The projects installed React and React DOM 19.3.1 and TypeScript 6.0.3. The App Router bundled React `19.3.0-canary-89d7b2b4-20261123`. Vessel standalone used one V8 worker. Vessel’s default server used Blood and Node.

[Download both runs](../../../examples/docs/public/delivery.json) with every timed block, browser observation, package integrity value and application hash.

## SDK download

| Published npm tarball | Compressed bytes | Unpacked bytes |
| --- | ---: | ---: |
| `vessel-react@0.2.0-alpha.12` | 56,782,081 | 157,796,537 |
| `vessel-react@0.2.0-alpha.13` | 908,085 | 1,943,346 |
| `vessel-react@0.2.0-alpha.14` | 909,546 | 1,948,948 |
| `vessel-react@0.2.0-alpha.15` | 912,391 | 1,958,778 |

The SDK archive grew by 2,845 bytes from alpha.14 to alpha.15. The reduction of 98.4% since alpha.12 came primarily from splitting optional standalone runtimes into separate downloads. The Apple silicon runtime used here was `vessel-react-runtime-darwin-arm64@0.2.0-alpha.2` (17,293,416 compressed bytes). The archive sizes exclude dependencies and the starter generator.

## Reproduce the study

To check the saved observations against the fixtures, use `node --test tests/record-comparison.test.mjs`. To collect new results, use a full checkout at `v0.2.0-alpha.15` with Node.js, npm and Chrome. Run the following from the repository root on the same architecture. The comparison installs Next.js offline from the cache populated in the second step.

```sh
export npm_config_cache="$PWD/.work/npm"
npm ci --ignore-scripts --include=dev --include=optional
npm ci --prefix bench/next --ignore-scripts --include=dev --include=optional
VESSEL_NPM_VERSION=0.2.0-alpha.15 npm run pack:npm
node tools/npm/benchmarks/record-comparison.mjs > .work/record-first.json
node tools/npm/benchmarks/record-comparison.mjs > .work/record-repeat.json
```

Compare the `sdk.integrity` field to `npm view vessel-react@0.2.0-alpha.15 dist.integrity`. Print the tables for either new run with the following command.

```sh
node --input-type=module -e '
  import { readFileSync } from "node:fs"
  import { recordTables } from "./tools/npm/benchmarks/delivery-summary.mjs"
  const { browser, server } = recordTables(JSON.parse(readFileSync(process.argv[1])))
  console.log(browser + "\n\n" + server)
' .work/record-first.json
```
