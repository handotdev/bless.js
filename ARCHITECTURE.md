# How Bless serves a page

> This document describes Vessel’s original Bless runtime. For the current server and build options, see [Deploying Vessel](https://vesseljs.com/deployment). The source preview now [supervises the renderer](native/README.md#production-ownership), [serves large files](native/README.md#resumable-downloads) and [prerenders public pages](native/README.md#public-pages-in-a-live-app) in the regular server.

The application author owns two exports. The default React component renders on the server and hydrates in the browser. A named `load` function runs on the server. The public value it returns determines the component’s `data` type.

Follow [Blue Hour](examples/shop/app/records/%5Bslug%5D/page.tsx) from [SQLite](examples/shop/lib/catalog.server.ts) to the [browser](packages/blessjs/src/client.mjs), or start with the [one-page guide](README.md). The [verification record](VERIFICATION.md) names the tested builds and the [measurements](BENCHMARKS.md) cover all processes below.

```text
                             bless build
app/ + public/  ────►  discover, split and bundle  ────►  .bless/build/
                           ║  strict tsc                    │
                      both must pass              private manifest + bundles
                                                            │
                    bless start  ── owns the two processes below
                                                            │
Browser  ── TCP ──►  Blood 0.0.19  ◄── ordered routes + eligible files
                       │     └── static GET/HEAD, invalid target or no match
                       │
                       └── private HTTP over Unix socket ──► warm Node 22
                                                                │
                                             API handler or matched page
                                                 ┌──────────────┴────────────┐
                                                load              public data hit
                                                 └──────────────┬────────────┘
                                                          JSON snapshot
                                               ┌────────────────┴──────────┐
                                      React HTML + snapshot        Link navigation
```

## The build is the contract

1. [Discovery](packages/blessjs/src/routes.mjs) walks `app/` and `public/` in deterministic order. It recognizes `page.tsx`, `layout.tsx`, `route.ts` and the root fallbacks `app/404.tsx` and `app/error.tsx`. The file router owns paths. A default layout receives `children`. API routes have no layout. Dot files and dependency directories are skipped. Symlinks in the input trees are rejected.
2. [The splitter](packages/blessjs/src/split.mjs) parses each page as TypeScript with JSX. It uses lexical binding identities to walk dependencies of `load`, `cache`, `prerender` and `generateStaticParams`. It removes those exports and their exclusive imports, declarations and initializers from the browser input **before resolution**. Scope, shadowed variables, type references and re-exports matter. Explicit public exports and top-level effects stay public. Top-level enums and namespaces can have runtime effects, so place private ones inside a server module. References in their initializers and constructor parameter defaults participate in dependency checking. A type annotation alone never pulls in a runtime binding. See the [Babel parser](https://babeljs.io/docs/babel-parser) and [traversal API](https://babeljs.io/docs/babel-traverse).
3. [Browser resolution](packages/blessjs/src/compile-plugins.mjs) rejects private file suffixes, API handlers, Node built-ins and `blessjs/server` from public expressions. The resolved path is checked too, including indirect dependencies reached through a sibling or symlink. Ambiguous star exports, destructured server exports and using the loader in a component are diagnosed. Keep private effects in a `*.server.ts` module and import it exclusively for the loader or handler. Use the returned prop from render.
4. [esbuild](https://esbuild.github.io/api/) produces separate ESM graphs. The browser graph has a bootstrap, shared chunks and fingerprinted module URLs. The server graph keeps package imports external for Node. The [build](packages/blessjs/src/build.mjs) uses [Lightning CSS](https://lightningcss.dev/css-modules.html) to agree on module class names on both sides. It gathers static JS dependencies from the metafile, includes styles and module preloads in the HTML, and excludes lazy JS from the initial weight. Cross-file CSS module composition is unsupported.
5. In production `tsc --noEmit --strict` checks the application’s `tsconfig.json` concurrently with bundling. A staged output replaces the previous build only after both complete. On startup each server pins an immutable view of the release under its own private run directory. It uses hard links where possible and falls back to copying. A rebuild can then replace the main tree without breaking pending or lazy imports. A new process is needed to serve that release. Keep old chunks available to browsers during a rolling change or have users refresh.

The private JSON manifest includes source paths, server modules, shared browser entries, CSS, byte counts, contributors and policies. A smaller [native table](packages/blessjs/src/manifest.mjs) contains route IDs, patterns and optional allowlisted static paths. The browser receives only the information needed for matching and module selection. API and public path entries prevent a Link from speculatively running a shadowed page. Route names are discoverable. Access control belongs in the application.

The [navigation index](packages/blessjs/src/nav-index.mjs) keeps root parameters and small literal groups together. A literal first segment whose entries exceed 8,192 JSON code units gets a separate fingerprinted map. Focus or pointer entry on a link can warm that map without fetching page code or data. A direct click first waits for the map. A missing entry falls back to root parameters. If either map is unavailable the browser follows the link as a document, so an API receives only one GET. Explain reports the primary map cost separately from JavaScript and identifies any deferred section for this path. The [1,000-page trial](evidence/bench/section-confirm/run.json) includes both intent and immediate click cases.

### Matching rules

| Input | Behavior |
| --- | --- |
| `/records/new` and `/records/[slug]` | Exact literal wins. For competing patterns the earliest literal segment wins. |
| `/records/%62lue-hour/?q=1` | The value is `blue-hour`. Matching ignores the query and one final slash. Read the original query from the Request. |
| `/caf%C3%A9+A` and `/%252F` | Each segment decodes once as UTF-8. Plus remains plus. The second value is the literal text `%2F`. |
| Repeated slash, dot segment, encoded slash, malformed percent escape, invalid UTF-8, control or backslash | 400 when received. A browser or proxy can normalize its input before sending it. |
| Two equal shapes, duplicate parameter name, public file conflicting with a literal, or `/_bless` | Build error. The internal prefix is reserved. Rename a literal segment to distinguish equal shapes. |
| `/docs/[slug]` and `/docs/[...parts]` | The single parameter wins for one segment. The terminal catch-all receives a non-empty array of decoded strings. Neither matches `/docs`. |
| Missing item or unknown path | Throw a 404 Response in a loader. Unmatched URLs and page 404s use `app/404.tsx` if present. API responses keep their own bodies. |
| Page error | Server failures and client render errors use `app/error.tsx` if present. Fallbacks use the root layout and receive public status details. They cannot define a loader. |

The [Blood matcher](native/src/routes.blood) selects a route from the native table. The renderer validates the selected pattern and extracts parameters. Configured redirects run in declaration order before slash normalization, public files and pages. When routing configuration is active, public files pass through the renderer so they cannot bypass the policy. Fingerprinted assets keep their native fast path.

The archived Blood binaries support fixed-depth patterns. For apps using catch-alls, custom 404 pages or routing configuration, the table forwards unmatched paths through 128 segments to the renderer. It also rechecks dynamic matches when catch-alls compete. The [Node adapter and browser](packages/blessjs/src/match.mjs) and current Blood source support arbitrary depth within request size limits. Parameter names in `LoadContext<"lang", "parts">` are supplied by the author. The first type argument names strings, the second names arrays.

### Static export

[The exporter](packages/blessjs/src/export.mjs) stages a production build, validates public routes and renders them with the server tree and serializer. Fixed pages without loaders export by default. A public loader needs `prerender = true` or a path generator. Dynamic paths require `generateStaticParams()`. A GET-only endpoint also needs `prerender = true` and a status 200 response. The exporter rejects custom response headers except the endpoint content type.

The default export renders one path at a time. `npm run export -- --concurrency 4` overlaps up to four paths within a single route. The limit accepts integers from 1 to 16. If a render fails, workers stop taking new paths and finish all active renders before cleanup.

A successful export replaces the private build and public `dist/` tree together. Only client assets, public files, generated pages and opted-in GET bodies reach `dist/`. The private file inventory guards against overwriting edits or unrelated outputs. Hydration uses the embedded snapshot. Links use browser document navigation because a static host only has files. The host handles redirects, canonical slashes, MIME types and error status codes. Run `npm run test:routing` for the HTTP and browser checks.

## From socket to first interaction

The [supervisor](packages/blessjs/src/serve.mjs) creates a private directory and a short relative Unix socket path. In production the warm renderer starts first, then the native TCP listener. A readiness line confirms the actual engine and port. The supervisor restarts a dead renderer on the same socket up to three times in 30 seconds. Native failure is visible and fatal. The CLI never changes engines on its own. `--engine node` selects a single-process HTTP listener with the same [runtime](packages/blessjs/src/runtime.mjs) and compiled app.

Each Blood client owns at most one private renderer socket. The [listener](native/src/transport.blood) enforces its ten-second idle deadline and closes both connections together. After a complete response the renderer clears its independent idle timer on that private socket so a new request cannot race the timer. Node restores the active timeout on the next request. The direct Node server keeps its five-second keep-alive policy.

Both modes register SIGINT and SIGTERM before creating the run directory. A stop during startup sets a cancellation flag. Setup keeps ownership of the children and any watcher until it has the handles to close them. Before printing a ready URL, the launcher gives queued signals a turn, checks the flag and drains a cancelled launch. The [installed regression](evidence/integration/startup-interrupts.json) sends a signal at the instant the directory becomes visible. Subsequent signals during shutdown reuse the same cleanup path.

- Blood validates HTTP framing, filters client-supplied `X-Bless-*`, matches the URL, serves eligible preloaded assets locally and dispatches known routes to the private HTTP connection. The renderer trusts only the private socket for route and timing metadata. The application Request omits transport and Bless headers.
- Setup imports only the winning module chain. Vessel constructs a Web Request when an API handler, page action or loader needs one. A loader receives `params`, `request` and mutable response `headers`. The result is [validated](packages/blessjs/src/serialize.mjs), serialized once and passed to React as an isolated copy. Shared JSON is parsed for each render. The snapshot is escaped for a non-executable JSON script element. Supported values are finite JSON numbers except negative zero, strings, booleans, null, dense arrays and plain data objects. Convert dates, large integers and database-specific types explicitly.
- The server uses [React renderToString](https://react.dev/reference/react-dom/server/renderToString) after loading. The browser uses [hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot) with the same snapshot. No second loader request is needed. Pages are complete HTML responses. The current renderer buffers pages. A Web Response from an API can stream with backpressure. This alpha does not implement Server Components or progressive Suspense streaming.
- A page [action](packages/blessjs/src/action.mjs) receives the original readable POST Request and its decoded form fields. The renderer checks the origin, media type and field limit. It normally decodes the existing bounded upload without cloning the request. Native forms redirect after a successful write. A same-page client submission with no response headers can receive fresh loader data in the same response.
- An ordinary `Link` produces an anchor. A same-origin, unmodified click can fetch the destination modules, route styles and navigation JSON in parallel. Predicted styles stay inactive until the navigation commits. The server snapshot determines the final route and styles. A request sequence and AbortController discard stale work. Shared layouts remain mounted. A new page resets its own hook state. The router updates title, focus, history and scroll. The shop records its filter in the URL with the current history state intact. Back obtains data again. The history position map is capped at 100 entries. It is saved in session storage when the page closes, so a refresh or a return from another site restores the position.
- Named API methods return a Web Response. GET supplies HEAD if needed. OPTIONS and Allow reflect the available handlers. Repeated Set-Cookie values stay separate. Throw a Response with status 404 for an absent item or a redirect status plus Location. Unexpected errors return a recovery page. Framework diagnostics omit exception messages and stacks by default. Development uses private, in-memory server maps to locate errors in application code. The dev-only `--debug` flag adds the first line of the exception message to stderr. Browser responses and traces never receive that message. Application code can still log its own data.

### What is private

A server module is excluded from browser compilation. **Everything a loader returns is visible to its recipient.** A property unused by the component still appears in the snapshot. A string deliberately displayed as example code is also public. Keep credentials and private records out of props, public files, client helpers and application logs. The dev server has an explicit asset allowlist and no source-file endpoint or public source maps. Application code, its build inputs, installed packages, generated files and the local operator are trusted. The compiler enforces ordinary module boundaries. It provides no sandbox for hostile packages or arbitrary dynamic evaluation. Development checks the identity of the opened public file before serving it. Production build identity includes public file contents.

## One data policy

The [loader snapshot](packages/blessjs/src/serialize.mjs) copies fields from their own property descriptors before JSON encoding. Node can identify ordinary records and dense arrays without running application code. Proxies and hosts without a proxy detector use a single ordered key enumeration. Both paths reject accessors, hidden fields, symbol keys and sparse arrays.

[DataCache](packages/blessjs/src/cache.mjs) stores validated loader JSON in one renderer. The default is fresh. Declare `export const cache = { seconds: 60 } as const` directly in the page for anonymous data. Durations are whole seconds from 1 through 86,400.

| Decision | Cause |
| --- | --- |
| Fresh | No opt-in. Each matched page request runs the loader. |
| Miss | The public key is empty or expired. The key includes route ID and Request URL with origin and query order. Expiry starts after a successful result. |
| Coalesced | Another eligible request awaits the same in-flight result. Shared work gets its own signal and ends when all observers leave. |
| Hit | An unexpired public JSON snapshot is reused. HTML is still rendered for a document visit. |
| Bypass | Cookie, Authorization, Proxy-Authorization, Range, any header outside the [ordinary browser set](packages/blessjs/src/cache.mjs), explicit no-cache, no-store or max-age=0, response headers set by the loader, oversized data, invalidation or a capacity limit. |

A shared loader gets a headerless Request. It must depend only on public URL information and public application data. Do not opt in if identity, language, request method, mutable globals or another hidden input can affect the result. A response with application headers is never stored. Joined requests retry individually when necessary. The process holds at most 512 cached results and 16 MiB of serialized values and optional gzip copies, with a separate pending limit. Production can reuse a compressed navigation response only for the same live public entry. Compressed copies are discarded first when space is needed for new loader data. `invalidate()` from `blessjs/server` clears all entries after a mutation. Its generation prevents an older in-flight load from repopulating the cleared cache. A restart, hot rebuild or eviction also clears reuse. Replicas do not coordinate. Blood’s effect system cannot infer privacy from TypeScript code.

The page response itself is private and no-store. A public file requires revalidation. Fingerprinted production assets are immutable for a year. Development assets use no-store.

The production renderer issues a weak ETag for public files. It combines the build digest with the pinned file identities. A matching conditional GET or HEAD can return 304 after the usual file checks. A different file identity on another server can cause a full response. Both adapters use the renderer for files above 2 MiB. Blood can still serve smaller files directly from its native snapshot with a full response. Standalone and static hosting have their own file handling.

Large file streams read the first 16 KiB from the checked descriptor and wait for the socket when it fills. Subsequent reads use a 64 KiB base plus a share of a 3 MiB allowance across active streams, up to 256 KiB per read. The reader recalculates its share for each chunk and releases it on completion, cancellation or error. The allowance covers extra read space only. Socket buffers and the operating system's file cache are separate.

The [asset catalog](packages/blessjs/src/assets.mjs) prepares gzip variants of eligible compressible files when useful. HTML and navigation JSON of at least 1 KiB can be compressed on demand. For overlapping responses of at least 128 KiB, the renderer can offload compression within a limit of 24 jobs and 8 MiB of queued input. An isolated response, a reusable public encoding or work beyond the limit uses direct compression.

API responses use [a Web stream reader](packages/blessjs/src/responses.mjs). It pulls only until the outgoing socket asks it to wait, resumes on drain and cancels on disconnect. Response headers commit with the first nonempty body chunk or the end of an empty body. A stream error before that point produces a traced 500. After bytes have been sent the status is fixed. Bless truncates the response and marks a producer failure as an interrupted stream. Handler timing ends at commitment. The [24 MiB regression](tests/streaming.mjs) checks all bytes, HEAD, a paused reader, cancellation and recovery from both failure modes.

## Edit and inspect

Development uses two incremental esbuild contexts. Exact source matches with the same page role and refresh epoch reuse validated transforms and loader policies across first visits. Changes to the route set replace the contexts. Browser chunks stay in memory. Server entries and lazy dependencies are materialized only when visited. Reference counting keeps old files while an old request is active. The [edit soak](evidence/soak/README.md) checks this across 500 versions. A long-running ESM process or tab can still retain compiled modules.

Above 32 routes, dev registers every pattern and compiles the first route in precedence order, usually home, plus pages and handlers visited so far. Simultaneous first visits can share a rebuild. They do not trigger a reload in other tabs. A link to an uncompiled page must wait for its module URLs in the data response. Explain marks these pages uncompiled until a visit and shows first-use compilation time when observed. The working set grows with distinct routes visited. Start dev again to reset it. Changing an application file drops obsolete browser bytes. On activation alone, up to 16 MiB of older browser bytes can remain available to other tabs. Shared data can be evicted on a dev compilation.

Plain file edits can reuse discovery. Changes to the directory structure, public files, names or links trigger rediscovery. An unchanged native dev table stays in place. A cold page can have an import error until first use. `bless build` always compiles and checks the whole app. The [large-app test](tests/active-routes.mjs) exercises these differences through both listeners, two Chrome tabs, concurrent requests, a shared layout dependency, private imports and a bad type on an unvisited page.

Files imported from the project root get their own check. The [development outputs](packages/blessjs/src/dev-outputs.mjs) retain the names of top-level inputs from both compiled graphs. Editing an imported stylesheet or JSON file beside `package.json` updates the mounted page. When compilation fails, creating a missing input or correcting malformed JSON can repair the page even before the file has appeared in a successful build. [Installed checks](evidence/integration/packed-root-inputs.json) exercise these cases and confirm that saving a retired JSON input leaves the current build alone.

The dev CLI runs the warm renderer itself plus the native listener in Blood mode. A bounded-duration change poll triggers a fresh snapshot. React Refresh registers named top-level components. Keep a compatible hook order for state preservation. A failed edit produces an overlay and terminal diagnosis. Saving a repair retries. Production has no watcher. Blood is compiled once per target, independently of all app builds and edits.

Undo has a special case. A browser can return a previously evaluated ES module without registering the component again. [Development builds](packages/blessjs/src/dev-outputs.mjs) remember up to 4,096 retired script names. A returning URL or a full history advances a version number on component registrations and repeats only the browser build. Family names stay the same. The [refresh adapter](packages/blessjs/src/refresh.mjs) uses React’s [flushSync](https://react.dev/reference/react-dom/flushSync) to commit a new data shape together with its consuming component. These steps cost development time. Neither the history nor the refresh adapter ships in production.

[Explain](packages/blessjs/src/explain.mjs) reads an existing local build. A [trace](packages/blessjs/src/trace.mjs) stores at most 128 recent request targets as digests along with route ID, method, status, engine, timing and reuse decisions. No body, raw URL, headers or parameters are stored. A digest is still guessable for predictable inputs. Protect `.bless` like other local diagnostics. Flushes are debounced and best effort. A crash can lose the newest entries. The command never replays a request. A trace reflects a past decision and cannot guarantee a future hit.

The [measured example](evidence/explain/detail.txt) separates build metadata from timing. Handler includes setup, load or cache wait, and render. Ingress is one-way through the private channel, including scheduling. Routing includes validation in Blood and is part of handler time on direct Node. Return transfer and full browser paint are outside this trace. A sub-microsecond native interval can display as zero. [Import changes](evidence/explain/increased.txt) compare total initial JS gzip with the prior successful build. The indicated contributor grew most in uncompressed emitted bytes. Compression is shared across a chunk, so an individual input has no exact independent gzip cost.

Reply sizes come from the actual HTML or data response. The body count is bytes handed to the transport after negotiated compression, excluding HTTP headers. HEAD sends zero body bytes. The decoded representation includes the loader result. Public JSON counts its representation before embedding or escaping. Do not sum these values. The handler span ends before page compression and transfer, or at the first successful read for a streamed API. For gzip page responses the local trace records encoding time separately, including any queue wait, and marks reuse of public bytes. A handler deadline records a 504 and the unfinished phase even when application code never settles.

[A separate probe](BENCHMARKS.md#two-directions-of-the-private-socket) pairs native and JavaScript clocks to measure the return path on the benchmark fixture. It records the first socket write separately from the Node handler. Production omits that instrumentation. Use the local trace to find where a specific request waited, and the controlled comparison to understand the overhead of working across processes.

## Operating boundary

| Part | Current contract |
| --- | --- |
| Tested systems | Apple silicon macOS and Linux arm64 glibc in Docker, Node 22.18.0, experimental Blood 0.0.19. See the [native record](native/README.md) for toolchains and protocol details. |
| Network | IPv4, loopback by default. Explicit `--host 0.0.0.0` inside a container. HTTP/1.1 with a limited HTTP/1.0 path. No TLS, HTTP/2, WebSockets, chunk extensions or trailers. |
| Bounds | 256 native client connections, 16 KiB request headers, 1 MiB buffered uploads, 32 KiB response read increments. Up to 2 MiB per preloaded file and 32 MiB total. Larger assets use the renderer. |
| Failure and shutdown | The app deadline is nine seconds. Pass the request signal to cancellable I/O. An event loop blocked by synchronous code cannot interrupt itself. Native inactivity limits are about ten seconds. A dead worker can produce 502. A partially sent stream can only be closed. Native drain allows two seconds. |
| Hosting | Keep `.bless` writable and private. Supply production dependencies and application data files. Use persistent storage for `.data` in the shop. Terminate TLS upstream and set `BLESS_ORIGIN` to the trusted public origin. The app never derives the scheme from a forwarded header. |

The [Dockerfile](Dockerfile) uses a [multi-stage build](https://docs.docker.com/build/building/multi-stage/) and [npm ci](https://docs.npmjs.com/cli/v10/commands/npm-ci/) with the generator’s lockfile. [Host publication](https://docs.docker.com/engine/network/port-publishing/) is explicitly limited to loopback in the smoke test. The pinned base image and private npm tarballs identify the inputs. There is no claim of byte-identical compiler output across hosts or independent production security certification.

### A local HTTPS rehearsal

The [test configuration](tools/proxy/nginx.conf) runs [nginx 1.30.9](https://hub.docker.com/_/nginx) alongside the Linux app in one [Docker network namespace](https://docs.docker.com/engine/network/#container-networks). Only a loopback HTTPS port is published. nginx accepts [HTTP/2 over TLS](https://nginx.org/en/docs/http/ngx_http_v2_module.html), then [proxies](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) to the Blood HTTP/1.1 listener at `127.0.0.1:3000`. The shop has an exact HTTPS `BLESS_ORIGIN`. [The rehearsal](tools/proxy-test.mjs) sends an extra forwarding header once to verify conservative cache bypass. In a deployment, strip untrusted forwarding headers at the ingress. Adding any extra headers can disable shared data reuse.

The test attaches a new [Docker volume](https://docs.docker.com/engine/storage/volumes/) to `/srv/bless/.data` and reuses it when replacing both containers. A session’s saved picks survive. Public loader entries live in memory and the new renderer starts empty. The harness removes its temporary volume, containers and local certificate. A real store needs durable backups. See [the observed checks](evidence/docker/proxy.json) for the exact image and limits of this test.

The workspace’s Mintlify Index `context` endpoint was unavailable. The installed Mintlify connector exposed site operations. This project used the brief’s fallback to primary documentation and release-matched source, including [Blood v0.0.19](https://github.com/anomalyco/blood/releases/tag/v0.0.19), [Node 22.18.0 HTTP](https://nodejs.org/download/release/v22.18.0/docs/api/http.html), [React](https://react.dev/), [Vite SSR](https://vite.dev/guide/ssr.html) and the [Next.js App Router](https://nextjs.org/docs/app).
