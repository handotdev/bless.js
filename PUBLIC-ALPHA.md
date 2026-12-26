# [![Vessel - The fastest React framework](docs/vessel.png)](https://vesseljs.com/)

> **Archived starter · 0.1.0-alpha.1**
>
> For a new app, run `npx create-vessel-app@latest my-app` and follow the [Vessel quick start](README.md#create-an-app). The steps below reproduce the earlier release that used the Bless package names.

**Vessel is a full-stack React framework.** Query SQLite in a server loader and use React hooks in the same file. The browser receives the data you return. The SQL stays on the server.

[Documentation](https://vesseljs.com/start) · [Live record picker](https://vesseljs.com/example) · [Create an app](#create-an-app) · [Try the record shop](#try-the-record-shop) · [Benchmarks](#how-fast-is-it) · [Architecture](ARCHITECTURE.md) · [Verification](VERIFICATION.md)

## Create an app

This local alpha used **Node.js 22.18+** and **npm 10**. Its generator is `create-bless`, its imports use `blessjs` and its CLI is `bless`.

Download [**create-bless-0.1.0-alpha.1.tgz**](artifacts/create-bless-0.1.0-alpha.1.tgz) using **Download raw file**. Save it in a new folder outside any npm project and open that folder in your terminal.

```sh
npx --yes ./create-bless-0.1.0-alpha.1.tgz my-app
cd my-app
npm run dev
```

**Already cloned Vessel?** From the repository root, replace the first line with `npm run create:legacy -- my-app`. Both paths use the [same packages](artifacts/SHA256SUMS). npm downloads the locked dependencies on first use.

By default, Blood handles HTTP and Node.js renders React. This archive includes the Blood listener for macOS on Apple silicon and Linux arm64 with glibc. On other platforms, replace the last command with `npm run dev -- --engine node`.

Open [your app](http://127.0.0.1:3000) and click **Add a star** twice. In `app/page.tsx`, change `greeting` from `"Hello"` to `"Welcome"` and save. The heading and tab title change together. **Both stars stay.**

<details>
<summary>Using a different machine, a busy port or an offline cache?</summary>

- Choose the direct Node.js server with `npm run dev -- --engine node` and `npm start -- --engine node`. Vessel never switches engines automatically. See [tested platforms](VERIFICATION.md).
- If port 3000 is busy, use `npm run dev -- --port 3001` and follow the address in the terminal.
- In a [prepared checkout](START-HERE.md#starting-from-a-fresh-checkout), use `npm run create:legacy -- my-app --offline`. If installation stops after the files appear, run `npm ci --ignore-scripts --userconfig=/dev/null` inside `my-app` when online.
- Keep `vendor/blessjs.tgz` with your app. The lockfile refers to this local copy of the framework.

</details>

## Put a query next to a hook

Keep dev running. Create `app/crate/page.tsx` inside `my-app` and paste in the [SQLite example](https://github.com/handotdev/vessel.js/blob/a54d6405311c829c85efec611f1e7efc93c3e33b/examples/docs/samples/crate.tsx) below. It creates three records in memory using Node’s built-in SQLite. The experimental SQLite notice on Node 22 is expected.

<details>
<summary><strong>Copy the page</strong> · <code>app/crate/page.tsx</code></summary>

```tsx
import { DatabaseSync } from "node:sqlite"
import { useState } from "react"
import { Link, type LoadContext, type PageProps } from "blessjs"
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

Look for these lines under **BUILD** and **LAST REQUEST**.

```text
app/crate/page.tsx  ·  Exact literal wins before parameters
Policy   Fresh loader on every request by default.
Data     fresh · no shared policy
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
import { Link, type LoadContext, type PageProps } from "blessjs"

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
| [`lib/catalog.server.ts`](examples/shop/lib/catalog.server.ts) | Private code for loaders and API handlers. |
| [`public/`](examples/shop/public/) | Static files served at the URL root. Import CSS and `*.module.css` from components. |

For missing data, use `throw new Response(null, { status: 404 })`. Redirect with `throw new Response(null, { status: 303, headers: { Location: "/" } })`. Unexpected errors show a recovery page.

Data is fresh by default. For public results only, add `export const cache = { seconds: 60 } as const` to a page. The process shares data by route and full URL. Cookies, authorization and private requests bypass sharing. Use `invalidate()` from `"blessjs/server"` after a write to clear the process cache. [How reuse works](ARCHITECTURE.md#one-data-policy)

</details>

### Run a local production build

Stop dev with Ctrl-C. In `my-app`, check the types, build and serve the result.

```sh
npm run check
npm run build
npm start
```

Reopen [your filtered crate](http://127.0.0.1:3000/crate?q=i). The matching records are already in the HTML, even with JavaScript off. Keep this alpha on loopback while you [review its operating limits](ARCHITECTURE.md#operating-boundary).

## Try the record shop

![Runout Records catalog with original record sleeves, search, genre filters and saved picks](evidence/shop/blood-catalog.jpg)

Stop the starter to free port 3000. This clone includes the examples and raw benchmark data. If you already have the checkout, start at `npm ci` in its root.

```sh
git clone https://github.com/handotdev/vessel.js.git
cd vessel.js
npm ci --ignore-scripts --userconfig=/dev/null
npm run restore
npm run shop
```

Open [Runout Records](http://127.0.0.1:3000). Search **Blue**, choose **List view**, open **Blue Hour**, save it and go Back. The URL remembers your search, the layout remembers the view, and SQLite remembers your pick.

Visit **Blue Hour** again. From another terminal at the repository root, run `npm run inspect -- /records/blue-hour`. Look for `Cookie` in the cache decision. Your session now bypasses public reuse. [Explore the shop source](examples/shop/) · [Phone view](evidence/shop/blood-phone.jpg)

**The docs run on Vessel too.** Run `npm run docs` at the repository root. Open [the guide](http://127.0.0.1:3100/docs), try [the record picker](http://127.0.0.1:3100/example) or [explore the benchmark trials](http://127.0.0.1:3100/benchmarks#part-2).

### Build the static docs site

From the repository root with Node 22.18+ and the workspace dependencies, run `npm run build:docs`. The build uses the Node adapter on loopback to render each page twice. It checks that the HTML and navigation JSON agree, verifies browser assets and checks the starter archive against the release checksum. No Blood binary or running server is needed. To also check hydration and client navigation in installed Chrome, run `node tests/docs-export.mjs --browser` after the build.

Each Vercel build generates 1200 × 630 social images using the Vessel logo and the guide titles in [contents.ts](examples/docs/lib/contents.ts). The image URLs change with the PNG contents. Local builds reuse the saved images when the inputs match. To regenerate them locally, install Chrome or set `CHROME` to a Chromium executable and run `node tools/docs-social.mjs`.

Keep Vercel’s project root at the repository root. [vercel.json](vercel.json) publishes only `examples/docs/dist`. The sibling `.bless/build` contains private server modules and request traces. When adding a page or guide, update the route lists in [the exporter](tools/export-docs.mjs), [the export checks](tests/docs-export.mjs) and `vercel.json`. On a preview URL, verify that a normal request to each route returns HTML and the same URL with `Accept: application/vnd.bless+json` returns JSON.

## How fast is it?

These results come from the [packaged alpha run](evidence/bench/alpha-1-r2/SUMMARY.md) on an Apple M4 Pro. Both frameworks built the same 100-page catalog with strict type checks. The table shows medians across five trials, with 25 state-preserving saves per engine for the edit measurement.

| Measurement | Vessel on Blood | Next.js 16.5.3 |
| --- | ---: | ---: |
| Clean build | **1.075 s** | 3.283 s |
| Dev start to first working button | **467 ms** | 1,313 ms |
| Stateful edit to repaint | 72.88 ms | **43.29 ms** |
| Blue Hour external JavaScript, gzip | **71.8 KiB** | 137.6 KiB |

The [homepage benchmarks](https://vesseljs.com/#benchmarks) use a [later run](examples/docs/public/benchmarks.json) and a separate preview for edit times. At 32 concurrent clients, the later run measured **2.838 ms** for Vessel on Blood and **30.017 ms** for Next.js at the 95th percentile for time to first byte of uncached HTML.

Blood served a small poster faster than direct Node.js. For fresh HTML, passing requests from Blood to Node.js added **8.1%** to single-client p95 time to first byte in the [16-round comparison](BENCHMARKS.md#focused-native-repeat). That missed the 5% target.

[Reproduce the benchmarks](BENCHMARKS.md#reproduce) · [Run the test suite](VERIFICATION.md#reproduce) · [Follow the full walkthrough](START-HERE.md)
