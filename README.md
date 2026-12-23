# ✦ Bless

**React without the ceremony.** One folder of TypeScript files. A loader runs on the server, its return value becomes a typed prop, and the component hydrates with ordinary React hooks.

This is a local alpha. Use Node 22.18.0 or newer and npm 10. The bundled Blood 0.0.19 listener has been exercised on Apple silicon and Linux arm64 with glibc. Use `--engine node` for a direct Node server. The CLI never switches engines on its own.

## Start with the local packages

In this checkout run `npm run create -- my-app --offline`. If all you have is this README and the two tarballs, use an empty working directory containing them. The generator carries the same runtime and a lockfile. npm may fetch public dependencies on the first run.

```sh
mkdir generator
npm install --prefix generator --ignore-scripts --no-audit --no-fund ./create-bless-0.1.0-alpha.1.tgz
./generator/node_modules/.bin/create-bless my-app
cd my-app
npm run dev
```

Open [the app](http://127.0.0.1:3000). Add two stars. Change `greeting` from `"Hello"` to `"Morning"` in `app/page.tsx` and save. The heading and tab title change together. Both stars stay. Keep the dev server running while you add the page below. Use `npm run dev -- --port 3100` if port 3000 is busy. Run `npm run check` to check just the types. To serve a production build, stop dev with Ctrl-C and run `npm run build && npm start`.

## Add a page

A page can be as small as `export default function Page() { return <h1>Hello</h1> }`. A folder named `[city]` matches one segment. Save this as `app/weather/[city]/page.tsx` and go to [the new route](http://127.0.0.1:3000/weather/Oslo).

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

Use `npm run explain -- /weather/Oslo` in another terminal. It reads build metadata and a recent local trace without making a request. For machine-readable output, use `npm run --silent explain -- /weather/Oslo --json`. Include the exact query string in quotes when inspecting a filtered URL.

| File | Meaning |
| --- | --- |
| `app/page.tsx` | Home page |
| `app/layout.tsx` | Default component around `children`. Nested layouts stay mounted as you follow `Link` anchors. Bless owns the document. |
| `app/records/[slug]/page.tsx` | One dynamic segment. Annotate the loader with `LoadContext<"slug">`. For two names use a union such as `LoadContext<"artist" \| "slug">`. |
| `app/api/records/route.ts` | Export HTTP methods taking a Web Request and returning a Web Response. |
| `lib/catalog.server.ts` | Private module. Import it only for loaders or API routes. |
| `public/mark.svg` | Available at `/mark.svg`. Import plain CSS or `*.module.css` from components. |

## Return data deliberately

The loader runs once for initial HTML. Its return value is **public**. Return JSON primitives, arrays and plain objects. Convert dates to strings. The component and browser see the same snapshot. Store shareable search state in the URL. When navigating, the browser loads data and route code together.

Use `throw new Response(null, { status: 404 })` for a missing item. For a redirect use `throw new Response(null, { status: 303, headers: { Location: "/" } })`. Unexpected errors produce a recovery page. To set cookies use `headers.append("Set-Cookie", value)` once per cookie.

By default data is fresh. For a public loader that needs no identity or response headers, add `export const cache = { seconds: 60 } as const` directly in the page. The process shares data by route and full URL. Cookies, authorization, explicit bypass headers and private requests skip sharing. A shared loader gets a headerless request. Use `invalidate()` from `"blessjs/server"` inside an API handler after changing data. This clears the process's public loader entries. No TypeScript analysis can discover every data source or privacy requirement.

## Add an API

Save as `app/api/records/route.ts`. A named `GET` handles GET and HEAD. Add `POST` to accept writes. Validate inputs and authorize any real mutations.

```ts
export function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? ""
  return Response.json({ q, records: ["Blue Hour"].filter(title => title.includes(q)) })
}
```

Open [the local shop and verification guide](START-HERE.md) in the full project. For the exact catalog example see [tests/fixture/app/page.tsx](tests/fixture/app/page.tsx). The application uses the same public API as [the shop](examples/shop/).
