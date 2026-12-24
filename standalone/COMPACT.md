# Compact standalone · QuickJS-NG

This page refers to the earlier 0.1.0-alpha.1 experiment. Its CLI, names and numbers are preserved for comparison. [Open the current Vessel guide](START-HERE.md).

**React framework, built with Blood**

Copy one file to run a dynamic React app. Blood accepts HTTP and chooses a route. QuickJS-NG runs the TypeScript bundle and React server renderer inside the same process. Build with Node and npm. The deployment machine needs neither.

**Experimental, local use.** The main limit is npm compatibility. Packages that depend on arbitrary Node APIs, runtime module loading or native addons need the original renderer. The default single worker also has limited capacity for CPU-heavy React pages. Keep using the standard Vessel build for those apps. [What works](COMPATIBILITY.md) · [Measured tradeoffs](BENCHMARKS.md) · [Test results](VERIFICATION.md)

## Try it in a minute

From the Vessel repository root on an Apple silicon Mac, run the [record shop](artifacts/final/darwin-arm64/record-shop). No installation is needed. Use a private, persistent directory for your picks.

```sh
mkdir -p "$HOME/.bless-demo"
BLESS_SHOP_DB="$HOME/.bless-demo/picks.sqlite" \
  ./standalone/artifacts/final/darwin-arm64/record-shop --host 127.0.0.1 --port 3000
```

Open [the shop](http://127.0.0.1:3000/). Filter for **Blue**, open **Blue Hour** and save it. Open [Saved](http://127.0.0.1:3000/saved) in a private browser window to check that the second visitor has a separate list. Press Ctrl-C and repeat the same command. The first browser should still have its pick. SQLite also creates journal files in the data directory. Keep the same hostname and cookies across restarts.

For a stateless example, stop the shop and run the [greeting](artifacts/final/darwin-arm64/dynamic-hello).

```sh
./standalone/artifacts/final/darwin-arm64/dynamic-hello --port 3000
```

Visit [a name and note chosen at request time](http://127.0.0.1:3000/hello/Han?note=One%20executable). Change both in the address bar. The HTML response already contains your values and a new ID. Click **Stars**. The counter changes while the ID stays put. Reload for a different ID. The [source](artifacts/first-hello/app/hello/%5Bname%5D/page.tsx) keeps the server loader and hook together.

For a form with an ordinary npm dependency, try the [record label maker](examples/label-maker/README.md). The same Zod schema checks a URL in `load` and a JSON submission in a TypeScript route. After you edit the label, reload the new URL. This separate example uses the release compiler without changing the seven apps below.

### Copy just the executable

| Artifact folder | Runtime used here |
| --- | --- |
| [darwin-arm64](artifacts/final/darwin-arm64/) | Apple M4 Pro on macOS 26.6.2. Deployment target 15.0, ad hoc signature. Local machine with OS sandbox restrictions. |
| [linux-arm64](artifacts/final/linux-arm64/) | Native arm64 Linux VM on Docker Desktop, Debian bookworm loader and libraries, scratch image. |
| [linux-x64](artifacts/final/linux-x64/) | Same Linux test with x86-64 binaries translated by Rosetta. Native x86-64 hardware remains unverified. |

Each directory includes `record-shop`, `dynamic-hello`, `greetings-full`, `starter`, `docs`, `landing` and the test fixture `stress`. Each file runs independently. On Linux use the matching glibc loader, libc, libm and libz with readable `/proc/self/exe`. See the [exact baselines](COMPATIBILITY.md). Preserve executable permission. Keep macOS protections enabled. These locally signed files have no Developer ID or notarization. For distribution to other Macs, arrange signing and notarization or build locally.

From `standalone/artifacts/final`, use `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux to check the complete set. Compare an individual file with the [checksums](artifacts/final/SHA256SUMS) if copying only one. After copying, start it from any directory. For example, `./records --host 127.0.0.1 --port 3000` works after renaming the shop to `records`. Without `BLESS_SHOP_DB`, the shop uses `.data/shop.sqlite` relative to the working directory.

## Build your own

Node 22.18 or newer, npm 10 and `tar` are for development. This checkout has the [local generator and framework](artifacts/packages/). No Blood compiler is needed for an app build. Start in the Vessel repository root and choose a new directory.

```sh
project="$(mktemp -d)/my-first"
npm run create:standalone -- "$project"
cd "$project"
npm run build -- --standalone
./dist/my-first --host 127.0.0.1 --port 3000
```

Dependency installation uses the public npm registry on a cold cache. Append `--offline` after `"$project"` on the creation line to require the already-populated cache in this checkout. The local archives are private alpha builds. No published package is required. The generator carries the matching framework archive and lockfile.

<details>
<summary>Start with just the generator on a different development machine</summary>

Copy [create-bless-0.1.0-alpha.1.tgz](artifacts/packages/create-bless-0.1.0-alpha.1.tgz) to that machine. Check its SHA-256 against the [archive list](artifacts/packages/SHA256SUMS). In the directory with the archive, run the following with Node, npm and tar. The first install needs access to the public dependencies in the lockfile.

```sh
project="$(mktemp -d)"
tar -xzf create-bless-0.1.0-alpha.1.tgz -C "$project"
node "$project/package/bin/create-bless.mjs" "$project/my-first"
cd "$project/my-first"
npm run build -- --standalone
./dist/my-first --host 127.0.0.1 --port 3000
```

To deploy the result, copy just `dist/my-first` to a machine with the matching OS and architecture. Keep the archive, npm cache, source and build report on the development machine.

</details>

Edit `app/page.tsx` and use `npm run dev` for React Refresh. **On Linux x64 use `npm run dev -- --engine node`.** That platform has the standalone host and lacks the original development listener. The same `npm run build -- --standalone` command works independently of the development server.

Build the executable when you want to ship it. For another target, run `npm run build -- --standalone --target linux-arm64` or `--target linux-x64`. Build the Mac target on macOS. Each build writes the same `dist/<app>` path, so save a copy before switching targets. A failed build leaves the last good file in place.

For the existing shop, `npm run shop:standalone` writes `examples/shop/dist/shop` using the installed workspace dependencies. Its [pages](../examples/shop/app/) and [database code](../examples/shop/lib/catalog.server.ts) work unchanged across the three Vessel modes.

| Goal | Command from your generated app |
| --- | --- |
| Show build inventory and included package versions | `./dist/my-first --inspect` |
| Read embedded license notices | `./dist/my-first --licenses` |
| Check runtime flags | `./dist/my-first --help` |
| Inspect a built route without running its loader | `npm run explain -- / --json` |
| Record optional local timing data | `BLESS_TRACE_FILE="$PWD/.bless/standalone.jsonl" ./dist/my-first` |
| Inspect the latest matching route observation after visiting it | `npm run explain -- /` |
| Try parallel rendering | `./dist/my-first --workers 8` |
| Use the original Blood listener and Node renderer | `npm run build && npm start` |
| Use the direct Node adapter | `npm run build && npm start -- --engine node` |

The build report lives in `.bless/build/standalone.json`. Keep it for inspection on your development machine. Secrets belong in runtime configuration. The executable's owner can read its contents. Extra workers create separate JavaScript heaps and module globals. Set memory and database expectations before enabling them.

## Follow the evidence

- [Architecture](ARCHITECTURE.md), [decisions](DECISIONS.md), [server bundling](BUNDLING.md) and [Web API coverage](WEB.md)
- [Verification and rebuild commands](VERIFICATION.md), [machine-readable checklist](evidence/checklist.json), [browser examples](BROWSER.md) and [checksums of local packages](artifacts/packages/SHA256SUMS)
- [Benchmark report](BENCHMARKS.md), [interactive comparison](bench/results.html), [reproduction instructions](bench/README.md) and [raw measurements](evidence/bench/)
- [Local container example and Vercel notes](deploy/README.md), [engineering log](PROGRESS.md) and [original alpha](../START-HERE.md)

The supplied files under `standalone/artifacts` are local build outputs. A fresh source checkout needs the [rebuild steps](VERIFICATION.md). Earlier alpha archives and scores remain separate. The landing snapshot preserves that site's older public downloads and performance numbers. Use the standalone archives above for this experiment.
