# Vessel lightweight preview

The framework archive fell from 56.76 MB to **884 KB**. Creating a new app requested **66% fewer package bytes**. Including one standalone macOS runtime, the total was still **43% smaller**. All 24 fresh installations produced the same signed starter executable.

This compares [main at `02b108e`](results/main-packages.json) with [the local preview](results/matched-packages.json) on an Apple M4 Pro. Both packages use the same local label, `0.2.0-alpha.6`. The recorded SHA-512 values identify the builds. Both use React 19.3.1 and esbuild 0.28.2. The new starter uses TypeScript 7.1.2 in place of 6.0.3. Existing projects can keep their installed compiler. See [reproduction steps](README.md) and [the earlier alpha.2 comparison](ALPHA2.md).

## What a developer downloads

| Compressed bytes | Main | Preview |
| --- | ---: | ---: |
| `create-vessel-app` | 74,643 | 77,093 |
| `vessel-react` | 56,761,934 | 883,934 |
| Fresh starter, all requested tarballs | 74,023,293 | 24,898,396 |
| Fresh starter plus the first standalone Mac build | 74,023,293 | 42,191,812 |

[The local registry](results/first.json) counted every requested tarball, including the generator and optional packages requested by npm. The separate [100-page comparison](results/matched.json) sums only the unique archives in the installed dependency tree, excluding the installer. Those totals were 73,486,868 and 24,359,521 bytes.

Development, static export and the ordinary Blood server need no extra host. The first standalone build fetches one reusable archive. It costs 17.29 MB for Apple silicon, 18.89 MB for Linux ARM64 or 19.71 MB for Linux x64. To move that cost outside a timed build, use [runtime prefetch](../README.md#first-standalone-build). The executable includes the engine and requires no network access or npm installation to start.

## First run in a fresh directory

Each pair ran the ordinary `npx` installer followed by `npm run build -- --standalone` with fresh npm and runtime caches. A loopback registry isolated package transfer and installation from external network conditions. Timings below are medians of 12 runs per build. They include all rounds, with launch order reversed every round.

| Step | Main | Preview | Faster preview rounds |
| --- | ---: | ---: | ---: |
| Create and install | 3.00 s | 1.72 s | 9/12 |
| First standalone build | 2.45 s | 2.48 s | 6/12 |
| Full sequence | 5.77 s | 4.16 s | 9/12 |

The combined median improved 28%. The first build by itself was slightly slower at the median. The total is measured per trial before taking the median, so the two step medians need not add up to it. All three browser scripts, the server code, routing table and entire signed starter matched. Internet transfer rates, disk activity and runtime cache state will affect real installations.

## 100-page standalone builds

The [paired study](results/matched.json) compiled the same Listening Room application with 100 pages and one API route. Each arm ran on Node.js 22.18.0 and npm 10.9.3 with the Mac runtime ready. Each clean trial started without previous build output. Timings include npm startup, strict type checking, bundling, linking, signing and verification.

| Median elapsed time | Main | Preview | Faster preview rounds |
| --- | ---: | ---: | ---: |
| Clean | 1,643 ms | 1,210 ms | 12/12 |
| Unchanged | 1,862 ms | 1,408 ms | 10/12 |
| Shared view edited | 1,812 ms | 1,493 ms | 11/12 |
| Original restored | 1,807 ms | 1,512 ms | 11/12 |

The clean medians differ by 26%. Comparing each round with its paired baseline first gives a median time reduction of 32%. The 500 ms goal remains open. Preparing the runtime from an already available local archive took 1.30 seconds once, outside these 96 builds. The fresh-install experiment above includes first-use preparation.

Disk space was tight on this Mac. One earlier comparison stopped during baseline signing. The completed study used private filesystem clones of the same verified host files after installation. All twelve pairs count, including two baseline builds above five seconds. System load varied substantially, so compare arms within this run.

## Fresh server rendering

All 480,000 timed loopback requests passed freshness and content checks. Each block warmed up for 1,500 requests, then timed 10,000 requests. The table shows medians from twelve blocks per arm at each client count. Latencies are medians of per-block 95th percentiles.

| Standalone server | Main | Preview |
| --- | ---: | ---: |
| 1 client, requests/s | 12,345 | 12,582 |
| 1 client, p95 completion | 105.0 µs | 98.3 µs |
| 32 clients, requests/s | 38,794 | 38,493 |
| 32 clients, p95 completion | 1.394 ms | 1.390 ms |

The clean and restored executables in both arms had the same SHA-256, `4aaf952cdbcb083b1c642c44cb6c4f0df923da1df7e5ed49e4cd1fb7c3be79ca`. Each signed executable was 48,562,976 bytes. The host, server program, route table and seven interactive JavaScript files also matched individually. At 32 clients, each arm won six rounds and the median paired throughput ratio was 1.001. Treat small timing differences between these identical executables as run-to-run variation.

### Mixed static and interactive pages

Adding a `/plain` page to the same 100 interactive pages requires the server to render both kinds of document. The native host, routing table and seven interactive scripts still matched. The embedded renderer changed. The plain page shrank from 1,006 to 302 uncompressed HTML bytes, kept the layout and stylesheet and omitted all scripts. The signed application grew by 16 bytes.

The [first 12 pairs](results/mixed.json) showed 2.4% lower median throughput with one client and 1.1% higher throughput with 32 clients. A [separate run of 48 pairs](results/mixed-repeat.json) rebuilt the same two executable hashes. Each block timed fresh interactive responses after checking the HTML page. The SDK launch order reversed each round, and the client count order reversed every two rounds.

| 48-pair follow-up | Main | Preview | Faster preview rounds |
| --- | ---: | ---: | ---: |
| 1 client, requests/s | 12,039 | 12,100 | 19/48 |
| 1 client, p95 completion | 107.5 µs | 108.9 µs | 18/48 |
| 32 clients, requests/s | 38,053 | 37,421 | 17/48 |
| 32 clients, p95 completion | 1.414 ms | 1.440 ms | 16/48 |

All 2.4 million timed mixed-site requests passed. The longer run's 32-client median was 1.7% lower for throughput and 1.8% higher for p95. At one client, the unpaired median was 0.5% faster but the median within-pair throughput ratio was 0.985. A small regression on mixed apps remains possible.

## Browser delivery and editing

Chrome 159 recorded 72,791 encoded JavaScript bytes on a production visit to a literal `<h1>Hello</h1>` page with the original SDK. It recorded **no scripts and zero JS bytes** with the preview. The HTML fell from 627 to 189 uncompressed bytes. Both the ordinary Blood server and the standalone executable passed this check.

Only proven literal JSX and compatible layouts qualify. Stylesheets, metadata and plain links still work. Loaders, hooks, explicit client directives, interactive layouts and uncertain code retain hydration. Mixed sites retain the modules needed for incoming client navigation. Development keeps hot reload.

Each timing row below covers 120 edits per arm. The stopwatch runs from file write to the second animation frame following the DOM change. All 480 edits preserved the original document, counter, query and search result.

| Edit to paint | Main | Preview |
| --- | ---: | ---: |
| Fixed pause, median | 28.19 ms | 27.99 ms |
| Fixed pause, p95 | 44.50 ms | 43.58 ms |
| Varied pauses, median | 33.26 ms | 29.89 ms |
| Varied pauses, p95 | 46.76 ms | 45.54 ms |

The fixed-pause median barely moved. With varied pauses, median paint improved about 10%. In that schedule, the median DOM update fell between 20.23 and 21.59 ms on main and between 18.85 and 20.21 ms on the preview. The 16 ms paint goal remains open. Display scheduling affects these timings and the p95 estimates use small samples.

## Scope

The starter and 100-page interactive fixture produced identical executable bytes on this Mac. The mixed app also checks the renderer for HTML-only pages. Other applications still need testing, especially those with custom loaders, layouts or dependencies. The comparison does not establish a ranking against other frameworks. Local Linux x64 runs use translation on Apple silicon. Use the [native verification instructions](README.md#linux-checks) before making a native x64 claim.
