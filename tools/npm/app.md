# Your Vessel app

Run `npm run dev`. Vessel prints the local URL and opens it in your browser when the server is ready. Click **Add a star** twice. In `app/page.tsx`, change `"Hello"` to `"Welcome"` and save. The greeting should change with both stars still visible.

## Publish a static site

Push the app to GitHub, including `vercel.json` and the lockfile. Import the repository in Vercel. Set **Root Directory** to the folder containing this `package.json` (for example, `my-app` if you committed the entire folder). Leave the build and output overrides off. Vercel runs `npm run export` and publishes `dist/` on each deployment.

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
| Develop on another port | `npm run dev -- --port 3001` |
| Check TypeScript | `npm run check` |
| Inspect a route | `npm run explain -- /hello/Emi` |
| Export static pages to `dist/` | `npm run export` |
| Build in `.vessel/build/` and serve | `npm run build && npm start` |
| Create an experimental executable | `npm run build -- --standalone` |

Commit the lockfile. On another machine, run `npm ci --ignore-scripts --include=dev --include=optional` using a patched Node.js release (22.24.0 or newer) and npm 10+. Blood is bundled for Apple silicon and glibc Linux on ARM64 and x64. To use the direct Node renderer run `npm run dev -- --engine node` or `npm start -- --engine node`.

The standalone executable embeds V8 and supports a subset of Node APIs. Use the ordinary build for apps that depend on native Node addons.

## Before you deploy

- Keep the dev server local. Serve only `dist/` for static sites. Keep credentials, logs and private data outside public assets and build outputs.
- Treat every field returned by a page loader as visible to the browser. Check permissions on the server for each request. Protect cookie-based writes against CSRF and never share a public cache entry across signed-in users.
- For a server build, set `VESSEL_ORIGIN` to the exact public HTTPS origin. Terminate TLS at a trusted proxy, validate the hostname and replace incoming forwarding headers. Keep Blood and standalone listeners on a trusted network.
- Set a referrer policy and test a content security policy for your app at the proxy. Check the [deployment guide](https://vesseljs.com/deployment) before exposing a service.
