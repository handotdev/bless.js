# Routing

Match a URL to a page, share a layout and add an API.

[Interactive guide](https://vesseljs.com/routing) · [All guides](https://vesseljs.com/llms.txt)

## Match a URL to a file

Each folder under `app/` adds a segment to the URL. Use `page.tsx` for a React page and `route.ts` for an HTTP response such as JSON.

| File | URL |
| --- | --- |
| `app/page.tsx` | `/` |
| `app/weather/page.tsx` | `/weather` |
| `app/weather/[city]/page.tsx` | `/weather/Oslo` |
| `app/api/records/route.ts` | `/api/records` |

A page exports a React component as its default. Start with the [weather page](https://vesseljs.com/start#part-3) or follow the example below on its own.

## Read path and query values

Create `app/weather/[city]/page.tsx`. Keep the brackets in the folder name. One file now handles `/weather/Oslo`, `/weather/Tokyo` and any other city.

Visit `/weather/Oslo?units=F` after saving. You should see “Oslo (F)”. The server runs `load()` and passes its result to the component as `data`.

### app/weather/[city]/page.tsx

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

The path supplies `params.city`. The query supplies `units`. Remove `?units=F` to see “Oslo (C)”. Save city changes only the button in this tab. To save on the server, [use an action](https://vesseljs.com/data#forms).

## Share a layout and link pages

Put shared UI in `app/layout.tsx`. Render `children` where each page should appear. A layout inside a folder wraps just those pages. Try this one with the [city page](https://vesseljs.com/routing#part-2).

### app/weather/layout.tsx

```tsx
import type { ReactNode } from "react"
import { Link } from "vessel-react"

export default function WeatherLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <nav aria-label="Cities">
        <Link href="/weather/Oslo">Oslo</Link>
        {" · "}
        <Link href="/weather/Tokyo?units=F">Tokyo</Link>
      </nav>
      {children}
    </>
  )
}
```

Open `/weather/Oslo`, then follow Tokyo. The heading changes to “Tokyo (F)” while the city links stay mounted. `Link` renders a regular anchor and supports client navigation. Vessel supplies the HTML document. Set the title with `<title>` in the page.

## Add styles and static files

Import plain CSS in a layout to share styles. For a component, import a `*.module.css` file and use its class names. Reference files in `public/` from the site root. For example, `public/mark.svg` is available at `/mark.svg`. Keep private files outside that folder.

## Return JSON from an API

To accept a form on the current page, [use an action](https://vesseljs.com/data#forms). For a separate endpoint, export a function named after the HTTP method. It receives a Web `Request` and a second argument with `params`, and returns a `Response`.

### app/api/records/route.ts

```ts
export function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? ""
  return Response.json({ q, records: ["Blue Hour"].filter(title => title.includes(q)) })
}
```

Open `/api/records?q=Blue`. The JSON should include `Blue Hour`. Try `?q=Red` to get an empty list.

## Match several path segments

A catch-all folder such as `[...slug]` matches one or more segments. At `/docs/guides/routing`, `params.slug` is `["guides", "routing"]`. Add `app/docs/page.tsx` separately to serve `/docs`.

The second type argument in `LoadContext<never, "slug">` names the array parameter. Open `/docs/guides/routing` after saving this page. You should see “guides / routing”.

### app/docs/[...slug]/page.tsx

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

A regular server matches new paths on request. For [static export](https://vesseljs.com/deployment#export), `generateStaticParams()` lists the paths to build. The [standalone build](https://vesseljs.com/deployment#part-4) rejects catch-all routes.

## Redirect URLs and handle errors

With the [catch-all page](https://vesseljs.com/routing#catch-all) in place, add these rules beside `package.json`. Visit `/old/guides/routing?q=blue`. The server redirects to `/docs/guides/routing?q=blue` and preserves the query.

The first matching redirect runs before slash rules, public files and pages. Set `permanent` to true for 308 or omit it for 307. Set `trailingSlash` to `always` or `never` to enforce one form. The default, `ignore`, accepts either.

### vessel.config.json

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

Use `app/404.tsx` for missing pages and `app/error.tsx` for unexpected failures. Each exports a default component receiving `ErrorPageProps`. Read `data.status`, `data.title` and `data.detail`. The root layout wraps the component. Leave out `load`. [Compare build support](https://vesseljs.com/deployment#builds).

## Route types and matching rules

Use `LoadContext<"city">` for a single `[city]` folder. For two parameters, use a union such as `LoadContext<"artist" | "slug">`. Keep these names in sync with the folders.

At each segment, Vessel tries a literal name first, then a single parameter, then a catch-all. A public file wins over a dynamic route. Patterns that differ only in parameter names conflict. Move one under another literal path.

The matcher decodes each segment once. It rejects repeated slashes, dot segments, invalid escapes, backslashes and encoded slashes. Browsers may normalize a URL before sending it.

A `route.ts` file can export GET, POST, PUT, PATCH, DELETE, HEAD or OPTIONS. GET also handles HEAD unless overridden. The default OPTIONS response is 204 with an Allow header. Unsupported methods return 405 with Allow.

[Next guide · Data & forms](https://vesseljs.com/data.md)
