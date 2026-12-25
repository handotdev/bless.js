# Packaging Vessel for npm

The public installer is `create-vessel-app`. Apps depend on `vessel-react` for the Vessel CLI, server, types and native hosts. The installer pins the exact framework version and SHA-512 integrity in its starter lockfile.

## Automatic releases

[Publish Vessel CLI](../../.github/workflows/publish-cli.yml) runs for changes on `main` to the npm package sources, starter, packer or recorded SDK inputs. Site edits, tests, benchmarks and release inventories alone don't publish. GitHub Actions serializes releases. Queued runs use the latest code on `main`.

1. The build job compares both npm packages, selects a shared `0.2.0-alpha.N` version, packs both tarballs and runs npm dry runs. It checks the installer, terminal output, dev servers, refresh, static export, production build and standalone executable. It uploads the tested pair and a manifest.
2. The publish job verifies the manifest digest and both tarball integrities. It publishes `vessel-react` first, verifies it on npm and then publishes `create-vessel-app`. Both use the `latest` tag. Only this job can request a publishing identity.
3. A separate job runs `npx create-vessel-app@latest my-app` from an empty home and cache against the public registry. It checks the installed CLI and lockfile, type checks, builds and verifies a live page edit.

Both packages must trust GitHub Actions for `handotdev/vessel.js`, workflow `publish-cli.yml`, environment `npm-cli`, with publish permission. Keep that environment restricted to the `main` branch. No npm token is required.

To retry, run **Publish Vessel CLI** on **main** from the Actions tab. Identical packages are verified without publishing again. If only the framework reached npm, the next run can finish the installer when the framework checksum matches. A different build gets a fresh version. The workflow stops if either latest tag leaves the configured alpha line. Update the version guards deliberately when moving to another release line.

## Verify locally

Use Node.js 22.18.0, npm 10.9.3 and Chrome. These commands don't publish.

```sh
npm ci --ignore-scripts
npm test
node tools/npm/release.mjs prepare
node tests/npm-install.mjs --browser
```

To pack offline, use `npm run pack:npm`. Set `VESSEL_NPM_VERSION` to reproduce a particular CI build from the same commit. The public versions advance independently of the verified native host version. The packer verifies each input archive and member before staging changes in a temporary directory. Keep the historical archives and their recorded inputs unchanged.

For a private single-file installer, use `npm run pack:npm -- --preview`. Copy the installer from `.work/npm-release/preview/` outside the checkout and run `npx --yes ./create-vessel-app-VERSION.tgz my-app` with its actual filename. Only that preview bundles `vendor/vessel-react.tgz`.

## Historical release

The [alpha.2 inventory](releases/0.2.0-alpha.2.json) records the original public packages. To reproduce them, check out `v0.2.0-alpha.2`, install the locked dependencies, run `npm run pack:npm` and compare `.work/npm-release/manifest.json` to that inventory.
