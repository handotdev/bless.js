# Start with Vessel

**React framework, built with Blood**

## Start an app

Use Node.js 22.18+ and npm 10+. Run these commands in the directory where you keep projects.

```sh
npx create-vessel-app@latest my-app
cd my-app
npm run dev
```

Open the URL in your terminal. Click **Add a star** twice and change `"Hello"` to `"Welcome"` in `app/page.tsx`. The edit should keep both stars. The [first route example](README.md#put-a-query-next-to-a-hook) shows how to add a loader.

The generator installs `vessel-react` from npm. Use `vessel-react/server` for server utilities. Add `--no-install` to generate files only, then run `npm ci` in the project to install from the lockfile. If installation fails, keep your project and retry `npm ci` there.

## Use the local SDK

The [local 0.2.0-alpha.2 installer](standalone/production/packages/manifest.json) bundles the SDK and native hosts. From the repository root, run

```sh
npm run create -- my-app
cd my-app
npm run dev -- --port 3001
```

When the local npm cache contains all required dependencies, use `npm run create -- my-app --offline`. The local SDK uses `vesseljs` as a file dependency. Keep `vendor/vesseljs.tgz` with this checkout-generated app. To work outside this checkout, copy [create-vessel-0.2.0-alpha.2.tgz](standalone/production/packages/create-vessel-0.2.0-alpha.2.tgz) and run `npx --yes ./create-vessel-0.2.0-alpha.2.tgz my-app`. The first dependency install needs the npm registry or a populated cache. The [earlier public archive](PUBLIC-ALPHA.md) is available through `npm run create:legacy -- my-app`.

Open [your app](http://127.0.0.1:3001). Click **Add a star** twice and change the greeting to `"Welcome"` in `app/page.tsx`. The edit should keep both stars.

For the complete SQLite shop, create a separate project from the local checkout with `npm run create:shop -- record-shop`. The [shop guide](standalone/vessel/Shop.md) shows where to change queries, edit UI and rebuild the executable.

## Change a query without losing your search

From a second terminal at the repository root, add a [SQLite-backed route](standalone/vessel/starter/crate.tsx) to the local SDK app. If you created your app through npm, change the example's import from `vesseljs` to `vessel-react`.

```sh
mkdir -p my-app/app/crate
cp standalone/vessel/starter/crate.tsx my-app/app/crate/page.tsx
```

Visit [My crate](http://127.0.0.1:3001/crate). Type `i` and change `DESC` to `ASC` in the query. After Rain should move ahead of Melt Index. The local search stays in place. This demo opens an in-memory database per request.

Stop the development server and run the following from `my-app`.

```sh
npm run build -- --standalone
./dist/my-app --port 3001
```

Reload [the filtered list](http://127.0.0.1:3001/crate?q=i) with JavaScript disabled. Both rows should already be in the HTML. Run `./dist/my-app --inspect` for the embedded build information. To use the ordinary compatibility build, stop the executable and run `npm run build && npm start -- --port 3001`.

## Moving from Bless

| Earlier alpha | Vessel on npm |
| --- | --- |
| `create-bless` | `create-vessel-app` |
| `blessjs` and `blessjs/server` | `vessel-react` and `vessel-react/server` |
| `bless dev`, `bless build`, `bless start` | `vessel dev`, `vessel build`, `vessel start` |
| `bless explain` | `vessel explain` |
| `.bless/` | `.vessel/` |
| `BLESS_ORIGIN`, `BLESS_TRACE_FILE` | `VESSEL_ORIGIN`, `VESSEL_TRACE_FILE` |
| `BLESS_CA_FILE`, `BLESS_WORKERS` | `VESSEL_CA_FILE`, `VESSEL_WORKERS` |
| `application/vnd.bless+json` | `application/vnd.vessel+json`. The original media type also works. |

For an existing app, start with an empty directory from the matching generator. Bring over `app/`, `lib/` and `public/` and merge your dependencies and TypeScript settings. Update import paths, including any listed in the `types` setting. Run `npm run check`. Create a fresh build before switching your server. Keep your old build and data until you verify the new one.

The earlier environment names remain accepted by the corresponding runtime. Vessel settings take precedence. Format 1 keeps its original executable marker, asset URLs, HTML hooks and `X-Bless-*` headers so the shared listener and browser tools can inspect either version.

## Small checkout

For the public repository's ordinary shop and original guide, get only the relevant directories. This is the upstream version. The preview above is local to the delivered checkout.

```sh
git clone --filter=blob:none --sparse https://github.com/handotdev/vessel.js.git vessel
cd vessel
git sparse-checkout set artifacts docs examples native packages tests tools
npm ci --ignore-scripts --userconfig=/dev/null
npm run restore
npm run shop
```

Open [Runout Records](http://127.0.0.1:3000), save a pick, navigate back and check that your pick remains. In the repository root, `npm run inspect -- /records/blue-hour` explains the route. Use `npm run --silent inspect -- /records/blue-hour --json` for JSON. `npm run docs` opens the original guide locally. `npm run docker:smoke -- --https` runs the original Linux arm64 container check when its toolchain is available.

## Starting from a fresh checkout

Use `git sparse-checkout disable` to retrieve the full upstream tree if necessary. The development toolchain uses Node 22.18.0 and npm 10.9.3 in the original verification. From the repository root, run

```sh
npm ci --ignore-scripts --userconfig=/dev/null
npm ci --prefix bench/next --cache .work/bench-npm --userconfig=/dev/null --ignore-scripts --no-fund --no-audit
npm run restore
```

The first install may need the public npm registry. `npm run restore` stages the original listener. Run `npm run test:checkout` to check the source and both versions of the starter, scaffold the shop and reading list, and export the River site. Run `node tests/docs-export.mjs --browser` with Chrome installed to check the exported pages in a browser.

The [standalone installer](standalone/production/packages/manifest.json) contains the native hosts. Run `npm run create:vessel -- my-app` for its packaged Afterglow template. See [the production checks](standalone/production/README.md) and [operating guide](standalone/production/OPERATIONS.md) for supported targets, logs and database behavior. The [prebuilt examples and full benchmark replay](standalone/START-HERE.md) use additional files from the local test archive.

The [original alpha guide](ALPHA-README.md) and [evidence](VERIFICATION.md) retain the commands, names and measurements for their original revision. Use `npm run create:legacy -- old-app` for the earlier generator in this checkout.
