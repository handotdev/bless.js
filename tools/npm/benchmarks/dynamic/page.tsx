import type { LoadContext, PageProps } from "vessel-react"
import { findRecord, readPicks } from "../lib/catalog.server"

export function load({ request }: LoadContext) {
  const record = findRecord("blue-hour")
  if (!record) throw new Response(null, {status:404})
  const picks = readPicks(request)
  return { title: record.title, artist: record.artist, saved: picks.includes(record.slug), count: picks.length }
}

export default function Page({ data }: PageProps<typeof load>) {
  return <main>
    <title>Runout Records</title>
    <h1>{data.title}</h1>
    <p>{data.artist}</p>
    <p>Saved records <strong>{data.count}</strong></p>
    <form method="post" action="/pick">
      <button type="submit" name="intent" value={data.saved ? "remove" : "save"}>
        {data.saved ? "Remove" : "Save"}
      </button>
    </form>
  </main>
}
