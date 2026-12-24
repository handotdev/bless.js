# Vessel release verification

[Run the shop](../START-HERE.md) · [Checksums](../artifacts/vessel/SHA256SUMS) · [Release](../evidence/vessel/releases/candidate-02/release.json) · [File imports](../evidence/vessel/releases/candidate-02/abi.json) · [Checklist](../evidence/vessel/checklist.json) · [Measurements](../frameworks/README.md) · [File sizes](SIZES.md) · [Endurance](ENDURANCE.md)

**Local alpha 0.2.0-alpha.1.** One generated executable runs a dynamic React application without Node on the deployment machine. Keep it on loopback. The checks cover a defined set of applications, system libraries and load levels. They do not establish public internet readiness. A [failed concurrent save](#concurrent-saves) on Linux remains unexplained.

The [walkthrough](walkthrough.mjs) extracts the TypeScript example from the root README and adds the SQLite exercise to the same freshly installed project. Its [recorded run](../evidence/vessel/examples/readme-01.json) kept the input, focus and search text through a query edit, showed the changed results with JavaScript disabled, and verified the counter, navigation, a fresh value and the separate trace used by `explain`. Run `node standalone/vessel/walkthrough.mjs readme-01 --check` to check the code examples against that receipt.

The [shop installer test](../evidence/vessel/examples/example-03.json) compares 41 files, verifies an offline install, checks refusal to replace existing folders or links, and rebuilds the exact Mac shop. Two separate browser sessions check private saves, client navigation and reloading. To validate that receipt, run `node standalone/vessel/shop-check.mjs example-03 --check`. Use a new label without `--check` to repeat the live exercise.

The [reading list](../examples/reading-list/README.md) is a separate install of the same SDK. [All three builds](../evidence/vessel/examples/reading-study-01/receipt.json) saved and reopened the same data on their respective platforms. The Mac app could also open a file populated by the two Node adapters. Direct Drizzle SQL templates work. The [first version](../evidence/vessel/examples/reading-test-01/receipt.json) using the Drizzle SQLite proxy stopped at an unsupported Node Buffer call.

The [optional Drizzle package](../examples/drizzle/README.md) adds a local Buffer implementation for the server-side table builder. [Application checks](../evidence/vessel/examples/drizzle-final-02/receipt.json) cover the typed input, all three targets, two restarts per target, four BLOBs including Unicode, and the same browser script hashes as the SQL template version.

## What ran

All statuses apply to the **same 24 files** under [the release directory](../artifacts/vessel/). Linux was a Docker Desktop VM on the same Apple M4 Pro as the Mac tests. The arm64 guest was native to this chip. The amd64 guest ran through Rosetta. The Mac had developer tools installed. A restrictive profile constrained its app process. The scratch Linux images provide the strongest evidence for a machine without Node.

| Gate | [macOS 26.6.2 arm64](../evidence/vessel/verify/darwin-final-01/cases.json) | [Linux arm64](../evidence/vessel/verify/arm-final-02/cases.json) | [Linux x64 translated](../evidence/vessel/verify/x64-final-01/cases.json) |
| --- | --- | --- | --- |
| Blood listener and embedded V8 | Passed | Passed | Passed |
| Dynamic HTML on fresh inputs | Passed | Passed | Passed |
| Asynchronous loading and local TLS | Passed | Passed | Passed |
| React hydration and hooks | Passed | Passed | Passed |
| Client navigation, Back and interruption | Passed | Passed | Passed |
| Bundled packages including Zod | Passed | Passed | Passed |
| Single-file isolation | Passed in sandbox | Passed in scratch | Passed in scratch |
| Complete record shop | Passed | Passed | Passed |
| SQLite restart and visitor isolation | Passed | Passed | Passed |
| Regression tests | Passed, 16 groups | Passed, 12 groups on repeat. [Initial failure](../evidence/vessel/verify/arm-final-01/regression.json) | Passed, 12 groups |
| [30½-minute shop runs](ENDURANCE.md) | Passed with 1 and 8 workers | Passed with 1 and 8 workers | Passed with 1 worker |
| Identical application rebuilds | Passed | Passed | Passed |
| [Docker recipe with a read-only root](CONTAINERS.md) | Unrun | Passed, three apps | Passed, three apps |
| [Shop in a container with persistent SQLite](CONTAINERS.md#keep-data-across-replacements) | Unrun | Passed | Passed |
| Execution on native architecture | Passed | Passed | Unrun |
| [Abrupt restart through a different adapter](../lab/recovery/README.md) | [Passed](../evidence/vessel/database/handover-mac-01.json) | [Passed](../evidence/vessel/database/handover-linux-01/linux-arm64.json) | [Passed](../evidence/vessel/database/handover-linux-01/linux-x64.json) |

The [host inputs](../evidence/vessel/hosts/release-01/), [second build](../evidence/vessel/hosts/release-02/), [ordinary listener builds](../evidence/vessel/listeners/) and [repacked archives](../evidence/vessel/repacks/repack-final-01.json) cover a different layer from app reproducibility. Repeats used cached tool layers. Application builds reused the SDK hosts, included real TypeScript checks and ran from separate temporary project directories. Linux [arm64](../evidence/vessel/development/developer-arm-final-01.json) and [x64](../evidence/vessel/development/developer-x64-final-01.json) developer containers each created the starter and shop for **both** Linux architectures and ran the matching binaries. The Mac target needs Apple signing tools.

### Endurance and recovery

[Five runs](ENDURANCE.md) checked 412,664 ordinary responses, 305 failure and recovery cycles, and 160 private lists after restart. All ordinary responses succeeded. In two shared slow periods 59 requests took at least 500 ms. The maximum was 1,991 ms. The chart separates process memory from individual worker heaps. No worker had outstanding work at shutdown. Eight-worker memory was still growing at the end of the paced runs.

In a separate [memory test](MEMORY.md) the exact Mac shop processed 3,276,800 requests, including 327,680 saves and removals. At one worker, resident memory peaked at 84.2 MiB and ended at 72.8 MiB. With eight workers it peaked at 377.8 MiB and ended at 277.3 MiB. All nine tracked V8 heaps fell by at least 8 MiB at some point. The descriptor count stayed constant across all 160 block boundaries in each run. No response reached 100 ms. Each process served one group of 32 sessions throughout, then passed a restart and independent database check. This covers sustained traffic for this fixture. A growing set of users or cache keys could behave differently.

[Adapter handover](../lab/recovery/README.md) also checked abrupt termination after acknowledged changes on all three targets. The [Linux runner](../lab/recovery/run.mjs) checked each stage against the Mac’s ordered lists. Two interruptions per target left 32 visitors and 144 picks readable through the other adapters. SQLite integrity and foreign key checks passed. The test stopped application processes while the OS kept running.

### Current website

The [supplemental site](../examples/website/README.md) packages the interactive results from the current SDK and the verified installer. [Six builds](../evidence/vessel/site/website-01/receipt.json) matched in pairs. The [Mac](../artifacts/website/darwin-arm64/vessel-site), [Linux arm64](../artifacts/website/linux-arm64/vessel-site) and [Linux x64](../artifacts/website/linux-x64/vessel-site) copies served the same benchmark report and archive. Chrome checked six widths and four states at each width. See the [website checksums](../artifacts/website/SHA256SUMS). The release's original `landing` executable still shows the archived Node figures.

### File and process evidence

- The [artifact reader](payload.mjs) independently checks payload bounds, CRC, item counts, assets and notices. The [ABI inspector](abi.mjs) checks format, targets, link inputs and dynamic dependencies. V8 and Temporal are embedded. The files still use [documented system libraries](../COMPATIBILITY.md#choose-a-target). Checksums detect changes. Distribution signing and notarization remain separate work.
- A separate [Linux trace](../evidence/vessel/verify/arm-final-02/trace.json) records executable loads, filesystem access and socket calls. [Translated x64](../evidence/vessel/verify/x64-final-01/trace.json) can re-enter the executable in the same PID. The [ordinary shop isolation test](../evidence/vessel/verify/arm-final-02/shop.json) inventories the root filesystem, effective privileges, process tree, loaded images, mount and working directory. The root is read-only. The renamed executable runs under UID 65532 with loopback only. Node, Chrome, the network relay and the tracer are test tools. The supplemental regression image has Node as a driver. Its results do not establish deployment isolation.
- [Mac sandbox run](../evidence/vessel/verify/darwin-final-01/sandbox.json) and [eight workers](../evidence/vessel/verify/darwin-final-01/pool.json) include negative controls and two starts each. [Real Chrome](../evidence/vessel/verify/darwin-final-01/shop.json) checked private picks, a disabled-JS visit, hydration, errors, keyboard navigation and invalidation. [Starter](../evidence/vessel/starter/installed-final-01/run.json) and [site download](../evidence/vessel/site/download-final-01.json) tests used the public CLI. [Screenshots](../evidence/vessel/gallery/download-final-01/) cover phones and desktop.
- [Drain checks](../evidence/vessel/shutdown/) stop disposable children, including suspended children with requests already waiting. Each target delivered 240 responses and closed idle sockets. [Large response checks](../evidence/vessel/wire/stress-final-01/) cover an 8 MiB asset, a 24 MiB stream, cancellation and resumed service.

## Concurrent saves

In [the first arm64 regression](../evidence/vessel/verify/arm-final-01/regression.json), a fresh SQLite database returned one HTTP 500 in the twentieth round with eight workers. That trial recorded a generic execution error. It did not capture a SQLite code. The [full repeat](../evidence/vessel/verify/arm-final-02/regression.json) passed. A [separate 300-database run](../evidence/vessel/database/db-exact-01.json) of the exact executable checked 9,600 writes, 9,600 immediate reads and all 9,600 private lists after restart. Integrity and foreign-key checks passed. No application writes were silently retried.

The [diagnostic host](db-probe.mjs) held the application payload fixed and logged numeric errors and slow database calls. Additional runs used [eight workers](../evidence/vessel/database/db-confirm-01.json) and [up to 192 writers on 16 workers](../evidence/vessel/database/db-contend-01.json). A [deliberate lock](../evidence/vessel/database/lock-observed-01.json) reproduced the symptom with SQLITE_BUSY. The [shop](../../examples/shop/lib/catalog.server.ts) asks SQLite to wait up to 1,500 ms. A short lock cleared, a longer one produced a 500 without an extra session, and a subsequent save succeeded. Static assets remained available. The same test passed on [Mac](../evidence/vessel/database/lock-mac-final-01.json), [arm64](../evidence/vessel/database/lock-arm-final-01.json) and [x64](../evidence/vessel/database/lock-x64-final-01.json). The original cause remains open. Prefer one worker for this shop.

A [second diagnostic](database.mjs) separates opening the file, waiting for initial setup and running a statement. In [100 fresh databases](../evidence/vessel/database/dbwait-cold-01.json), eight workers served 3,200 changes and 6,400 reads including restarts. All passed. There were 23 waits above 75 ms in 18 runs. All were successful waits for the setup lock. The longest lasted 106.048 ms. The [lock control](../evidence/vessel/database/lock-wait-01.json) separately logged the expected SQLite status 5. The diagnostic records timings and numeric state, omitting SQL and private values.

The [Mac](../evidence/vessel/database/handover-mac-01.json), [native arm64 guest](../evidence/vessel/database/handover-linux-01/linux-arm64.json) and [translated x64 guest](../evidence/vessel/database/handover-linux-01/linux-x64.json) each started one server at a time against a fresh database and made 336 saves or removals and 792 reads. After successful responses, the test interrupted the eight-worker executable with SIGKILL and reopened the database through direct Node. It then interrupted the one-worker executable and recovered through Blood with Node. The fully installed Linux developer image supports switching adapters. Check the separate scratch images above for Node-free deployment. Keep the database, WAL and shared memory files together. A database in use requires a SQLite-aware backup.

## Check the supplied files

For a source checkout, follow [the workspace setup](../../START-HERE.md#starting-from-a-fresh-checkout) and use `npm run test:checkout`. The release evidence below predates the River site and Afterglow starter. For the historical checks, keep the full local test archive and revision `1f370b8` available. `npm run review:vessel -- --bench` restores the original installer inputs in a temporary directory and verifies the results there.

Run from the repository root. Only developers running the verifier need the tools below. The [executable quickstart](../START-HERE.md) needs none of them. For a fresh disposable checkout with local artifacts and evidence, use the tested Mac toolchain of Node 22.18.0, npm 10.9.3 and system tar. The initial install may fetch the pinned devDependencies. The restore command stages the original listener notices from the archived alpha.

```sh
npm ci --cache "$PWD/.work/npm" --ignore-scripts --no-audit --no-fund
npm run restore
npm run test:vessel
node standalone/vessel/sizes.mjs --check
node standalone/vessel/endurance.mjs --check
(cd standalone/artifacts/vessel && shasum -a 256 -c SHA256SUMS)
(cd standalone/artifacts/vessel/packages && shasum -a 256 -c SHA256SUMS)
```

The [supplemental checks](review.mjs) also cover example projects, containers, build timing and longer memory tests. Use `npm run review:vessel -- --bench` for the full performance suite including [per-request timings](../frameworks/PHASES.md) and the [Linux worker experiment](../lab/wake/RESULTS.md). Add `--gzip` to recompress each executable and check the archived size.

The [review script](check.mjs) checks saved evidence, rebuilds the checklist in memory and compares it with the archive. `npm run test:vessel -- --quick` omits endurance evidence. This replay needs no Docker, compiler, browser process, build cache or network after installation. It cannot replace a new live run.

## Repeat the live tests

Use a new lowercase label for each run. The scripts refuse to overwrite old evidence. The browser checks used installed Chrome 159 through Playwright. The Linux tests require Docker Desktop with arm64 and amd64 enabled. The first preparation step for each architecture may fetch Docker layers, Debian inputs and the locked npm packages. The app containers themselves run offline.

```sh
node standalone/vessel/verify.mjs rerun-mac darwin-arm64 all local
node standalone/vessel/audit.mjs rerun-mac
for arch in arm64 x64
do
  node standalone/vessel/isolation.mjs "libs-$arch" "linux-$arch" local --fetch
  node standalone/vessel/development.mjs "builder-$arch" "linux-$arch" local --fetch
  node standalone/vessel/verify.mjs "rerun-$arch" "linux-$arch" all local
  node standalone/vessel/audit.mjs "rerun-$arch"
done
node standalone/vessel/verify.mjs endurance-mac darwin-arm64 soak local 1830 1
node standalone/vessel/audit.mjs endurance-mac
node standalone/vessel/handover.mjs migrate-mac
node standalone/vessel/handover.mjs migrate-mac --check
node standalone/vessel/db-study.mjs fresh-arm original linux-arm64 300 8 32 1
node standalone/vessel/lock.mjs lock-arm linux-arm64
```

Change `darwin-arm64` to a prepared Linux target and give the run a new name to repeat a container soak. The final arguments are seconds and worker count. The check requires actual elapsed time, raw request and VM samples, fault injection, recovery, per-session database state and server restart. Leave performance runs separate from these traffic generators.

To give each V8 worker more requests in the same process on macOS, run `node standalone/vessel/retention.mjs sustained-mac study 8` and then `node standalone/vessel/retention.mjs sustained-mac --check`. This uses the same binary and sessions but omits pacing. It pauses to record the traces between blocks, so the result belongs with the memory tests.

## Rebuild with the supplied hosts

The [clean-copy check](../evidence/vessel/rebuilds/fresh-copy-01.json) started with an offline install and the original targets restored. It had no Git metadata, parent dependencies or native build directory. All 34 project tests passed. The [archive comparison](../evidence/vessel/repacks/fresh-copy-01-archives.json) matched both npm packages byte for byte. Two new installations per example produced [48 matching builds](../evidence/vessel/releases/fresh-copy-01-apps/release.json) and the [same Linux and Mac imports](../evidence/vessel/releases/fresh-copy-01-apps/abi.json). The Drizzle adapter and its three extra executables also matched. This run used the supplied native host files. A separate section below covers native compilation.

Replay that record with `node standalone/vessel/clean-rebuild.mjs fresh-copy-01 --check-fresh`. To repeat all of its build commands after populating the offline caches for both the starter and [Drizzle](../examples/drizzle/README.md), run `node standalone/vessel/clean-rebuild.mjs my-rebuild --run` in an installed development checkout on an Apple silicon Mac. Use `--check` with that same label to check the resulting files against the delivered distribution. Use a new label for a new run.

The faster reproduction path uses the embedded SDK host templates and the [frozen site input](landing-lock.json). The sample application also needs Zod. Cache both the starter dependencies and Zod before the offline builds. These commands write new packages and apps only under `.work/standalone/vessel/` and save receipts under `standalone/evidence/vessel/`.

```sh
npm run create -- "$(mktemp -d)/cache-primer"
npm cache add zod@4.6.0 --cache "$PWD/.work/npm"
npm run pack:vessel -- rebuild-archives
node standalone/vessel/release.mjs rebuild-apps rebuild-archives all all 2
node standalone/vessel/release.mjs rebuild-apps --check
node standalone/vessel/abi.mjs rebuild-apps
cmp standalone/artifacts/vessel/SHA256SUMS .work/standalone/vessel/releases/rebuild-apps/SHA256SUMS
node standalone/vessel/starter-check.mjs rebuild-starter rebuild-archives
node standalone/vessel/handover.mjs adapter-switch
```

## Recover comparison hosts from the SDK

Some [routing](../lab/routes/README.md) and [queue](../lab/wake/README.md) experiments compare a new native host to `release-01` in the maintainer’s build directory. On a fresh checkout, `node standalone/lab/restore.mjs` copies just the verified templates and notices from the supplied local SDK into `.work/standalone/vessel/hosts/release-01`. It checks all three architectures, leaves matching folders intact and refuses incomplete or changed folders. Run `node standalone/lab/restore.mjs --test` for a disposable rehearsal. Restoring these inputs is unnecessary for compiling an app or replaying saved results.

## Rebuild the native hosts

This is a maintainer workflow. Use a separate Mac checkout with the toolchain and downloads listed in [initial setup](../VERIFICATION.md). Prepare the common Blood compiler and native inputs, the private V8 and Rust tools, both Linux libraries and the pinned license texts. The V8 input is a prebuilt, hash-checked static library. The commands compile the bridge and link that library. They do not bootstrap Chromium.

```sh
native/setup.sh
standalone/probe/run.sh
standalone/native/build.sh
standalone/native/linux.sh arm64
standalone/native/linux.sh x64
sh standalone/lab/hosts/prepare-v8.sh inputs
sh standalone/lab/hosts/prepare-v8.sh deps
sh standalone/lab/hosts/prepare-v8.sh build
sh standalone/lab/hosts/prepare-v8.sh test
for arch in arm64 x64
do
  sh standalone/lab/hosts/prepare-linux.sh "$arch" inputs
  sh standalone/lab/hosts/prepare-linux.sh "$arch" build
done
node standalone/vessel/notices.mjs --fetch
node standalone/vessel/native.mjs my-hosts all wired
node standalone/vessel/listeners.mjs my-listeners all
node standalone/vessel/pack.mjs my-sdk my-hosts --all my-listeners
node standalone/vessel/release.mjs my-apps my-sdk all all 2
node standalone/vessel/abi.mjs my-apps
```

See [host preparation](../lab/hosts/README.md#reproduce-locally), [notice pins](notice-lock.json) and the [archive builder](pack.mjs). App authors install the already-built SDK. Each executable prints its own notices via `--licenses`. No release command here publishes a package or modifies a deployment.
