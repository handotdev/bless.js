# Standalone JavaScript

Use `npm run build -- --standalone` from an app that has the normal Vessel build script. The builder uses the installed Node toolchain, TypeScript, esbuild and the app’s dependencies. The deployed program embeds the linked code, including production React and React DOM. The host supplies a JavaScript engine, HTTP and a small set of native APIs.

## How a request reaches React

1. The regular production build performs strict type checking, splits browser and server code, emits browser chunks and CSS, and resolves every route. The standalone step takes the same manifest. The in-memory browser input inventory is used for license notices and stays out of the published route manifest.
2. [bundle.mjs](../packages/blessjs/src/standalone/bundle.mjs) generates a script with the public route fields, the loader policy and literal imports for each layout, page and API handler. It links the TypeScript sources directly with esbuild 0.28.2 for ES2022. The output must be a single script with no external imports. The package resolver uses `module` then `main` and the `edge-light` and `production` export conditions alongside the normal import or require conditions.
3. On startup the script installs the host-backed Web APIs and React DOM’s edge renderer. App modules remain lazy. When Blood selects a route, the renderer loads its layout chain and page or its API handler. A shared dependency runs its module initializer once per JavaScript context. Loader results follow the same cache policy as the ordinary renderer.
4. The existing style plugin handles both graphs. The server receives the CSS module class map while browser assets contain the styles. The server graph links production React and selected compatibility modules. The compiler substitutes `process.env.NODE_ENV` with `"production"`. App settings such as `process.env.VESSEL_ORIGIN` come from the running process.

## Compatibility and evidence

Run `node --test standalone/tests/bundle.test.mjs` at the repository root. These tests execute the linked renderer in a fresh JavaScript realm with a small mock native bridge after deleting the test app. They exercise linking and request dispatch. Host networking, browser hydration and database persistence have separate end-to-end checks.

`node --test standalone/tests/bundle-cli.test.mjs` extracts the verified Vessel installer, builds an app and invokes the executable with an empty `PATH`. It also runs against the compact compiler when a local host exists. Three consecutive failed builds introduce a transitive Node-only package, a native addon and a TypeScript error. After each failure the original executable must remain byte-identical and answer `--version`. The repaired app must produce a new checksum and matching build report. A cross-build and a subsequent local rebuild must leave a runnable app. See the [runtime API matrix](WEB.md) and [production checks](production/README.md).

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

### Built-in imports in 0.2.0-alpha.2

The standalone compiler resolves a fixed set of Node module names to code inside the executable. Use `node:sqlite` explicitly. Other recognized built-ins also accept the bare name. The [compiler list](../packages/blessjs/src/standalone/compiler-inputs.mjs) and [implementations](../packages/blessjs/src/standalone/shims/) define the supported subset.

The following modules support named imports and selected default, namespace and literal CommonJS forms. For example, `import { Buffer } from "node:buffer"` and `require("buffer").Buffer` use the same implementation. Packages using a global `Buffer` work in the server realm. Browser code has separate dependencies.

| Module | Supported behavior |
| --- | --- |
| `buffer` | `Buffer`, `SlowBuffer`, `atob`, `btoa` and size constants. Includes UTF-8, hex, base64, base64url and JSON BLOBs. The implementation uses the pinned JavaScript package. |
| `path`, `path/posix` | POSIX paths, including join, normalize, resolve, relative, parse, format, basename, dirname and extname. No Windows path implementation. |
| `events` | `EventEmitter`, `once` and `listenerCount`. |
| `assert`, `assert/strict` | Assertions, equality, errors, throws and promise rejection checks. |
| `string_decoder`, `url` | `StringDecoder`, `URL` and `URLSearchParams`. |
| `util` | Formatting, inspection, inheritance, selected type predicates, callback and promise helpers, `TextEncoder` and `TextDecoder`. |
| `process` | Read-only environment lookups, PID, platform, architecture, working directory, high-resolution time and warning helpers. `nextTick` queues a microtask. Event-loop ordering can differ from Node. |

Use named ES imports for the following native and restricted operations.

| Module | Available surface |
| --- | --- |
| `node:crypto` | `randomUUID()`, `getRandomValues`, the corresponding `webcrypto` subset and synchronous `randomBytes(size)` returning a Buffer, at most 65,536 bytes. |
| `node:fs` | `mkdirSync(path, { recursive: true, mode? })`. |
| `node:fs/promises` | `readFile("lib/records.json", "utf8")` in project code under the rules below. |
| `node:sqlite` | `DatabaseSync(path, {timeout?})`, `isOpen`, `isTransaction`, `exec`, `prepare`, `all`, `get`, `run` and `close`. Keep explicit transactions synchronous. See [database behavior](production/OPERATIONS.md#sqlite). |
| `node:timers/promises` | `setTimeout(ms, value, { signal })`. |

The [catalog fixture](production/portable/lib/catalog.server.ts) uses 14 pinned direct dependencies, including Hono, Zod, Valibot, UUID, Nano ID, cookie helpers, MIME types and route matching. [Browser checks](production/evidence/checks/darwin-arm64/browser.json) compared the data and interactive result with Node. [The reading list](examples/drizzle/README.md) uses Drizzle's SQLite schema definitions with direct package imports. These checks cover the API calls exercised by those apps. Run your own dependency graph through a build and a request on the intended target.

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

Check the package’s portable export or pass the necessary value into it from the app. For a variable path, use a finite map of literal imports. If the package requires Node, use `vessel build` followed by `vessel start --engine node`. The standalone command never silently falls back. The compiler rejects known unsupported imports such as `node:child_process` and `node:net`. Computed properties, aliased globals, conditional runtime branches and argument semantics still require tests. Top-level await is outside the single-script format.

The linker records byte contributions from esbuild’s output metadata. These are uncompressed JavaScript contributions. The bootstrap, legal comments, wrappers and embedded text can make the actual size differ from their sum. The notices inventory collects package name, version, license field and available license, copying and notice files. Package owners remain responsible for checking redistribution rights.
