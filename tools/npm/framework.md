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

The browser receives the return value of `load`. Keep credentials and private fields on the server.

## Prerender public pages

Run `npx vessel export` to write the static site to `dist/`. Fixed pages without loaders export automatically. For a public fixed page with a loader, add `export const prerender = true`. For the example above, add this function to the page.

```ts
export function generateStaticParams() {
  return [{ name: "Emi" }, { name: "Han" }]
}
```

For a catch-all such as `app/docs/[...slug]/page.tsx`, use `LoadContext<never, "slug">` and return records such as `{ slug: ["guides", "routing"] }`. The exporter runs the loader once per path and includes its public data in the HTML. For a static feed, opt in with `export const prerender = true` in a GET-only `route.ts` that returns status 200. Use the server for private data, response headers and writes.

By default, Vessel renders one path at a time. If independent loaders spend time waiting for data, try `npx vessel export --concurrency 4`. Choose a limit from 1 to 16 that fits your data source. The limit applies to generated paths within each route. Vessel finishes that route before starting another.

Add `app/404.tsx` and `app/error.tsx` to render failures with `ErrorPageProps`. Set `redirects` and `trailingSlash` in `vessel.config.json` for server routing. Static hosts handle these HTTP rules and the status codes for `404.html` and `500.html`. Custom errors, catch-all routes and routing configuration require the regular server or a static export.

Use `npm run build` and `npm start` for a production build. Blood handles HTTP on Apple silicon and glibc Linux on ARM64 and x64. The standard server uses Node for React. Use `--engine node` with `vessel dev` or `vessel start` for direct Node serving.

This is an alpha. Standalone builds (`npm run build -- --standalone`) embed V8 and support a subset of Node APIs. Evaluate with trusted apps before deploying. See [Vessel](https://vesseljs.com) for more.

## Before you deploy

- Keep the dev server local. Serve only `dist/` for static sites. Keep credentials, logs and private data outside public assets and build outputs.
- Treat every field returned by a page loader as visible to the browser. Check permissions on the server for each request. Protect cookie-based writes against CSRF and never share a public cache entry across signed-in users.
- Behind a proxy, set `VESSEL_ORIGIN=https://shop.example` in the server environment and restart. Use your public hostname and include the port if it is nonstandard. Leave out paths. Build absolute links with `new URL("/orders", request.url)` in loaders and route handlers. Vessel strips incoming forwarding headers.
- Terminate TLS at the proxy and validate the hostname there. Keep Blood and standalone listeners on a trusted network.
- Set a referrer policy and test a content security policy for your app at the proxy. Check the [deployment guide](https://vesseljs.com/deployment) before exposing a service.

## Server and browser code

Keep private modules in a `.server/` directory or name them `*.server.ts`. Import them only from a server loader or route handler. Read private environment variables there. A public icon named `server.svg` is fine. A file named `keys.server.svg` uses the private marker and stays out of `public/`.

Read `import.meta.env.DEV` or `import.meta.env.PROD` for a boolean. Both `import.meta.env.MODE` and `process.env.NODE_ENV` give you `"development"` during dev and `"production"` in a build. Use the fields directly. Vessel replaces these expressions at compile time and never creates a browser environment object. The compiler cannot identify arbitrary secrets written as plain text.

Only opt a loader into caching when its result is public. Anonymous GETs can share a result. Cookies, authorization, custom headers and HEAD requests bypass sharing. Page responses and personalized APIs stay private even if the application supplies a CDN cache override. A loader's full return value is visible to its browser.
