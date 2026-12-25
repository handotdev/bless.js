# [![Vessel. React framework, built with Blood.](docs/vessel.png)](https://vesseljs.com/)

**React framework, built with Blood**

Write a server query and an interactive React component in the same TypeScript file. A single `app/` directory defines pages, layouts and API routes. Blood accepts HTTP requests, matches routes and serves static assets. Use the ordinary Node renderer or package Blood, V8, React and the app into one executable.

[Try the executable](standalone/START-HERE.md) · [Installation](#create-an-app) · [Performance](standalone/frameworks/README.md) · [Documentation](https://vesseljs.com/docs) · [Live record picker](https://vesseljs.com/example) · [Website](https://vesseljs.com)

## Create an app

Use Node.js 22.18+ and npm 10+. The [installer](https://www.npmjs.com/package/create-vessel-app) creates a TypeScript project and installs React and [Vessel](https://www.npmjs.com/package/vessel-react). Blood is included.

```sh
npx create-vessel-app@latest my-app
cd my-app
npm run dev
```

Open the URL in the terminal. Click **Add a star** twice. In `app/page.tsx` replace `"Hello"` with `"Welcome"` and save. The greeting changes and both stars should remain.

Use `.` in an empty folder or omit the name for a prompt. Add `--no-install` to write the files only. Run `npm ci` in the app when you're ready to install. Commit the lockfile so teammates get the same versions.

This alpha includes Blood for Apple silicon Macs and glibc Linux on ARM64 and x64. To use the direct Node renderer, run `npm run dev -- --engine node`. Standalone builds are experimental. Keep the ordinary renderer for apps that need unsupported Node APIs, native add-ons or dynamic module loading.

For framework development, see the [checkout and offline instructions](START-HERE.md#use-the-local-sdk). The [standalone checks and limits](standalone/production/README.md) cover the local 0.2.0-alpha.2 build. Native Linux x64 verification is still open.

## Put a query next to a hook

Save this as `app/hello/[name]/page.tsx`. Visit [/hello/Han](http://127.0.0.1:3000/hello/Han). Changing the name issues a new server request. Clicking the button only updates local React state.

```tsx
import { useState } from "react"
import { Link, type LoadContext, type PageProps } from "vessel-react"

export function load({ params }: LoadContext<"name">) {
  return { name: params.name, visit: crypto.randomUUID() }
}

export default function Hello({ data }: PageProps<typeof load>) {
  const [likes, setLikes] = useState(0)
  return (
    <main>
      <h1>Hello, {data.name}</h1>
      <p>Visit {data.visit}</p>
      <button onClick={() => setLikes(n => n + 1)}>Likes {likes}</button>
      <Link href="/">Home</Link>
    </main>
  )
}
```

`load` stays on the server. Its return value reaches the browser, so keep credentials and private fields out of it. `PageProps<typeof load>` infers the component's props. For a working SQLite query and a searchable list, see [the crate example](START-HERE.md#change-a-query-without-losing-your-search).

### Ask Vessel what happened

`npm run explain -- /hello/Han` shows which files matched, what the browser received and any available request timings. Add `--json` for a machine-readable result. To collect standalone timings, set `VESSEL_TRACE_FILE` to a private writable file before starting the executable. Use the same path when running `explain`.

### Run a local production build

From the generated app, `npm run build && npm start` runs Blood and a warm Node renderer. `npm start -- --engine node` selects direct Node. To create a standalone file for the current supported target, run

```sh
npm run build -- --standalone
./dist/my-app --host 127.0.0.1 --port 3000
```

For Linux use `--target linux-x64` or `--target linux-arm64`. The Apple silicon target requires a Mac with `codesign`. Copy the file under `dist/` to a compatible host. See the [target requirements, limitations and commands](standalone/START-HERE.md) before moving a build.

## Try the record shop

[Start the one-file shop](standalone/START-HERE.md) to browse a SQLite catalog, save picks and try a restart without installing dependencies on the serving machine.

To edit that full example with the Vessel SDK, run these commands from the local checkout.

```sh
npm run create:shop -- record-shop
cd record-shop
npm run dev
```

Try a change to `app/page.tsx` or open [the shop guide](standalone/vessel/Shop.md). Stop the development server, then run `npm run build -- --standalone` and `./dist/record-shop --port 3000`. This helper leaves the original example untouched.

For a smaller app with typed SQLite queries, use `npm run create:library -- reading-list`. The [Drizzle example](standalone/examples/drizzle/README.md) imports Drizzle’s SQLite table builder directly and uses Valibot request checks in an interactive React reading list.

For the original Node-backed example in the upstream repository, use the following checkout.

```sh
git clone --filter=blob:none --sparse https://github.com/handotdev/vessel.js.git vessel
cd vessel
git sparse-checkout set artifacts docs examples native packages tests tools
npm ci --ignore-scripts --userconfig=/dev/null
npm run restore
npm run shop
```

### Build the static docs site

From the repository root with Node 22.18+ and the workspace dependencies, run `npm run build:docs`. The build uses the Node adapter on loopback to render each page twice. It checks that the HTML and navigation JSON agree, verifies browser assets and checks the starter archive against the release checksum. No Blood binary or running server is needed. To also check hydration and client navigation in installed Chrome, run `node tests/docs-export.mjs --browser` after the build.

Keep Vercel’s project root at the repository root. [vercel.json](vercel.json) publishes only `examples/docs/dist`. The sibling `.bless/build` contains private server modules and request traces. When adding a page or guide, update the route lists in [the exporter](tools/export-docs.mjs), [the export checks](tests/docs-export.mjs) and `vercel.json`. On a preview URL, verify that a normal request to each route returns HTML and the same URL with `Accept: application/vnd.bless+json` returns JSON.

## How fast is it?

The [alpha.2 shop comparison](standalone/production/STORE.md) measures signed-in requests to Vessel, Next.js, React Router and TanStack Start with one and 32 clients. Each run includes server-rendered pages, private reads and 20% writes. Check the [release results](standalone/production/RESULTS.md) for throughput changes since alpha.1, memory use and recovery tests.

The earlier [interactive comparison](standalone/frameworks/results.html), [scorecard](standalone/frameworks/SCORECARD.md) and [engine experiments](standalone/lab/hosts/README.md) also cover browser work and packaging time. The [compact engine report](standalone/BENCHMARKS.md) uses QuickJS. Check the build and workload before comparing figures.

### Verify the local results

After installing workspace dependencies, run `npm run test:npm` to build both npm packages and try a clean install against a temporary local registry. This runs TypeScript, development and production checks without publishing. See the [packaging notes](tools/npm/README.md).

After [workspace setup](START-HERE.md#starting-from-a-fresh-checkout), run `npm run test:checkout`. It checks the source, five scaffold commands, the packaged Vessel CLI, the production evidence, the public download and the exported site. A local [QuickJS host](standalone/COMPACT.md) enables two additional compiler checks. Use `npm run check:production` for just the current release and its saved results. See [the operator guide](standalone/production/OPERATIONS.md) for request IDs, database contention and resource limits.

To rerun the alpha.2 shop comparison, follow the [local measurement instructions](standalone/production/STORE.md#reproduce-the-comparison). The full **alpha.1** replay below requires the separate test archive with its executables and per-request traces. With that archive in place, run

```sh
npm run test:vessel -- --quick
npm run bench:vessel -- --check main
```

The first command checks the release, including the packaged hosts, verified app builds and recorded test results. The second recomputes the main comparison from the raw responses. For the full replay, use `npm run review:vessel -- --bench`. [The replay tool](tools/recorded-vessel.mjs) reads the original starter and workspace metadata from Git revision `1f370b8`, which predates Afterglow. It checks the archived runtime and the recorded hashes without changing your project files. See [how to collect a fresh comparison](standalone/frameworks/README.md#run-a-new-comparison) to test your machine.

## Go one step further

- [Try the SDK and migrate an app](START-HERE.md)
- [Review one-file deployment and evidence](standalone/START-HERE.md)
- [Read the development history](standalone/PROGRESS.md)

## Earlier releases

Bless was the original project name. [The original README](ALPHA-README.md) and [first performance report](BENCHMARKS.md) describe version 0.1.0-alpha.1. Its archives, command names, test fixtures and protocol identifiers retain their historical names. Use `npm run create:legacy -- old-app` to exercise that version. Its original `npm run verify` command checks the source against the archived distribution and fails that identity check on a modified checkout. The [original verification](VERIFICATION.md) and [rerun on the frozen revision](standalone/VERIFICATION.md) are preserved.
