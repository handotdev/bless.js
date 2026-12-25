# [![Vessel - Full-stack React. Built for speed.](docs/vessel.png)](https://vesseljs.com/)

**Vessel is a full-stack React framework.** Query SQLite in a server loader and use React hooks in the same file. The browser receives the data you return. The SQL stays on the server.

[Documentation](https://vesseljs.com/start) · [Live record picker](https://vesseljs.com/example) · [Create an app](#create-an-app) · [Try the record shop](#try-the-record-shop) · [Benchmarks](#how-fast-is-it) · [Architecture](ARCHITECTURE.md) · [Verification](VERIFICATION.md)

## Create an app

Use **Node.js 22.18+** and **npm 10+**. The [installer](https://www.npmjs.com/package/create-vessel-app) creates a TypeScript app with React, the [Vessel framework](https://www.npmjs.com/package/vessel-react) and a lockfile. Blood comes bundled.

```sh
npx create-vessel-app@latest my-app
cd my-app
npm run dev
```

Open the URL in your terminal and click **Add a star** twice. In `app/page.tsx`, change `greeting` from `"Hello"` to `"Welcome"` and save. The heading and tab title change together. **Both stars stay.**

By default, Blood handles HTTP and Node.js renders React. This alpha includes Blood for Apple silicon Macs and Linux ARM64 and x64 with glibc. For the direct Node.js server, replace the last command with `npm run dev -- --engine node`.

<details>
<summary>Installation options and troubleshooting</summary>

- Use `.` in an empty folder or omit the directory for a prompt. Pass `--yes` to accept `my-vessel-app`.
- Add `--no-install` to write only the project files. Run `npm ci` in the new app when you are ready. The same command resumes an interrupted install.
- Add `--offline` to install dependencies from a populated npm cache. For a fully offline run, cache the installer as well.

</details>

### Choose a port

By default, `vessel dev` and `vessel start` try port 3000, then 3001, 3002 and so on until one is free. Both print the URL in your terminal. If Vessel chooses another port, replace `3000` in the links below with that port.

To request a specific port, run `npm run dev -- --port 4000` or set the environment variable with `PORT=4000 npm start`. The `--port` flag (short form `-p`) overrides `PORT`. If the requested port is busy, Vessel exits with an error. Use `0` to let the operating system choose a free port.

## Put a query next to a hook

Keep dev running. Create `app/crate/page.tsx` inside `my-app` and paste in the [SQLite example](examples/docs/samples/crate.tsx) below. It creates three records in memory using Node’s built-in SQLite. The experimental SQLite notice on Node 22 is expected.

<details>
<summary><strong>Copy the page</strong> · <code>app/crate/page.tsx</code></summary>

```tsx
import { DatabaseSync } from "node:sqlite"
import { useState } from "react"
import { Link, type LoadContext, type PageProps } from "vessel-react"
import "../style.css"

export function load({ request }: LoadContext) {
  const db = new DatabaseSync(":memory:")
  try {
    db.exec(`CREATE TABLE records (title TEXT, year INTEGER);
      INSERT INTO records VALUES ('Blue Hour', 1977), ('After Rain', 1972), ('Melt Index', 1994);`)
    const rows = db.prepare("SELECT title, year FROM records ORDER BY year DESC").all()
    return {
      search: new URL(request.url).searchParams.get("q") ?? "",
      records: rows.map(r => ({ title: String(r.title), year: Number(r.year) }))
    }
  } finally {
    db.close()
  }
}

export default function Crate({ data }: PageProps<typeof load>) {
  const [query, setQuery] = useState(data.search)
  const matches = data.records.filter(r => r.title.toLowerCase().includes(query.toLowerCase()))

  function search(q: string) {
    setQuery(q)
    history.replaceState(history.state, "", q ? "?q=" + encodeURIComponent(q) : location.pathname)
  }

  return (
    <main>
      <title>My crate · Vessel</title>
      <header><img src="/star.svg" alt="" width="24" /> Vessel</header>
      <section>
        <h1>My <em>crate.</em></h1>
        <p><input type="search" aria-label="Search records" placeholder="Search records"
          style={{ font: "inherit", maxWidth: "100%", border: "1px solid #81796c", borderRadius: 32, padding: "8px 20px" }}
          value={query} onChange={e => search(e.target.value)} /></p>
        <div aria-live="polite">
          {matches.map(r => <div key={r.title}><code>{r.year}</code> {r.title}</div>)}
          {!matches.length && "No records found"}
        </div>
        <p><Link href="/" style={{ color: "#a62319" }}>Back to the starter</Link></p>
      </section>
    </main>
  )
}
```

</details>

1. Open [My crate](http://127.0.0.1:3000/crate) and type `i`. You’ll see **Melt Index** and **After Rain**.
2. Change `ORDER BY year DESC` to `ORDER BY year ASC` and save. **After Rain** moves to the top. Your search stays put.
3. Follow **Back to the starter**, then use the browser’s Back button. The URL restores `?q=i`.

`load` runs on the server. `PageProps<typeof load>` gives the component the inferred result type. **Everything you return is public JSON.** Look in page source for *Blue Hour*. The filter hides it, but the browser received all three records. The [browser check](evidence/clean/crate.json) also verifies that the SQL stays out of the scripts.

### Inspect a request

In a second terminal, from `my-app`, inspect the exact URL you just visited.

```sh
npm run explain -- '/crate?q=i'
```

**BUILD** identifies the matching file, layouts, server imports and compressed JavaScript. **LAST REQUEST** breaks down loading and rendering and explains the cache decision. The CLI reads a local trace without sending another request. If no trace matches, reload that URL once.

What if a page suddenly gets heavier? Compare [Blue Hour](evidence/explain/detail.txt) with [the next build](evidence/explain/increased.txt). The trace links the extra **51.7 KiB** of compressed JavaScript to a single import.

```text
app/records/[slug]/page.tsx → lib/notes.ts → @fixture/liner-notes
```

<details>
<summary><strong>Build another page</strong> · Typed URL parameters, a response header and a button</summary>

Save this as `app/weather/[city]/page.tsx`. The brackets are part of the folder name. Visit [Oslo](http://127.0.0.1:3000/weather/Oslo), click **Save city**, then try [Oslo in Fahrenheit](http://127.0.0.1:3000/weather/Oslo?units=F). The example reads the URL and needs no weather service.

```tsx
import { useState } from "react"
import { Link, type LoadContext, type PageProps } from "vessel-react"

export async function load({ params, request, headers }: LoadContext<"city">) {
  headers.set("X-Example", "weather")
  const units = new URL(request.url).searchParams.get("units") ?? "C"
  return { city: params.city, units }
}

export default function Weather({ data }: PageProps<typeof load>) {
  const [saved, setSaved] = useState(false)
  return (
    <main>
      <title>{data.city}</title>
      <h1>{data.city} ({data.units})</h1>
      <button onClick={() => setSaved(!saved)}>{saved ? "Saved" : "Save city"}</button>
      <Link href="/">Home</Link>
    </main>
  )
}
```

Inspect the first URL with `npm run explain -- /weather/Oslo`. Use `npm run --silent explain -- /weather/Oslo --json` for machine-readable output. Include the query string in quotes to inspect the second visit.

</details>

<details>
<summary><strong>Add an API</strong> · A Web Request in, a Web Response out</summary>

Create `app/api/records/route.ts` and visit [the search endpoint](http://127.0.0.1:3000/api/records?q=Blue). You’ll get `{"q":"Blue","records":["Blue Hour"]}`.

```ts
export function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? ""
  return Response.json({ q, records: ["Blue Hour"].filter(title => title.includes(q)) })
}
```

`GET` also handles HEAD. Export `POST` for writes. The shop’s [saved picks handler](examples/shop/app/api/records/route.ts) shows how to check inputs, set cookies and keep two sessions separate.

</details>

<details>
<summary><strong>Find the right file</strong> · Routing, styles, errors and caching</summary>

| File | What goes here |
| --- | --- |
| [`app/page.tsx`](examples/shop/app/page.tsx) | A default React component for `/`. Add `load` when you need server data. |
| [`app/layout.tsx`](examples/shop/app/layout.tsx) | A shared wrapper around `children`. It stays mounted across `Link` navigation. |
| [`app/records/[slug]/page.tsx`](examples/shop/app/records/%5Bslug%5D/page.tsx) | A dynamic segment. `LoadContext<"slug">` types its name. |
| `app/docs/[...slug]/page.tsx` | One or more segments. `LoadContext<never, "slug">` gives you a string array. |
| `app/404.tsx` | A custom page for unmatched URLs and pages whose loader throws a 404. |
| `app/error.tsx` | A recovery page for server errors and client render failures. |
| `vessel.config.json` | Redirects and trailing slash preferences for the whole app. |
| [`lib/catalog.server.ts`](examples/shop/lib/catalog.server.ts) | Private code for loaders and API handlers. |
| [`public/`](examples/shop/public/) | Static files served at the URL root. Import CSS and `*.module.css` from components. |

For missing data, use `throw new Response(null, { status: 404 })`. Redirect with `throw new Response(null, { status: 303, headers: { Location: "/" } })`. Unexpected errors show a recovery page.

Data is fresh by default. For public results only, add `export const cache = { seconds: 60 } as const` to a page. The process shares data by route and full URL. Cookies, authorization and private requests bypass sharing. Use `invalidate()` from `"vessel-react/server"` after a write to clear the process cache. [How reuse works](ARCHITECTURE.md#one-data-policy)

</details>

### Prerender a static site

Use the SDK from this checkout with `npm run create -- my-app`. Inside the app, `npm run export` runs `vessel export`, checks types, and writes the public site to `dist/`. Fixed pages without loaders work immediately. For a fixed page with public data, add `export const prerender = true`. Its loader runs at export time. All returned data appears in the HTML.

For a dynamic route, export the paths to generate. For example, save this as `app/docs/[...slug]/page.tsx`. The checkout starter uses `"vesseljs"` for imports and the npm starter uses `"vessel-react"`.

```tsx
import type { LoadContext, PageProps } from "vesseljs"

export function generateStaticParams() {
  return [{ slug: ["intro"] }, { slug: ["guides", "routing"] }]
}

export function load({ params }: LoadContext<never, "slug">) {
  return { title: params.slug.join(" / ") }
}

export default function Guide({ data }: PageProps<typeof load>) {
  return <h1>{data.title}</h1>
}
```

The exporter writes `dist/docs/intro/index.html` and `dist/docs/guides/routing/index.html`. A single `[slug]` takes a string such as `{ slug: "intro" }`. The function can return an array or a promise of one. Return decoded values. A duplicate, unsafe or shadowed path fails the export and preserves the previous output.

For a feed, use `app/rss.xml/route.ts` with `export const prerender = true` and a single `GET` returning status 200. Only `Content-Type` is accepted on that response. The static host determines the served MIME type. Set `VESSEL_ORIGIN=https://example.com` to give build-time requests a public origin. It defaults to `http://localhost`.

Use a server for per-request data, cookies, writes, response headers or dynamic URLs that cannot be enumerated. Exported pages hydrate and use ordinary document navigation. Only `dist/` is public. Configured error pages become `404.html` and `500.html`. Configure the static host to serve these files with the right statuses, handle redirects and enforce slash preferences.

### Configure routing

A literal wins over `[slug]`, which wins over a terminal `[...slug]` at the same position. A catch-all requires at least one segment. Add a sibling `page.tsx` to match the parent path. Both custom error files use the root layout and receive `{ data: { status, title, detail } }` through `ErrorPageProps`. They take no loader. Exception messages and stacks stay private.

Put optional rules in `vessel.config.json` beside `package.json`.

```json
{
  "trailingSlash": "never",
  "redirects": [
    { "source": "/old/[...slug]", "destination": "/docs/[...slug]", "permanent": true },
    { "source": "/interviews", "destination": "/#interviews" }
  ]
}
```

The first matching rule runs before slash normalization and route selection. A temporary redirect sends 307 and a permanent one sends 308. Incoming query strings survive. Destinations may also use a fixed HTTP or HTTPS origin. The default `"ignore"` accepts either slash form. `"never"` removes a final slash and `"always"` adds one to paths without an extension. Both use 308 and leave the root and framework assets alone.

The ordinary Blood and Node servers support these rules. The experimental standalone executable currently rejects custom error pages, catch-all routes and routing configuration. [Routing internals and limits](ARCHITECTURE.md#matching-rules)

### Run a local production build

Stop dev with Ctrl-C. In `my-app`, check the types, build and serve the result. If you used the direct Node.js server, replace the last command with `npm start -- --engine node`.

```sh
npm run check
npm run build
npm start
```

Reopen [your filtered crate](http://127.0.0.1:3000/crate?q=i). The matching records are already in the HTML, even with JavaScript off. Keep this alpha on loopback while you [review its operating limits](ARCHITECTURE.md#operating-boundary).

To try the experimental [standalone build](https://vesseljs.com/deployment#part-4), stop the server and run `npm run build -- --standalone`. Start the executable at the path printed by the build. It embeds Blood and V8. Use the ordinary Node.js renderer for unsupported Node APIs and native addons.

For a controlled ARM64 pilot, see the [alpha.2 test results](standalone/production/RESULTS.md), [operator guide](standalone/production/OPERATIONS.md) and [signed-in shop comparison](standalone/production/STORE.md). Linux x64 has only been tested under translation.

## Try the record shop

![Runout Records catalog with original record sleeves, search, genre filters and saved picks](evidence/shop/blood-catalog.jpg)

This clone includes the examples and raw benchmark data. If you already have the checkout, start at `npm ci` in its root.

```sh
git clone https://github.com/handotdev/vessel.js.git
cd vessel.js
npm ci --ignore-scripts --userconfig=/dev/null
npm run restore
npm run shop
```

Open Runout Records at the URL printed in the terminal. Search **Blue**, choose **List view**, open **Blue Hour**, save it and go Back. The URL remembers your search, the layout remembers the view, and SQLite remembers your pick.

Visit **Blue Hour** again. From another terminal at the repository root, run `npm run inspect -- /records/blue-hour`. Look for `Cookie` in the cache decision. Your session now bypasses public reuse. [Explore the shop source](examples/shop/) · [Phone view](evidence/shop/blood-phone.jpg)

### Try server forms without browser JavaScript

The [Side A demo](examples/delivery/) puts three pages in one app. Open the shelf to save records with JavaScript disabled, tap along with an isolated React control on the tempo page, then try live search on a fully interactive page. The compiler selects a delivery mode for each direct visit.

The [server forms guide](docs/delivery.md) shows how to put `action` next to `load` and the page component, inspect the compiler's choice, and set a per-route JavaScript budget. See the [matched measurements](tools/npm/benchmarks/DELIVERY.md) for bytes, timings and tradeoffs. Try the [preferences form](https://vesseljs.com/data#forms) in an app created with `npx create-vessel-app@latest my-app`.

**The docs run on Vessel too.** Run `npm run docs` at the repository root. Open [the guide](http://127.0.0.1:3100/start), try [the record picker](http://127.0.0.1:3100/example) or [explore the benchmark trials](http://127.0.0.1:3100/benchmarks#part-2).

### Build the static docs site

From the repository root with Node 22.18+ and the workspace dependencies, run `npm run build:docs`. The build uses the Node adapter on loopback to render each page twice. It checks that the HTML and navigation JSON agree, verifies browser assets and checks the starter archive against the release checksum. No Blood binary or running server is needed. To also check hydration and client navigation in installed Chrome, run `node tests/docs-export.mjs --browser` after the build.

Each Vercel build generates 1200 × 630 social images using the Vessel logo and the guide titles in [contents.ts](examples/docs/lib/contents.ts). The image URLs change with the PNG contents. Local builds reuse the saved images when the inputs match. To regenerate them locally, install Chrome or set `CHROME` to a Chromium executable and run `node tools/docs-social.mjs`.

Keep Vercel’s project root at the repository root. [vercel.json](vercel.json) publishes only `examples/docs/dist`. The sibling `.bless/build` contains private server modules and request traces. When adding a page or guide, update the route lists in [the exporter](tools/export-docs.mjs), [the export checks](tests/docs-export.mjs) and `vercel.json`. On a preview URL, verify that a normal request to each route returns HTML and the same URL with `Accept: application/vnd.bless+json` returns JSON.

## How fast is it?

Standalone Vessel had **95.5% lower median response time (p50)** than Next.js App Router when rendering fresh HTML for a 100-page React catalog. The test ran with 32 concurrent clients in a Linux ARM64 VM.

| Measurement | Standalone Vessel | Next.js App Router | Reduction |
| --- | ---: | ---: | ---: |
| Response time to last byte (p50) | 0.69 ms | 15.27 ms | 95.5% |
| CPU time per request | 37.0 µs | 690.5 µs | 94.6% |
| Resident memory across server processes (RSS) | 46.7 MiB | 408.8 MiB | 88.6% |

Each value is the median of 12 rounds. We calculated reductions from the unrounded medians using Next.js App Router as the baseline.

On macOS with the same client count, standalone Vessel served **33,388 fresh HTML responses per second**. TanStack Start served 12,443, React Router’s Node adapter served 3,691, React Router Serve handled 3,199 and Next.js App Router served 2,214. TanStack Start led on JSON throughput.

The [homepage benchmarks](https://vesseljs.com/#benchmarks) show server, browser and development results. The [interactive report](https://vesseljs.com/benchmarks) includes the separate Next.js Pages Router run and a signed-in SQLite shop. [Download the measurements](examples/docs/public/benchmarks.json) to compare individual rounds. These are local Apple M4 Pro results from December 24, 2026.

<details>
<summary>Earlier 0.1 release measurements</summary>

The [archived run](evidence/bench/alpha-1-r2/SUMMARY.md) used a 100-page catalog with strict type checks. The table shows medians across five trials, with 25 state-preserving saves per engine for the edit measurement.

| Measurement | Vessel on Blood | Next.js 16.5.3 |
| --- | ---: | ---: |
| Clean build | **1.075 s** | 3.283 s |
| Dev start to first working button | **467 ms** | 1,313 ms |
| Stateful edit to repaint | 72.88 ms | **43.29 ms** |
| Blue Hour external JavaScript, gzip | **71.8 KiB** | 137.6 KiB |

[Reproduce the archived measurements](BENCHMARKS.md#reproduce)

</details>

[Run the test suite](VERIFICATION.md#reproduce) · [Follow the full walkthrough](START-HERE.md)

## License

Vessel is licensed under the [MIT License](LICENSE). Bundled third-party components retain their own licenses and notices.
