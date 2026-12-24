import { useState } from "react"
import type { LoadContext, PageProps } from "vesseljs"
import Library from "lucide-react/icons/library-big"
import Bookmark from "lucide-react/icons/bookmark"
import Check from "lucide-react/icons/check"
import Plus from "lucide-react/icons/plus"
import Trash from "lucide-react/icons/trash-2"
import { listBooks } from "../books.server"
import "./style.css"

export function load({ headers }: LoadContext) {
  headers.set("Cache-Control", "no-store")
  return listBooks()
}

const filters = ["All", "To read", "Finished"] as const

export default function LibraryPage({ data }: PageProps<typeof load>) {
  const [books, setBooks] = useState(data)
  const [filter, setFilter] = useState<typeof filters[number]>("All")
  const [title, setTitle] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const finished = books.filter(book => book.finished).length
  const shown = books.filter(book => filter === "All" || book.finished === (filter === "Finished"))

  async function save(action: { add: string } | { id: number, finished: boolean } | { remove: number }) {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      const reply = await fetch("/api/books", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action)
      })
      if (!reply.ok) throw Error()
      const next: typeof data = await reply.json()
      setBooks(next)
      if ("add" in action) {
        setFilter("All")
        setTitle("")
      }
    } catch {
      setError("Couldn’t confirm that change. Reload to check the list.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <main>
      <header>
        <div className="imprint"><Library size={20} aria-hidden="true" /> Book club</div>
        <span>Shared on this device</span>
      </header>
      <section aria-labelledby="title">
        <h1 id="title">Reading list</h1>
        <p role="status">
          {books.length ? `${finished} of ${books.length} finished` : "What should we read next?"}
        </p>
        <form onSubmit={event => {
          event.preventDefault()
          if (title.trim()) void save({ add: title.trim() })
        }}>
          <input aria-label="Book title" placeholder="Enter a book title" value={title} maxLength={100}
            onChange={event => setTitle(event.target.value)} disabled={busy} />
          <button disabled={busy || !title.trim()}><Plus size={18} aria-hidden="true" /> Add</button>
        </form>
        {error && <p role="alert">{error}</p>}
        <div className="filters" role="group" aria-label="Filter books">
          {filters.map(name => <button key={name} aria-pressed={filter === name}
            onClick={() => setFilter(name)}>{name}</button>)}
        </div>
        {shown.length === 0 && (
          <div className="empty"><Bookmark size={29} strokeWidth={1.5} aria-hidden="true" />
            {books.length === 0 ? "Add your first book above." :
              filter === "To read" ? "You’re all caught up." : "Finished books will appear here."}
          </div>
        )}
        <ul aria-label="Books" aria-busy={busy}>
          {shown.map(book => (
            <li key={book.id}>
              <button className="book" aria-pressed={book.finished} disabled={busy}
                aria-label={`Finished ${book.title}`}
                onClick={() => void save({ id: book.id, finished: !book.finished })}>
                <span className="mark" aria-hidden="true">{book.finished && <Check size={16} />}</span>
                <span>{book.title}</span>
              </button>
              <button className="remove" disabled={busy} aria-label={`Remove ${book.title}`}
                onClick={() => void save({ remove: book.id })}>
                <Trash size={17} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <footer><img src="/vessel.svg" width={16} height={17} alt="" /> Built with Vessel</footer>
    </main>
  )
}
