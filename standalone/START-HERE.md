# Run Vessel from one file

**React framework, built with Blood** · Local alpha 0.2.0-alpha.2

Blood accepts HTTP requests, matches routes and serves assets. An embedded V8 engine runs your TypeScript loaders, API routes and the React server renderer in the same process. The server needs no installed Node, npm, project tree or `node_modules`.

**The biggest limit is package compatibility.** Standalone supports a subset of Node APIs. Use the regular renderer for arbitrary filesystem access, native add-ons or dynamic imports the compiler cannot resolve. Use these experimental binaries with trusted local apps. Public Internet exposure has not been validated.

[Local website](examples/website/README.md) · [Compatibility](COMPATIBILITY.md) · [Performance](production/STORE.md) · [Production results](production/RESULTS.md) · [Operations](production/OPERATIONS.md) · [Installer checksums](production/packages/SHA256SUMS)

## Build a shop from a fresh clone

With Node 22.18+ and npm 10+ on the development machine, start in the full checkout. This path uses the SDK inside the committed generator. It works without a separate download of the example executables.

```sh
npm run create:shop -- record-shop
cd record-shop
npm run build -- --standalone
./dist/record-shop --host 127.0.0.1 --port 3000
```

For the River website, run `npm run build:docs` from the [prepared workspace](../START-HERE.md#starting-from-a-fresh-checkout). The packaged website and benchmark screenshots below document the earlier design. The Git checkout contains the [current site source](../examples/docs) and the [public Afterglow download](../PUBLIC-ALPHA.md).

## Try it in a minute

The prebuilt examples in this section come from the separate **alpha.1 test archive**. Use the build above for alpha.2 and the current SQLite changes. The checkout includes the [current installer](production/packages/manifest.json).

On an Apple silicon Mac, from the repository root with the supplied [local builds](artifacts/vessel/), run

```sh
mkdir -p "$HOME/.vessel-demo"
VESSEL_SHOP_DB="$HOME/.vessel-demo/picks.sqlite" \
  ./standalone/artifacts/vessel/darwin-arm64/record-shop --host 127.0.0.1 --port 3000
```

1. Visit [Runout Records](http://127.0.0.1:3000/). Search for **Blue**, open **Blue Hour** and save it.
2. Open [Saved](http://127.0.0.1:3000/saved) in a private window. The second visitor has a separate list.
3. Stop with Ctrl-C and run the same command. Reload the original window. Your pick should still be there. Keep the hostname, cookie and data directory the same.

The Mac executable is 46.44 MiB, or 16.91 MiB [compressed](vessel/SIZES.md). Only the database and its SQLite journal files need a writable directory. You can rename the executable and run it from a read-only folder. On a machine where the app is already installed, check the file with `./record-shop --version`, `./record-shop --inspect` and `./record-shop --licenses`.

To see the archived [Vessel website and comparisons](examples/website/README.md), run the separate website executable. This example includes the full interactive report and starter download. Open [the results table](http://127.0.0.1:3001/#table) on port 3001.

```sh
./standalone/artifacts/website/darwin-arm64/vessel-site --host 127.0.0.1 --port 3001
```

For a stateless greeting, stop the shop and run

```sh
./standalone/artifacts/vessel/darwin-arm64/dynamic-hello --port 3000
```

Open [a dynamic greeting](http://127.0.0.1:3000/hello/Han?note=One%20executable) and choose a different name and note. View Source contains the values and a fresh ID. Click **Stars** and the count changes while the ID stays put. Reload to get another ID.

For a smaller app, [run the reading list from a single file](examples/drizzle/README.md#run-a-prebuilt-copy) or create an editable copy with `npm run create:library -- reading-list`. The [Drizzle table example](examples/drizzle/README.md) combines typed queries, React hooks, Valibot and Lucide. The [SQL template example](examples/reading-list/README.md) uses the same UI and needs no extra adapter.

## Edit the shop

For a fresh copy of the whole TypeScript app, use Node 22.18+ and npm on your development machine. Stop any server using port 3000 first. In the local checkout, run

```sh
npm run create:shop -- record-shop
cd record-shop
npm run dev
```

Edit `app/page.tsx` and inspect [how the store works](vessel/Shop.md). After stopping the development server, try `npm run build -- --standalone`. The new `dist/record-shop` includes versioned migrations and atomic first saves. To reuse an earlier shop database, back it up, stop the old instance and set the same `VESSEL_SHOP_DB` when starting the new build. See the [upgrade checks](production/upgrade.mjs). The installer refuses to replace existing directories. It accepts `--offline` for a populated project cache or `--no-install` to prepare source only.

## Copy just the executable

For the current release, build from your app directory with `npm run build -- --standalone --target linux-arm64`, substituting the desired target. Copy the resulting file under `dist/`. The table lists the supported build targets. For the optional alpha.1 archive, look under `standalone/artifacts/vessel/<target>/` and verify the [archived checksums](artifacts/vessel/SHA256SUMS). The Linux tests used a Docker Desktop VM on the same Mac.

| Target | Run environment | System requirements |
| --- | --- | --- |
| `darwin-arm64` | Apple M4 Pro, macOS 26.6.2. Restricted local process on a developer machine. | Mach-O targets macOS 15.0. System libc++, libSystem, zlib, CoreFoundation, Security and SystemConfiguration. Ad hoc signature. |
| `linux-arm64` | Native arm64 Linux guest with a minimal read-only filesystem. | 64-bit glibc, loader `/lib/ld-linux-aarch64.so.1` and the libraries below. |
| `linux-x64` | x86-64 Linux under Rosetta, same isolation. Native x86-64 hardware remains untested. | 64-bit glibc, loader `/lib64/ld-linux-x86-64.so.2` and the libraries below. |

Both Linux targets require libc, libm, libz, libstdc++ and libgcc_s. Their highest imported symbol versions include `GLIBC_2.34`, `GLIBCXX_3.4.30`, `GCC_4.2.0` and `ZLIB_1.2.3.4`. The test used Debian bookworm libraries and a readable `/proc/self/exe`. An Alpine musl installation alone is insufficient. The [file audit](production/evidence/abi.json) lists the exact imports. The Mac sandbox limits process and file access on a machine with Node installed. The strongest isolation evidence comes from the two Linux scratch images.

For example, copy `dist/record-shop` from a Linux build to a compatible host. Verify `sha256sum record-shop` against the `sha256` in `.vessel/build/standalone.json` from your build, then use

```sh
chmod +x record-shop
mkdir -p "$HOME/.vessel-demo"
VESSEL_SHOP_DB="$HOME/.vessel-demo/picks.sqlite" ./record-shop --host 127.0.0.1 --port 3000
```

The earlier archive for each target also includes `starter`, `crate` (interactive SQLite search), `greetings-full`, `label-maker` (Zod validation), `landing` (the local Vessel website and matching generator download) and `stress` (test fixtures only).

If your host expects a container, try the [tested Docker recipe](vessel/CONTAINERS.md). It creates a read-only image from a Linux executable and its six system dependencies. The image runs as an unprivileged user and reads `PORT`. The stateless greeting, starter and local landing page passed on Linux arm64 and translated Linux x64. The record shop and reading list each kept their data [across container replacements](vessel/CONTAINERS.md#keep-data-across-replacements) with a local SQLite volume. A host that only accepts JavaScript functions needs a different deployment target.

## Build your own

Use Node 22.18+ and npm 10+ on the development machine. From the full checkout with the [Vessel installer](production/packages/manifest.json), run

```sh
npm run create -- my-app
cd my-app
npm run dev
```

Click **Add a star** twice and change `"Hello"` to `"Welcome"` in `app/page.tsx`. Both stars should remain. See [the loader and hook example](../START-HERE.md#load-data-and-use-react-in-one-file) to add server data. Stop the dev server, then build.

```sh
npm run build -- --standalone
./dist/my-app --host 127.0.0.1 --port 3000
```

For Linux cross-builds, append `--target linux-x64` or `--target linux-arm64` to the build command. The macOS build requires `codesign` on an Apple silicon Mac. Development and ordinary builds keep using Node. The first install requires registry access or a populated cache. The creator includes the matching framework package. Keep the generated `vendor/` directory in source control.

| Goal | Command in the app directory |
| --- | --- |
| Ordinary Blood listener and Node renderer | `npm run build && npm start` |
| Direct Node adapter | `npm run build && npm start -- --engine node` |
| Use two rendering workers | `./dist/my-app --workers 2` |
| Record per-request timing locally | `VESSEL_TRACE_FILE="$PWD/.vessel/standalone.jsonl" ./dist/my-app` |
| Inspect the last matching observation | `npm run explain -- /` |

The default is one V8 worker. Alpha.2 [tests concurrent starts, writes and recovery](production/README.md) with multiple workers. Each worker has a separate heap and module state. Measure memory and lock contention before increasing the count. Use a database file for shared state. Keep secrets out of returned data, public files and compiled modules. Anyone who has the executable can read the app bundle.

## Follow the evidence

Use `npm run test:checkout` for a fresh clone. For the current SDK, `npm run check:production` verifies the installer and recorded results. `npm run pack:production -- local-repack` reproduces the packages under `.work/standalone/vessel/packs/local-repack/packages`. Choose a fresh name for each run. The historical commands below use the full local test archive. The Git installer bundles the SDK once. `npm run pack:vessel` extracts the SDK and checks a reproducible repack against the recorded inputs at `1f370b8`. A full Git history is needed for that replay. Measurements from that revision cover its benchmark apps and the original starter.

- [Archived alpha.1 validation and rebuilds](vessel/VERIFICATION.md) · [Machine-readable checklist](evidence/vessel/checklist.json) · [Architecture](ARCHITECTURE.md) · [Decisions](DECISIONS.md)
- [Scorecard](frameworks/SCORECARD.md) · [Framework comparisons](frameworks/README.md) · [Why it got faster](frameworks/EXPERIMENTS.md) · [Download sizes and build times](vessel/SIZES.md) · [Raw runs](evidence/bench/) · [Engineering log](PROGRESS.md)
- [Earlier compact build](COMPACT.md) · [QuickJS measurements](BENCHMARKS.md) · [Engine comparison](evidence/bench/release-hosts/index.html)

The archives and executables are local outputs. The [source checkout](../README.md) and website can contain different releases. Nothing here assumes the local package names are published.
