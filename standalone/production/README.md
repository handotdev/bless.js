# Vessel standalone readiness

**0.2.0-alpha.2 is an experimental release for controlled ARM64 pilots.** The application executable contains the Blood HTTP server, V8, React, server modules, assets and SQLite. Node and npm are build and test tools. Serving a standalone app requires the [target system libraries](evidence/abi.json), its configuration and any persistent data.

| Target | What we ran | Remaining limit |
| --- | --- | --- |
| macOS ARM64 | Installed SDK, native server, Chrome, private SQLite state and shutdown tests | The Mac has developer tools installed. Use the Linux isolation runs to check runtime dependencies. |
| Linux ARM64 | ARM64 Docker VM on the same Mac, offline builds and unprivileged containers with the app executable and OS libraries | Test your production machine, volume and ingress separately. |
| Linux x64 | Local CPU translation, including an [offline test kit](native-x64/README.md) | **Native x86-64 validation is open.** Only a full run confirmed by the operator on real x86-64 hardware can close it. |

Use these builds with trusted applications and controlled ingress. Public Internet exposure has not been validated. The listener implements a bounded HTTP/1.1 subset. Terminate TLS upstream. The package compiler supports [specific built-ins and npm fixtures](../BUNDLING.md#built-in-imports-in-020-alpha2). The public site, registry publishing and any hosted adapters have separate release processes.

[Results and limits](RESULTS.md) · [Framework comparison](STORE.md) · [Operator guide](OPERATIONS.md) · [Supported features](../COMPATIBILITY.md) · [Installer](packages/create-vessel-0.2.0-alpha.2.tgz) · [Release inventory](release.json) · [Test records](evidence/)

## Reproduce from a clean checkout

Run from the repository root. Use Node 22.18+ and npm 10+. The commands below use a fresh checkout and need no compiler for Blood or V8. The first install and `--fetch` may read the public npm registry. For an already populated `.work/npm` cache, use `npm ci --offline --ignore-scripts` and omit `--fetch`.

```sh
npm ci --ignore-scripts
npm run check:production
npm run prepare:production -- --fetch
npm run build:production -- local-apps
npm run check:production:build -- local-apps
npm run test:production -- --name local-tests --build local-apps
```

- `check:production` verifies the tracked installer, every nested SDK member and the retained test records. It replays assertions on the saved results without starting the applications. Both checks and repacks run the recorded verifier against the current release archives, evidence and checksums. [The replay script](../../tools/recorded-production.mjs) extracts the original SDK, Blood sources, native build scripts, notices and benchmark driver from [a pinned source snapshot](alpha2-source.tar.gz), so a shallow checkout also works. These files came from `git archive --format=tar.gz 152f8753c25b9b9d68061510a6f4b56d64763733 -- packages/blessjs native standalone/native standalone/lab/hosts standalone/vessel bench/system.mjs`. Workspace tests exercise the active compiler. The snapshot is never installed into applications.
- [The recorded drivers](alpha2-drivers.tar.gz) keep the alpha.2 process checks independent of the current two-process server and startup timer. Recreate this second archive with `git archive --format=tar.gz -o standalone/production/alpha2-drivers.tar.gz 152f8753c25b9b9d68061510a6f4b56d64763733 -- bench/audit.mjs standalone/frameworks/{arrival,linux-worker,replay,shop,trials}.mjs tests/support.mjs` in Bash or Zsh.
- `prepare:production` creates a temporary project, merges pinned fixture dependencies, checks integrity fields and installs with lifecycle scripts disabled. The project is removed on exit. The cache remains in the workspace.
- `build:production` installs the generator in isolation and compiles the starter, record shop, HTTP stress app, package fixture, failure fixture and Drizzle reading list. macOS builds three targets. Linux builders produce the two Linux targets. `check:production:build` compares app inputs, binaries, byte counts, target libraries and host digests against the release.
- `test:production` starts real executables and checks HTTP, load limits, application failures, portable packages, Drizzle, recovery, concurrent rollouts and empty databases. Omitting `--build` creates a new build for that run. Use a new lower-case name each time. Results go to `.work/p0/results/<name>/results.json`, with a JSON file per case. The exit code is nonzero if an assertion fails.
- On a prepared Apple silicon Mac, `npm run restore` and `npm run test:checkout` also cover the workspace, historical compact adapter, CLI creation and docs export. See [repository setup](../../START-HERE.md#starting-from-a-fresh-checkout). To reproduce both npm archives, run `npm run pack:production -- local-repack`. It writes packages under `.work/standalone/vessel/packs/local-repack/packages` and a receipt under `standalone/evidence/vessel/packs`. It does not publish packages.

## Run a larger local test

```sh
npm run test:production -- --name local-long --build local-apps \
  --cold 500 --rollouts 300 --crashes 120 --browser
```

`--browser` adds desktop Chrome via Playwright on the build host. Remove it on a headless machine. Add `--upgrade` only if you have the [separate alpha.1 executable archive](../START-HERE.md). That check opens a disposable shop database with both versions and verifies existing edits and sessions, duplicate writes, expiry and restart. The ordinary checks need only the Git checkout and dependencies.

Use `--target linux-arm64` or `--target linux-x64` with a matching build to run on that target. For a different architecture, [the driver](run.mjs) uses a pinned, locally available Docker image with `--pull=never` and networking disabled. Add `--docker` to request this isolation even for a matching Linux host. The Node client is separate from the tested executable. [The isolated regression suite](verification.test.mjs) also checks the Linux runtime without Node or an app tree.

The defaults are 20 fresh stores, 20 two-listener rollouts and three forced process stops. Each [cold start](../vessel/db-client.mjs) uses eight workers and 32 concurrent visitors. Each [rollout](storage.mjs) starts two eight-worker servers on one new file. Each [recovery test](recovery.mjs) kills only its own child process during writes, restarts with another worker count, and checks acknowledged changes before retrying uncertain saves. Only the shop's idempotent save is retried. A process crash does not simulate loss of power or storage.

## Check diagnostics under concurrent writes

On the host that will run the executable, use the local build above and run

```sh
target=$(node -p 'process.platform + "-" + process.arch')
node standalone/production/log-load.mjs ".work/p0/local-apps/$target/record-shop"
```

The [driver](log-load.mjs) creates disposable databases and forces four rejected writes per visitor. With 32 visitors and one or eight workers, it matches every response ID to its delivery record and timing span. All failed writes must have a matching SQLite event from the worker in the span. It also checks for dropped events and session tokens in the output. The [saved results](evidence/log-load/) omit raw IDs, cookies and traces.

## Check recovery when storage fills up

Use the same local Docker image as above. The [storage test](volume.mjs) mounts only the executable and three driver files, all read-only. A separate 2 MiB memory volume simulates the full database or log directory. The client checks its mount and limit before allocating space. Each command prints a JSON report.

```sh
node standalone/production/volume.mjs local-apps linux-arm64
node standalone/production/volume.mjs local-apps linux-x64
```

The test requires failed writes to set no cookie, leave no new rows, and report code 13 privately. It also checks that a full log volume allows successful saves, counts lost events and resumes logging after a restart. [ARM64 results](evidence/volume/linux-arm64.json) · [Translated x64 results](evidence/volume/linux-x64.json)

## Verify the native Linux x64 target

The [kit inventory](evidence/linux-x64-kit.json) identifies this release by the four executable hashes and the checksums of its operator files. With Python 3 and tar on the build machine, use the local build above to recreate it.

```sh
node standalone/production/kit.mjs local-apps current local-kit
```

The archive and its `.sha256` file are in `.work/p0/kits/local-kit/`. Compare them with the recorded inventory. For an optional disconnected Docker rehearsal with the [pinned Python image](rehearse.mjs), run `node standalone/production/rehearse.mjs local-kit`. Add `--extended` to exercise the full workload locally. Both modes keep `nativeVerified` false.

The [extended rehearsal](evidence/linux-x64-extended.json) used the exact archive with the [full workload](rehearse-long.py) under CPU translation. It checked 100 two-listener rollouts, ten forced restarts and two 30.5-minute runs. It detected Rosetta and rejected a changed kit file. The rehearsal result cannot qualify the target.

On a real x86-64 Linux machine, place the archive and its separately verified checksum in a private directory. Compare the checksum to the [release inventory](evidence/linux-x64-kit.json). Start in a fresh directory with no previous results.

```sh
kit=vessel-0.2.0-alpha.2-linux-x64
sha256sum --check --strict "$kit.tar.gz.sha256" &&
  tar -xzf "$kit.tar.gz" &&
  "./$kit/verify.sh" --preflight > preflight.json
```

After a successful preflight, confirm the underlying hardware with the operator. Only on native x86-64 Linux, run

```sh
./vessel-0.2.0-alpha.2-linux-x64/verify.sh --confirm-native-x64 > native-result.json
```

Follow the [operator instructions](native-x64/README.md). Allow 65–90 minutes. Keep the machine awake and reserve a local temporary directory for disposable data. The machine needs Python with SQLite, the compatible Linux libraries and basic shell tools. No registry, repository, account credentials or network access are required. In this checkout, validate the unchanged returned file with

```sh
npm run test:production:x64 -- /path/to/native-result.json
```

The [verifier](native-result.mjs) requires this release's inventory, operator confirmation, no known translation markers, all 100 rollouts and two 30.5-minute endurance runs. A guest cannot prove the hardware it runs on. Confirm the host independently.

## Investigate a failure

Start with the first failed case in `results.json` and its sibling report. The [operator guide](OPERATIONS.md) explains how to correlate a response ID with redacted error records, worker counters and optional traces. Check actual private reads and writes after a restart. A successful `READY` line does not open the shop database.

Historical results keep their original inputs. `npm run test:vessel` checks alpha.1 against its pinned source revision and requires the separate archive and Git history. The [original Linux failure](../evidence/vessel/verify/arm-final-01/regression.json) lacked a SQLite error code. The [controlled comparison](checks.test.mjs) identifies a reproducible lock failure during shared startup. The cause of the original individual request is still unknown.
