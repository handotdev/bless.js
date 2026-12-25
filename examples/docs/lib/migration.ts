// The website and the Markdown handoff share the same instructions.
const prompt = [
  "Migrate one read-only route in this repository to Vessel (vessel-react). Detect the framework and router from the dependencies, configuration and route files. Follow the matching framework notes in https://vesseljs.com/migration.md and consult the official docs for the installed version as needed.",
  "Use the route I specify or pick a representative page. Record its behavior first. From the parent directory, run npx create-vessel-app@latest vessel-pilot with an unused folder name. Leave the original intact. Preserve URLs, UI and access checks. Keep private data on the server.",
  "Verify with npm run check and npm run build. Compare both apps in a browser. Report changed files, test results, gaps and how to roll back. Stop for review before moving another route or switching traffic. Do not deploy."
].join("\n\n")

const followUp = [
  "Continue the migration in the existing Vessel app. Use the verified route as the reference. Inventory the remaining pages, layouts, redirects and API handlers. Group related routes into small batches.",
  "For each batch, detect which framework and router own the routes. Follow the matching notes and checks in https://vesseljs.com/migration.md. Add regression tests, move the routes and compare both apps. Test signed-in and signed-out behavior with test accounts. Keep a list of verified, blocked and untouched routes.",
  "Flag any missing framework feature or change to authorization, writes or data storage for review. Keep blocked routes on the original app. Report the evidence and rollback plan. Leave deployment and traffic unchanged."
].join("\n\n")

export type Topic = { id: string, title: string, text: string[] }

type Section = Topic & {
  prompt?: string, topics?: Topic[],
  examples?: { file: string, source: string, terminal?: boolean }[]
}

export function migrationSections(samples: { nextRecord: string, vesselRecord: string }): Section[] {
  return [
    { id: "agent", title: "Start with your agent", prompt, text: [
      "Paste this prompt into your coding agent with the repository open. The agent detects your framework and follows the [matching notes](#frameworks). Add a URL if you have a page in mind."
    ] },
    { id: "frameworks", title: "Framework notes", text: [
      "Check the dependencies and lockfile in the app that owns the URL. Confirm the router from the route files and imports. A repository can use several frameworks, even within one app."
    ], topics: [
      { id: "nextjs", title: "Next.js", text: [
        "Check whether the App Router or Pages Router serves this URL. For the App Router, keep `page.tsx`, nested `layout.tsx` files, `[slug]` folders and named HTTP methods in `route.ts`. Remove `html` and `body` from the root layout. Vessel writes the document. For the Pages Router, move a route such as `pages/records/[slug].tsx` to `app/records/[slug]/page.tsx`.",
        "Split an optional [catch-all route](/routing#catch-all) such as `app/docs/[[...slug]]/page.tsx` into `app/docs/page.tsx` for the parent and `app/docs/[...slug]/page.tsx` for its children. Use a server for unknown paths or list every path in `generateStaticParams()` for static export. The [standalone build](/deployment#builds) does not support catch-all routes.",
        "Move server reads into `load` and type the context with `LoadContext<\"slug\">`. The component receives `PageProps<typeof load>` and can use hooks without a client directive. Keep private dependencies in `*.server.ts` and return only public fields. See the [before and after example](#example).",
        "Use `Link` from `vessel-react` for internal navigation. Keep CSS modules and public paths. Replace `next/image` with an image that has explicit dimensions and plan how to serve optimized files.",
        "For a same-page, URL-encoded form, move the write into a named [action](/data#forms) and use a native POST. Repeat authentication, authorization and input validation in the handler. Use `route.ts` for JSON, uploads or webhooks. Keep routes that depend on the React Server Component protocol or a distributed cache on Next.js until you have tested a replacement."
      ] },
      { id: "react-router", title: "React Router or Remix", text: [
        "Trace the matched [route tree](/routing), including parent loaders, error boundaries and actions. Preserve redirects, status codes and form behavior. Review writes separately."
      ] },
      { id: "tanstack-start", title: "TanStack Start", text: [
        "Trace search validation, `beforeLoad` checks and server functions. Preserve URL defaults and authorization. Separate browser query state from [server data](/data#loaders)."
      ] },
      { id: "react-spa", title: "React SPA", text: [
        "Check the router, base path and client data fetching. Test direct visits and the first server render. Keep browser-only APIs in effects or event handlers and preserve existing API contracts."
      ] }
    ] },
    { id: "baseline", title: "Record the current behavior", text: [
      "Identify the app root, package manager, router and test commands. Pick a public page with real data and one interaction. A product detail page is a better first test than checkout.",
      "Run the original app with test data. Record the exact URLs, status codes, redirects, title and visible content. Capture desktop and mobile screenshots. Try a direct visit, an internal link, Back, a query string and a missing URL.",
      "List the files behind that route, including parent layouts, data reads, styles and assets. Flag any middleware, authentication or framework services you cannot reproduce. Choose another route if moving this one would weaken an access check."
    ] },
    { id: "setup", title: "Run both apps", text: [
      "Leave the original app running. From its parent directory, create a sibling app in an unused folder. Use Node.js 22.18+ and npm 10+. Run the remaining Vessel commands inside that new app."
    ], examples: [
      { file: "Terminal", terminal: true, source: "npx create-vessel-app@latest vessel-pilot\ncd vessel-pilot\nnpm run dev -- --port 0" }
    ] },
    { id: "port", title: "Move the route", text: [
      "Use the URL Vessel prints. Match the public path with [file-based routes](/routing). For example, `/records/:slug` becomes `app/records/[slug]/page.tsx`. Put shared UI in `layout.tsx`. Vessel supplies the HTML document.",
      "Move request-time reads into a named [loader](/data#loaders). Read path values from `params` and query values from `new URL(request.url).searchParams`. Keep credentials and private helpers in `*.server.ts`. Return only JSON fields the browser may see. Leave [shared caching](/cache) off until you verify that every visitor can see the same data.",
      "Keep React components, hooks, CSS and public assets where possible. Use `Link` from `vessel-react` between migrated pages. Use ordinary links to the original app for routes it still serves. Keep writes on the original service until you have tested the replacement `action` or `route.ts` handler."
    ] },
    { id: "example", title: "Compare a real page", text: [
      "These two versions of `app/records/[slug]/page.tsx` use the same catalog and view. The [Next.js version](#nextjs) reads the record inside an async component. Vessel reads it in `load` and passes the result to the view as `data`.",
      "In `app/view.tsx`, replace the default `next/link` import with `import { Link } from \"vessel-react\"` and remove `prefetch={false}`. Keep the search box and counter. The existing `app/catalog.server.ts` exports `readRecord` in both apps."
    ], examples: [
      { file: "Before · Next.js", source: samples.nextRecord },
      { file: "After · Vessel", source: samples.vesselRecord }
    ] },
    { id: "urls", title: "Catch URL differences", text: [
      "A 200 response can hide a different result. For `/records/blue%20hour`, the Next.js example passes `blue%20hour` to the catalog. Vessel passes `blue hour` because it decodes each segment once. The catalog chooses tracks from that value, so the first pass above changes their order.",
      "For this catalog, use `return readRecord(encodeURIComponent(params.slug))` in `load` to preserve its lookup key. Check `/records/blue%2Dhour` too. If your data source expects decoded slugs, pass `params.slug` directly.",
      "Compare `/records/blue-hour/?q=Blue&q=Soft` with redirects disabled. To match this app’s 308 and preserve both query values, set `{\"trailingSlash\":\"never\"}` in [vessel.config.json](/routing#redirects). Check that `/records` still returns 404."
    ] },
    { id: "verify", title: "Verify the result", text: [
      "Check [browser JavaScript](/rendering) on a direct production visit and after following a link. Exercise forms with JavaScript enabled and disabled. Confirm saved data, error messages, focus and redirects. Check that private inputs stay out of the page and navigation response.",
      "With both apps running, compare the same URLs and interactions. In the record example, open `/records/blue-hour`, search for `Blue` and click Picks. Check that both pages show Blue Hour and the counter reaches 1. A new request generates a different serial number, so compare the track list and ignore the serial.",
      "Test the original missing URL and compare the actual HTTP status. Check redirect destinations, repeated query values and signed-out access where relevant. Inspect both HTML and navigation JSON for private fields. Use [Debugging](/debugging) to trace a request that differs.",
      "Stop the Vessel dev server, run the commands below and repeat the checks on the production build. Run the existing project tests too. If a check cannot run, report what blocked it."
    ], examples: [
      { file: "Terminal", terminal: true, source: "npm run check\nnpm run build\nnpm start -- --port 0" }
    ] },
    { id: "review", title: "Review the first route", text: [
      "Check the agent’s report for the old and new URLs, changed files, screenshots, test commands and results. Ask which checks it skipped. If the page differs, keep serving the original and stop the pilot.",
      "Before a separate [deployment](/deployment#builds), document how to direct traffic back to the original app. A request-time loader or API needs a server."
    ] },
    { id: "continue", title: "Migrate the rest", prompt: followUp, text: [
      "Once the first route matches, paste this follow-up in the same conversation. Review each batch against the original app."
    ] }
  ]
}
