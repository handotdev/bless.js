# Vessel

Vessel is a React framework built with Blood. Use one file-based router and write server loaders alongside interactive TypeScript components.

## Start a project

Use a patched Node.js release (22.24.0 or newer) and npm 10+.

```sh
npx create-vessel-app@latest my-app
cd my-app
npm run dev
```

The dev server opens your app once it is listening. Use `npm run dev -- --no-open` to skip the browser or `npm run dev -- --port 0` to use a free port. Run `npx vessel --help` inside the app to see the available commands. For plain terminal output set `NO_COLOR=1`.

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

Add `app/404.tsx` and `app/error.tsx` to render failures with `ErrorPageProps`. Set `redirects` and `trailingSlash` in `vessel.config.json` for server routing. Static hosts handle these HTTP rules and the status codes for `404.html` and `500.html`. Custom errors, catch-all routes and routing configuration require the regular server or a static export.

Use `npm run build` and `npm start` for a production build. Blood handles HTTP on Apple silicon and glibc Linux on ARM64 and x64. The standard server uses Node for React. Use `--engine node` with `vessel dev` or `vessel start` for direct Node serving.

## Pages that need no browser JavaScript

A simple page like this ships HTML and any imported styles on a direct production visit.

```tsx
export default function Page() {
  return <main><h1>Hello</h1><a href="/about">About</a></main>
}
```

The compiler checks the whole layout chain. Literal JSX, plain CSS imports, simple expressions over loader data and ordinary HTML forms can qualify. Hooks, components such as `Link`, event handlers, executable imports, custom JSX runtimes and expressions the compiler cannot prove safe keep React hydration. Use `"use client"` at the top of a file to explicitly keep hydration.

Check a built route with `npm run explain -- /`. An HTML-only route has zero initial JS. A mixed app still keeps its navigation modules so a link from an interactive page can transition without a reload. Development always includes React Refresh.

## Standalone runtime

This alpha can package a Blood server, V8 and your app into one executable. It supports a subset of Node APIs. Test with trusted apps before deploying. The standard build, development and static export need no standalone download.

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

## Before you deploy

- Keep the dev server local. Serve only `dist/` for static sites. Keep credentials, logs and private data outside public assets and build outputs.
- Treat every field returned by a page loader as visible to the browser. Check permissions on the server for each request. Protect cookie-based writes against CSRF and never share a public cache entry across signed-in users.
- For a server build, set `VESSEL_ORIGIN` to the exact public HTTPS origin. Terminate TLS at a trusted proxy, validate the hostname and replace incoming forwarding headers. Keep Blood and standalone listeners on a trusted network.
- Set a referrer policy and test a content security policy for your app at the proxy. Check the [deployment guide](https://vesseljs.com/deployment) before exposing a service.

## Server and browser code

Keep private modules in a `.server/` directory or name them `*.server.ts`. Import them only from a server loader, action or route handler. Read private environment variables there. The browser compiler allows the build mode in `process.env.NODE_ENV` and rejects direct access to private environment values in application modules. The compiler cannot identify arbitrary secrets written as plain text.

Only opt a loader into caching when its result is public. Anonymous GETs can share a result. Cookies, authorization, custom headers and HEAD requests bypass sharing. Page responses and personalized APIs stay private even if the application supplies a CDN cache override. Treat the full return values of loaders and validation errors as public to the requesting browser.
