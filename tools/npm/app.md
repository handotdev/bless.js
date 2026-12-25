# Your Vessel app

Run `npm run dev`. Vessel prints the local URL and opens it in your browser when the server is ready. Click **Add a star** twice. In `app/page.tsx`, change `"Hello"` to `"Welcome"` and save. The greeting should change with both stars still visible.

## Deploy to Vercel

Commit your app with `Dockerfile.vercel`, `.dockerignore`, `.vercelignore` and `package-lock.json`. Import the repository in [Vercel](https://vercel.com/new). Set **Root Directory** to the folder containing `package.json`. Use the **Container** preset, leave the build and output overrides off, and select **Deploy**.

The container runs the regular `npm run build` and `vessel start` server. Blood handles HTTP. Node.js runs React, loaders, actions and API routes with your production dependencies. The container serves on port 80 by default. Use Vercel environment variables for secrets and external storage for persistent data.

The [Vercel Container runtime](https://vercel.com/docs/functions/runtimes/container) is in beta. Set `VESSEL_ORIGIN` to your public HTTPS origin for same-origin forms. Keep packages imported at runtime in `dependencies`. The image includes the build and production dependencies. Copy any other files your app reads at runtime into the final stage.

## Export a static site

Run `npm run export` locally to inspect `dist/index.html` or upload `dist/` to a static host. Keep `dist/` and `.vessel/` out of Git. The files in `public/` are assets such as icons.

The starter runs `vessel export`. Fixed pages without loaders export automatically. On a fixed page with a public loader, add `export const prerender = true`. Use a [Vessel server](https://vesseljs.com/deployment#render) for per-request data, cookies and writes.

## Add your first dynamic route

Save this as `app/hello/[name]/page.tsx` and open `/hello/Emi`.

```tsx
import { Link, type LoadContext, type PageProps } from "vessel-react"

export function load({ params }: LoadContext<"name">) {
  return { name: params.name }
}

export default function Page({ data }: PageProps<typeof load>) {
  return <main><h1>Hello, {data.name}</h1><Link href="/">Home</Link></main>
}
```

`load` runs on the server. The browser receives the return value, so leave out secrets. Put private imports in `*.server.ts` and use them only from loaders, path generators or API handlers.

To prerender the example, add this to the same file and run `npm run export`. Open `dist/hello/Emi/index.html` to inspect the result.

```ts
export function generateStaticParams() {
  return [{ name: "Emi" }, { name: "Han" }]
}
```

For `app/docs/[...slug]/page.tsx`, use `LoadContext<never, "slug">` and return entries such as `{ slug: ["guides", "routing"] }`. A catch-all captures one or more segments. A literal or single parameter takes precedence at the same position.

Only the listed paths are exported. The HTML contains public loader results and hydrates without an extra request. Set `VESSEL_ORIGIN` to your public origin when generating absolute URLs. A static feed such as `app/rss.xml/route.ts` can export `prerender = true` and a single GET returning status 200 with only a Content-Type header.

Vessel renders one path at a time by default. If each path fetches independent data, try `npm run export -- --concurrency 4` to render up to four paths per route at once. Choose a number from 1 to 16 that your data source can handle.

## Customize routing

Add `app/404.tsx` for missing pages and `app/error.tsx` for unexpected failures. Both export a default component with `ErrorPageProps` and receive `data.status`, `data.title` and `data.detail` inside the root layout. Omit `load` on these pages.

Add `vessel.config.json` at the app root to configure the server. The first matching redirect wins, keeps the query string and sends 307 by default or 308 with `permanent: true`. The slash policy accepts `"always"`, `"never"` or the default `"ignore"`.

```json
{
  "redirects": [{ "source": "/hi/[name]", "destination": "/hello/[name]" }],
  "trailingSlash": "never"
}
```

On a static host, configure redirects, slash rules and the status codes for `404.html` and `500.html` there. The standalone executable currently lacks custom error pages, catch-all routes and routing configuration.

## Commands

| Goal | Command |
| --- | --- |
| Develop without opening the browser | `npm run dev -- --no-open` |
| Develop on a specific port | `npm run dev -- --port 4000` |
| Check TypeScript | `npm run check` |
| Inspect a route | `npm run explain -- /hello/Emi` |
| Export static pages to `dist/` | `npm run export` |
| Build in `.vessel/build/` and serve | `npm run build && npm start` |
| Serve a build on a specific port | `PORT=4000 npm start` |
| Create an experimental executable | `npm run build -- --standalone` |

By default, `npm run dev` and `npm start` try port 3000, then 3001, 3002 and so on until one is free. Both print the URL. The `--port` flag (or `-p`) overrides the `PORT` environment variable. If the requested port is busy, Vessel exits with an error. Set the port to `0` to let the operating system choose.

In development, choose **Copy error** in the error dialog to copy the details. Press `Esc` to minimize it and select the error count to reopen it. Save your fix to retry.

The dev terminal shows the failing step and source location when available. To include private exception messages, run `npm run dev -- --debug`. These can contain secrets. Keep the terminal private and restart without the flag when done.

Commit the lockfile. On another machine, run `npm ci --ignore-scripts --include=dev --include=optional` using a patched Node.js release (22.24.0 or newer) and npm 10+. Blood is bundled for Apple silicon and glibc Linux on ARM64 and x64. To use the direct Node renderer run `npm run dev -- --engine node` or `npm start -- --engine node`.

The standalone executable embeds V8 and supports a subset of Node APIs. Use the ordinary build for apps that depend on native Node addons.

## Before you deploy

- Keep the dev server local. Serve only `dist/` for static sites. Keep credentials, logs and private data outside public assets and build outputs.
- Treat every field returned by a page loader as visible to the browser. Check permissions on the server for each request. Protect cookie-based writes against CSRF and never share a public cache entry across signed-in users.
- Behind a proxy, set `VESSEL_ORIGIN=https://shop.example` in the server environment and restart. Use your public hostname and include the port if it is nonstandard. Leave out paths. Build absolute links with `new URL("/orders", request.url)` in loaders and route handlers. Vessel strips incoming forwarding headers.
- Terminate TLS at the proxy and validate the hostname there. Keep Blood and standalone listeners on a trusted network.
- Set a referrer policy and test a content security policy for your app at the proxy. Check the [deployment guide](https://vesseljs.com/deployment) before exposing a service.
