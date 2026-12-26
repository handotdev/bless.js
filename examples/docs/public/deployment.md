# Deployment

Choose a build for your app, deploy it and verify the result.

[Interactive guide](https://vesseljs.com/deployment) · [All guides](https://vesseljs.com/llms.txt)

## Choose how to deploy

If your app reads a request, saves a form or serves an API at runtime, use the regular server. It includes Node.js APIs and full routing support. Try the starter’s [Vercel](https://vesseljs.com/deployment#vercel) container or run the server on [Render](https://vesseljs.com/deployment#render) or [Railway](https://vesseljs.com/deployment#railway).

If you know every page and its data at build time, [export static files](https://vesseljs.com/deployment#export) for [Netlify](https://vesseljs.com/deployment#netlify) or [Cloudflare Pages](https://vesseljs.com/deployment#cloudflare-pages). React controls such as the starter’s star counter still work in the browser.

Use test data while Vessel is in alpha. [Compare build support](https://vesseljs.com/deployment#builds) if you use catch-all routes, redirects or custom error pages.

## Vercel

Push the starter to GitHub with `Dockerfile.vercel`, `.dockerignore`, `.vercelignore` and `package-lock.json`. In [Vercel](https://vercel.com/new), import the repository. Set Root Directory to the folder containing `package.json` and `Dockerfile.vercel`.

Use the [Container preset](https://vercel.com/docs/functions/runtimes/container). Leave build and output overrides off. Select Deploy, then open the deployed URL and click Add a star.

The starter runs the [regular server](https://vesseljs.com/deployment#part-2). Blood listens on port 80 by default. Node.js runs React, loaders, actions and API handlers. Set `VESSEL_ORIGIN` to your public HTTPS origin for form submissions. Keep runtime packages in `dependencies` and persistent data outside the container. If an older Dockerfile passes `--standalone`, replace it with the new starter file to use Node.js.

Give slow operations a deadline. The Container preset can keep a request open after the browser disconnects. Pass `AbortSignal.any([request.signal, AbortSignal.timeout(5000)])` to a fetch that should stop after five seconds. Vercel’s [request cancellation setting](https://vercel.com/docs/functions/functions-api-reference#cancel-requests) applies to its Node.js runtime.

Check `X-Bless-Cache` on the deployed URL. A protected preview can render a public page live because the proxy adds headers. Keep the privacy checks in place.

To deploy without Git, run the [Vercel CLI](https://vercel.com/docs/cli/deploying-from-cli) from the app root. A new project’s first deployment goes to production. Later runs create previews unless you add `--prod`.

```sh
npx vercel@latest deploy
```

If your starter still publishes static files, [check the older starter settings](https://vesseljs.com/deployment#older-starters).

## Render

Create a [Web Service](https://render.com/docs/web-services) and connect your GitHub repository. Select Node and use Node.js 22.24 or newer. Enter the commands below in the build and start fields. The build includes TypeScript from the starter’s development dependencies.

### Build command

```sh
npm ci --ignore-scripts --include=dev --include=optional && npm run build
```

### Start command

```sh
npm start -- --engine node --host 0.0.0.0
```

Select Deploy Web Service. Set `VESSEL_ORIGIN` to the assigned HTTPS origin, such as `https://my-app.onrender.com`, and redeploy. Open a dynamic route in a new tab and refresh it.

## Railway

In a new Railway project, choose Deploy from GitHub repo and select your app. Railpack installs the dependencies. Use Node.js 22.24 or newer and set the [build and start commands](https://docs.railway.com/builds/build-and-start-commands) in the service settings.

### Build command

```sh
npm run build
```

### Start command

```sh
npm start -- --engine node --host 0.0.0.0
```

After deployment, open [Public Networking](https://docs.railway.com/networking/public-networking) and select Generate Domain. Set `VESSEL_ORIGIN` to the resulting HTTPS origin and deploy the changes. If the domain returns a 502, check that the server listens on `0.0.0.0` and the port Railway supplies.

## Export a static site

Run this command in the app folder. Fixed pages without loaders export automatically. A page that reads request headers, handles form submissions or needs fresh data on each visit requires a server.

```sh
npm run export
```

Check for `dist/index.html` and `dist/_bless/`. Upload only `dist/`. Keep `dist/` and `.vessel/` out of Git. For a public loader or dynamic URL, [list the pages to prerender](https://vesseljs.com/deployment#prerender). The [dynamic city page](https://vesseljs.com/routing#part-2) needs a server because it uses the request query and sets a header.

## Netlify

Open [Netlify Drop](https://app.netlify.com/drop) and drag in the [exported folder](https://vesseljs.com/deployment#export). Open the assigned `.netlify.app` URL and try the theme switch.

To update the same site, run `npm run export` again. Open the project’s Deploys page and drop the new `dist` folder into the [manual deploy area](https://docs.netlify.com/deploy/create-deploys/#drag-and-drop).

## Cloudflare Pages

Run these commands from `my-app` after [exporting the starter](https://vesseljs.com/deployment#export). Choose a project name and production branch when Wrangler prompts you. Run the deploy command from that branch.

```sh
npx wrangler login
npx wrangler pages project create
npx wrangler pages deploy ./dist
```

Visit the `.pages.dev` URL. Repeat the last command after each export. If you later want Git integration, create a new Pages project. [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) projects can’t switch to Git.

## Compare build support

The regular server runs your app on Node.js with either HTTP engine. A static export writes files for a host to serve. A standalone build packages the app and its runtime in one executable.

| Routing | Server | Static | Standalone |
| --- | --- | --- | --- |
| [slug] | Yes | Listed paths | Yes |
| [...slug] | Yes | Listed paths | No |
| Redirects | Yes | At host | No |
| Trailing slash rules | Yes | At host | No |
| Custom error pages | Yes | HTML files | No |

Vessel is in alpha. Use test data and keep the server behind the host’s HTTPS proxy. Review the [server settings](https://vesseljs.com/deployment#part-3) before taking traffic.

## Serve public pages alongside live routes

Preview feature in source builds after `0.2.0-alpha.18`. On alpha.18, prerendering applies to [static export](https://vesseljs.com/deployment#prerender).

In the regular server build, add `export const prerender = true` to a public page. Use a literal boolean. For `app/posts/[slug]/page.tsx`, also export `generateStaticParams()` and return a list such as `[{ slug: "hello" }]`. Without the opt-in, the page stays dynamic even if it ships zero JavaScript.

Run `npm run build` and `npm start`. Anonymous visitors to `/posts/hello` get the generated HTML or navigation JSON. Other slugs still run `load()`. Use `npx vessel explain /posts/hello` to see both sizes. Rebuild and restart to refresh the public copy.

Treat the entire loader result as public, including fields absent from the HTML. Set `VESSEL_ORIGIN` for build-time requests. Keep actions, streams, timed caches and loaders that set response headers on live pages.

Only GET and HEAD requests to the exact public URL qualify. Cookies, authorization, custom identity headers, cache directives, ranges and query strings use the live path. On a built response, look for `X-Bless-Cache: prerender`. The server keeps `Cache-Control: private, no-store` on these pages.

Vessel ignores transport metadata that it already hides from loaders. A proxy can add `Forwarded`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Host`, `X-Forwarded-Port` and `X-Forwarded-Proto` without forcing a live render. Vessel never takes the public origin from those values. Fields such as `X-Forwarded-User` and `X-Forwarded-Client-Cert` still force a live render.

## Resume a public download

In the source preview after `0.2.0-alpha.18`, put a video in `public/clip.mp4`. Run `npm run build` and `npm start`. Both Blood and the direct Node adapter can serve a slice of the file.

Run `curl -sS -H 'Range: bytes=0-1023' http://localhost:3000/clip.mp4 -o clip.part -D -`. For a file larger than 1 KiB, expect `206 Partial Content` and a 1,024-byte body. To continue, send `Range: bytes=1024-` with the original ETag in `If-Range`. If the server returns 200, replace the earlier download with the complete response.

Look for `Accept-Ranges: bytes`. The regular server supports one byte range per request on public files without a precompressed copy. Your CDN or static host may handle ranges separately.

## Prerender pages and feeds

Use `npm run export` when the whole site can live in `dist/`. A static host has no live fallback for an unlisted path.

For a fixed page with a public loader, add `export const prerender = true`. Its result appears in the HTML. For a dynamic page, export `generateStaticParams()` and return an array with one object per path.

Use `{ slug: "blue-hour" }` for `[slug]` or `{ slug: ["guides", "routing"] }` for `[...slug]`. Each [catch-all entry](https://vesseljs.com/routing#catch-all) needs a non-empty array of segments. Exported pages start any interactive controls in place and use ordinary links between documents.

For a static feed, export `prerender = true` and a single GET in `app/rss.xml/route.ts`. Return a 200 response with only a Content-Type header. Set `VESSEL_ORIGIN` for build-time requests.

When paths wait on independent data fetches, try `npm run export -- --concurrency 4`. The default is one path at a time. Choose a limit from 1 to 16 that fits your data source. Vessel finishes each route before starting the next.

An export stops if `dist/` holds files that are new or edited since the last one. If a post-build step writes there, use `npm run export -- --force` in source builds after `0.2.0-alpha.18`. It replaces everything in `dist/`.

Configure redirects and trailing slash rules on the host. If you define `app/404.tsx` or `app/error.tsx`, serve the exported `404.html` or `500.html` with its matching HTTP status.

## Choose an engine

Run `npm run build` to create the private server build in `.vessel/build/`. Use `npm start` to serve it. For a hosted service, push the app and `package-lock.json` to GitHub and set the service root to the folder containing `package.json`.

Blood serves static files and [prerendered pages](https://vesseljs.com/deployment#mixed-pages) directly. It matches requests such as `/records/blue-hour` and sends live routes to a separate Node.js process that runs loaders and renders React. The production listener can replace a crashed renderer while continuing to serve files. Use a process manager to recover from repeated crashes or a stopped listener. Vessel bundles Blood for Apple silicon Macs and glibc Linux on ARM64 and x64. Blood is experimental. Keep it on a trusted network behind a mature proxy.

If the first request after a few idle seconds sometimes returns a 502 on Blood, [upgrade Vessel](https://vesseljs.com/start#upgrade) and restart the server. Starting in alpha.16, Blood manages the idle timeout on its connection to the renderer. Active request deadlines stay in place.

For the direct Node adapter, use `npm start -- --engine node`. Both listeners use the same build. There is no automatic switch. A running process keeps its own release when a new build succeeds. Start a new process to serve the update.

### Local production server

```sh
npm run build
npm start
```

## Server settings

Vessel reads the `PORT` environment variable supplied by your host. For example, `PORT=4000 npm start` listens on port 4000. The `--port` flag (or `-p`) overrides `PORT`. If the requested port is busy, startup fails. With neither option set, Vessel tries each port in order starting at 3000.

Ship `.vessel/build`, the project manifest, production dependencies and any files your loader reads itself. Make `.vessel` writable for local process state. If your app writes to a SQLite file, put it on persistent storage so replacing the container preserves the data.

If your app sees a local HTTP address behind an HTTPS proxy, set `VESSEL_ORIGIN` in the server environment and restart. Use the public origin, such as `https://records.example` or `https://records.example:8443`, without a path. The same setting works with Node, Blood and standalone executables.

Use `new URL(request.url).origin` in a loader or route handler to read that origin. For an absolute link, use `new URL('/orders', request.url)`. Vessel removes incoming `Forwarded`, `X-Forwarded-*` and `X-Real-IP` headers. Shared loaders receive no request headers, so use the URL there too.

Terminate TLS and validate the public hostname at the proxy. Forward the correct Host and strip untrusted forwarding headers.

## Deploy while people are using the app

Keep the previous build’s hashed assets available while old tabs are open. Start a new process, check a signed-in page, then switch traffic and drain the old process. Keep database changes compatible with both versions until you can retire the old one.

Let your proxy forward `X-Vessel-Build` and `Sec-Fetch-Dest`. When a link or an enhanced form reaches a different build, Vessel can open a fresh document so the page uses one copy of React. After a successful save, that document request is a GET. Vessel does not repeat the POST.

Test an upgrade and a rollback with an open tab. Save once, check the database, then try the same change again. Use a transaction with a revision check or a unique key to protect against retries by people or clients.

## Set upload and response limits

Vessel buffers up to 1 MiB per request by default. The server allows nine seconds for the first byte. Each nonempty response chunk renews the nine-second idle timeout. A stall produces a 504 before headers or an interrupted response after headers. Pass `request.signal` to upstream requests.

Set `VESSEL_MAX_BODY_BYTES`, `VESSEL_REQUEST_TIMEOUT_MS` and `VESSEL_STREAM_IDLE_TIMEOUT_MS` before starting dev or production. Blood allows smaller limits. With `--engine node`, raise the body limit to at most 64 MiB and either timeout to at most 3600000 ms. Each renderer reserves up to 64 MiB of incoming bodies in total.

The command below accepts 8 MiB and waits up to 30 seconds for the first byte. Check the proxy and hosting limits too. Standalone keeps its fixed defaults and a 60-second native ceiling.

```sh
VESSEL_MAX_BODY_BYTES=8388608 VESSEL_REQUEST_TIMEOUT_MS=30000 npm start -- --engine node
```

## Trace a production request

Use `VESSEL_ACCESS_LOG=json npm start` to write a JSON line to standard output when a renderer response closes. Filter for `vessel.request` events. Match the response’s `X-Vessel-Request-Id` to the log and to `requestId` in a loader, action or API handler context. Shared loader work has no individual ID.

Check `outcome` as well as `status`. A stream can start with 200 and then time out. Logs show the route pattern and timing and omit request parameters, query strings, headers, bodies and exception messages. A blocked output can drop lines. The next record reports the count in `dropped`.

The default is `off`. A proxy or native listener that serves a request directly needs separate logging. The standalone executable does not emit these records.

## Close a database pool

On the regular server, import `onShutdown` from `vessel-react/server`. Register `onShutdown(() => pool.end())` once where you create the pool, outside your request handler. Use the close method your driver provides. The function returned by `onShutdown` cancels registration.

When you stop the server, Vessel gives active requests time to finish. It then runs cleanup callbacks together for up to two seconds. A static export also runs its callbacks after rendering or failure. A forced process kill can skip cleanup, so commit each write before reporting success to the client.

In development, reuse the pool across module reloads. Shutdown callbacks run when the process stops. Editing a file does not close its pool.

## Keep live views in sync

A vote can reach one server while another holds a viewer’s open stream. Saving the vote to a shared database preserves it, but a local event emitter only wakes viewers on the server that received the vote.

Publish changes through a shared channel or have each server check a database revision while viewers are connected. Read the latest state on reconnect. Stop listening when `request.signal` aborts and release the shared subscription when the last viewer leaves.

Test by sending a write to one process and watching the other. Check that a retry has no extra effect and that reconnecting shows the most recent committed revision.

## Build one executable

The standalone build rejects catch-all routes, redirect rules, non-default `trailingSlash` settings, custom error pages, [multipart actions](https://vesseljs.com/data#uploads), [streaming pages](https://vesseljs.com/rendering#streaming) and [shutdown hooks](https://vesseljs.com/deployment#shutdown). If you use any of these, run `npm run build` and `npm start` with a [regular server](https://vesseljs.com/deployment#part-2).

The experimental executable packages Blood, V8, routes, browser code and public assets. Use Node.js and npm to build it. The target machine needs compatible system libraries and no Node installation.

Browser npm packages work as usual. Server packages must link into the executable and use supported APIs. For native Node addons or unsupported imports, run `npm run build` and `npm start`. Both regular listeners run your app in Node.js.

The first standalone build downloads and verifies the runtime for the selected target. Normal installs skip these downloads. To prepare for an offline Linux build, run `npx vessel runtime --target linux-x64` while connected, then build with `--standalone --target linux-x64 --offline` after installing dependencies.

Stop the server with Ctrl-C, then run these commands in `my-app`. For a different project name, use the path printed by the build. Keep secrets and writable data outside the executable.

Add `--target linux-arm64` or `--target linux-x64` to the build command to target a glibc Linux host. The Apple silicon build needs macOS and `codesign`.

```sh
npm run build -- --standalone
./dist/my-app --host 127.0.0.1 --port 3000
```

## Update an older starter

If `vercel.json` runs `npm run export`, the project will keep publishing static files. To switch to the container, create a fresh starter with `npx create-vessel-app@latest sample --no-install`. Copy its container and ignore files beside your app’s `package.json`. Remove the old static build and output settings, keep unrelated rules and choose the Container preset.

Check `scripts.export` in `package.json`. If it runs `vessel export`, you already have the current setup. If it runs `node scripts/export.mjs`, commit that file with your app. The older script supports only fixed pages without loaders.

For an older starter without an export command, such as 0.2.0-alpha.2, [download the static export files](https://vesseljs.com/vessel-static-export.zip). Unzip `scripts/export.mjs` and `vercel.json` beside `package.json`. Merge any existing Vercel settings. Add `"export": "node scripts/export.mjs"` inside `scripts` in `package.json` and commit the changes.
