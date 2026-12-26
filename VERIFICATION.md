# What passed, what changed and what remains

> **Archived verification · Bless**
>
> For Vessel today, see the [npm release checks](tools/npm/README.md#verify-locally) and [experimental standalone verification](standalone/vessel/VERIFICATION.md).

Local alpha `0.1.0-alpha.1` · 23 December 2026 · [Original guide](ALPHA-README.md) · [Performance](BENCHMARKS.md) · [Operating limits](ARCHITECTURE.md#operating-boundary)

**Recommended for local prototypes on the two tested arm64 targets.** The packages run without a global Bless command or a Blood compiler. The guide, record shop and generated app use the same public API. Keep the native listener behind a trusted boundary. Browser coverage, an HTTPS rehearsal and the limits of the measurements are below.

**All [54 verification groups](evidence/verification.json) passed in 189.4 seconds** with `npm run verify -- --record`. They include 41 unit, compiler and measurement tests, 65 installed integration checks, 80 targeted startup interrupts, the one-file SQLite walkthrough, live Chrome sessions and independent audits of the recorded timings. The 42 automated accessibility scans reported no violations of the selected rules across these screens. Twelve scans covered the shop on each adapter and 18 covered the guide on Blood.

**The [clean export of `57f5256`](evidence/clean/onboarding-archive.json) passed the same 54 groups.** It contained only tracked files, in a path with spaces, with a fresh HOME, empty npm caches, no Git metadata and no parent dependencies. After two locked installs, npm stayed offline. Restoring the native files and repacking reproduced both tarballs byte for byte. The generated app passed type checking and a build. The walkthrough ran the shop and starter side by side, edited the starter with two stars intact, rebuilt, started production and opened the documentation. The full run took 192.8 seconds. The [previous export](evidence/clean/startup-archive.json) at `b636893` passed the same groups before the checkout instructions changed.

## Reproduce

Use [the checkout setup](START-HERE.md#starting-from-a-fresh-checkout) first. On the test Mac the two installs populated separate project caches. The default verification command uses offline npm, a fresh temporary HOME for installed apps, loopback, Unix sockets and headless Google Chrome. Use Node 22.18.0, npm 10.9.3 and Xcode command line tools. Run the three commands separately.

```sh
npm run verify
npm run smoke
npm run bench
```

The first includes the smoke test, audits the archived timings and writes its report under `.work/verify-*/`. The second checks only the packed distribution and updates the clean-room evidence. The last collects new measurements. [The larger release run](BENCHMARKS.md#reproduce) uses more samples per block. Keep load generators separate. `npm run verify -- --record` deliberately replaces checked-in test reports and browser captures.

Verification runs Chrome and both macOS adapters live. It checks archived Linux, Docker, Firefox, WebKit, empty-cache and performance evidence without pulling images, downloading browsers or retiming the benchmark. To repeat those environments, see [additional checks](#additional-checks). The source archive exercise requires a local Git checkout.

**After editing the guides** · Run `node tools/readme.mjs --cold` after changing the README and `node tools/tour.mjs` after changing the walkthrough. These commands replace the corresponding recorded evidence. The first uses a fresh npm cache and downloads locked dependencies. The offline suite checks the saved inputs against the current files, repeats the README and its [type error exercise](ALPHA-README.md#ask-bless-what-happened) on installed packages, and compares the numbers with the archived HTTP and browser measurements.

## Exact distributions

These instructions reproduce the archived 0.1 starter used by the offline tests. For a new Vessel app, follow the [npm quick start](README.md#create-an-app). To test the archived release, save the generator tarball linked below in a new folder outside any npm project and run these commands there.

```sh
npx --yes ./create-bless-0.1.0-alpha.1.tgz my-app
cd my-app
npm run dev
```

The public Afterglow starter and its runtime are pinned at `a54d640`. The earlier tests above used the pair at [`dc53320`](https://github.com/handotdev/vessel.js/tree/dc53320/artifacts). [Inventory and file list](artifacts/manifest.json) · [Tarball checksums](artifacts/SHA256SUMS). From `artifacts/` use `shasum -a 256 -c SHA256SUMS`. The generator carries the runtime. The CLI reports the active engine and fails if the requested native file cannot run.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| [blessjs-0.1.0-alpha.1.tgz](artifacts/blessjs-0.1.0-alpha.1.tgz) | 582,507 | `fafdafb02594d93d556bd18fb0310a91c37013d8f38859e9fbd5c53e8876d5b7` |
| [create-bless-0.1.0-alpha.1.tgz](artifacts/create-bless-0.1.0-alpha.1.tgz) | 648,598 | `c944bc07719eb82ca64823d74c67d066ae5c69166ea4525c7f754f078549520a` |
| macOS arm64 listener | 551,958 | `7f782ec98be121e0a9d8f42fb29983d99f1c0d3c649b0260d31d2630e22584c1` |
| Linux arm64 glibc listener | 501,680 | `b7f2563da9f1f812526d558d2c342a4860809846e58d78123ea3e948cbe80d8c` |

Both listeners use [Anomaly Blood 0.0.19](native/README.md#provenance). The [first request](evidence/first/README.md) and [wire probe](evidence/first/native/probe.json) identify the native PID, listener and route decisions. The production benchmark separately checks the native listener, supervisor and renderer on every block. The direct Node adapter has its own result for every common test.

## Test coverage

| Area | What the test saw |
| --- | --- |
| Compiler and types | [The exact page](tests/fixture/app/page.tsx) has a pinned digest. [Tests](tests/compiler.test.mjs) exercise lexical aliases, re-exports, side effects, dynamic imports, top-level TypeScript, private siblings, symlinks and ambiguous declarations. Type checking rejects a misspelled path parameter, removed property and impossible assignment. |
| Isolation and HTML | [Installed apps](evidence/integration/packed-blood-node.json) load once, hydrate the same public snapshot and display HTML delimiters as text. Checks search chunks, responses, navigation, logs and errors for private markers and probe original source paths. Production hides exception details. A loader’s entire return value is public. |
| Routing and navigation | [Both engines](tests/integration.mjs) exercise deep links, JS-off reads, redirects, repeated cookies, real 404, 405 and 500 responses, modified clicks, interrupted Back and Forward, focus, title, scroll and recovery after failure. The shop saves to SQLite, preserves its query and layout, isolates eight sessions and refreshes list and detail after invalidation. |
| Editing | [Installed development servers](evidence/integration/packed-active.json) handle simultaneous first visits, two tabs, shared layout changes, public assets, cold private imports and unvisited routes. [Undo and redo](tests/integration.mjs) keep the browser session and search, even when the loader and consuming component change their field names together. |
| Project-root inputs | [The first clean export](evidence/clean/distribution-cold.json) passed its suite but [missed root edits](evidence/review/root-inputs-before.json). The [same reproduction](evidence/review/root-inputs-after.json) now sees each edit separately. [Installed checks](evidence/integration/packed-root-inputs.json) verify plain and transitive CSS, module undo, server JSON, a missing then malformed input, retained React state and an inactive input. |
| Cache | [Data checks](tests/data.test.mjs) cover supported values, coalescing, cancellation, TTL, invalidation and capacity. End-to-end checks exercise cookie-bearing, authenticated, custom-header and explicit bypass requests separately. |
| Streams and recovery | [The Web Response tests](evidence/integration/packed-streaming.json) check HEAD, cancellation, backpressure, byte-exact 24 MiB bodies, an early 500 and an interrupted stream after commitment. [macOS](evidence/first/native/reliability-darwin-arm64.json) and [Linux](evidence/first/native/reliability-linux-arm64.json) wire checks include interrupted workers. A production renderer was restarted behind the same native listener. |
| Process lifecycle | [The installed CLI](evidence/integration/packed-lifecycle.json) handled startup interrupts, linked output refusal and old builds serving their original assets after replacement. Each interrupted process group exited before the test restarted the same engine on the same port. Additional tests cover a busy port, a 504 before headers and the last good build surviving a failed rebuild. |
| Stop at directory creation | The [signal test](tools/interrupt-check.mjs) ran both SIGINT and SIGTERM ten times for each engine and mode. All [80 attempts](evidence/integration/startup-interrupts.json) exited with code zero before printing a ready URL and left no run directory. |
| Distribution | [The smoke run](evidence/clean/smoke.json) starts outside the project and its parent tree with no global Bless or Blood. It checks tarball hashes and local dependency paths, installs into a path with spaces, runs strict types, dev and production on actual packages, and serves with app source removed. [The installed test harness](tools/packed.mjs) compares every packaged runtime file against the checkout. |

### What the new onboarding test caught

The [clean export of `3646fb1`](evidence/clean/onboarding-interrupt.json) rebuilt both archives and ran the shop, starter and docs. Its lifecycle test then hit a race. A parent could see a newly allocated run directory and send SIGTERM before Bless had registered its handler. The child died with [one leftover directory](evidence/review/interrupt-before.json). A [test preload](tests/interrupt-at-create.mjs) now sends a real signal at that exact point.

Moving signal registration earlier fixed the cleanup. In the [first repair](evidence/review/interrupt-ready-before.json), direct Node could still print a URL before handling the queued stop. The [launcher](packages/blessjs/src/serve.mjs) now yields to pending events before announcing readiness. Run `node tools/interrupt-check.mjs` to repeat the signal matrix. The original timing-based parent test remains in [the lifecycle suite](tests/lifecycle.mjs).

## Sustained use

The [mixed shop run](evidence/soak/alpha-1-r3/run.json) installed the generator and ran each engine separately for ten minutes. All **95,864 responses** matched the expected status, content, engine and session. The driver also cancelled 240 slow requests. No process restarted. The first and last windows had the same median active descriptor counts, 63 for Blood and 26 for Node. After 6.5 seconds idle those fell to 41 and 18. Median process-tree RSS grew from 132.91 to 141.17 MiB on Blood and 88.63 to 108.81 MiB on Node between the opening and closing windows.

The [slowest batches](evidence/soak/README.md#inside-the-slowest-batches-on-the-local-release) matter here. Seven Blood requests took about 171 ms to complete, including 169–170 ms before Node began handling them. The static image finished in 0.39 ms. Direct Node’s eight slowest requests arrived together in 1.68 seconds, including the image. Neither batch overlapped a client timer gap above 40 ms. Earlier runs had stalls of up to 1.8 seconds. `node tools/audit-soak.mjs` checks recorded results, process samples, summaries and all 53 measured rows.

A [separate diagnostic run](evidence/soak/README.md#did-the-renderer-pause) measured garbage collection, trace-file operations and renderer timer gaps. A deliberate 210 ms wait proved the clocks could see a stall. With that delay off, [all 96,000 responses](evidence/soak/renderer-pause-r3/pause.json) passed. The longest took 31.66 ms on Blood and 65.49 ms on direct Node. Neither coincided with a measured trace-file operation or garbage collection. The earlier stalls remain unexplained.

## A developer’s first visit

[The small checkout](START-HERE.md#small-checkout) selects only the packages, apps and support files. In a [fresh sparse clone of `57f5256`](evidence/clean/small-checkout.json) there were no benchmark samples or preinstalled dependencies. After the root install and native restore, the walkthrough opened the shop and live guide, inspected two visits and exercised the trial explorer. A generated app installed offline, passed strict checking and built. The single-archive README ran from an empty cache and all 80 startup interruption checks passed. This check used a local Git clone, independent of the repository’s network visibility.

The [independent first-use reviewer](evidence/review/first-use.md) built a walking-trail planner from just a README and local packages. That exposed a missing icon, unclear edit order and the need for `npm run --silent explain` when piping JSON. The revised instructions run in a [literal npm rehearsal](tools/readme.mjs). The [first interrupt](evidence/clean/readme-first-attempt.json) exposed a failed dev poll. The repaired shutdown passed [five repeats](evidence/clean/readme-repeat.json). Those are historical rehearsals. Timings count scripted steps without human typing. A full document navigation can cancel the previous page’s outstanding change poll. [Release verification](tools/check-release.mjs) accepts only a Chrome cancellation of `/_bless/dev` and rejects any failed HTTP status on that endpoint.

The [GitHub README](ALPHA-README.md) now starts with just the generator. Both rehearsals used a fresh HOME and a directory with spaces. The [empty-cache run](evidence/clean/readme-cold.json) took 1,663 ms to create the app and 3,720 ms from the first command to two button clicks. The [offline run](evidence/clean/readme.json) took 1,281 and 3,285 ms respectively. These are single scripted observations. The cold run allowed npm downloads only while creating the app. To repeat it without replacing the saved report, run `BLESS_EVIDENCE_ROOT="$PWD/.work/first-use" node tools/readme.mjs --cold`.

Both runs kept the two stars through a greeting edit, pasted the SQLite page, reversed a query, restored the filter with Back, matched three lines of `bless explain` output to the README, added a dynamic page and an API, checked the types and built the app. Chrome rendered both matching records with JavaScript off in production. All three records were in the public snapshot. The two cancelled development polls in each report occurred on document navigation. The [shop walkthrough](evidence/clean/tour.json) also ran the guide in parallel, saved Blue Hour, restored its list and search on Back, then saw the public miss change to a cookie bypass.

The [first Linux edit](evidence/docker/starter-edit-before.json) changed the first occurrence of “Hello” in the file. That updated only the tab title. The [starter](packages/create-bless/template/app/page.tsx) now uses a single `greeting`. Its [clean Linux run](evidence/docker/starter.json) copied only the generator into a fresh Node container. An unprivileged user installed into `First show`, checked the runtime and native bytes, edited the heading and title, retained two stars, added, renamed, removed and restored a dynamic page, then type checked, built, started and inspected a real production visit.

The [SQLite page](https://github.com/handotdev/vessel.js/blob/924a60bd74be6e5cdc3d5d73280c4bf2f3ce73b3/examples/docs/samples/crate.tsx) adds a real query, a filter and a return link to a fresh starter. [The walkthrough](https://github.com/handotdev/vessel.js/blob/924a60bd74be6e5cdc3d5d73280c4bf2f3ce73b3/tools/crate.mjs) installed two separate apps. The [four recorded cases](evidence/clean/crate.json) used the [same page](evidence/clean/crate.png) in development and production. On both engines, changing the SQL reversed the results with the search intact. A field rename produced TS2339 on the exact JSX line, then the repair passed strict checking. In production the test also used a 320 px viewport, punctuation and Unicode. With `?q=i`, the HTML list contained two matching records. All three arrived in the JSON. Each check also inspected all six emitted JavaScript files for SQL and SQLite imports. This is why a loader must protect data before returning it.

### What reached the browser

Open [a visit to Blue Hour](evidence/explain/detail.txt) beside [the build after a large import](evidence/explain/increased.txt). A synthetic dependency added about 51.7 KiB of compressed JavaScript and changed the TTL from 60 seconds to 12. The command traced the dependency through `lib/notes.ts` to `@fixture/liner-notes`. The new build had no observation until a request actually ran. A separate test changed a cookie and the query, then confirmed the trace had no raw marker and the command never replayed a visit.

[Chrome’s observed network data](evidence/explain/browser.json) covers the original and heavier pages on both adapters. [The check](tools/explain-network.mjs) matches requested scripts and styles, the URL index, response body lengths, recompressed gzip and decoded bytes. One small shared script traveled uncompressed. Its actual bytes are included in `wireBytesWithGzip`. The shop is distinct from the controlled benchmark app.

The [shop checks](evidence/shop/README.md) use desktop, phone and narrow touch viewports, keyboard-only navigation and axe. The [guide checks](evidence/docs/review.json) build five related example files together and visit all eight chapters, search and a working record player. They exercise [the trial explorer](evidence/docs/trials.jpg) on both adapters. Each pass checks all 84 combinations of workload, measurement and concurrency against the original HTTP blocks, including the five signed changes in each table. Automated scans cover the sampled screens. They cannot substitute for a screen reader session or physical phone.

[Firefox 162.0.1 and WebKit 27.2](evidence/integration/browsers.json) each ran 14 steps on Blood and again on Node. The cases include live edits and exact undo, keyboard search, a persistent list view, title and focus, saving across reloads, Back, Forward, an empty second session, a JavaScript-disabled read and narrow touch navigation. Both browsers and the Linux container used the [same new starter edit](tools/starter-inputs.mjs). It adds a loader, imports its JSON from the project root and changes both data and CSS with two stars still on screen. WebKit used mobile emulation. Firefox used a narrow touch viewport. These were [Playwright browser builds](https://playwright.dev/docs/browsers).

### Hosting

The [Docker test](evidence/docker/shop.json) used Docker 29.4.1, an empty Docker client configuration, a digest-pinned Node 22.18.0 Bookworm base, `--no-cache` and `linux/arm64`. It verified the shipped Linux binary in the image. The release container used UID 1000, production dependencies and a loopback-only mapping. Chrome opened Blue Hour, saved, reloaded and compared a second session. The test checked the SVG, 404 and a live in-container explanation, then stopped and removed the container. The local image is `bless-runout:d3f75fd9e570`.

[The HTTPS rehearsal](evidence/docker/proxy.json) placed the same shop behind a digest-pinned nginx 1.30.9 on loopback. The Node HTTP/2 client verified the temporary certificate. A separate Chrome context accepted that certificate with TLS errors ignored only for the disposable browser context and restricted its requests to that local origin. The test left the host trust store alone.

Both passes negotiated HTTP/2 on the front end, then exercised HTTP/1.1 in Blood, 24 parallel navigation requests, a miss, a hit, a forwarding-header bypass, origin refusal, an SVG and a 404. A Secure, HttpOnly, SameSite=Lax cookie preserved the user’s pick after the test replaced both containers and reattached the SQLite volume. A guest saw an empty list. The temporary volume and containers were removed. The [architecture guide](ARCHITECTURE.md#a-local-https-rehearsal) explains which inputs to trust.

## Additional checks

The first command downloads the two [pinned browser builds](https://playwright.dev/docs/browsers) into the project. The second tests them offline. The next two use a local Linux arm64 Docker daemon, public dependencies, OpenSSL and Chrome. They write separate reports under `.work` unless explicitly run with `--record`. The last command exports tracked files to a clean path with spaces, downloads the two public lockfiles’ dependencies with fresh caches, then disables network access in npm and rebuilds from those inputs.

```sh
PLAYWRIGHT_BROWSERS_PATH="$PWD/.work/browsers" node node_modules/playwright/cli.js install firefox webkit
BLESS_EVIDENCE_ROOT="$PWD/.work/browser-repeat" node tools/browser-matrix.mjs
node tools/linux-starter.mjs
npm run docker:smoke -- --https
node tools/archive-check.mjs --cold
```

## Remaining limits and review

The [integration review](evidence/review/final.md) follows the [independent audit](evidence/review/critical.md). It links each fixed defect to a regression. [Earlier failures](evidence/README.md#historical-runs) remain available for comparison.

- **Dynamic cost.** Blood missed the under-5% goal. In the focused 16-round repeat, fresh HTML took an extra 0.034 ms at one client and 0.174 ms at 32 at p95 for the first byte. That’s 26.4% and 5.8% over direct Node. See [the two directions of the socket](BENCHMARKS.md#two-directions-of-the-private-socket) together with end-to-end results.
- **Long sessions.** The [latest retention run](evidence/soak/edit-r3-repeat.json) kept six files and stable DOM counts across 4,200 edits. Collected Chrome heap rose from 3.10 to 43.03 MiB and fell to 3.30 MiB after a full refresh. The same pattern occurred in [two earlier runs](evidence/soak/README.md#how-much-stays-alive). Restart dev and reload the tab to reclaim a prolonged session. There is no general memory bound on loaded modules.
- **Trust.** Experimental Blood serves a limited HTTP/1.1 subset. TLS terminates at the proxy. A local nginx pass cannot certify another ingress or a public service. Check the [limits](ARCHITECTURE.md#operating-boundary) before using uploads, slow handlers or streaming. Public cache correctness still depends on the application. A loader can publish a private value by returning it.
- **Unrun.** No native certification on Intel Macs, Linux x64, musl or Windows. No physical device, shipping Safari, real WAN, production TLS, distributed invalidation or external deployment test. Public package installation and publishing were deliberately excluded.
