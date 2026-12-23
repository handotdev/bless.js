# What passed, what changed and what remains

Local alpha `0.1.0-alpha.1` · 23 December 2026 · [Try it](START-HERE.md) · [Performance](BENCHMARKS.md) · [Operating limits](ARCHITECTURE.md#operating-boundary)

<!-- verification-verdict -->

## Reproduce

Use [the checkout setup](START-HERE.md#starting-from-a-fresh-checkout) first. On the test Mac the two installs populated separate project caches. The default verification command uses offline npm, a fresh temporary HOME for installed apps, loopback, Unix sockets and headless Google Chrome. Use Node 22.18.0, npm 10.9.3 and Xcode command line tools. Run the three commands separately.

```sh
npm run verify
npm run smoke
npm run bench
```

The first includes the smoke test, audits the archived timings and writes its report under `.work/verify-*/`. The second checks only the packed distribution and updates the clean-room evidence. The last collects new measurements. [The larger release run](BENCHMARKS.md#reproduce) uses more samples per block. Keep load generators separate. `npm run verify -- --record` deliberately replaces checked-in test reports and browser captures. `npm run docker:smoke` separately requires Docker and access to public dependencies.

## Exact distributions

Source frozen at `21d6d4b`. [Inventory and file list](artifacts/manifest.json) · [Tarball checksums](artifacts/SHA256SUMS). From `artifacts/` use `shasum -a 256 -c SHA256SUMS`. The generator carries the runtime. The CLI reports the active engine and fails if the requested native file cannot run.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| [blessjs-0.1.0-alpha.1.tgz](artifacts/blessjs-0.1.0-alpha.1.tgz) | 582,222 | `193166262e8098ff7c8f1547e45651b714db78befa1ec459db9d997ba7d86e27` |
| [create-bless-0.1.0-alpha.1.tgz](artifacts/create-bless-0.1.0-alpha.1.tgz) | 595,702 | `04fe4b541bbaa2b4cc98ff31ad195a1ba79dc9d66ac411b2e0430af68af6bb1b` |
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
| Cache | [Data checks](tests/data.test.mjs) cover supported values, coalescing, cancellation, TTL, invalidation and capacity. End-to-end checks exercise cookie-bearing, authenticated, custom-header and explicit bypass requests separately. |
| Streams and recovery | [The Web Response tests](evidence/integration/packed-streaming.json) check HEAD, cancellation, backpressure, byte-exact 24 MiB bodies, an early 500 and an interrupted stream after commitment. [macOS](evidence/first/native/reliability-darwin-arm64.json) and [Linux](evidence/first/native/reliability-linux-arm64.json) wire checks include interrupted workers. A production renderer was restarted behind the same native listener. |
| Process lifecycle | [Installed lifecycle](evidence/integration/packed-lifecycle.json) covers interrupts during startup, linked output refusal and an old server holding its original assets while a new build starts. Additional tests exercise a busy port, a 504 before headers, same-port restart and failure preserving the last good build. |
| Distribution | [The smoke run](evidence/clean/smoke.json) starts outside the project and its parent tree with no global Bless or Blood. It checks tarball hashes and local dependency paths, installs into a path with spaces, runs strict types, dev and production on actual packages, and serves with app source removed. [The installed test harness](tools/packed.mjs) compares every packaged runtime file against the checkout. |

## A developer’s first visit

The [independent first-use reviewer](evidence/review/first-use.md) built a walking-trail planner from just a README and local packages. That exposed a missing icon, unclear edit order and the need for `npm run --silent explain` when piping JSON. The revised instructions run in a [literal npm rehearsal](tools/readme.mjs). The [first interrupt](evidence/clean/readme-first-attempt.json) exposed a failed dev poll. The repaired shutdown passed [five repeats](evidence/clean/readme-repeat.json). Those are historical rehearsals. Timings count scripted steps without human typing. A full document navigation can cancel the previous page’s outstanding change poll. [Release verification](tools/check-release.mjs) accepts only a Chrome cancellation of `/_bless/dev` and rejects any failed HTTP status on that endpoint.

<!-- verification-example -->

The [Docker test](evidence/docker/shop.json) used Docker 29.4.1, an empty Docker client configuration, a digest-pinned Node 22.18.0 Bookworm base, `--no-cache` and `linux/arm64`. It verified the shipped Linux binary in the image. The release container used UID 1000, production dependencies and a loopback-only mapping. Chrome opened Blue Hour, saved, reloaded and compared a second session. The test checked the SVG, 404 and a live in-container explanation, then stopped and removed the container. The local image is `bless-runout:193166262e80`.

<!-- verification-review -->
