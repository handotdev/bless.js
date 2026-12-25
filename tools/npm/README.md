# Packaging Vessel for npm

`create-vessel-app` pins the version and SHA-512 integrity of `vessel-react` in its starter lockfile. The SDK contains the CLI, types, compiler and standard serving path. The standalone runtime is a separate build input for each target. Default installs, development, ordinary builds and static exports fetch none of those runtimes.

## Verify locally

Use Node.js 22.18.0, npm 10.9.3 and Chrome. From the repository root, populate the test cache for the workspace and the starter. They use different TypeScript versions.

```sh
npm ci --ignore-scripts --include=dev --include=optional
npm test
npm run test:npm -- --browser
```

`npm run test:npm` runs `npm run prime:npm` to fetch the starter's locked compiler into the same npm cache, packs both previews and tests the private and public install paths. With a primed cache, set `npm_config_offline=true` for the top-level command. The public install test uses only its own loopback registry.

The packer verifies the immutable SDK archive and each member before applying the files in `tools/npm/sdk`. It builds the npm tarballs offline. Keep the historical archives and their receipts unchanged. Set `VESSEL_NPM_VERSION` to reproduce a specific CI build from the same commit. The default local version is a preview label, independent of npm's next available version.

The installer test uses a loopback registry. It checks that the standard install skips native archives, then exercises individual downloads, cross-builds, corruption, concurrent preparation, offline reuse and an actual executable. See [the benchmark guide](benchmarks/README.md) for the comparison against the published packages.

### Private previews

`npm run pack:npm -- --preview` adds two private installers under `.work/npm-release/preview/`. Each contains the SDK. Both still install the starter's regular dependencies through npm.

- `compact/create-vessel-app-VERSION.tgz` is the small installer. Before the runtimes are published, copy just the desired `vessel-react-runtime-TARGET-VERSION.tgz` from the release directory into the generated app's `vendor/` for standalone builds. Use the runtime version from the manifest.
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

Before releasing the first lightweight SDK, publish the reviewed, exact runtime archives from `.work/npm-release/manifest.json` under the project owner's npm account in a separately authorized release. The current pins use the verified `0.2.0-alpha.2` hosts.

| Target | npm package |
| --- | --- |
| Apple silicon | `vessel-react-runtime-darwin-arm64` |
| glibc Linux ARM64 | `vessel-react-runtime-linux-arm64` |
| glibc Linux x86-64 | `vessel-react-runtime-linux-x64` |

Use `node tools/npm/release.mjs check-runtimes` after packing to check each public name, version, archive URL and SHA-512. If any check fails, the automated release stops before publishing either app-facing package. A host byte change needs a new verified runtime version. An SDK change alone can reuse the same host.

## Automatic releases

[Publish Vessel CLI](../../.github/workflows/publish-cli.yml) runs for changes on `main` to the npm package sources, starter, packer or recorded SDK inputs. Site edits, tests, benchmarks and release inventories alone don't publish. GitHub Actions serializes releases. Queued runs use the latest code on `main`.

1. The build job chooses a shared `0.2.0-alpha.N` version for the SDK and installer. It packs and dry-runs all five archives, tests the installer and uploads the tested files and manifest. `node tools/npm/release.mjs prepare` runs the registry lookup and dry runs locally without publishing.
2. The publish job verifies the manifest and file integrity, then checks the three existing public runtime pins. It publishes `vessel-react` first, verifies it on npm and then publishes `create-vessel-app`. Both use the `latest` tag. Only this job can request a publishing identity.
3. A separate job runs `npx create-vessel-app@latest my-app` from an empty home and cache. It checks the installed CLI and lockfile, type checks, builds, verifies a live edit, fetches one runtime and serves an offline-built HTML-only page from the executable.

The SDK and installer must trust GitHub Actions for `handotdev/vessel.js`, workflow `publish-cli.yml`, environment `npm-cli`, with publish permission. Keep that environment restricted to `main`. The workflow has no runtime publishing step.

To retry, run **Publish Vessel CLI** on **main** from the Actions tab. Identical packages are verified without publishing again. If only the framework reached npm, the next run can finish the installer when the framework checksum matches. A different build gets a fresh version. The workflow stops if either latest tag leaves the configured alpha line. Update the version guards deliberately when moving to another release line.

## Historical release

The [alpha.2 inventory](releases/0.2.0-alpha.2.json) records the original public packages. To reproduce them, check out `v0.2.0-alpha.2`, install the locked dependencies, run `npm run pack:npm` and compare `.work/npm-release/manifest.json` to that inventory.
