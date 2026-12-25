# A dynamic record page in Vessel and Next.js

This study used a **private alpha.7 preview**. See [the published alpha.13 results](ALPHA13.md) for two later runs of the same application.

The personalized form opened with **zero script bytes in Vessel**. Chrome received **136,735 bytes of external JavaScript in Next.js**. Both forms worked with scripting disabled. Adding a live counter raised the totals to 70,447 bytes in Vessel and 137,040 in Next.js.

This is a local comparison of two implementations of one page. Both read SQLite on the server, show a visitor's saved count and accept a native form POST. Each has a second version with a small React counter. The Next.js implementation uses an App Router Server Component and isolates the counter in a client module. Vessel uses ordinary React with a server-only `load` export. The native form posts to the same `/pick` handler on both. This comparison measures the cost of visiting and reading the page. It does not time the frameworks' different mutation APIs.

## What the browser receives

<!-- browser -->
| Page | Server | JS files | JS body bytes | Inline bytes | HTML bytes | HTML on wire |
| --- | --- | --- | --- | --- | --- | --- |
| Form | Next.js | 5 | 136,735 | 3,935 | 4,960 | 1,951 |
| Form | Vessel Node | 0 | 0 | 0 | 398 | 398 |
| Form | Vessel Blood + Node | 0 | 0 | 0 | 398 | 398 |
| Form | Vessel Blood + V8 | 0 | 0 | 0 | 398 | 398 |
| Counter | Next.js | 6 | 137,040 | 4,218 | 5,360 | 2,043 |
| Counter | Vessel Node | 4 | 70,447 | 27 | 795 | 795 |
| Counter | Vessel Blood + Node | 4 | 70,447 | 27 | 795 | 795 |
| Counter | Vessel Blood + V8 | 4 | 70,447 | 27 | 795 | 795 |
<!-- /browser -->

The [driver](record-browser.mjs) opened each route in three fresh Chrome contexts with scripting enabled and three with scripting disabled, 48 visits total. It checked the rendered `main`, saved a record, confirmed the changed count and button, removed it and confirmed the empty list. Both submissions had to follow POST, 303, GET. With scripting enabled, the counter had to respond to a click.

The table uses the enabled visits. JS files and JS body bytes cover every initial external script. Chrome's [encoded body size](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceResourceTiming/encodedBodySize) excludes response headers. Inline bytes count the text inside script elements without a `src`, including JSON and framework data. They are already part of the decoded HTML bytes. HTML on wire counts the encoded document body. Add that column to JS body bytes for the combined size of these bodies. It excludes request headers, response headers, icons and later navigations. The disabled visits confirm functionality. Browsers can still download preloads when scripting is off.

The counter uses 48.6% fewer external JavaScript bytes on Vessel in this example. It still loads React and React DOM. In the Next.js implementation the server-rendered page also carries client navigation and React Server Component data. Direct visits leave the benefits of later client-side navigation unmeasured.

## Dynamic reads

<!-- server -->
| Clients | Server | Pages/s | p50 (ms) | p95 (ms) | p99 (ms) |
| --- | --- | --- | --- | --- | --- |
| 1 | Next.js | 948 | 0.974 | 1.622 | 2.052 |
| 1 | Vessel Node | 6,870 | 0.124 | 0.211 | 0.372 |
| 1 | Vessel Blood + Node | 6,327 | 0.141 | 0.220 | 0.356 |
| 1 | Vessel Blood + V8 | 10,745 | 0.086 | 0.118 | 0.146 |
| 16 | Next.js | 1,304 | 12.074 | 14.759 | 18.813 |
| 16 | Vessel Node | 14,002 | 0.942 | 1.860 | 2.951 |
| 16 | Vessel Blood + Node | 15,041 | 0.873 | 1.846 | 2.741 |
| 16 | Vessel Blood + V8 | 34,695 | 0.368 | 0.731 | 0.903 |
<!-- /server -->

On the personalized form, a single standalone worker completed a median 34,695 pages/s at 16 clients. Vessel's Node adapter completed 14,002 and Next.js completed 1,304. Blood with the Node renderer was slower than Node alone at one client and faster at 16. The standalone server also returned much smaller documents than Next.js. Every server performed the same SQLite reads.

The [HTTP driver](record-traffic.mjs) starts a separate saved session for each block of server work. Each reader alternates between anonymous and saved visits. It counts a response only after reading its complete document and verifying the title, saved count, submit button and cache policy. Connections are reused. The driver requests uncompressed HTML to keep compression work out of this timing. These local numbers exclude TLS, third-party services, CDN caching and actual user networks.

Each of the four configurations runs alone. The first four rounds rotate the start order so every server occupies each position once. The next four repeat with the order of 1 and 16 clients reversed. Each block has 192 warmups and 1,536 measured reads, or 98,304 measured documents in total. The table reports the median of eight block results per cell. Latency percentiles use nearest rank within a block. Only the form page is timed. A block starts with an existing cookie and a warmed SQLite connection.

## Inputs and limits

Apple M4 Pro running Darwin 25.6.0 ARM64, Chrome 159.0.8154.113, Node.js 22.18.0, Next.js 16.5.3 and the Vessel 0.2.0-alpha.7 preview. The apps installed React and React DOM 19.3.1 and TypeScript 6.0.3. Next.js also bundles its own React build, `19.3.0-canary-89d7b2b4-20261123`. The standalone host is the pinned Vessel 0.2.0-alpha.2 binary.

[The generator](record-source.mjs) reuses one [page source](dynamic/page.tsx), [form endpoint](dynamic/pick/route.ts) and the shop's [database code](../../../examples/shop/lib/catalog.server.ts). The Next page reads its cookie using [headers](https://nextjs.org/docs/app/api-reference/functions/headers). Its [route handler](https://nextjs.org/docs/app/api-reference/file-conventions/route) gets the original request. Next's production build has to identify the page as dynamic. Content hashes cover the shared query, JSX, counter, database code and endpoint. A separate hash checks the browser markup after removing only Vessel's root marker.

The three Vessel servers start from one build per variant. The Node adapter uses Node for HTTP and rendering. Blood + Node uses the native front end and the Node renderer. Blood + V8 uses one standalone worker and no Node process in the server. Next runs `next start`. These measure whole configurations. They cannot isolate a programming language's contribution or predict performance for other apps.

Run from the repository root after installing the workspace dependencies and packing the preview. The packages pinned in the [Next lockfile](../../../bench/next/package-lock.json) must already be in the local npm cache. The comparison uses a temporary copy, an offline install and local Chrome. It leaves the benchmark fixture and existing applications alone.

```sh
node tools/npm/benchmarks/record-comparison.mjs > .work/record-comparison.json
node tools/npm/benchmarks/delivery-summary.mjs --record
node --test tests/record-comparison.test.mjs
```

The summary and tests read the [saved observations](results/record-comparison.json). The [interactive report](README.md#explore-an-offline-copy) is a static export generated by Vessel with no browser scripts. For the 100-page compiler study and the separate save-flow comparison, see [the delivery measurements](DELIVERY.md).
