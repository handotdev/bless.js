# Caching

Reuse public data across requests and refresh it after a write.

[Interactive guide](https://vesseljs.com/cache) · [All guides](https://vesseljs.com/llms.txt)

## Cache a public record

By default, each page request runs its loader. Reuse the result only when every visitor can see the same data. Leave caching off for anything that depends on identity, language or location.

First create the [catalog and home page](https://vesseljs.com/data#part-1). Then add this detail page. The `cache` export lets Vessel reuse a record for up to 60 seconds.

### app/records/[slug]/page.tsx

```tsx
import { Link, type LoadContext, type PageProps } from "vessel-react"
import { listRecords } from "../../../lib/catalog.server"

export const cache = { seconds: 60 } as const

export async function load({ params }: LoadContext<"slug">) {
  const record = (await listRecords()).find(r => r.slug === params.slug)
  if (!record) throw new Response(null, { status: 404 })
  return record
}

export default function Record({ data }: PageProps<typeof load>) {
  return (
    <main>
      <title>{data.title}</title>
      <h1>{data.title}</h1>
      <Link href="/">All records</Link>
    </main>
  )
}
```

Visit `/records/blue-hour` to see Blue Hour. An unknown slug should return HTTP 404.

## Check for a cache hit

Open the catalog in a fresh private window. Follow Blue Hour, go back to the catalog and follow the same link again within 60 seconds. Run this command from the app folder and look for a hit.

```sh
npm run explain -- /records/blue-hour
```

A cookie, an authorization header or a forced reload can cause a bypass. If you tried the [preferences form](https://vesseljs.com/data#forms), clear the `view` cookie or use a fresh browser session before repeating the test. [Read the trace](https://vesseljs.com/debugging#part-3).

## Refresh after a write

A successful page `action()` clears the current renderer’s public loader cache. In a `route.ts` handler, import `invalidate` from `vessel-react/server` and call `invalidate()` after the write succeeds.

An older request still in progress cannot put stale data back after invalidation. Entries also disappear on expiry, eviction, a development rebuild or a process restart. Coordinate invalidation separately across replicas.

### What Vessel reuses

Declare a literal `cache` object beside `load` with an integer duration from 1 to 86,400 seconds. A renderer shares the validated data for a route and complete URL, including the origin and query order. Requests for the same missing entry can share one load. Vessel still renders each HTML response.

A shared loader receives a request without headers. Cookies, Authorization, Range and nonstandard headers bypass reuse. Explicit no-cache, no-store and max-age=0 do too. Setting response headers prevents storage. Never depend on mutable globals in a shared loader.

The store holds up to 512 entries and 16 MiB, including reusable compressed navigation data. The Gzip row in the [request trace](https://vesseljs.com/debugging#part-3) shows whether the server reused it. Fingerprinted assets are immutable for a year in production. Ordinary public files require revalidation.

[Next guide · Debugging](https://vesseljs.com/debugging.md)
