import { useState } from "react"
import type { readRecord } from "./catalog.server"

type Entry = Awaited<ReturnType<typeof readRecord>>

export default function View({ data }: { data: Entry }) {
  const [query, setQuery] = useState("")
  const [count, setCount] = useState(0)
  const matches = data.tracks.filter(track => track.title.toLowerCase().includes(query.toLowerCase()))
  return (
    <main data-record={data.slug} data-serial={data.serial}>
      <h1>Listening room</h1>
      <p>On air <b>{data.slug}</b></p>
      <input aria-label="Search" placeholder="Search tracks" value={query}
        onChange={event => setQuery(event.target.value)} />
      <button onClick={() => setCount(n => n + 1)}>{`Picks ${count}`}</button>
      <ol>{matches.map(track => <li key={track.id}>{track.title}</li>)}</ol>
      <Link href={data.slug === "index" ? "/records/blue-hour" : "/"}>
        {data.slug === "index" ? "Play Blue Hour" : "Browse all"}
      </Link>
      <footer>{data.serial}</footer>
    </main>
  )
}
