# Packaging Vessel for npm

The public installer is `create-vessel-app`. Apps depend on `vessel-react` for the Vessel CLI, server, types and native hosts. The installer pins the exact framework version and SHA-512 integrity in its starter lockfile.

## Automatic releases

[Vessel package checks](../../.github/workflows/release-checks.yml) runs on every pull request to `main` and on merge groups. This read-only job runs the tests, packs and installs the CLI locally and tests the starter in a browser. It has no publishing identity. The **Vessel package checks** status combines the Linux x64 browser run with [native checks](../../.github/workflows/native-checks.yml) on Linux ARM64 and macOS ARM64.

Both the pull request job and the release build [audit the dependencies](../../.github/scripts/audit-release.sh) in the workspace lockfile and in the starter lockfile extracted from the packed installer. Both include development and optional dependencies. A high or critical advisory, an audit service error or a missing lockfile stops the job. Review lower-severity findings in the job log. These checks cover npm dependencies only. Verify native runtime inputs separately.

[Publish Vessel CLI](../../.github/workflows/publish-cli.yml) runs for changes on `main` to framework sources, npm package inputs, root dependency manifests, the starter, packer or recorded SDK inputs. Site edits, tests, benchmarks and release inventories alone don't publish. GitHub Actions serializes releases. Queued runs use the latest code on `main`. The build summary records the resolved commit, package version and manifest digest.

1. The build job compares both npm packages, selects a shared `0.2.0-alpha.N` version, packs both tarballs and runs npm dry runs. It checks the installer, terminal output, dev servers, refresh, static export, production build and standalone executable. It uploads the tested pair and a manifest. The release receipt binds the source commit and tree, workspace lock, native inventory and tarball digests. The release workflow keeps a separate copy of this receipt for 90 days.
2. The ARM64 jobs verify the receipt and test the same tarballs on Linux and macOS. Each platform starts Node, Blood and the standalone executable. These smoke tests cover startup, page delivery and shutdown. Endurance and production V8 sanitizer validation remain separate.
3. The publish job verifies the manifest digest and both tarball integrities. It publishes `vessel-react` first, verifies it on npm and then publishes `create-vessel-app`. Both use the `latest` tag. Only this job can request a publishing identity.
4. A separate job runs `npx create-vessel-app@latest my-app` from an empty home and cache against the public registry. It checks the installed CLI and lockfile, type checks, builds and verifies a live page edit.

Both packages must trust GitHub Actions for `handotdev/vessel.js`, workflow `publish-cli.yml`, environment `npm-cli`, with publish permission. Keep that environment restricted to the `main` branch. No npm token is required.

To retry, run **Publish Vessel CLI** on **main** from the Actions tab. Identical packages are verified without publishing again. If only the framework reached npm, the next run can finish the installer when the framework checksum matches. A different build gets a fresh version. The workflow stops if either latest tag leaves the configured alpha line. Update the version guards deliberately when moving to another release line.

## Verify locally

Use Node.js 22.24.0, npm 10 and Chrome to run the pull request checks locally. These commands don't publish.

```sh
npm ci --ignore-scripts --include=dev --include=optional
npm run --if-present prime:npm
npm test
npm run check:production
npm run pack:npm
bash .github/scripts/audit-release.sh
node tests/npm-install.mjs --browser
```

To test release version selection and both npm dry runs, replace `npm run pack:npm` with `node tools/npm/release.mjs prepare`. This reads public registry metadata.

To pack offline, use `npm run pack:npm`. Set `VESSEL_NPM_VERSION` to reproduce a particular CI build from the same commit. The public versions advance independently of the verified native host version. The packer verifies each input archive and member before staging changes in a temporary directory. Keep the historical archives and their recorded inputs unchanged.

For a private single-file installer, use `npm run pack:npm -- --preview`. Copy the installer from `.work/npm-release/preview/` outside the checkout and run `npx --yes ./create-vessel-app-VERSION.tgz my-app` with its actual filename. Only that preview bundles `vendor/vessel-react.tgz`.

## Historical release

The [alpha.2 inventory](releases/0.2.0-alpha.2.json) records the original public packages. To reproduce them, check out `v0.2.0-alpha.2`, install the locked dependencies, run `npm run pack:npm` and compare `.work/npm-release/manifest.json` to that inventory.

## Security checks for packaged releases

Each platform installs the same two archives, serves the same test application and checks anonymous and signed-in responses. The fixture uses synthetic data and is never published. The archive reader also runs 16 open, read and close cycles with UndefinedBehaviorSanitizer on all three hosts and AddressSanitizer on Linux. This covers the C payload reader. It does not instrument the whole V8 binary.

The [native inventory](../../.github/scripts/native-inventory.mjs) checks recorded host descriptors and queries OSV for upstream tags, pinned commits and Rust crates. A failed lookup or an unreviewed match blocks release. Five SQLite 3.55.0 records specifically concern optional FTS5. Only the three reviewed binary hashes qualify for conditional handling. Before publication each standalone executable must report that FTS5 is absent and dynamic extension loading is disabled. The [weekly check](../../.github/workflows/native-advisories.yml) monitors those public identifiers independently. Keep reviewing Blood, native forks and build flags separately because public advisory coverage varies.
