# What runs in a Vessel executable?

Application developers write ordinary TypeScript and React. The application still depends on npm packages at build time. Vessel embeds the reachable code, browser files and required notices alongside the VM. A deployment has no Node process or deployed `node_modules`. It still needs an OS, the system libraries below and any configuration or data the app uses.

This matrix describes the [local 0.2.0-alpha.2 installer](production/packages/manifest.json). See the [production checks](production/README.md) and [operator guide](production/OPERATIONS.md) for runtime limits and recovery behavior.

## Choose a target

| Target | Format and system dependencies | What was exercised |
| --- | --- | --- |
| `darwin-arm64` | 64-bit arm64 Mach-O. Minimum target macOS 15. System libc++, libSystem, zlib, CoreFoundation, SystemConfiguration and Security. | macOS 26.6.2 on an M4 Pro. Local development Mac with OS sandbox controls. Requires `codesign` to build. |
| `linux-arm64` | ELF aarch64. `/lib/ld-linux-aarch64.so.1` and the libraries below. | Arm64 Linux VM on the same Mac. |
| `linux-x64` | ELF x86-64. `/lib64/ld-linux-x86-64.so.2` and the libraries below. | Translated by Rosetta in the Linux VM. Native x86-64 hardware remains untested. |

Both Linux targets use libc, libm, libz, libstdc++ and libgcc_s. The [import records](production/evidence/abi.json) show symbol references through GLIBC_2.34, GLIBCXX_3.4.30, GCC_4.2.0 and ZLIB_1.2.3.4. The test used Debian bookworm libraries. The running image needs to be readable via `/proc/self/exe`. Ordinary facilities for executable permissions, memory mapping, sockets, clocks, pipes, signals, random bytes and threads are required. Other libc implementations, Windows, Intel macOS and 32-bit systems have no verified distribution.

V8, SQLite, curl and its TLS backend are statically linked. The Vessel SDK includes standalone hosts and standard Blood listeners for all three platforms. Linux builds can target either Linux architecture. Use a Mac for the macOS target.

## Rename and compatibility

- New projects import `vesseljs`, run `vessel` and store compiler output under `.vessel/`. Use `create-vessel` from [the local archive](production/packages/manifest.json).
- `VESSEL_ORIGIN`, `VESSEL_CA_FILE`, `VESSEL_WORKERS`, `VESSEL_LOG_FILE`, `VESSEL_METRICS_FILE` and `VESSEL_TRACE_FILE` have priority over the earlier `BLESS_` equivalents. The shop accepts the two database settings in the same order.
- The client requests `application/vnd.vessel+json`. Both renderers retain the earlier `application/vnd.bless+json` option, the `/_bless/` asset prefix, internal DOM selectors, private `x-bless-*` headers and the version 1 executable format.
- The older `blessjs` and `create-bless` archives remain separate. Keep one framework version per app. For a migration, change app import specifiers, dependency names and scripts together, then rebuild so every client and server file matches.

## Application matrix

| Feature | Result | Boundary and evidence |
| --- | --- | --- |
| React 19.3.1 SSR, typed `load` beside hooks, layouts and navigation | Passed | Real React DOM `renderToString`, same public JSON snapshot, hydration, hook, keyboard navigation, Back and Forward, redirects and canceled transitions. [Greetings](production/evidence/regression/darwin-arm64/greetings.json) |
| Async data and request isolation | Passed | One instrumented load through native HTTP, no second loader at hydration. Twelve overlapping requests carried distinct params, cookies, headers and tickets. [Checks](production/evidence/regression/darwin-arm64/greetings.json) |
| Public and personalized caches | Passed | Public JSON, coalescing and invalidation. Headers or cookies requiring private data bypass shared storage. Application globals are separate per worker. [Cache](production/evidence/regression/darwin-arm64/cache.json) · [Shop](production/evidence/regression/darwin-arm64/shop.json) |
| Browser dependencies and public assets | Passed | Lazy `ms` after hydration, CSS modules, fonts, covers, gzip, immutable chunks, byte-exact GET and HEAD of a 2,097,253-byte Unicode asset. [Browser proof](production/evidence/regression/darwin-arm64/greetings.json) |
| Portable npm imports | Passed for fixtures | ESM and CommonJS, static and literal dynamic imports, conditional exports and 14 [direct npm dependencies](production/portable/lib/catalog.server.ts). SSR, API and navigation shared the expected results. [Browser comparison](production/evidence/checks/darwin-arm64/browser.json) |
| [Drizzle 0.45.4](examples/drizzle/README.md), Valibot 1.6.0 and Lucide React 1.96.0 | Passed for the reading list | Direct `drizzle-orm/sqlite-core` and `drizzle-orm/sqlite-proxy` imports. Typed writes, reads, JSON BLOBs, Unicode, validation, SSR, hydration and restarts. The example maps one selected column order and uses `run` and `all`. [Mac](production/evidence/checks/darwin-arm64/library-test.json) · [Linux ARM64](production/evidence/checks/linux-arm64/library-test.json) · [Translated Linux x64](production/evidence/checks/linux-x64/library-test.json) |
| [Zod 4.6.0](examples/label-maker/README.md) in a private server module | Passed for fixtures | URL loader, strict JSON validation with 400 and 422 failures and 16 concurrent requests. [V8 and real browser](production/evidence/regression/darwin-arm64/label-maker.json). In the [earlier compact fixture](evidence/label-compact.json), a server-only schema change left nine browser files unchanged. |
| Node-specific dependencies | Limited | Selected Buffer, assert, POSIX path, events, URL, process, text decoding and util APIs. Restricted random, timer, file and SQLite operations. No general Node compatibility. [Supported calls](BUNDLING.md#built-in-imports-in-020-alpha2) |
| Dynamic module lookup and native addons | Rejected | Computed module names, `require.resolve`, `.node` addons and unsupported built-ins fail at build time. The diagnostic identifies the import chain. The previous binary stays usable. [CLI test](tests/bundle-cli.test.mjs) |
| Web APIs | Limited | URL, parameters, UTF-8, headers, Request, Response, timers, abort, randomness and stream subsets. No DOM, general Web Crypto, multipart parser or full WHATWG conformance. [Detailed surface](WEB.md) |
| Networking | Limited | Plain HTTP for loopback and certificate-verified HTTPS via curl 8.24.0 and Mbed TLS 4.1.2. Manual redirects by default. Local CA, hostname rejection, POST, cancellation and recovery tested. [TLS checks](production/evidence/regression/darwin-arm64/https.json) |
| HTTP API streaming | Passed for fixtures | Ordered 24 MiB response, slow reader, abort propagation and timeout after commitment. HTML is buffered. No React Suspense streaming, HTTP/2 listener or inbound TLS. [Transport](production/evidence/regression/darwin-arm64/transport.json) |
| SQLite 3.55.0 | Passed for shop | Real data files, migrations, separate picks, cache invalidation and error recovery. A single worker can use `:memory:`. Multiple workers require a file. [Parallel startup](production/evidence/regression/darwin-arm64/parallel.json) · [Shop](production/evidence/regression/darwin-arm64/shop.json) |
| Local development | Passed for existing modes | Node is the development runtime. Linux builders reproduced both Linux targets and checked direct and atomic edits plus private reads across renderer changes. [ARM64](evidence/vessel/development/p0-developer-arm-02.json) · [Translated x64](evidence/vessel/development/p0-developer-x64-02.json) |

## What changed for the record shop?

The [build script](vessel/apps.mjs) takes a private copy of `examples/shop`, changes `blessjs` import specifiers to `vesseljs` and checks `VESSEL_SHOP_DB` before the original database setting. The [catalog](../examples/shop/lib/catalog.server.ts) still imports `node:crypto`, `node:fs`, `node:path` and `node:sqlite`. Standalone resolves only the operations it implements. SQLite opens the configured file lazily. A read-only target reports a data error on first use. Provide `VESSEL_SHOP_DB` before launch and keep the data directory private and writable. Store durable information outside JS module variables. Run one process with one or more workers on the same machine. Several instances need an explicit shared persistence and cache coordination design.

The [adapter handover test](lab/recovery/README.md) verified 32 private lists and 144 picks on the Mac and both Linux targets while switching between direct Node, Blood with Node and the one-file server. Two forced stops left an uncheckpointed WAL. The next adapter recovered the acknowledged writes in both cases. Stop the old server before switching. Keep SQLite's journal and shared memory files with the main database.

**Concurrent saves.** The [original alpha.1 failure](evidence/vessel/verify/arm-final-01/regression.json) had no numeric SQLite code. Its exact cause remains unknown. A separate two-listener test reproduced an initialization failure in 42 of 125 rollouts with the old diagnostic build. Alpha.2 bounds WAL initialization waits, saves new sessions and picks atomically, and reports exhausted write waits as a non-cacheable 503. The [new checks](production/checks.test.mjs) cover 8,800 empty-store starts and 3,200 rollouts with two listeners across the three targets. The [recovery drills](production/recovery.mjs) also checked every acknowledged write across 330 forced stops. Monitor `dbBusy`, `dbErrors` and dropped events. [SQLite guidance](production/OPERATIONS.md#sqlite)

For outbound HTTPS, install an OS trust store or set `VESSEL_CA_FILE` to a readable PEM bundle. The tested defaults are `/etc/ssl/cert.pem` on macOS and `/etc/ssl/certs/ca-certificates.crt` on Linux. DNS and external connectivity depend on the host. The tests contacted only controlled local peers. The minimal shop and hello images function without an external network. Keep secrets in runtime configuration. A browser cannot request the server bundle but a person holding the executable can inspect it.

When a dependency is unsupported, use a portable library or retain `npm run build` followed by `npm start -- --engine node`. An app dependent on full Node APIs cannot use standalone just by changing a flag. Vessel never silently starts another renderer.
