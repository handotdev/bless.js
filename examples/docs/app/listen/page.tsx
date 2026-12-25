import { useState } from "react"
import type { PageProps } from "vessel-react"
import { catalog } from "../../lib/catalog.server"

export async function load() {
  return { records: await catalog() }
}

export default function Player({ data }: PageProps<typeof load>) {
  const [i, set] = useState(0)
  const record = data.records[i]

  return (
    <section className="player">
      <img src={record.art} alt="" width="214" height="214" />
      <h2 aria-live="polite">{record.title}</h2>
      <p>{record.artist}</p>
      <button onClick={() => set((i + 1) % data.records.length)}>
        Next record →
      </button>
    </section>
  )
}
