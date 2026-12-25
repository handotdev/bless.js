# Migrate a React app to Vessel

Move one route to Vessel and compare it with the original before moving the rest.

[Interactive guide](https://vesseljs.com/migration) · [All guides](https://vesseljs.com/llms.txt)

## Start with your agent

Open the repository in your coding agent and paste this prompt. Add a URL if you have one in mind. The agent detects the framework and follows the [matching notes](https://vesseljs.com/migration#frameworks).

```text
Migrate one read-only route to Vessel (vessel-react). Detect the framework and router from this repository. Follow the matching notes in https://vesseljs.com/migration.md and check the official docs for the installed version.

Use my URL or choose a representative page. Record its behavior first. Work in a new sibling app. Preserve URLs, UI and access checks. Keep private data on the server.

Run npm run check and npm run build. Compare both apps in a browser. Report changes, tests, gaps and rollback steps. Stop for review before moving another route. Do not deploy or change traffic.
```

## Record the current behavior

Identify the app root, package manager, router and test commands. Pick a public page with real data and one interaction. A product detail page is a better first test than checkout.

Run the original app with test data. Record the exact URLs, status codes, redirects, title and visible content. Capture desktop and mobile screenshots. Try a direct visit, an internal link, Back, a query string and a missing URL.

List the files behind that route, including parent layouts, data reads, styles and assets. Flag any middleware, authentication or framework services you cannot reproduce. Choose another route if moving this one would weaken an access check.

## Run both apps

Leave the original app running. From its parent directory, create a sibling app in an unused folder. Use Node.js 22.24 or newer and npm 10+. Run the remaining Vessel commands inside that new app.

```sh
npx create-vessel-app@latest vessel-pilot
cd vessel-pilot
npm run dev -- --port 0
```

## Move the route

Use the URL Vessel prints. Match the public path with [file-based routes](https://vesseljs.com/routing). For example, `/records/:slug` becomes `app/records/[slug]/page.tsx`. Put shared UI in `layout.tsx`. Vessel supplies the HTML document.

Move request-time reads into a named [loader](https://vesseljs.com/data#loaders). Read path values from `params` and query values from `new URL(request.url).searchParams`. Keep credentials and private helpers in `*.server.ts`. Return only JSON fields the browser may see. Leave [shared caching](https://vesseljs.com/cache) off until you verify that every visitor can see the same data.

Keep React components, hooks, CSS and public assets where possible. Use `Link` from `vessel-react` between migrated pages. Use ordinary links to the original app for routes it still serves. Keep writes on the original service until you have tested the replacement `action` or `route.ts` handler.

## Compare a real page

These two versions of `app/records/[slug]/page.tsx` use the same catalog and view. The [Next.js version](https://vesseljs.com/migration#nextjs) reads the record inside an async component. Vessel reads it in `load` and passes the result to the view as `data`.

In `app/view.tsx`, replace the default `next/link` import with `import { Link } from "vessel-react"` and remove `prefetch={false}`. Keep the search box and counter. The existing `app/catalog.server.ts` exports `readRecord` in both apps. [Check encoded paths and trailing slashes](https://vesseljs.com/migration#urls) before signing off.

### Before · Next.js

```tsx
import { connection } from "next/server"
import { readRecord } from "../../catalog.server"
import View from "../../view"

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  await connection()
  return <View data={await readRecord((await params).slug)} />
}
```

### After · Vessel

```tsx
import type { LoadContext, PageProps } from "vessel-react"
import { readRecord } from "../../catalog.server"
import View from "../../view"

export async function load({ params }: LoadContext<"slug">) {
  return readRecord(params.slug)
}

export default function Page({ data }: PageProps<typeof load>) {
  return <View data={data} />
}
```

## Verify the result

Check [browser JavaScript](https://vesseljs.com/rendering) on a direct production visit and after following a link. Exercise forms with JavaScript enabled and disabled. Confirm saved data, error messages, focus and redirects. Check that private inputs stay out of the page and navigation response.

With both apps running, compare the same URLs and interactions. In the record example, open `/records/blue-hour`, search for `Blue` and click Picks. Check that both pages show Blue Hour and the counter reaches 1. A new request generates a different serial number, so compare the track list and ignore the serial.

Test the original missing URL and compare the actual HTTP status. Check redirect destinations, repeated query values and signed-out access where relevant. Inspect both HTML and navigation JSON for private fields. Use [Debugging](https://vesseljs.com/debugging) to trace a request that differs.

Stop the Vessel dev server, run the commands below and repeat the checks on the production build. Run the existing project tests too. If a check cannot run, report what blocked it.

```sh
npm run check
npm run build
npm start -- --port 0
```

## Review the first route

Check the agent’s report for the old and new URLs, changed files, screenshots, test commands and results. Ask which checks it skipped. If the page differs, keep serving the original and stop the pilot.

Before a separate [deployment](https://vesseljs.com/deployment#builds), document how to direct traffic back to the original app. A request-time loader or API needs a server.

## Migrate the rest

Once the first route matches, paste this follow-up in the same conversation. Review each batch against the original app.

```text
Continue the migration in the existing Vessel app. Use the verified route as the reference. Inventory the remaining pages, layouts, redirects and API handlers. Group related routes into small batches.

For each batch, detect which framework and router own the routes. Follow the matching notes and checks in https://vesseljs.com/migration.md. Add regression tests, move the routes and compare both apps. Test signed-in and signed-out behavior with test accounts. Keep a list of verified, blocked and untouched routes.

Flag any missing framework feature or change to authorization, writes or data storage for review. Keep blocked routes on the original app. Report the evidence and rollback plan. Leave deployment and traffic unchanged.
```

## Framework notes

Check the dependencies and lockfile in the app that owns the URL. Confirm the router from the route files and imports. A repository can use several frameworks, even within one app.

### Next.js

Check whether the App Router or Pages Router serves this URL. For the App Router, keep `page.tsx`, nested `layout.tsx` files, `[slug]` folders and named HTTP methods in `route.ts`. Remove `html` and `body` from the root layout. Vessel writes the document. For the Pages Router, move a route such as `pages/records/[slug].tsx` to `app/records/[slug]/page.tsx`.

Split an optional [catch-all route](https://vesseljs.com/routing#catch-all) such as `app/docs/[[...slug]]/page.tsx` into `app/docs/page.tsx` for the parent and `app/docs/[...slug]/page.tsx` for its children. Use a server for unknown paths or list every path in `generateStaticParams()` for static export. The [standalone build](https://vesseljs.com/deployment#builds) does not support catch-all routes.

Move server reads into `load` and type the context with `LoadContext<"slug">`. The component receives `PageProps<typeof load>` and can use hooks without a client directive. Keep private dependencies in `*.server.ts` and return only public fields. See the [before and after example](https://vesseljs.com/migration#example).

Use `Link` from `vessel-react` for internal navigation. Keep CSS modules and public paths. Replace `next/image` with an image that has explicit dimensions and plan how to serve optimized files.

For a same-page, URL-encoded form, move the write into a named [action](https://vesseljs.com/data#forms) and use a native POST. Repeat authentication, authorization and input validation in the handler. Use `route.ts` for JSON, uploads or webhooks. Keep routes that depend on the React Server Component protocol or a distributed cache on Next.js until you have tested a replacement.

### React Router or Remix

Identify the parent layouts, loaders, actions and error boundaries for the [matched URL](https://vesseljs.com/routing). Combine the reads that this page needs in its own `load()`. Keep parent access checks in the server path. Use [action()](https://vesseljs.com/data#forms) for a same-page form. Test redirects, validation errors and back navigation before moving a write.

### TanStack Start

Record the search defaults, `beforeLoad` checks and server functions used by the route. Parse and validate the query in [load()](https://vesseljs.com/data#loaders) and repeat access checks on the server for every write. Keep browser-only filter state local. Test missing and repeated query parameters.

### React SPA

Map the router’s base path and URL parameters to [page files](https://vesseljs.com/routing). Keep browser-only APIs in effects or event handlers. Preserve the existing API contract while moving initial reads to `load()`. Test a direct visit, refresh and internal navigation with the same query.

## Catch URL differences

A 200 response can hide a different result. For `/records/blue%20hour`, the Next.js example passes `blue%20hour` to the catalog. Vessel passes `blue hour` because it decodes each segment once. The catalog chooses tracks from that value, so the first pass above changes their order.

For this catalog, use `return readRecord(encodeURIComponent(params.slug))` in `load` to preserve its lookup key. Check `/records/blue%2Dhour` too. If your data source expects decoded slugs, pass `params.slug` directly.

Compare `/records/blue-hour/?q=Blue&q=Soft` with redirects disabled. To match this app’s 308 and preserve both query values, set `{"trailingSlash":"never"}` in [vessel.config.json](https://vesseljs.com/routing#redirects). Check that `/records` still returns 404.

[Next guide · Routing](https://vesseljs.com/routing.md)
