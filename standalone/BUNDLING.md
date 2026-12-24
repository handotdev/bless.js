# Standalone JavaScript

Use `npm run build -- --standalone` from an app that has the normal Vessel build script. The builder uses the installed Node toolchain, TypeScript, esbuild and the app’s dependencies. The deployed program embeds the linked code, including production React and React DOM. The host supplies a JavaScript engine, HTTP and a small set of native APIs.

## How a request reaches React

1. The regular production build performs strict type checking, splits browser and server code, emits browser chunks and CSS, and resolves every route. The standalone step takes the same manifest. The in-memory browser input inventory is used for license notices and stays out of the published route manifest.
2. [bundle.mjs](../packages/blessjs/src/standalone/bundle.mjs) generates a script with the public route fields, the loader policy and literal imports for each layout, page and API handler. It links the TypeScript sources directly with esbuild 0.28.2 for ES2022. The output must be a single script with no external imports. The package resolver uses `module` then `main` and the `edge-light` and `production` export conditions alongside the normal import or require conditions.
3. On startup the script installs the host-backed Web APIs and React DOM’s edge renderer. App modules remain lazy. When Blood selects a route, the renderer loads its layout chain and page or its API handler. A shared dependency runs its module initializer once per JavaScript context. Loader results follow the same cache policy as the ordinary renderer.
4. The existing style plugin handles both graphs. The server receives the CSS module class map while browser assets contain the styles. The server graph uses production React without a browser polyfill for Node. Only `process.env.NODE_ENV` is substituted by the compiler. App settings such as `process.env.VESSEL_ORIGIN` come from the running process.

## Compatibility and evidence

Run `node --test standalone/tests/bundle.test.mjs` at the repository root. These tests execute the linked renderer in a fresh JavaScript realm with a small mock native bridge after deleting the test app. They exercise linking and request dispatch. Host networking, browser hydration and database persistence have separate end-to-end checks.

With a native host installed, `node --test standalone/tests/bundle-cli.test.mjs` builds a real release and invokes it with an empty `PATH`. Three consecutive failed builds introduce a transitive Node-only package, a native addon and a TypeScript error. After each failure the original executable must remain byte-identical and answer `--version`. The repaired app must produce a new checksum and matching build report. The [runtime API matrix](WEB.md) and [production measurements](bench/README.md) cover the remaining checks.

| Use | Scope of the check |
| --- | --- |
| React, TSX, layouts, hooks and CSS modules | The strict TypeScript fixture renders its nested layouts in order. The HTML class matches the emitted CSS. A navigation requests fresh loader data and an API route accesses the same module instance. |
| npm and conditional exports | The loader lazily imports a formatter that uses `jsesc` 3.1.0. An ESM export selects the portable branch of a test package whose Node branch would fail. It imports CommonJS which requires JSON. The result includes escaped Unicode from the actual package. |
| Server-only values | The test checks every browser asset for private markers. A direct browser import of a `.server.ts` file fails the build. Invalid TypeScript also fails. A compiler environment sentinel never appears in the script. |
| Browser dependencies | `standalone/tests/fixture` loads `ms` 2.1.3 on a button click. The production linker includes the browser package inventory, including `scheduler`, in the notices. |
| Web APIs | The renderer test exercises request headers, HTML, JSON and API responses. The Web API bridge and its limitations live in [the runtime sources](../packages/blessjs/src/standalone/). Linking alone cannot verify an external network or database operation. |
| Literal data | The fixture reads UTF-8 text through an aliased `node:fs/promises` import with spaces and Unicode in its path. Another file in that directory stays out. Missing files, symlinks, invalid encoding, oversized inputs and variable paths fail. |
| Dynamic modules and addons | Literal `import()` and direct literal CommonJS `require()` calls link into the script. Variable module paths, `require.resolve`, `module.require`, `import.meta.url` and `.node` addons fail. |
| Node packages | A fixture whose transitive dependency requires `node:child_process` fails with the page, intermediate file and package. Replacing that dependency with a portable implementation restores a working render. |

### Reading an npm dependency's cost

The [label maker](examples/label-maker/README.md#how-the-import-affects-the-file) uses Zod 4.6.0 in its loader and API. In this app, changing `import { z } from "zod"` to `import * as z from "zod"` preserved the schema and reduced the Mac executable by 364,032 bytes. Look at `inputs` in `.vessel/build/standalone.json` in Vessel (`.bless` in the compact experiment) to find the package and locale files contributing to the server script. Compare the full file and browser hashes separately. All four [tested imports](evidence/label-imports-final.json) left the nine browser files unchanged.

### Narrow built-in imports

Use named ES imports. Both `node:` and bare specifiers resolve for names recognized as Node built-ins. Use `node:sqlite` explicitly. An unsupported export, namespace or default import, or a CommonJS require of a built-in is rejected. The shop and test apps are real consumers of this list. Compiling those apps establishes which imports link. Verify native behavior separately on the intended target.

| Module | Available surface |
| --- | --- |
| `node:crypto` | `randomUUID()`, synchronous `randomBytes(size)` up to 65,536 bytes with hex or UTF-8 string conversion |
| `node:fs` | `mkdirSync(path, { recursive: true, mode? })` |
| `node:fs/promises` | `readFile("lib/records.json", "utf8")` from project code, subject to the rules below |
| `node:path` | `dirname(path)` for POSIX paths |
| `node:sqlite` | `DatabaseSync(path, {timeout?})`, `exec`, `prepare`, `all`, `get`, `run`, `close` |
| `node:timers/promises` | `setTimeout(ms, value, {signal})` |

### Including a text file

Use a direct named import and two literal strings.

```ts
import { readFile } from "node:fs/promises"

export async function load() {
  const source = await readFile("lib/records.json", "utf8")
  return JSON.parse(source)
}
```

The path is relative to the project root. A leading `./` is optional. Files must live under `app/`, `lib/`, `public/`, `content/` or `data/`. Accepted extensions are `json`, `txt`, `csv`, `md`, `css`, `ts`, `tsx`, `js`, `jsx` and `svg`. Each file must be regular, valid UTF-8 and at most 4 MiB. Parent traversal, hidden path components, symlinks, `node_modules` and dynamic paths are rejected. The compiler accepts `utf8` or `utf-8`. The data is fixed at build time and identified by `kind: "text"` in the input inventory. Changing a file requires a rebuild.

Anyone with the executable can inspect these bytes. Do not include secrets. A file under `public/` is also a web asset. Use environment variables for private deployment settings and a writable data directory for mutable state. The import checks help detect compatibility issues. They cannot sandbox untrusted packages.

## Diagnosing an incompatible package

A typical failure identifies the full path into a package.

```text
app/page.tsx → lib/reader.server.ts → node_modules/incompatible/index.js:1:20 — Unsupported Node import "node:child_process". Use a Web API or a portable package.
```

Check the package’s portable export or pass the necessary value into it from the app. For a variable path, use a finite map of literal imports. If the package requires Node, use `vessel build` followed by `vessel start --engine node`. The standalone command never silently falls back. The compiler rejects common unsupported uses such as `process.cwd()` and `Buffer.from`. Computed properties, aliased globals, conditional runtime branches and argument semantics still require tests. Top-level await is outside the single-script format.

The linker records byte contributions from esbuild’s output metadata. These are uncompressed JavaScript contributions. The bootstrap, legal comments, wrappers and embedded text can make the actual size differ from their sum. The notices inventory collects package name, version, license field and available license, copying and notice files. Package owners remain responsible for checking redistribution rights.

The Mintlify Index `context` lookup failed at DNS resolution during this implementation. The fallback was the repository’s pinned esbuild type definitions, installed package exports and source, the existing Vessel browser and server compiler, and executable probes above.
