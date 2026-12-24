import { DatabaseSync } from "node:sqlite"
import { useState } from "react"
import { Link, type LoadContext, type PageProps } from "vesseljs"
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
      <header><img src="/vessel.svg" alt="" width="24" /> Vessel</header>
      <section>
        <h1>My <em>crate.</em></h1>
        <p><input type="search" aria-label="Search records" placeholder="Search records"
          style={{ font: "inherit", maxWidth: "100%", border: "1px solid #927780", borderRadius: 32, padding: "8px 20px" }}
          value={query} onChange={e => search(e.target.value)} /></p>
        <div aria-live="polite">
          {matches.map(r => <div key={r.title}><code>{r.year}</code> {r.title}</div>)}
          {!matches.length && "No records found"}
        </div>
        <p><Link href="/" style={{ color: "var(--accent)" }}>Back to the starter</Link></p>
      </section>
    </main>
  )
}
