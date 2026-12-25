# Vessel lightweight preview

The framework archive fell from 56.76 MB to **884 KB**. Creating a new app requested **66% fewer package bytes**. Including one standalone macOS runtime, the total was still **43% smaller**. All 24 fresh installations produced the same signed starter executable.

This compares [main at `02b108e`](results/main-packages.json) with [the local preview](results/matched-packages.json) built at `1aa777b` on an Apple M4 Pro. Both packages use the same local label, `0.2.0-alpha.6`. The recorded SHA-512 values identify the builds. Both use React 19.3.1 and esbuild 0.28.2. The new starter uses TypeScript 7.1.2 in place of 6.0.3. A separate upgrade of the 100-page project kept TypeScript 6.0.3 and reproduced the same signed executable. See [reproduction steps](README.md) and [the earlier alpha.2 comparison](ALPHA2.md).

## What a developer downloads

| Compressed bytes | Main | Preview |
| --- | ---: | ---: |
| `create-vessel-app` | 74,643 | 77,094 |
| `vessel-react` | 56,761,934 | 884,167 |
| Fresh starter, all requested tarballs | 74,023,293 | 24,898,630 |
| Fresh starter plus the first standalone Mac build | 74,023,293 | 42,192,046 |

[The local registry](results/first.json) counted every requested tarball, including the generator and optional packages requested by npm. The separate [100-page comparison](results/matched.json) sums only the unique archives in the installed dependency tree, excluding the installer. Those totals were 73,486,868 and 24,359,754 bytes.

Development, static export and the ordinary Blood server need no extra host. The first standalone build fetches one reusable archive. It costs 17.29 MB for Apple silicon, 18.89 MB for Linux ARM64 or 19.71 MB for Linux x64. To move that cost outside a timed build, use [runtime prefetch](../README.md#first-standalone-build). The executable includes the engine and requires no network access or npm installation to start.

## First run in a fresh directory

Each pair ran the ordinary `npx` installer followed by `npm run build -- --standalone` with fresh npm and runtime caches. A loopback registry isolated package transfer and installation from external network conditions. Timings below are medians of 12 runs per build. They include all rounds, with launch order reversed every round.

| Step | Main | Preview | Faster preview rounds |
| --- | ---: | ---: | ---: |
| Create and install | 2.14 s | 1.50 s | 12/12 |
| First standalone build | 1.76 s | 1.44 s | 9/12 |
| Full sequence | 3.97 s | 2.93 s | 11/12 |

The combined median improved 26%. The two step medians need not add up to the total because each trial is totaled first. The signed starter matched byte for byte, including its three scripts, embedded server and routing table.

The preview lost pair six. Its first build took 3.47 seconds versus 1.75 seconds on main. In the earlier comparison at `3eb37e0`, the combined median improved 28% while the first build alone was 1.3% slower. Internet transfer rates, disk activity and runtime cache state will affect first use.

## 100-page standalone builds

The [paired study](results/matched.json) compiled the same Listening Room application with 100 pages and one API route. Each arm ran on Node.js 22.18.0 and npm 10.9.3 with the Mac runtime ready. Each clean trial started without previous build output. Timings include npm startup, strict type checking, bundling, linking, signing and verification.

| Median elapsed time | Main | Preview | Faster preview rounds |
| --- | ---: | ---: | ---: |
| Clean | 1,335 ms | 932 ms | 11/12 |
| Unchanged | 1,410 ms | 1,101 ms | 12/12 |
| Shared view edited | 1,593 ms | 1,160 ms | 11/12 |
| Original restored | 1,474 ms | 1,136 ms | 12/12 |

The clean median fell 30%. Comparing each round with its paired baseline first gives a median time reduction of 29%. The 500 ms goal remains open. Preparing a runtime from an available local archive took 222 ms once, outside these 96 builds. The fresh-install experiment above includes first-use preparation.

Disk space was tight on this Mac. Earlier attempts stopped during installation or signing. This study used private filesystem clones of the verified host files after installation. The preview's first clean build took 2.00 s compared with 1.54 s on main. It won the other eleven rounds. This table includes all twelve pairs.

## Fresh server rendering

All 480,000 timed loopback requests passed freshness and content checks. Each block warmed up for 1,500 requests, then timed 10,000 requests. The table shows medians from twelve blocks per arm at each client count. Latencies are medians of per-block 95th percentiles.

| Standalone server | Main | Preview |
| --- | ---: | ---: |
| 1 client, requests/s | 12,227 | 12,045 |
| 1 client, p95 completion | 103.9 µs | 106.2 µs |
| 32 clients, requests/s | 38,151 | 38,125 |
| 32 clients, p95 completion | 1.402 ms | 1.408 ms |

The clean and restored executables in both arms had the same SHA-256, `4aaf952cdbcb083b1c642c44cb6c4f0df923da1df7e5ed49e4cd1fb7c3be79ca`. Each signed executable was 48,562,976 bytes. The host, server program, route table and seven interactive JavaScript files also matched individually. At 32 clients, median throughput differed by 0.07% and median p95 differed by 6 µs. At one client, the preview label measured 1.5% lower throughput. These identical executables illustrate the variation between runs on this machine.

### Mixed static and interactive pages

This test adds one plain page to the 100 interactive pages. The server now has two ways to build an HTML document. The native host, routing table and seven interactive scripts still match. The signed application is 128 bytes larger. On every server launch, the harness checks that the plain page keeps its layout and stylesheet. It shrank from 1,006 to 302 uncompressed HTML bytes and loads no scripts. Timings measure fresh renders of the interactive route.

**Why we changed the renderer.** The [first 12 pairs](results/mixed.json) showed 2.4% lower median throughput at one client and 1.1% higher throughput at 32 clients. With the same two executable hashes, a [48-pair repeat](results/mixed-repeat.json) found 1.7% lower throughput and 1.8% higher p95 latency at 32 clients. That [earlier preview](results/mixed-initial-packages.json) chose the template during every render.

**Current build.** The compiler now selects the template once per route in each standalone worker. The [new 48-pair study](results/mixed-prepared.json) uses the same baseline. Launch order reverses every round and client order reverses every two rounds. All 1.92 million timed requests passed the data and freshness checks. All three mixed studies include every round.

| Current mixed app | Main | Preview | Faster preview rounds |
| --- | ---: | ---: | ---: |
| 1 client, requests/s | 12,290 | 12,244 | 24/48 |
| 1 client, p95 completion | 103.7 µs | 106.5 µs | 24/48 |
| 32 clients, requests/s | 37,793 | 37,964 | 26/48 |
| 32 clients, p95 completion | 1.423 ms | 1.418 ms | 28/48 |

Both median throughput differences were under 0.5%. At one client, the preview's median p95 was 2.8 µs higher, with each build ahead in 24 rounds. Taking ratios within rounds first, median p95 changed by +0.7% at one client and -1.1% at 32. The earlier slowdown at 32 clients did not recur. System load changed substantially in the last rounds. This is evidence from one Mac and one mixed app.

## Browser delivery and editing

Chrome 159 recorded 72,791 encoded JavaScript bytes on a production visit to a literal `<h1>Hello</h1>` page with the original SDK. It recorded **no scripts and zero JS bytes** with the preview. The HTML fell from 627 to 189 uncompressed bytes. Both the ordinary Blood server and the standalone executable passed this check.

Only proven literal JSX and compatible layouts qualify. Stylesheets, metadata and plain links still work. Loaders, hooks, explicit client directives, interactive layouts and uncertain code retain hydration. Mixed sites retain the modules needed for incoming client navigation. Development keeps hot reload.

A disk-space error interrupted the browser run after [18 saved visits](results/matched-interrupted.json). The runner [verified the original build and request data](README.md#restart-an-interrupted-browser-phase) against fresh installations and identical signed application hashes, then restarted both browser schedules from the beginning. The partial browser observations are excluded.

Each timing row below covers 120 edits per arm. The stopwatch runs from file write to the second animation frame following the DOM change. All 480 edits preserved the original document, counter, query and search result.

| Edit to paint | Main | Preview |
| --- | ---: | ---: |
| Fixed pause, median | 28.23 ms | 28.15 ms |
| Fixed pause, p95 | 45.51 ms | 45.62 ms |
| Varied pauses, median | 33.72 ms | 29.82 ms |
| Varied pauses, p95 | 46.68 ms | 45.94 ms |

The fixed-pause median barely moved. With varied pauses, median paint improved about 12%. In that schedule, the median DOM update fell between 20.09 and 21.35 ms on main and between 17.96 and 19.31 ms on the preview. The 16 ms paint goal remains open. Display scheduling affects these timings and the p95 estimates use small samples.

The initial interactive visit was separate from edit timing. In the fixed-pause sessions its median moved from 339 to 337 ms. In the varied sessions it went from 330 to 344 ms. These 12 visits per arm and schedule give no consistent signal about development startup.

## Scope

The starter and 100-page interactive fixture produced identical executable bytes on this Mac. The mixed app also checks the renderer for HTML-only pages. Other applications still need testing, especially those with custom loaders, layouts or dependencies. The comparison does not establish a ranking against other frameworks. Local Linux x64 runs use translation on Apple silicon. Use the [native verification instructions](README.md#linux-checks) before making a native x64 claim.
