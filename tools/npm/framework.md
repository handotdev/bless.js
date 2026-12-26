# Vessel

Vessel is a React framework built with Blood. Use one file-based router and write server loaders alongside interactive TypeScript components.

## Start a project

Use a patched Node.js release (22.24.0 or newer) and npm 10+.

```sh
npx create-vessel-app@latest my-app
cd my-app
npm run dev
```

The dev server opens your app once it is listening. Use `npm run dev -- --no-open` to skip the browser. Run `npx vessel --help` inside the app to see the available commands. For plain terminal output set `NO_COLOR=1`.

Use **Copy error** in the development dialog to copy the details, or copy just the file location with the icon beside it. Press `Esc` to minimize the dialog and select the error count to reopen it. Save your fix to retry.

The dev terminal shows the failing step and source location when available. For the first line of an exception message, run `npm run dev -- --debug` in a private terminal. These messages can contain secrets. Restart without the flag before sharing logs.

## Choose a port

By default, `vessel dev` and `vessel start` try 3000, then 3001, 3002 and so on until a port is free. Both print the URL in your terminal.

Use `npx vessel dev --port 4000` or `PORT=4000 npx vessel start` to request a specific port. The `--port` flag (or `-p`) overrides the `PORT` environment variable. Vessel exits with an error if the requested port is busy. Use `--port 0` or `PORT=0` to let the operating system choose a free port.

## Add a page

Save this as `app/hello/[name]/page.tsx`, then visit `/hello/Emi`.

```tsx
import { Link, type LoadContext, type PageProps } from "vessel-react"

export function load({ params }: LoadContext<"name">) {
  return { name: params.name }
}

export default function Page({ data }: PageProps<typeof load>) {
  return <main><h1>Hello, {data.name}</h1><Link href="/">Home</Link></main>
}
```

Treat the return value of `load` as visible to the requesting browser. Keep credentials and private fields on the server.

## Save a preference with a form

Paste this into `app/preferences/page.tsx`. It reads a cookie and saves a setting with the same URL and a single React file.

```tsx
import type { ActionContext, LoadContext, PageProps } from "vessel-react"

export function load({ request }: LoadContext) {
  const cookies = request.headers.get("cookie") ?? ""
  return { view: /(?:^|;\s*)view=list(?:;|$)/.test(cookies) ? "list" : "grid" }
}

export function action({ formData, headers, request }: ActionContext) {
  const values = formData.getAll("view")
  const view = values[0]
  if (values.length !== 1 || (view !== "list" && view !== "grid")) {
    return { error: "Choose grid or list." }
  }
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : ""
  headers.append("Set-Cookie", `view=${view}; HttpOnly; Path=/; SameSite=Lax${secure}`)
}

export default function Page({ data, actionData }: PageProps<typeof load, typeof action>) {
  return (
    <main>
      <h1>Current view: {data.view}</h1>
      <form method="post">
        <button name="view" value="grid">Use grid</button>
        <button name="view" value="list">Use list</button>
        {actionData && <p role="alert">{actionData.error}</p>}
      </form>
    </main>
  )
}
```

Both `load` and `action` run on the server. The browser handles this page even with JavaScript disabled. Success redirects with 303, so reloading reads the page again. A validation result with a nonempty `error` string renders the same page with status 422 and typed `actionData`. A custom redirect must stay on the same origin.

By default, use a URL-encoded POST and read `formData` as a `URLSearchParams`. Forms allow 4,096 fields and a 1 MiB request by default. Handle JSON in `route.ts`. Check who is allowed to perform each operation and validate all inputs. Each action needs a same-origin `Origin` header or, when absent, a matching `Referer`. Actions require a server and cannot be statically exported.

On a fully hydrated page, same-page forms also expose `pending` and preserve React state. An enhanced success with no response headers can send the fresh loader result in the POST response. Cookie changes and explicit redirects still go through the browser.

## Read a file in a page action

Use `export const multipart = true` in a page with an action. `MultipartActionContext` provides a standard `FormData` for both multipart and URL-encoded submissions. Use `getAll()` for repeated fields or multiple files. Each value is a string or a `File`. This example counts words without storing the file.

```tsx
import type { LoadContext, MultipartActionContext, PageProps } from "vessel-react"

export const multipart = true

export function load({ request }: LoadContext) {
  return { words: new URL(request.url).searchParams.get("words") }
}

export async function action({ formData, headers }: MultipartActionContext) {
  const file = formData.get("note")
  if (!(file instanceof File) || !file.size || file.size > 65536)
    return { error: "Choose a nonempty text file up to 64 KiB." }
  const words = (await file.text()).match(/\S+/gu)?.length ?? 0
  headers.set("location", "?words=" + words)
}

export default function Page({ data, actionData, pending }: PageProps<typeof load, typeof action>) {
  return <main>
    <form method="post" encType="multipart/form-data">
      <label>Note <input type="file" name="note" accept="text/plain" /></label>
      <button disabled={pending}>{pending ? "Reading" : "Count words"}</button>
      {actionData && <p role="alert">{actionData.error}</p>}
    </form>
    {data.words !== null && <p>Words: {data.words}</p>}
  </main>
}
```

Check permissions and validate file contents before saving. Treat filenames and MIME types as user input. Keep private uploads outside `public/`. Use the regular server for multipart actions. In an API handler, use `await request.formData()` and apply your own origin and authorization checks.

On a hydrated page, an enhanced form warns you before sending files whose combined size reaches the body limit. Leave room for text fields, filenames and multipart boundaries. The server enforces the full encoded size even when JavaScript is off.

## Prerender public pages

Serve public pages and a live app from the same build. Add `export const prerender = true` to a public page. For a dynamic page, also list the paths to build. Add these exports to `app/hello/[name]/page.tsx` from the first example.

```ts
export const prerender = true

export function generateStaticParams() {
  return [{ name: "Emi" }, { name: "Han" }]
}
```

Run `npm run build` and `npm start`. Blood can serve `/hello/Emi` and `/hello/Han` as HTML or navigation JSON without waking React. Other names still run `load()` at request time. For a catch-all such as `app/docs/[...slug]/page.tsx`, use `LoadContext<never, "slug">` and return records such as `{ slug: ["guides", "routing"] }`.

Only opt in when every visitor may read the entire loader result. Navigation JSON can include fields omitted from the HTML, even on a page that sends zero browser JavaScript. Set `VESSEL_ORIGIN` for build-time requests. Avoid side effects and per-visitor content. Pages with actions, streaming, timed caches or loader response headers must stay dynamic.

Vessel uses the built files for anonymous GET and HEAD requests to the exact URL. Cookies, credentials, custom identity headers, cache directives, ranges and query strings take the live path. Rebuild and restart to refresh the public copy. Development stays live. `generateStaticParams()` alone keeps a regular server page dynamic.

Vessel ignores transport metadata that it already hides from loaders. A proxy can add `Forwarded`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Host`, `X-Forwarded-Port` and `X-Forwarded-Proto` without forcing a live render. Vessel never takes the public origin from those values. Fields such as `X-Forwarded-User` and `X-Forwarded-Client-Cert` still force a live render.

Run `npx vessel explain /hello/Emi` after building to see both file sizes. On a running server, `curl -i http://localhost:3000/hello/Emi` shows `X-Bless-Cache: prerender`. Retry with `-H 'Cookie: session=test'` to see the live response. Both adapters use `Cache-Control: private, no-store` for page responses. Never publish `.vessel/build` as a static folder.

## Export the entire site

Run `npx vessel export` to write a static site to `dist/`. Fixed pages without loaders export automatically. Public loaders need `prerender = true` or a path list. Unlisted paths have no server fallback on a static host. For a static feed, opt in with `export const prerender = true` in a GET-only `route.ts` that returns status 200. Use the server for private data, response headers and writes.

By default, Vessel renders one path at a time. If independent loaders spend time waiting for data, try `npx vessel export --concurrency 4`. Choose a limit from 1 to 16 that fits your data source. The limit applies to generated paths within each route. Vessel finishes that route before starting another.

Add `app/404.tsx` and `app/error.tsx` to render failures with `ErrorPageProps`. Set `redirects` and `trailingSlash` in `vessel.config.json` for server routing. Static hosts handle these HTTP rules and the status codes for `404.html` and `500.html`. Custom errors, catch-all routes and routing configuration require the regular server or a static export.

## Resume public downloads

For a file such as `public/clip.mp4`, the regular production server advertises `Accept-Ranges: bytes` and a strong ETag. Send one `Range` on GET. To continue a download, send the original ETag in `If-Range`. Append only a 206 response with the expected offset. A 200 response contains the whole file. Files with a precompressed copy use a weak ETag and whole responses.

## Deploy a full-stack app

Use `npm run build` and `npm start`. Blood handles HTTP on Apple silicon and glibc Linux on ARM64 and x64. In production, Blood usually manages one Node.js renderer for React, loaders, actions and API handlers. It can serve public files and prerendered responses while replacing a crashed renderer. Use an external process manager to restart a failed listener or a server that stops after repeated renderer exits. To listen directly with Node, run `npm start -- --engine node`. Both listeners use the same build and support the same Node packages.

Ship `.vessel/build`, `package.json`, the installed production dependencies and any files your code opens at runtime. Make `.vessel` writable. Keep server packages in `dependencies`. Install native addons for the target OS, CPU and Node version. The starter Dockerfile disables package installation scripts, so add an explicit build step for any trusted driver that requires one.

Keep sessions and writes in persistent storage. When one replica accepts a write and another serves a live view, a local event emitter can only notify the first replica. Publish changes through a shared channel or have each replica check a revision in the database. On reconnect, read the current state and release subscriptions on `request.signal` abort.

## Pages that need no browser JavaScript

A simple page like this ships HTML and any imported styles on a direct production visit.
Import a stylesheet in a page or layout with `import './style.css'` or a package export such as `import '@acme/theme/base.css'`. Use `import styles from './card.module.css'` for scoped class names. Keep the `.css` extension in package imports.

```tsx
export default function Page() {
  return <main><h1>Hello</h1><a href="/about">About</a></main>
}
```

Vessel checks the page, its layouts and the modules they import. Ordinary HTML forms, plain CSS, simple expressions over loader data and verified React display components can ship as HTML. There is no page bundle, hydration snapshot or router on that direct visit.

To add an independent control, put it alone inside an existing container. This entire example goes in one page.

```tsx
import { useState } from "react"
import { useHydrated } from "vessel-react"

function Vote() {
  const ready = useHydrated()
  const [count, setCount] = useState(0)
  return <button disabled={!ready} onClick={() => setCount(count + 1)}>Votes {count}</button>
}

export default function Article() {
  return <article><h1>Field notes</h1><aside><Vote /></aside></article>
}
```

On a direct visit React hydrates the button in place. The article stays HTML. React and React DOM are still required for the button. Shared state, custom JSX runtimes, event handlers in the page or unknown dependencies keep full hydration. Add `"use client"` at the top of the page to explicitly keep full hydration.

`useHydrated()` returns false in the HTML and during hydration, then true once the component can handle input. Use it for controls that require client code, including editable fields with autosave. For a form that only works with JavaScript, disable its entire `fieldset` until ready. Native links and server action forms can work immediately. Keep those enabled.

Use `npm run explain -- /preferences` after a build. A mixed app keeps its page modules for smooth navigation from an interactive route. Development always includes React Refresh. To enforce a limit, put the following in `vessel.config.json` and rebuild.

```json
{
  "maxInitialJsBytes": { "*": 100000, "/preferences": 0 }
}
```

Use an exact route pattern such as `/records/[slug]` or a single number for every page. Vessel counts the initial external JavaScript response bodies with gzip accepted. Inline data, HTML, styles, later navigation requests and lazy imports are separate.

## Standalone runtime

This alpha can package a Blood server, V8 and your app into one executable. It supports a subset of Node APIs. Test with trusted apps before deploying. The standard build, development and static export need no standalone download.

Browser npm packages work as usual. Server packages must link into the executable and use supported APIs. For a native Node addon or an unsupported import, use `npm run build` and `npm start`. You can keep the default listener.

```sh
npm run build -- --standalone
```

The first build retrieves only the selected host through npm. Vessel checks the archive and native files and caches the host outside your project. To prepare a Linux target before going offline, run these from the app directory.

```sh
./node_modules/.bin/vessel runtime --target linux-x64
npm run build -- --standalone --target linux-x64 --offline
```

The other targets are `linux-arm64` and `darwin-arm64`. Build for macOS on a Mac with `codesign`. Omit `--target` to use the current machine. Set `VESSEL_RUNTIME_CACHE` to share a persistent cache between build jobs. The default is `$XDG_CACHE_HOME/vessel/runtimes` or `~/.cache/vessel/runtimes`. The executable needs neither the cache nor npm to serve requests.

See [Vessel](https://vesseljs.com) for more.

## Stream slower data with Suspense

Set `export const stream = true` on a page to send the shell while independent reads finish. Await authentication, critical data, redirects and status decisions in `load()` first. Return a promise as a top-level field for each slower value. In this example a delay stands in for a database query.

```tsx
import { Suspense, use } from "react"
import { setTimeout as wait } from "node:timers/promises"
import type { LoadContext, PageProps } from "vessel-react"

export const stream = true

export function load({ request }: LoadContext) {
  const book = wait(600, "Moonrise", { signal: request.signal })
  return { title: "Reading list", book }
}

function Pick({ book }: { book: Promise<string> }) {
  return <p>{use(book)}</p>
}

export default function Page({ data }: PageProps<typeof load>) {
  return <main>
    <h1>{data.title}</h1>
    <Suspense fallback={<p>Finding a book…</p>}>
      <Pick book={data.book} />
    </Suspense>
  </main>
}
```

The first visit streams HTML. React uses inline scripts to reveal completed sections. The regular client hydrates when the document finishes. A link navigation waits for one complete JSON snapshot. Each resolved value must be public JSON data. Nested promises and deferred fields with a shared `cache` policy are unsupported. Avoid returning work that the page never uses.

Pass `request.signal` to cancellable reads. Catch expected failures inside the deferred task to render a useful fallback. A failure before the first byte can use your error page. Later failures interrupt the response. Check `npm run explain -- /` for the request trace. If you set a Content Security Policy, the loader receives a fresh `nonce` for an uncached streamed document. Allow that nonce and your external modules in the script policy.

Use the regular server for streaming. Static export and standalone builds reject streaming pages. Leave the option off on pages that need to work with JavaScript disabled. Some hosting providers buffer HTML, so check the first chunk on the deployed URL.

## Uploads and response deadlines

`vessel dev` and `vessel start` read these environment variables at startup. Values are positive whole numbers. Blood supports the defaults or smaller values. Use the same build with `--engine node` to raise a limit.

| Variable | Default | Maximum with direct Node |
| --- | ---: | ---: |
| `VESSEL_MAX_BODY_BYTES` | 1048576 | 67108864 |
| `VESSEL_REQUEST_TIMEOUT_MS` | 9000 | 3600000 |
| `VESSEL_STREAM_IDLE_TIMEOUT_MS` | 9000 | 3600000 |

```sh
VESSEL_MAX_BODY_BYTES=8388608 VESSEL_REQUEST_TIMEOUT_MS=30000 npm start -- --engine node
```

Bodies are buffered. Vessel rejects requests over the limit with 413. When a listener or proxy closes early, a client still uploading can see a connection error instead. Each renderer reserves up to 64 MiB of incoming bodies across requests. An unknown length reserves the per-request maximum. If the budget is busy, the server returns 503. For large files, upload directly to object storage.

The response deadline runs until the first byte. A stalled handler receives an abort on `request.signal` and the client gets 504. Return a `Response` with a byte stream for live updates. Each nonempty chunk refreshes the idle deadline. After headers are sent, an idle stream closes without a second HTTP status. Pass the signal to upstream work, stop producers on cancellation and check your host's timeouts and buffering.

The standalone executable keeps its fixed 1 MiB, nine-second first-byte and idle limits, plus a 60-second native ceiling. It ignores these server settings.

## Trace a production request

Run `VESSEL_ACCESS_LOG=json npm start` for one JSON line on standard output when a renderer response closes. The default is `off`. Filter for `event` equal to `vessel.request`. Other terminal messages and application logs can share the stream.

Match the response's `X-Vessel-Request-Id` with `requestId` in the log. The same ID is available in the loader or action context and the second argument of an API handler. Shared loader work has no individual request ID. Incoming IDs are ignored.

Check `outcome` alongside `status`. A response can start with 200 and then time out, disconnect or fail while streaming. A `complete` record describes the renderer finishing its response. Check the final event at the client for end-to-end delivery. Compare `durationMs` with `handlerMs` to see how long a stream stayed open after its handler ran.

The log uses route patterns such as `/orders/[id]` and omits query strings, parameter values, headers, request bodies, loader results and exception messages. If the output is backed up, the next record reports how many lines were `dropped`. Requests handled entirely by the native listener or a proxy need their own ingress logs. The standalone executable does not emit these records.

## Close a database pool

Import `onShutdown` from `vessel-react/server` in a server-only module. Register the cleanup once when you open the pool. For drivers with an asynchronous `end()` method, use `onShutdown(() => pool.end())`. The returned function cancels registration. Reuse the pool across requests and development reloads.

On SIGTERM or SIGINT the regular server stops accepting new connections and gives active responses time to finish. It then runs registered callbacks concurrently for up to two seconds. Static export runs the same cleanup on completion or failure. A forced process kill can skip callbacks. Always commit a write before reporting success. Standalone builds do not provide this hook.

## Before you deploy

- Keep hashed assets from the previous release available to open tabs. Forward `X-Vessel-Build` and `Sec-Fetch-Dest` through your proxy. When a deployment changes the browser code, Vessel can fetch a fresh document after a save without resubmitting the form. [Rehearse an upgrade and rollback](https://vesseljs.com/deployment#rollout) with a backward-compatible database migration.
- Keep the dev server local. Serve only `dist/` for static sites. Keep credentials, logs and private data outside public assets and build outputs.
- Treat every field returned by a page loader as visible to the browser. Check permissions on the server for each request. Protect cookie-based writes against CSRF and never share a public cache entry across signed-in users.
- Behind a proxy, set `VESSEL_ORIGIN=https://shop.example` in the server environment and restart. Use your public hostname and include the port if it is nonstandard. Leave out paths. Build absolute links with `new URL("/orders", request.url)` in loaders and route handlers. Vessel strips incoming forwarding headers.
- Terminate TLS at the proxy and validate the hostname there. Keep Blood and standalone listeners on a trusted network.
- Set a referrer policy and test a content security policy for your app at the proxy. Check the [deployment guide](https://vesseljs.com/deployment) before exposing a service.

## Server and browser code

Keep private modules in a `.server/` directory or name them `*.server.ts`. Import them only from a server loader, action or route handler. Read private environment variables there. A public icon named `server.svg` is fine. A file named `keys.server.svg` uses the private marker and stays out of `public/`.

You can import a loader helper and a type together, as in `import { read, type Row } from '../lib/store.server'`. If you only need the type, use `import type { Row } from '../lib/store.server'`.

Read `import.meta.env.DEV` or `import.meta.env.PROD` for a boolean. Both `import.meta.env.MODE` and `process.env.NODE_ENV` give you `"development"` during dev and `"production"` in a build. Use the fields directly. Vessel replaces these expressions at compile time and never creates a browser environment object. The compiler cannot identify arbitrary secrets written as plain text.

Only opt a loader into caching when its result is public. Anonymous GETs can share a result. Cookies, authorization, custom headers and HEAD requests bypass sharing. Page responses and personalized APIs stay private even if the application supplies a CDN cache override. Treat the full return values of loaders and validation errors as public to the requesting browser.
