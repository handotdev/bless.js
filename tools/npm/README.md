# Packaging Vessel for npm

Use the [full-stack release checklist](RELEASE-READINESS.md) to choose the deployment path, verify a candidate and rehearse rollback.

`create-vessel-app` pins the version and SHA-512 integrity of `vessel-react` in its starter lockfile. The SDK contains the CLI, types, compiler and standard serving path. The standalone runtime is a separate build input for each target. Default installs, development, ordinary builds and static exports fetch none of those runtimes.

## Verify locally

Use Node.js 22.24.0, npm 10 and Chrome. From the repository root, populate the test cache for the workspace and the starter. They use different TypeScript versions.

```sh
npm ci --ignore-scripts --include=dev --include=optional
npm test
npm run check:production
npm run test:npm -- --browser
bash .github/scripts/audit-release.sh
```

`npm run test:npm` runs `npm run prime:npm` to install the starter's locked compiler and the SDK compressor, packs both previews and tests the private and public install paths. With a primed cache, set `npm_config_offline=true` for the top-level command. The public install test uses only its own loopback registry.

With Docker running, use `node tests/starter-container.mjs` after packing the previews. It builds the generated Dockerfile, runs a non-root server on an isolated network, checks a React page and a catch-all SQLite API, and verifies shutdown. The build needs the pinned base image and public npm dependencies.

For release version selection and npm dry runs without publishing, use `node tools/npm/release.mjs prepare`. This reads public registry metadata.

The packer verifies the immutable SDK archive and each member before applying the files in `tools/npm/sdk`. The packer and checkout generator unpack the same listeners as `npm run restore` and use Git to reconstruct the standalone hosts and notices inside the temporary SDK. Both check the [native input](../../native/prebuilt/manifest.json) and the SHA-256 of each resulting file. This keeps a second full copy of V8 out of the checkout. The resulting npm packages contain complete binaries. They need neither Git nor a Blood compiler to run.

The packer builds the npm tarballs offline. The release tool recompresses the SDK, starter and compact preview with Zopfli. It verifies that each uncompressed tar matches npm’s original bytes and pins the final SDK SHA-512 digest in the starter. The standalone runtimes and bundled preview keep npm's compression. `npm run prime:npm` installs the compressor from its own lockfile in `tools/npm/compression`. Keep the historical archives, workspace lockfile and their receipts unchanged. Set `VESSEL_NPM_VERSION` to reproduce a specific CI build from the same commit. The default local version is a preview label, independent of npm's next available version.

The installer test uses a loopback registry. It checks that the standard install skips native archives, then exercises individual downloads, cross-builds, corruption, concurrent preparation, offline reuse and an actual executable. See [the benchmark guide](benchmarks/README.md) for the comparison against the published packages.

### Private previews

`npm run pack:npm -- --preview` adds two private installers under `.work/npm-release/preview/`. Each contains the SDK. Both still install the starter's regular dependencies through npm.

- `compact/create-vessel-app-VERSION.tgz` is the small installer. To build offline, copy just the desired `vessel-react-runtime-TARGET-VERSION.tgz` from the release directory into the generated app's `vendor/` for standalone builds. Use the runtime version from the manifest.
- `create-vessel-app-VERSION.tgz` includes all three standalone archives in `vendor/` for disconnected builds. A fully offline install also needs a populated npm dependency cache.

From outside the checkout, use `npx --yes --package=file:/absolute/path/to/create-vessel-app-VERSION.tgz create-vessel-app my-app` with the actual filename. Keep `vendor/` with the project. The preview manifest records both integrities. Never publish a private preview.

### First standalone build

The first `vessel build --standalone` prepares one target in a private staging directory while compiling the application. Registry installs use a pinned lockfile with lifecycle scripts disabled. For a local archive, Vessel verifies the exact compressed bytes and extracts the three runtime files with system tar when available. It can fall back to offline npm. Vessel checks the archive, descriptor, licenses and native bytes. It caches the verified runtime under `VESSEL_RUNTIME_CACHE`, `$XDG_CACHE_HOME/vessel/runtimes` or `~/.cache/vessel/runtimes`. A separate prefetch makes that cost explicit in CI.

```sh
./node_modules/.bin/vessel runtime --target linux-x64
npm run build -- --standalone --target linux-x64 --offline
```

The executable carries its own runtime. Neither serving nor a cache hit needs a registry connection. See [the SDK guide](framework.md) for HTML-only routes and platform support.

## Release prerequisites

For changes confined to the default Blood listener, follow the [listener-only rebuild](../../native/README.md#refresh-the-listener-only). Each target has a compressed executable in `native/prebuilt/listeners/`. The original `runtime.patch.gz` still supplies the standalone hosts. The inventory check verifies the two sets of source receipts independently. A shared parser change requires a full rebuild and a new runtime release if the host bytes change.

The [active native manifest](../../native/prebuilt/manifest.json) pins Blood 0.0.23 and runtime version `0.2.0-alpha.3`. Runtime versions are independent of the SDK and CLI. To refresh them, update the compiler pin, archive digests, notices and runtime version, then [rebuild all six binaries](../../native/README.md#rebuild-the-npm-binaries). Review the new host hashes and confirm SQLite capabilities on every target before updating the advisory checks.

The first lightweight SDK, `vessel-react@0.2.0-alpha.13`, uses the published `0.2.0-alpha.2` hosts. The [npm archive comparison](benchmarks/ALPHA13.md#sdk-download) covers the SDK and optional downloads separately. For a new runtime version, publish the exact reviewed archives from `.work/npm-release/manifest.json` in a separately authorized release before updating the SDK pins.

| Target | npm package |
| --- | --- |
| Apple silicon | `vessel-react-runtime-darwin-arm64` |
| glibc Linux ARM64 | `vessel-react-runtime-linux-arm64` |
| glibc Linux x86-64 | `vessel-react-runtime-linux-x64` |

Use `node tools/npm/release.mjs check-runtimes` after packing to check each public name, version, archive URL and SHA-512. If any check fails, the automated release stops before publishing either app-facing package. A host byte change needs a new verified runtime version. An SDK change alone can reuse the same host.

## Automatic releases

[Vessel package checks](../../.github/workflows/release-checks.yml) runs on every pull request to `main` and on merge groups. This read-only job runs the tests, packs and installs the CLI locally and tests the starter in a browser. It has no publishing identity. The **Vessel package checks** status combines the Linux x64 browser run with [native checks](../../.github/workflows/native-checks.yml) on Linux ARM64 and macOS ARM64.

Both the pull request job and the release build [audit the dependencies](../../.github/scripts/audit-release.sh) in the workspace lockfile and in the starter lockfile extracted from the packed installer. Both include development and optional dependencies. A high or critical advisory, an audit service error or a missing lockfile stops the job. Review lower-severity findings in the job log. These checks cover npm dependencies only. Verify native runtime inputs separately.

[Publish Vessel CLI](../../.github/workflows/publish-cli.yml) runs for changes on `main` to framework sources, npm package inputs, root dependency manifests, the starter, packer or recorded SDK inputs. Site edits, tests, benchmarks and release inventories alone don't publish. GitHub Actions serializes releases. Queued runs use the latest code on `main`. The build summary records the resolved commit, package version and manifest digest.

1. The build job compares both npm packages, selects a shared `0.2.0-alpha.N` version, packs the SDK, installer and three pinned runtimes and runs npm dry runs. It checks the installer, terminal output, dev servers, refresh, static export, production build and standalone executable. It uploads the tested archives and a manifest. The release receipt binds the source commit and tree, workspace lock, native inventory and tarball digests. The release workflow keeps a separate copy of this receipt for 90 days.
2. The ARM64 jobs verify the receipt and test the same tarballs on Linux and macOS. Each platform starts Node, Blood and the standalone executable. Tests cover response deadlines, cancellation, actual file submissions, streamed pages, action writes, SQLite persistence on shutdown and unsupported standalone features. Endurance and production V8 sanitizer validation remain separate.
3. The publish job verifies the manifest digest and all tarball integrities and the three existing public runtime pins. It publishes `vessel-react` first, verifies it on npm and then publishes `create-vessel-app`. Both use the `latest` tag. Only this job can request a publishing identity.
4. A separate job runs `npx create-vessel-app@latest my-app` from an empty home and cache against the public registry. It checks the installed CLI and lockfile, type checks, builds verifies a live edit, fetches one runtime and serves an offline-built HTML-only page from the executable.

The SDK and installer must trust GitHub Actions for `handotdev/vessel`, workflow `publish-cli.yml`, environment `npm-cli`, with publish permission. Keep that environment restricted to `main`. The workflow has no runtime publishing step.

To retry, run **Publish Vessel CLI** on **main** from the Actions tab. Identical packages are verified without publishing again. If only the framework reached npm, the next run can finish the installer when the framework checksum matches. A different build gets a fresh version. The workflow stops if either latest tag leaves the configured alpha line. Update the version guards deliberately when moving to another release line.

## Historical release

The [alpha.2 inventory](releases/0.2.0-alpha.2.json) records the original public packages. To reproduce them, check out `v0.2.0-alpha.2`, install the locked dependencies, run `npm run pack:npm` and compare `.work/npm-release/manifest.json` to that inventory.

## Security checks for packaged releases

Each platform installs the same two archives, serves the same test application and checks anonymous and signed-in responses. The fixture uses synthetic data and is never published. The archive reader also runs 16 open, read and close cycles with UndefinedBehaviorSanitizer on all three hosts and AddressSanitizer on Linux. This covers the C payload reader. It does not instrument the whole V8 binary.

The [native inventory](../../.github/scripts/native-inventory.mjs) checks recorded host descriptors and queries OSV for upstream tags, pinned commits and Rust crates. A failed lookup or an unreviewed match blocks release. Five SQLite 3.55.0 records specifically concern optional FTS5. Only the three reviewed binary hashes qualify for conditional handling. Before publication each standalone executable must report that FTS5 is absent and dynamic extension loading is disabled. The [weekly check](../../.github/workflows/native-advisories.yml) monitors those public identifiers independently. Keep reviewing Blood, native forks and build flags separately because public advisory coverage varies.
