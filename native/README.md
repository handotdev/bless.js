# The Blood listener

Vessel uses [Blood 0.0.23](https://github.com/anomalyco/blood/releases/tag/v0.0.23) for two server paths. In development and on the Node compatibility path, the listener forwards requests to React over a private Unix socket. A standalone executable runs Blood and V8 in one process. Neither path requires app developers to install Blood.

The [compiler pin](blood.version) selects the same release for the local build, the Docker builds and the [npm runtime inputs](prebuilt/manifest.json). Historical installers and benchmark reports retain the versions they measured.

The [compression study](experiments/phase1/gzip/README.md) covers live pages, concurrent file reads, CPU and memory. The [live loader tests](experiments/phase1/reads/README.md) cover forwarded requests, the Vessel website and recovery from renderer loss. The [delivery study](experiments/phase1/archive/README.md) includes large transfers, competing downloads and idle memory. All three compare the default server with alpha.18, direct Node and the standalone executable.

## Run the default server from source

After installing the workspace dependencies, run `npm run restore` and `npm run test:delivery`. Restore checks the three compressed listeners and their executable bytes against [the npm manifest](prebuilt/manifest.json). It stages them under `native/bin` and `packages/blessjs/bin`, even in a sparse checkout. It works offline without the Blood compiler or V8. If you already have a different local build, move it aside before restoring or keep testing it with `npm run native`.

## Run the standalone proof

From the checkout root after installing the workspace dependencies, run these on the tested Apple Silicon host with Xcode Command Line Tools.

```sh
native/setup.sh
native/blood.sh build bless.probe.main -o bin/probe
node native/probe.mjs
```

The [small probe](src/probe.blood) first answers GETs itself. It then connects to one persistent React process over a Unix socket. The [observed run](../evidence/first/native/probe.json) records the TCP owner with `lsof`, the route chosen in Blood, the renderer PID, successive calls 1 and 2, and a native 404 that never reached the renderer. This serial probe has a deliberately narrow wire format. Applications use [the nonblocking server](src/server.blood).

## Rebuild or verify the release

Run `native/setup.sh` from the checkout root. It verifies the archive in `.work/blood` and checks the compiler banner after extraction. Each release lives in `.work/blood/<version>/<target>`, so an older installation can stay in place. The compiler cache lives under `.work/blood/home`.

```sh
native/build.sh
node native/reliability.mjs
node native/time-build.mjs
```

The build verifies the pinned archive, checks and lints the package, runs Blood release tests, then tests forwarding, static responses and a full private socket queue. A passing candidate replaces the previous executable in `native/bin`. To exercise a particular packaged file without recompilation, pass its path to each test.

```sh
node native/check.mjs packages/blessjs/bin/bless-darwin-arm64
node native/static-check.mjs packages/blessjs/bin/bless-darwin-arm64
node native/backlog-check.mjs packages/blessjs/bin/bless-darwin-arm64
node native/reliability.mjs packages/blessjs/bin/bless-darwin-arm64
```

The [cold-build measurement](../evidence/first/native/build-release-darwin-arm64.json) used a new package directory, new compiler home and fresh store on an M4 Pro. The cached archive took 1.657 s to verify and unpack. The first native compile took 5.896 s and its immediate repeat took 0.384 s. These are single observations. Network download, app build time and candidate checks are separate. The [earlier measurement](../evidence/first/native/build-darwin-arm64.json) predates the fix for relative Unix socket paths.

### Rebuild the npm binaries

This is a maintainer workflow on Apple silicon. Use the pinned [V8 and linker inputs](../standalone/lab/hosts/) and the SQLite, curl and Mbed TLS inputs under `.work/standalone`. The two Linux builds use Docker with the pinned Debian toolchain. Start with a fresh run name for each set of builds.

```sh
native/setup.sh
node standalone/vessel/notices.mjs --fetch
node standalone/vessel/listeners.mjs my-build all
node standalone/vessel/native.mjs my-build all wired
node native/prebuild.mjs my-build
npm run pack:npm -- --preview
```

The listener builds optimize for size and use full link-time optimization. The standalone V8 builds keep their own compiler settings. Each build writes a receipt under `standalone/evidence/vessel`. The final two steps record and verify the changes from the archived SDK. See [npm packaging](../tools/npm/README.md#release-prerequisites) for the separate runtime release process.

### Refresh the listener only

Use this shorter path when the compiler, embedded runtime and shared parser inputs are unchanged. Keep `runtime.patch.gz` and the standalone receipts pinned. Replace `my-listener` with a fresh run name.

```sh
node standalone/vessel/listeners.mjs my-listener all
node native/prebuild.mjs my-listener --listeners-only
node .github/scripts/native-inventory.mjs
npm run pack:npm -- --preview
node tests/native-supervisor.mjs --packed
node tests/prerender-archive.mjs --packed
node tests/prerender.mjs --packed --browser
node tests/prerender-docs.mjs --browser
node tests/linux-runtime.mjs
```

Commit the three listener receipts, `native/prebuilt/manifest.json` and the three files under `native/prebuilt/listeners/` together. An inventory mismatch in the V8 host inputs requires a full rebuild. Before releasing, verify both preview installers and run `node tests/npm-install.mjs --browser`. These are local checks and do not publish packages.

The [Linux check](../tests/linux-runtime.mjs) also runs the generated Dockerfile’s entry command as PID 1 on each target. It streams a packaged app into a non-root, network-disabled container with temporary filesystems. It verifies a public response, forces renderer replacement, checks a private request and requires a clean exit on `docker stop`. Run this on native hardware before release. A translated x64 test on an ARM Mac only checks compatibility.

The optional [HTTP/2 check](../tests/delivery-proxy.mjs) puts the packed app behind nginx. It pauses the renderer while reading public HTML, navigation data and a byte range, then checks session isolation, form retries, upload limits and streaming on the same TLS session. After terminating the renderer, it verifies a new process serves the same saved record. See [local requirements](../tools/npm/RELEASE-READINESS.md#reproduce-locally).

### Linux arm64 with Docker BuildKit

```sh
native/linux.sh
docker run --rm --network none \
  -v "$PWD/native/reliability.mjs:/fixture/reliability.mjs:ro" \
  -v "$PWD/native/bin/bless-linux-arm64:/fixture/bin/bless-linux-arm64:ro" \
  --workdir /fixture \
  node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e \
  node reliability.mjs
```

[The build-only Dockerfile](Dockerfile) pins the Node base image by digest and Debian Clang and LLD by package version. It uses an allowlisted build context. The image pull and Debian package install require network access, as does an uncached compiler download. Compilation and tests run without external networking. BuildKit exports just the tested binary. No ports are published. The deployment image uses packaged bytes and needs no compiler. A Debian mirror can still change transitive packages or retire a pinned version.

The initial [Clang 16 attempt](../evidence/first/native/linux-clang16-failure.txt) refused five compiler test cases with an LLVM intrinsic declaration and a thread-local storage linkage mismatch. The pinned Clang 19.1.7 and LLD 19 toolchain with release-mode Blood tests [passed on Linux arm64](../evidence/first/native/linux-arm64.txt). The build selects `BLOOD_CPU=generic`. The failure changed both toolchain and build mode, so the individual cause remains unisolated.

### Verified files at the first production checkpoint

| Target | Host | SHA-256 | Checks |
| --- | --- | --- | --- |
| darwin-arm64 | macOS 26.6.2, Apple Clang 17 | `7f782ec98be121e0a9d8f42fb29983d99f1c0d3c649b0260d31d2630e22584c1` | [Worker death, pressure, deadlines, drain](../evidence/first/native/reliability-darwin-arm64.json) |
| linux-arm64 | Docker Desktop 29.4.1, Debian Bookworm glibc | `b7f2563da9f1f812526d558d2c342a4860809846e58d78123ea3e948cbe80d8c` | [Same lifecycle suite](../evidence/first/native/reliability-linux-arm64.json) |

Each lifecycle test killed its renderer during a request. The listener returned 502, accepted a new renderer on the same socket path, delivered a 1 MiB upload, enforced 413 above that bound and served unrelated traffic while a 24 MiB stream was paused. Disconnect cancelled the source. A partial header hit 408, a stalled renderer hit 504, and an active response completed during shutdown before rebinding the port. The static test also worked with **no renderer listening**. Resource snapshots cover this short test only. See [verification](../VERIFICATION.md) for the current package identities and longer application checks.

Only these two platforms were exercised. The upstream Linux x86-64 toolchain targets x86-64-v3. Its download pin is present for development. No x86-64 artifact is certified here. Other macOS versions, musl and Windows remain unverified. Use the explicit Node adapter where appropriate. There is no automatic fallback.

## What the process does

1. It accepts IPv4 HTTP on `127.0.0.1` by default. The only explicit wider bind is `0.0.0.0`, used inside containers. The production CLI prints the URL once the listener and renderer are ready. A directly launched listener prints `READY <port>`, including the selected port for port zero. A failed bind exits nonzero.
2. [routes.blood](src/routes.blood) reads the compiler's sorted tab-separated table. Fields are public route ID, kind and URL pattern. Literal matches win. Parameterized paths run in manifest order. An optional final slash is ignored. Repeated slashes, malformed UTF-8 or percent escapes, encoded separators, dot segments, controls and raw fragments return 400. Each path segment decodes once. The original query travels to Node and does not enter matching. A miss gets a local 404 with a Home link. A dev table uses file identity and modification time to recognize atomic replacement before selecting a route.
3. A production asset entry can specify a trusted absolute path, MIME type, cache policy, optional gzip sibling and the identity of each pinned file. [static.blood](src/static.blood) opens regular files with no-follow on the final component. It never joins a URL to a path. The listener preloads up to 2 MiB per file and 32 MiB overall. For larger files it checks the opened descriptor against the build before replying, then transfers at most 256 KiB per turn with socket backpressure. Entries without a pinned identity that exceed the budget and development assets still use the renderer's allowlist.
4. [http.blood](src/http.blood) validates framing and strips inbound `X-Bless-*` fields. [chunks.blood](src/chunks.blood) handles fragmented chunked uploads and tracks streamed responses. [transport.blood](src/transport.blood) forwards only matched requests to the private Unix stream. It places the route ID and two timing fields in the private request. Node validates the selected pattern and extracts parameters. The renderer sends ordinary HTTP back, preserving status and repeated cookie fields byte-for-byte.
5. The single event loop uses Blood's `std.sys.Poll` over kqueue or epoll. A client has at most one reusable private connection. Partial writes suspend upstream reads. A disconnect closes its upstream. A lost renderer can yield 502 before the response starts. After output has begun the listener closes an incomplete response. It retries a stale upstream only when the first write accepted zero bytes.

### Resumable downloads

The default listener and the [direct Node adapter](../packages/blessjs/src/assets.mjs) bind public ETags to the content digest and the pinned files. Both check `If-Match` and `If-None-Match` on GET and HEAD before considering any range. Replacing a file can invalidate a tag even if the byte count stays the same. A file with a gzip sibling uses a shared weak tag and whole responses for both encodings.

For a single stored representation, look for `Accept-Ranges: bytes` and a strong ETag. [The range parser](src/range.blood) accepts one closed, open-ended or suffix byte range on GET. A valid selection returns 206 with an inclusive `Content-Range`. An unsatisfiable range on a nonempty file returns 416 with the total size. Empty files, unsupported units and multiple ranges get the ordinary response. To resume safely, send the exact strong ETag in [If-Range](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.5). Weak tags, dates, multiple guards and stale tags select the complete representation.

The [listener check](static-check.mjs) needs no renderer and includes cancellation and file replacement during a partial transfer. The [rollout test](../tests/rollout.mjs) changes the bytes at one URL while keeping the file size fixed. This feature applies to public files in the regular server. Versioned bundles, prerendered pages, development and standalone have separate handling.

### Fresh connections

The operating system can accept fewer pending connections on the private socket than the number of active browsers. If that queue fills, Blood keeps the complete unsent request on its existing client and continues serving other traffic. One timer probes the queue after 1 ms, backs off to at most 8 ms between probes and resumes up to 64 clients in deadline order per turn. Accepted requests and open connections to the renderer can keep making progress. Browser disconnects discard pending work.

An unsent request can wait 500 ms for a connection. That interval counts toward the response deadline and the ingress timing. A busy queue that never clears yields 502. On macOS, a stale socket file can also return `ECONNREFUSED` and incur this wait. A missing path fails immediately. No request is replayed after a successful or partial write.

Blood gives a replacement renderer connection a different poll token. A disconnect event for the previous connection can arrive in the same batch as a new browser request. The old event must never cancel the new response, even when the kernel has already reused the file descriptor.

The [queue test](backlog-check.mjs) pauses a disposable renderer, fills its private socket and checks expiration, cancellation, direct files, fixed and chunked POST bodies, and pipelined replies. The [CLI test](../tests/native-supervisor.mjs) opens all 256 clients at once, validates a unique response for each, then repeats twice over the same connections. On Linux it also forces two renderer replacements on one browser connection and verifies that each new write is acknowledged once. A separate test kills the worker after a write commits and checks that the listener returns 502 without replaying it.

### Production ownership

The regular CLI pins the build before replacing itself with Blood using `process.execve`. The listener keeps the CLI PID, the public port and the private listening socket. [The supervisor](src/supervisor.blood) passes that socket to one Node renderer. A replacement can accept queued connections on the same socket while files and public snapshots remain available. Three replacement attempts are allowed within 30 seconds. Further exits stop the server with a failure status. SIGINT and SIGTERM stop new accepts, allow two seconds for active responses and then stop the renderer and release the private build. If the parent disappears, the renderer also checks ownership before cleanup.

Development, embedded callers, IPC launches and Node versions without `process.execve` retain the JavaScript supervisor. The direct Node adapter runs in one Node process. The standalone executable runs a different runtime with an embedded JavaScript engine.

### Public pages in a live app

The regular compiler reads an explicit `export const prerender = true` on each page. [The builder](../packages/blessjs/src/export.mjs) writes public snapshots and includes their contents in the build ID. [The delivery check](src/prerender.blood) requires the exact target and an anonymous GET or HEAD. Credentials, custom fields, query strings and cache directives fall through to the renderer. A stale navigation uses the regular document reload contract. Literal redirects can also bypass React when the configured rule and target are known. Dynamic data caches stay with the renderer.

HTML and navigation JSON share one private `prerender.bin`. The URL table follows the route patterns, so listing one parameter never changes which route owns the others. Each pair stores HTML, optional compressed HTML, JSON and optional compressed JSON in order. Both readers derive offsets from validated lengths and check the total against the opened file. They share the asset preload budget, applying the 2 MiB limit per representation. A disk response reads only its own slice of the pinned build. The [archive test](../tests/prerender-archive.mjs) checks concurrent transfers, gzip, replacement and reads beyond the 32 MiB budget.

The server starts each poll batch with incoming requests and renderer replies. It then resumes writable downloads in the same batch. A continuous stream of new work cannot starve those writes.

Files in memory use vectored writes above 32 KiB. Each paused reader keeps its offsets while the route table owns the shared bytes. Files on disk use the same 256 KiB per-turn bound. The renderer connection can relay up to four 32 KiB reads per poll event for a fixed-length response. Partial writes, chunk boundaries and end-of-response checks take precedence over this limit.

The private socket name can be relative to the common process directory. The shared 103-byte bound avoids platform truncation. The CLI creates a private directory and writes the manifest atomically. Only a trusted application and local operator may change generated files or the executable. Filesystem isolation between local users is part of that trust boundary.

### Bounds and tradeoffs

- IPv4, origin-form HTTP/1.1 and limited connection-closing HTTP/1.0. No TLS, WebSockets, HTTP/2, CONNECT, request trailers or chunk extensions. Only simple `close` and `keep-alive` connection tokens are accepted.
- Up to 256 client connections. Request headers are limited to 16 KiB and 128 fields, response headers to 64 KiB. The upstream server also has its own header limit. Chunked request framing overhead is capped at 128 KiB. Uploads are buffered to 1 MiB before forwarding. Response streaming uses 32 KiB read increments with backpressure. A small amount of pipelined input can queue behind an active response. Excess read-ahead closes the connection.
- The listener gives a request about ten seconds to arrive and the renderer about ten seconds to start responding, then resets this inactivity timer on upstream progress. The application can have a shorter deadline. It is a local alpha with a restricted parser, awaiting independent production security review.
- Routing time includes the validated head, path lookup and dev refresh when applicable. One-way ingress spans dispatch into the Unix socket through Node's request handler, including scheduling, copy and parse time. The [Darwin clock bridge](src/clock.blood) reads `CLOCK_MONOTONIC_RAW` because [Node 22.18.0 libuv](https://github.com/nodejs/node/blob/v22.18.0/deps/uv/src/unix/darwin.c#L56-L59) includes sleep while Blood's native default monotonic clock on macOS excludes it. Linux uses the standard monotonic clock. The renderer rejects implausible deltas. No return-hop latency is inferred.
- Public data cache decisions stay with the JavaScript renderer. Blood can see the route and wire framing. It cannot classify the privacy of arbitrary TypeScript.

## Provenance

[Blood 0.0.23](https://github.com/anomalyco/blood/releases/tag/v0.0.23) points to source revision `f3fc22cb0beab5bef698feaf274a7d472deb61af`. The [setup script](setup.sh) pins the SHA-256 digest of each upstream archive. The macOS arm64 compiler reports build ID `d1b78d0b` and the Linux arm64 compiler reports `2104e071`. Both use standard store `ce5d0f30`. The [license and notices](notices/) match the verified macOS arm64, Linux arm64 and Linux x86-64 archives. Upstream labels Blood pre-alpha and does not guarantee byte-identical rebuilds.

The first production checkpoint and the recorded alpha.2 SDK used [Blood 0.0.19](https://github.com/anomalyco/blood/releases/tag/v0.0.19). Run `npm run check:production` to verify those artifacts against their original sources.

The connected Mintlify tools did not expose the Index `context` endpoint. Following the brief's fallback, implementation used release-matched `blood guide`, `blood show`, the bundled standard-library signatures and examples, [Node's pinned libuv source](https://github.com/nodejs/node/tree/v22.18.0/deps/uv), and [React's server API](https://react.dev/reference/react-dom/server/renderToString).

[Controlled native experiments](experiments/README.md) show where skipping a renderer trip helped and which alternative implementations were left out.
