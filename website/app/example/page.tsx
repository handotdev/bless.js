import { useState } from "react"
import type { PageProps } from "blessjs"
import "./player.css"

export function load() {
  return { records: ["Blue Hour", "After Rain", "Melt Index", "Soft Focus"] }
}

export default function Player({ data }: PageProps<typeof load>) {
  const [i, set] = useState(0)
  const title = data.records[i]
  const slug = title.toLowerCase().replace(" ", "-")

  return (
    <section className="player">
      <img src={`/sleeves/${slug}.svg`} alt="" width="172" height="172" />
      <h2 aria-live="polite">{title}</h2>
      <button onClick={() => set((i + 1) % data.records.length)}>
        Next record →
      </button>
    </section>
  )
}
