# Packaging Vessel for npm

The public installer is `create-vessel-app`. An app depends on `vessel-react`, which provides the `vessel` CLI, TypeScript types, server exports, and prebuilt native hosts. Both packages use the SDK version in the release manifest.

## CLI preview

The current working tree builds a preview using the recorded native hosts. The SDK version must match the host metadata. The public alpha.2 tarballs have different checksums. Use `npm run test:npm` with its temporary registry or the self-contained `--preview` installer below. A public release needs a fresh version for the SDK, hosts and generator.

The installer and app share `terminal.mjs`. The staged server passes back its bound port and reports updates after a successful build. Keep historical archives and the inputs in the signed-off release inventory unchanged. Run `node --test tests/terminal.test.mjs` for terminal formatting checks.

## Vessel 0.2.0-alpha.2

The [npm inventory](releases/0.2.0-alpha.2.json) records the exact sizes and SHA-512 integrities for this version. The public installer and the two checkout commands use [the current starter](template/). Its fonts, saved theme and river render before hydration. The [standalone reference archive](../../standalone/production/README.md) retains the original starter used for reproducibility tests.

To reproduce the published checksums, use a checkout of the `v0.2.0-alpha.2` tag. With Node.js 22.18.0 and npm 10.9.3, install the locked dependencies, then run the following from the repository root. The browser test requires Chrome.

```sh
npm run pack:npm
cmp tools/npm/releases/0.2.0-alpha.2.json .work/npm-release/manifest.json
node tests/npm-install.mjs --browser
```

## Verify a release locally

From the repository root, use Node.js 22.18+ and npm 10+.

```sh
npm ci --ignore-scripts
npm test
npm run test:npm
```

The last command packs both archives, then starts a temporary loopback registry. It exercises `npx create-vessel-app@latest my-app` with an empty home and npm cache. Locked third-party tarballs are served from the workspace cache by integrity hash. The test checks the generated lockfile, local executable, type checker, development server and production build. It never publishes.

`npm run pack:npm` builds just the two archives and `.work/npm-release/manifest.json`. The packer verifies the input archives and each member against the SDK manifest, then stages the renamed SDK and the Afterglow starter. It uses `standalone/production/packages` when available and otherwise uses the recorded SDK from `standalone/artifacts/vessel/packages`. Check the manifest version before publishing.

For an unpublished SDK, run `npm run pack:npm -- --preview`. Copy the private installer from `.work/npm-release/preview/` to a new folder outside the checkout. Run `npx --yes ./create-vessel-app-VERSION.tgz my-app`, substituting the version in the filename. This preview alone includes a local `vendor/vessel-react.tgz`.

## Release order

1. Review the public tarball contents with `npm publish --dry-run` on each file. Use the exact archives tested above.
2. Publish `vessel-react` first. Verify `npm view vessel-react@VERSION dist.integrity` against `framework.integrity` in the manifest. The installer pins those bytes.
3. Publish `create-vessel-app` with the same version and check its integrity against `generator.integrity`. Use the intended dist-tag explicitly for both packages.
4. Test the public command with a fresh cache in an empty directory. Verify the dev server, edit `app/page.tsx`, and run `npm run check` and `npm run build`.

Leave archived SDKs and benchmark inputs unchanged. The original checkout starter still uses its own local `vesseljs` file dependency.
