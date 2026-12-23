// app/page.tsx
import { useState } from "react"
import { Link, type PageProps } from "blessjs"
import { listRecords } from "../lib/catalog.server"

export async function load() {
  return { records: await listRecords() }
}

export default function Page({ data }: PageProps<typeof load>) {
  const [query, setQuery] = useState("")
  const matches = data.records.filter(record =>
    record.title.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <main>
      <h1>Records</h1>
      <input aria-label="Search records" value={query}
        onChange={event => setQuery(event.target.value)} />
      <ul>
        {matches.map(record => (
          <li key={record.slug}>
            <Link href={`/records/${record.slug}`}>{record.title}</Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
