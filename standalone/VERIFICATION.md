# Compact runtime verification

This reference covers the QuickJS-NG build. For Vessel 0.2.0-alpha.1 see [V8 release verification](vessel/VERIFICATION.md).

[Try the app](START-HERE.md) · [Machine-readable checklist](evidence/checklist.json) · [Actual commands and logs](evidence/verify-final/verification.json) · [Executable hashes](artifacts/final/SHA256SUMS)

The claim is specific to the files under `standalone/artifacts/final`. Each executable serves an application without a deployed Node installation, renderer process or JavaScript package directory. The binary contains the JavaScript engine and reachable npm code. It dynamically links [system libraries](COMPATIBILITY.md). These are local experiments with trusted application code. They do not establish safety for direct public exposure.

## Target results

The two Linux runs use minimal containers on the same Apple silicon machine. The Mac run restricts access on a developer host. The x64 column describes the translated executable. The remaining hardware and host checks are listed separately.

| Gate | macOS arm64 | Linux arm64 | Linux x64 under Rosetta |
| --- | --- | --- | --- |
| Embedded JS and Blood listener | [Passed](evidence/verify-final/sandbox.json) | [Passed](evidence/verify-final/linux-arm64-syscalls.json) | [Passed](evidence/verify-final/linux-x64-syscalls.json) |
| Dynamic SSR | [Passed](evidence/verify-final/hello.json) | [Passed](evidence/verify-final/linux-arm64-dynamic-hello.browser.json) | [Passed](evidence/verify-final/linux-x64-dynamic-hello.browser.json) |
| Async load, hydration and exactly one load | [Passed](evidence/verify-final/greetings.json) | [Passed](evidence/verify-final/linux-arm64-greetings-full.browser.json) | [Passed](evidence/verify-final/linux-x64-greetings-full.browser.json) |
| Navigation and history | [Passed](evidence/verify-final/shop.json) | [Passed](evidence/verify-final/linux-arm64-record-shop.browser.json) | [Passed](evidence/verify-final/linux-x64-record-shop.browser.json) |
| Packaged dependencies | [Passed](evidence/verify-final/greetings.json) | [Passed](evidence/verify-final/linux-arm64-pool.browser.json) | [Passed](evidence/verify-final/linux-x64-pool.browser.json) |
| One-file isolation | [Passed](evidence/verify-final/sandbox.json) | [Passed](evidence/verify-final/linux-arm64-record-shop.json) | [Passed](evidence/verify-final/linux-x64-record-shop.json) |
| Complete shop and persistence | [Passed](evidence/verify-final/shop.json) | [Passed](evidence/verify-final/linux-arm64-record-shop.json) | [Passed](evidence/verify-final/linux-x64-record-shop.json) |
| Runtime regression checks | [Passed](evidence/verify-final/verification.json) | [Passed](evidence/verify-final/linux-arm64-failures.json) | [Passed](evidence/verify-final/linux-x64-failures.json) |
| Sustained shop test | Passed with [one](evidence/soak/sustained-darwin-arm64-1.json) and [eight](evidence/soak/sustained-darwin-arm64-8.json) workers | [Passed](evidence/linux/sustained-arm64-mixed.soak.json) | [Passed](evidence/linux/sustained-x64-mixed.soak.json) |
| Repeated native and application builds | [Passed](evidence/native/cpu-b/build.json) | [Passed](evidence/release-final/release.json) | [Passed](evidence/release-final/release.json) |
| Starter and shop built on both macOS and Linux arm64 | Blocked by Mac signing requirement | [Passed](evidence/builder-02.json) | [Passed](evidence/builder-02.json) |
| Installed Node adapters, lifecycle and streaming | [Passed](evidence/verify-final/packed.txt) | [Passed](evidence/linux-adapters-04.json) | Unrun |
| Switch all three adapters with one SQLite file | [Passed](evidence/mac-recover-01.json) | [Passed](evidence/linux-adapters-04.json) | Unrun |
| Full source and installed legacy adapter suite on target | [Passed](evidence/verify-final/packed.txt) | Unrun | Unrun |
| Pristine runtime with no Node installation | Unrun | Passed | Passed |
| Native processor execution | Passed | Passed | Unrun |
| Syscall tracing through shutdown | Unrun | Passed | Passed |

### The boundaries of the proof

- **Linux.** The [serving image](container/Dockerfile) starts from scratch. The executable is the only app file. The driver checks the exported file list, runtime libraries, listener, process tree, mounts and changes. It runs the app as UID 65532 with a read-only root, dropped capabilities, no external network, no package manager and no project mount. SQLite gets its own empty data mount. The TLS test explicitly mounts a test CA. Separate test clients use loopback in the isolated network namespace. The app starts from `/elsewhere`. The shop restarts with its previous database.
- **Moving the data.** A [second test](evidence/relocate-01.json) starts clean images on arm64, x64 and then arm64 again. The executable name and working directory change each time, including spaces and Unicode. Only the SQLite database survives each shutdown. Two visitors keep their individual picks in SSR and API reads. A write on x64 appears on arm64. A new visitor still has no saved records.
- **Observation.** A separate pass adds a tracer and its libraries. The [arm64](evidence/verify-final/linux-arm64-syscalls.syscalls.gz) and [x64](evidence/verify-final/linux-x64-syscalls.syscalls.gz) traces cover process creation, file access, mappings and sockets. During shop requests the only new execution target was the supplied program. The app created worker threads, made no outbound connections and successfully wrote only SQLite data and its directory. The tracer writes its own log. An arm64 tracer observed the translated x64 process. Rosetta reentered the identical program under the same PID before loading the runtime. The attempted creation of `//.cache` failed on the read-only filesystem. This distinction matters when comparing the two traces.
- **Mac.** A [deny-by-default sandbox](container/mac.sb) limits execution to the selected binary, reads to it and system resources, and writes to a data directory. File metadata queries remain possible. A [control program](container/controls.c) verifies the denials, including fork and spawn. Each of two relocated copies ran with an empty working directory. Process and file snapshots included startup, serving and recovery. Snapshots alone cannot rule out a transient file access. This Mac has Node installed. It was running macOS 26.6.2, while the build deployment target is 15.0. There is no test on a freshly installed Mac, notarization or system-wide syscall capture.
- **Build inputs.** The [first](evidence/native/cpu-a/build.json) and [independent](evidence/native/cpu-b/build.json) native builds record source and archive hashes, log identities, host sizes, runtime libraries and license hashes. Inspect the [Mac archive members](evidence/native/cpu-a/darwin-arm64/members.txt), [Linux arm64 link inputs](evidence/native/cpu-a/linux-arm64/link.txt) and [Linux x64 link inputs](evidence/native/cpu-a/linux-x64/link.txt). The x64 build used Blood on the Mac to emit target IR and the amd64 container to compile and link it. The x64 compiler itself failed under translation. The embedded libraries include QuickJS-NG, SQLite, curl and Mbed TLS. Read `--licenses` on any app. Native and JavaScript dependencies both contribute to its size.

## Release and behavior

The [two packaging passes](evidence/native/packages-shipped.json) produced identical framework and starter archives. The [release builder](release.mjs) used only the generated distribution. It made two independent installations of each of seven apps outside the repository without ancestor `node_modules`. The two paths differed, including spaces and Unicode. Both passes produced the same 21 executable hashes. A separate [payload reader](tests/payload.mjs) verified 402 public entries, including 204 compressed representations across the 21 artifacts. It checks the built browser graph against the packaged assets and looks for private markers. The [walkthrough](evidence/walkthrough-shipped.json) uses the CLI from the generated app and the printed run command with a test port.

| Behavior | What the driver required |
| --- | --- |
| [Hello](evidence/verify-final/hello.json) and [async greeting](evidence/verify-final/greetings.json) | Fresh post-build values, escaped HTML without JavaScript, new UUID per request, preserved ID and real state change after hydration, concurrent users, async upstream, correct conditional dependencies, private marker checks and a large public asset |
| [Original record shop](evidence/verify-final/shop.json) | Unchanged TSX, API and SQLite code. Keyboard use, filtering, deep links, covers, history, interrupted navigation, two sessions with different saves, cross-origin rejection, invalidation on real edits, restart, fresh empty DB and read-only data failure |
| [Multiple workers](evidence/verify-final/parallel.json) and [cache](evidence/verify-final/cache.json) | Overlapping requests during first open, one shared file, separate visitor data, invalidation across workers, rejected multi-worker in-memory SQLite |
| [Startup, recovery and shutdown](evidence/verify-final/lifecycle.json) | Bad config, occupied port, interrupted startup, handler failures, cancellation, CPU limit, independent static responses during a busy loop, repeated restarts and bounded drain |
| [Transport](evidence/verify-final/transport.json) and [TLS client](evidence/verify-final/https.json) | Chunked traffic, cookies, HEAD, gzip, paused readers, 24 MiB stream, client loss, rejected over-limit input, overloaded listener and recovery, local TLS trust and rejection of a wrong host |
| [Build and trace](evidence/release-final/record-shop-trace.json) | Build-only explanation with no load, observed timings from a real request, redacted values. Package input sizes are estimates of contribution. File sizes are measured. |
| [Other apps](evidence/verify-final/verification.json) | Starter, docs, the isolated landing page and stress fixture on all three platforms. No live site configuration or deployment changed. |

The release gate runs 38 groups, including 34 existing unit tests, eight measurement harness tests, 24 standalone tests and 70 installed-package checks covering both existing adapters. See [installed CLI](evidence/verify-final/packed.txt), [standalone tests](evidence/verify-final/standalone.txt) and [watcher](evidence/watch-shipped.json). The last test counts compiles and updates on an instrumented copy. The browser edit benchmark uses the unmodified package. The original listener also passed [eight Blood tests and a 267-request compatibility probe](evidence/native/original-listener-refactor.txt). The standalone listener passed [six native tests](evidence/native/host-unit-02.txt).

[Mac UBSan](evidence/sanitizer/mac-final.txt) and [Linux arm64 ASan plus UBSan](evidence/sanitizer/linux-final.txt) each exercised 24 start/stop cycles, 60 VM lifetimes, 1,848 submissions, 768 cancellations and 72 application errors. This isolates the C/VM boundary using the actual stress app's program. It is not instrumentation of the entire production executable or its third-party libraries. Apple ASan hung even on a small test here, so the Mac result covers UBSan only.

### Long-running shop checks

Each exact release shop process served a **30½-minute** workload with 32 private cookie jars. Across [four runs](evidence/soak/sustained-summary.json), 326,314 ordinary requests completed with no errors or timeouts. The separate 244 fault cycles included deliberate bad requests, missing pages, application failures, cancellation, slow readers, recovery and cache invalidation. After each restart, the driver verified all 32 sessions, a new empty guest and the last title change. Independent SQLite checks confirmed database integrity, foreign keys and the exact saved picks. See the [resource and latency analysis](BENCHMARKS.md#sustained-shop-traffic).

### Other browser engines

The [additional browser checks](evidence/family-01.json) use Playwright's Firefox and WebKit builds on the Mac, in addition to Chrome. Each runs the starter, greeting and shop from a relocated release executable. The driver checks state updates, escaping, hydration and client navigation. This is a sample of browser behavior. It does not establish support for all Safari versions or iOS devices.

### CPU time and elapsed time

The [strict lifecycle check](tests/lifecycle.mjs) expects a 3.5 s spin to exceed its 1.5 s CPU allowance and be interrupted before three seconds elapse. That check requires enough available CPU. A workload from outside the test saturated the machine during [one run](evidence/verify-under-load/lifecycle.txt). The handler finished with HTTP 200. The [separate measurement](evidence/cpu-window-01.json) found the **entire process** accumulated 755, 942 and 987 ms of CPU in three uninterrupted attempts. That leaves each worker under budget. Whole-process CPU is an upper bound on an individual thread's CPU.

Repeat both diagnostics on a quiet Mac. The [finite-spin driver](tests/cpu-window.mjs) measures CPU usage and sends a 2.6 s stop signal to its disposable child in one of four turns. The [elapsed-time driver](tests/wall-window.mjs) builds a separate project with the same release host and a 16 s variant of that handler. It pauses only its child for 6.2 s during each turn. The expected result is HTTP 504 near 7 s with less than 1.45 s of CPU, before the 9 s JavaScript application timer. The [three elapsed-limit trials](evidence/wall-window-01.json) returned HTTP 504 in 7,003, 7,003 and 7,017 ms. They used 600, 764 and 590 ms of total process CPU respectively. Each check requires a new, working request after the stall. Interruption depends on VM checks. These limits cannot preempt an arbitrary native operation.

In [another run with the same binary and probe](evidence/cpu-window-check.json), each of three uninterrupted spins used 1,501 ms of process CPU and produced 504 after 2,783, 2,323 and 2,444 ms elapsed. The paused turn finished with 200 after using 576 ms of CPU. All four were followed by a successful health request. Host utilization was 100% on each turn. The checklist retains both measured schedules and requires the exact sequence of responses, CPU and elapsed ranges, plus recovery. The [release lifecycle test](evidence/verify-final/budget.json) also passed its original limits. These observations distinguish CPU time from time spent waiting to run. Neither timing series represents an idle machine.

## Verify the supplied files

Run these commands from the Vessel repository root. Keep new evidence under a unique label. The checks that only read recorded evidence need the accompanying archives and binaries. A local runtime check needs Node 22.18, the locked root dependencies, Chrome, Apple command line tools, `lsof` and `sandbox-exec` on the tested Mac. Node belongs to the test driver.

```sh
(cd standalone/artifacts/packages && shasum -a 256 -c SHA256SUMS)
(cd standalone/artifacts/final && shasum -a 256 -c SHA256SUMS)
node standalone/tools/checklist.mjs --check
node standalone/tools/portability.mjs
npm run verify:standalone -- --label=local-recheck --only=local
node standalone/tests/cpu-window.mjs cpu-window-recheck
```

With the Firefox and WebKit builds for the pinned Playwright present under `.work/browsers` or `PLAYWRIGHT_BROWSERS_PATH` and the starter dependencies in the local `.work/npm` cache, also run the following.

```sh
node standalone/tests/browser-family.mjs family-recheck final
node standalone/tests/wall-window.mjs recheck
```

The [browser drivers](BROWSER.md) also accept a single executable. For an independent rerun, use the following in a disposable copy with its own `.work`. The build inputs include Node 22.18.0, npm 10.9.3, Git, tar, unzip, curl, make, the Mac command line tools and Docker Desktop with Linux arm64 and amd64 support. The first run downloads pinned public archives and Docker compiler layers. There is no global tool installer. Setup uses a private npm cache and verifies the archived original listeners with `npm run restore`.

```sh
npm ci --cache "$PWD/.work/npm" --no-audit --no-fund
npm run restore
native/setup.sh
standalone/probe/run.sh
standalone/native/build.sh
standalone/native/linux.sh arm64
standalone/native/linux.sh x64
standalone/native/build.sh --check
node standalone/tools/repack.mjs reproduction
project="$(mktemp -d)/recheck"
npm run create:standalone -- "$project"
```

The last line fills the starter dependency cache. The subsequent release builds use it offline. The commands below include the isolated landing snapshot in the local handoff. Omit `--landing` in a checkout without this optional input. The ordinary six applications are all built from repository sources.

```sh
node standalone/release.mjs --label=reproduction --repeat --trace \
  --landing=standalone/artifacts/input-landing --targets=darwin-arm64,linux-arm64,linux-x64
npm run verify:standalone -- --label=reproduction --release=reproduction --linux
node standalone/tests/walkthrough.mjs reproduction --offline
node standalone/tests/edits.mjs release watch-reproduction 320 split
node standalone/container/relocate.mjs reproduction move-reproduction
node standalone/deploy/test.mjs reproduction container-reproduction
```

The Linux drivers use `.work/standalone/linux-{arm64,x64}/runtime` and `audit` from the native build. The service, tracer and test client are distinct roles. Docker access is required for Linux verification. These are local Docker builds. The recipe never creates a hosted project. The compiler and test-client images may be cached. The driver expects the pinned bookworm client image on the host architecture.

### Can a developer build it on Linux?

Yes, on the arm64 Linux builder tested here. A [separate build](evidence/builder-02.json) used the delivered generator in a pinned Node 22.18.0 Debian arm64 image with npm 10.9.3. The unprivileged container ran offline with no repository, Blood compiler or C compiler. It received the generator, the shop's ordinary application files, the test driver and the public dependency tarballs selected by the lock. It created two projects and ran `npm run build -- --standalone` and `npm run build -- --standalone --target linux-x64` for each. Both projects' files matched the Mac-built Linux executables byte for byte. The clean serving containers are separate and contain no Node.

To repeat the [builder check](container/builder.mjs) against the supplied release, use a fresh evidence name. The first command caches the exact developer image. The driver's `--fetch` flag permits its preparation step to fetch missing public tarballs from the npm registry by locked URL with SHA-512 verification. Omit the flag for an entirely cached run. The container uses `--pull=never` and `--network=none` in both cases.

```sh
docker pull --platform linux/arm64 node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e
node standalone/container/builder.mjs builder-recheck --fetch
```

### Switch serving modes without migrating the shop

The [arm64 Linux integration check](evidence/linux-adapters-04.json) installed the generator offline. It ran the original lifecycle and streaming suites on both Node adapters, including 11 lifecycle checks and a 24 MiB stream per adapter. Two visitors wrote separate picks on direct Node. Blood with Node added another pick for the first visitor, then standalone added one for the second visitor. After changing back to direct Node, both visitors saw their own two picks and an anonymous reader saw none. The API and the personalized HTML agreed at each step. One ordinary SQLite file was used throughout.

Run `node standalone/container/adapters.mjs linux-adapters-recheck` after the builder check. It uses the same locked development inputs, the packed generator, and the original tests. The Linux development test container uses [Docker's init option](https://docs.docker.com/reference/cli/docker/container/run/#init) to reap terminated compiler helpers. The separate scratch runtime has only the service process.

#### Recovering on the Mac

The [Mac recovery test](evidence/mac-recover-01.json) gave 32 visitors distinct lists of saved records. The original adapters created the sessions. The eight-worker executable then removed one pick and added another for each visitor. As soon as all 64 changes were acknowledged, the driver sent SIGKILL to that child. The 531,512-byte SQLite write-ahead log stayed beside the database. Direct Node was the first process to reopen it. The API, the hydration data and the visible order of the saved records agreed with all 144 expected picks. Later writes through Node and single-worker standalone reached the original Blood adapter. Guests saw none of the private records. The final database passed the integrity and foreign-key checks.

Run `node standalone/tests/recover-shop.mjs mac-recover-recheck` with the offline starter cache on an Apple silicon Mac. The [driver](tests/recover-shop.mjs) uses a newly created temporary database. It rebuilds the exact shop, verifies its digest and launches a renamed copy of the release. It tests a process interruption after acknowledged writes. It does not simulate power loss, concurrent deployment across machines or writes still in flight.

### Rebuild the reusable host

For two independent host compiles, keep the downloaded archives and run the next commands. Each uses a fresh staging tree and invalidates the native compile layer. The second compares identities. `--install` on the first command is optional if you want to replace the **local build templates** before repacking.

```sh
targets=darwin-arm64,linux-arm64,linux-x64
node standalone/tools/rebuild.mjs --label=recheck-a --targets="$targets"
node standalone/tools/rebuild.mjs --label=recheck-b --targets="$targets" --compare=recheck-a
BLESS_INSTRUMENT=undefined standalone/native/check.sh standalone/artifacts/reproduction/darwin-arm64/stress
docker build --platform linux/arm64 --target sanitizer -t bless-local-asan:0.1 -f standalone/native/Dockerfile .
node standalone/native/cycles.mjs standalone/artifacts/reproduction/linux-arm64/stress docker:bless-local-asan:0.1
```

The earlier [Blood embedding experiment](probe/) printed [two React renderings](evidence/probe-mac.txt). The [first dynamic greeting](artifacts/first-hello/) and [browser record](evidence/hello-first-mac.json) document a smaller, earlier prototype. The release checklist uses the later rebuilt files exclusively.

## What failed along the way

- The [first Linux builder run](evidence/builder-01.json) found four different file hashes. zlib included the build machine's operating system in precompressed HTTP representations. The [packager](../packages/blessjs/src/standalone/package.mjs) now writes the default OS value, 255, in its in-memory copy of each [gzip header](https://www.rfc-editor.org/rfc/rfc1952.html#section-2.3.1). The [audit](tools/portability.mjs) reconstructs all 21 previous payload hashes and both original sets of Linux hashes by varying only that byte and the payload checksum. It also verifies the final four cross-build matches. Earlier tests, including the [first successful endurance run](evidence/before-portable/soak/sustained-summary.json), are archived separately.
- The first Linux developer test image omitted a [signal injector](evidence/linux-adapters-01.json). After including it, [running the test harness itself as PID 1](evidence/linux-adapters-03.json) left terminated esbuild helpers waiting for collection. The unchanged lifecycle test correctly failed its process-group check. The [retest](evidence/linux-adapters-04.json) with an init process passed and found no leftover processes. Append `--bare` to the developer test command to reproduce the earlier setup.
- The [original verifier](../tools/verify.mjs) compares the current source byte for byte with the original alpha archive. [That check failed](evidence/regression-trial-b/archive-guard.json) on the modified tree. The [original revision](evidence/regression-trial-b/archive-924a60b.json) passed its 54 checks in isolation. The standalone gate uses the new locally packed files and preserves the old evidence and archive hashes.
- The first endurance run overlapped local builds. [Mac one worker](evidence/before-budget/soak/final-darwin-arm64-1.json) hit the client timeout after 58,053 ordinary requests. [Translated x64](evidence/before-budget/linux/final-x64-mixed.soak.json) hit a 504 after 55,872. A [controlled process pause](evidence/budget-before.json) demonstrated that a descheduled worker could exhaust a JS time budget without doing the corresponding CPU work. [The corrected test](evidence/verify-final/budget.json) allows that pause and still interrupts continuous CPU use. The exact cause of every simultaneous stall remains unknown.
- During scratch cleanup I mistakenly removed the live directory for the first Linux arm64 trial. That [persistence result](evidence/before-budget/linux/final-arm64-mixed.json) is invalid. Only generated test data was involved. The new trials use separate directories, no concurrent builds and a check of every session after restart. The [first eight-worker Mac trial](evidence/before-budget/soak/final-darwin-arm64-8.json) passed on an earlier executable.
- [Initial watcher checks](evidence/watch-release.json) caught late log delivery and double compilation. A separate [split-write experiment](evidence/watch-prior-compiles.json) reproduced four spurious builds on four long pauses. The final watcher resamples still-empty scripts. The [updated test](tests/edits.mjs) verifies compilation count and successful refresh before making a request. It also checks a deliberate empty file and recovery.
- A subsequent [320-edit check](evidence/before-rename/watch-shipped.json) repeated save 258. The direct watch received a late rename event after an ordinary write, even though the inode stayed the same. A [deterministic replay](tests/watcher.test.mjs) failed on the [earlier code](evidence/before-rename/repro.txt). The fix retains the version and watcher while the same file remains in place. An actual replacement gets its own watch. The replay passed, followed by [400 real saves](evidence/watch-rename-fixed.json) on the working tree.

See [the engineering log](PROGRESS.md) for intermediate identities, failed experiments and toolchain limits, and [the benchmark instructions](bench/README.md) for endurance and timing reproduction.
