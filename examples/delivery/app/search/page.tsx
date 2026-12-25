import { useState } from "react"
import { Link, type LoadContext, type PageProps } from "blessjs"
import { load as readShelf } from "../page"

export function load(context: LoadContext) {
  return { ...readShelf(context), query: new URL(context.request.url).searchParams.get("q") ?? "" }
}

export default function Search({ data }: PageProps<typeof load>) {
  const [query, change] = useState(data.query)
  const matches = data.titles.filter(title => title.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <main>
      <title>Search | Side A</title>
      <h1>Search</h1>
      <form method="get">
        <label htmlFor="query">Find a saved record</label>
        <div>
          <input id="query" type="search" name="q" placeholder="Start typing" value={query}
            onChange={event => change(event.target.value)} />
          <button>Search</button>
        </div>
      </form>
      <h2 aria-live="polite">Matches ({matches.length})</h2>
      <ul>{matches.map(title => <li key={title}>{title}</li>)}</ul>
      <Link href="/">Back to shelf</Link>
    </main>
  )
}
