# Start with Vessel

[Create an app](#create-an-app) · [Add a route](#load-data-and-use-react-in-one-file) · [Prerender it](#prerender-a-static-site) · [Try SQLite](#change-a-query-without-losing-your-search) · [Run the shop](#run-the-repository-examples) · [Work on Vessel](#starting-from-a-fresh-checkout)

## Create an app

Use Node.js 22.18+ and npm 10+. We recommend Node.js 22.24 or newer. Start in the folder where you keep your projects. You can also [give these instructions to a coding agent](https://vesseljs.com/start.md) or [migrate an existing app](https://vesseljs.com/migration).

```sh
npx create-vessel-app@latest my-app
cd my-app
npm run dev
```

The dev server opens your app in a local browser. If it doesn’t open, follow the printed URL. Click **Add a star** twice, then change the value of `greeting` in `app/page.tsx` from `"Hello"` to `"Welcome"` and save. The heading and tab title change together. The count stays at two.

The installer adds [vessel-react](https://www.npmjs.com/package/vessel-react), React and TypeScript. Keep `package-lock.json` in version control. On another machine, run `npm ci` from the app directory. Use `--no-install` to create just the files or `--offline` to install from a populated cache. An offline run also needs the installer in the npm cache.

### Upgrade an existing app

Run `npx vessel --version` in the installed app and check the [changelog](https://vesseljs.com/changelog) for newer releases. Follow the [upgrade instructions](https://vesseljs.com/start#upgrade) to update the dependency, verify the build and restart the server. Keep the updated manifest and lockfile together.

### Choose a port

`npm run dev` and `npm start` try 3000, then each higher port until one is free. Pass `--port 4000` after `--` or set the `PORT` environment variable to use a fixed port. The flag takes precedence. If a fixed port is busy, Vessel reports the conflict. Use `npm run dev -- --no-open --port 0` to let the OS choose a free port without opening a browser.

The npm package bundles Blood for Apple silicon and glibc Linux on ARM64 and x64. For the direct Node.js server, use `npm run dev -- --engine node` and `npm start -- --engine node`. [Installation options](https://vesseljs.com/start#installation)

## Load data and use React in one file

Create `app/hello/[name]/page.tsx`. The brackets make `name` a URL parameter.

```tsx
import { useState } from "react"
import type { LoadContext, PageProps } from "vessel-react"

export function load({ params }: LoadContext<"name">) {
  return { greeting: "Hello, " + params.name }
}

export default function Page({ data }: PageProps<typeof load>) {
  const [stars, setStars] = useState(0)

  return (
    <main>
      <h1>{data.greeting}</h1>
      <button onClick={() => setStars(stars + 1)}>
        Add a star · {stars}
      </button>
    </main>
  )
}
```

Open `/hello/Emi` on your dev server. The server runs `load` and returns HTML containing **Hello, Emi**. Click **Add a star**. React updates the count in the browser without another request.

`PageProps<typeof load>` infers the type of `data`. The browser receives every field you return, including fields you never display. Read credentials in server-only modules (`*.server.ts`) and return just the data the page needs.

[Try a SQLite query](#change-a-query-without-losing-your-search) · [Add an API](#add-an-api) · [Explore routing](https://vesseljs.com/routing)

### Inspect a request

After visiting `/hello/Emi`, run this in a second terminal inside `my-app`.

```sh
npm run explain -- /hello/Emi
```

**BUILD** shows which file matched and how much JavaScript it ships. **LAST REQUEST** shows the status, cache decision and time spent loading data and rendering. For compressed pages and navigation data, **Gzip** shows compression time separately. Vessel reads the local trace without replaying the request. For JSON, use `npm run --silent explain -- /hello/Emi --json`.

## Prerender a static site

The unchanged starter exports with `npm run export`. If you added [the dynamic route above](#load-data-and-use-react-in-one-file), append this function to `app/hello/[name]/page.tsx` so Vessel knows which URLs to build.

```ts
export function generateStaticParams() {
  return [{ name: "Emi" }, { name: "Han" }]
}
```

Stop the dev server and run `npm run export` from `my-app`. Look for `dist/index.html`. With the dynamic route above, you’ll also find `dist/hello/Emi/index.html` and `dist/hello/Han/index.html`. Only the listed names get pages. Upload the contents of `dist/` to a static host after the export succeeds.

Vessel exports one path at a time by default. If the paths fetch independent data, try `npm run export -- --concurrency 4`. Choose a limit from 1 to 16 that your data source can handle. Vessel finishes each route before starting the next.

If you previously built a standalone executable, move it out of `dist/` before exporting. Vessel stops if it finds a file it would overwrite or remove that it didn’t create during the last export.

Fixed pages without loaders export automatically. For a fixed page with a public loader, add `export const prerender = true`. The loader runs at build time and every field it returns is public. Set `VESSEL_ORIGIN` to your public origin if a loader builds absolute URLs.

<details>
<summary>Generate paths for a catch-all route</summary>

For `app/docs/[...slug]/page.tsx`, supply an array of segments for each path.

```tsx
import type { LoadContext, PageProps } from "vessel-react"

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

This creates `dist/docs/intro/index.html` and `dist/docs/guides/routing/index.html`. A catch-all matches at least one segment. Add `app/docs/page.tsx` to handle `/docs` itself.

</details>

The following examples use request data. Run them with `npm run dev` or a [server build](#run-a-local-production-build). Try them after the static walkthrough or in a separate app.

## Change a query without losing your search

Create `app/crate/page.tsx` using the example below. The database lives in memory and resets on every request. Node.js 22 may print an experimental SQLite warning.

<details>
<summary>Copy the SQLite page</summary>

Save this as `app/crate/page.tsx` in the starter.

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

If you created `my-app` inside this repository, you can copy [the same file](examples/docs/samples/crate.tsx) from the repository root instead.

```sh
mkdir my-app/app/crate && cp examples/docs/samples/crate.tsx my-app/app/crate/page.tsx
```

1. Open `/crate` on the dev server and type `i`. You should see **Melt Index** and **After Rain**.
2. Change `ORDER BY year DESC` to `ORDER BY year ASC` and save. **After Rain** moves to the top and your search stays put.
3. Follow **Back to the starter**, then use the browser’s Back button. The URL restores `?q=i`.

In another terminal inside `my-app`, inspect the last visit.

```sh
npm run explain -- '/crate?q=i'
```

Open the page source for `/crate?q=i` and search for **Blue Hour**. The filter hides it, but the browser received all three records. The SQL stays on the server. [Check what the browser receives](https://vesseljs.com/data#part-3)

## Read typed URL parameters

Save this as `app/weather/[city]/page.tsx`. The page reads the URL and sets a response header. It needs no weather service.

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

Open `/weather/Oslo`, click **Save city**, then try `/weather/Oslo?units=F`. Inspect the route in the terminal or as JSON.

```sh
npm run explain -- /weather/Oslo
npm run --silent explain -- /weather/Oslo --json
```

## Add an API

Create `app/api/records/route.ts`. The handler takes a web `Request` and returns a `Response`.

```ts
export function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? ""
  return Response.json({ q, records: ["Blue Hour"].filter(title => title.includes(q)) })
}
```

Visit `/api/records?q=Blue`. You should see `{"q":"Blue","records":["Blue Hour"]}`. The shop’s [saved picks handler](examples/shop/app/api/records/route.ts) shows how to check inputs, set cookies and keep two sessions separate.

## Configure routing

A literal wins over `[slug]`, which wins over a terminal `[...slug]` at the same position. Use `app/layout.tsx` for a shared wrapper, `app/404.tsx` for missing pages and `app/error.tsx` for failures. [Routing and error pages](https://vesseljs.com/routing)

To redirect older links, put `vessel.config.json` beside `package.json`.

```json
{
  "trailingSlash": "never",
  "redirects": [
    {
      "source": "/old/[...slug]",
      "destination": "/docs/[...slug]",
      "permanent": true
    }
  ]
}
```

With the catch-all route above, `/old/guides/routing?q=blue` redirects to `/docs/guides/routing?q=blue`. The first matching rule wins. Set up redirects, slash rules and error statuses on your host when serving static files.

## Run a local production build

Stop the dev server with Ctrl+C. From the app directory, run the following commands.

```sh
npm run check
npm run build
npm start
```

Reopen `/crate?q=i` with JavaScript disabled. The matching records are in the HTML.

To try the experimental standalone server, use an unchanged starter and run `npm run build -- --standalone`. The first build downloads the runtime for the selected platform. Run the command Vessel prints to start the executable in `dist/`. For other apps, check [deployment limits](https://vesseljs.com/deployment) first, especially for Node APIs, native addons and routing configuration. See [offline builds](tools/npm/README.md#first-standalone-build) to prepare a runtime ahead of time.

## Starting from a fresh checkout

To work on Vessel itself, clone the full repository in a separate directory and run the unit tests. If you only want to run the example apps, skip to the [small checkout](#small-checkout).

```sh
git clone https://github.com/handotdev/vessel.git
cd vessel
npm ci --ignore-scripts --include=dev --include=optional
npm test
```

The examples below use the built-in Node.js server. On Apple silicon and glibc Linux ARM64 or x64, run `npm run restore` once to use the current Blood listener with `npm run shop`. This works offline in a small checkout. The docs site has its own [published SDK](examples/docs/package.json).

### Small checkout

This downloads the workspace and example apps without the raw benchmarks or standalone builds. Start outside any existing clone.

```sh
git clone --filter=blob:none --sparse https://github.com/handotdev/vessel.git
cd vessel
git sparse-checkout set artifacts docs examples native packages tests tools
npm ci --ignore-scripts --include=dev --include=optional
```

To run the full test suite later, run `git sparse-checkout disable` while online, then `npm test`.

## Run the repository examples

### Try the record shop

Run this from the repository root.

```sh
npm run shop -- --engine node
```

![Runout Records catalog with search, genre filters and saved picks](evidence/shop/blood-catalog.jpg)

Open Runout Records at the printed URL. Search **Blue**, switch to **List view**, open **Blue Hour**, save it and go Back. Your search and layout stay put. Reopen **Blue Hour**. In another terminal at the repository root, run `npm run inspect -- /records/blue-hour` or `npm run --silent inspect -- /records/blue-hour --json`. The session cookie bypasses shared caching.

[Catalog page](examples/shop/app/page.tsx) · [SQLite query](examples/shop/lib/catalog.server.ts) · [Saved picks API](examples/shop/app/api/records/route.ts) · [Phone view](evidence/shop/blood-phone.jpg)

### Try server forms without browser JavaScript

In a new app, try the [single-file preferences form](https://vesseljs.com/data#forms). To compare three pages in one production build, run the [Side A demo](examples/delivery/) from the repository root. The generator creates `.work/listening-shelf` and leaves existing directories untouched.

```sh
npm run create:delivery -- .work/listening-shelf
cd .work/listening-shelf
../../node_modules/.bin/bless build
../../node_modules/.bin/bless start --engine node
```

The workspace CLI is named `bless`. Apps created with the public installer use `vessel`. Open the printed URL and try the following.

1. Disable JavaScript, reload **Shelf**, and save **Blue Hour** and **After Rain**. The form posts to a server `action` that writes to SQLite.
2. Re-enable JavaScript, open **Tap tempo** and tap the beat. Only the meter needs React in the browser.
3. Open **Search** and type `Rain`. React filters the list as you type.

![Side A running with JavaScript disabled, showing Blue Hour and After Rain saved to the shelf.](docs/side-a.png)

Stop the server. Run `../../node_modules/.bin/bless explain /`, then repeat for `/tempo` and `/search`. Compare the hydration mode and initial JavaScript size for each page. The [server forms guide](docs/delivery.md) explains the tradeoffs and the [measured comparison](tools/npm/benchmarks/DELIVERY.md) includes script sizes.

### Run the docs site

The landing page and guides use the same [vessel-react package](https://www.npmjs.com/package/vessel-react) as a new app. The first run installs the site’s locked dependencies. To prepare for offline use or refresh an existing install, run `npm ci --prefix examples/docs --ignore-scripts --include=dev --include=optional` while online.

Back at the repository root, run `npm run docs -- --engine node` and open [the guide](http://127.0.0.1:3100/start), [record picker](http://127.0.0.1:3100/example) or [benchmark explorer](http://127.0.0.1:3100/benchmarks).

`npm run build:docs` renders the public HTML and navigation JSON, checks the assets and validates the starter archive. Follow it with `node tests/docs-export.mjs --browser` for the Chrome hydration and navigation checks. To regenerate the social images, install Chrome or set `CHROME` to a Chromium executable and run `node tools/docs-social.mjs`.

The [Vercel configuration](vercel.json) publishes only `examples/docs/dist`. Server modules and traces stay in `examples/docs/.vessel/build`. When adding a page, update the routes in [the exporter](tools/export-docs.mjs), [the tests](tests/docs-export.mjs) and `vercel.json`.

## More checks

For a benchmark comparison, install the separate Next.js dependencies and restore the native listener on a supported machine.

```sh
npm ci --prefix bench/next --cache .work/bench-npm --userconfig=/dev/null --ignore-scripts --no-fund --no-audit
npm run restore
```

The original verification used Node 22.18.0 and npm 10.9.3. The [archived release](VERIFICATION.md#exact-distributions) includes the original installer, runtime and checksums used by the offline tests. For a new app, use the [npm starter](#create-an-app).

| From the repository root | Purpose |
| --- | --- |
| `npm run test:checkout` | Check the workspace, [local SDK](standalone/START-HERE.md), starters and docs export |
| `npm run test:delivery` | After `npm run restore`, check renderer recovery, public pages and private requests |
| `npm run test:npm` | Install both [npm packages](tools/npm/README.md) through a temporary local registry |
| `npm run check:production` | Verify the standalone archive and test records. See [live tests and platform limits](standalone/production/README.md) |
| `npm run smoke` | Install from tarballs in a fresh temporary directory with Chrome |
| `npm run verify` | Reproduce the [historical offline suite](VERIFICATION.md) from the archived release checkout |
| `npm run bench` | Collect a [fresh comparison](bench/README.md) in a new directory. Stop other project loads first |
| `npm run docker:smoke -- --https` | Rebuild the Linux arm64 shop and test saved picks across container replacement behind local nginx |

To verify the examples and the [benchmark chart](BENCHMARKS.md), run `node tools/docs-sync.mjs`. After updating the measurements, run `node tools/docs-sync.mjs --write` and update the chart description in `BENCHMARKS.md`. See [npm packaging](tools/npm/README.md) for per-target standalone runtimes and offline builds.

Use Google Chrome for the browser checks. The macOS meter needs Clang and the macOS SDK. Docker is optional. All host ports default to loopback.
