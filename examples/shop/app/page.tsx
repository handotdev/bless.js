import { useEffect, useRef, useState, type MouseEvent } from "react"
import { Link, type LoadContext, type PageProps } from "blessjs"
import { listRecords } from "../lib/catalog.server"
import { Shelf, ViewOptions } from "./shelf"
import { Icon } from "./icons"

export const cache = { seconds: 60 } as const

export async function load({ request }: LoadContext) {
  const params = new URL(request.url).searchParams
  return {
    records: listRecords(),
    query: params.get("q") ?? "",
    genre: params.get("genre") ?? "",
    testing: process.env.BLESS_TEST === "1" && params.get("test") === "1"
  }
}

function catalogURL(query: string, genre: string) {
  const params = new URLSearchParams()
  if (query) params.set("q", query)
  if (genre) params.set("genre", genre)
  return params.size ? `/?${params}` : "/"
}

export default function Page({ data }: PageProps<typeof load>) {
  const genres = ["", ...new Set(data.records.map(record => record.genre))]
  const [genre, setGenre] = useState(genres.includes(data.genre) ? data.genre : "")
  const [query, setQuery] = useState(data.query)
  const input = useRef<HTMLInputElement>(null)
  const words = query.toLowerCase().trim().split(/\s+/)
  const matches = data.records.filter(record => {
    if (genre && genre !== record.genre) return false
    const terms = [record.title, record.artist, record.genre, record.year].join(" ").toLowerCase()
    return words.every(word => terms.includes(word))
  })

  function filter(text: string, category: string) {
    setQuery(text)
    setGenre(category)
    history.replaceState(history.state, "", catalogURL(text, category))
  }

  function pickGenre(event: MouseEvent, category: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    filter(query, category)
  }

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey ||
          event.target === input.current) return
      event.preventDefault()
      input.current?.focus()
    }
    window.addEventListener("keydown", focusSearch)
    return () => window.removeEventListener("keydown", focusSearch)
  }, [])

  return (
    <main className="frame catalog">
      <title>New arrivals · Runout Records</title>
      <div className="headline">
        <h1>New arrivals</h1>
        <form role="search" className="search" action="/" method="get" onSubmit={event => {
          event.preventDefault()
          filter(query, genre)
        }}>
          <button type="submit" aria-label="Search"><Icon name="search" /></button>
          {genre && <input type="hidden" name="genre" value={genre} />}
          <input ref={input} aria-label="Search records" name="q" placeholder="Search records or artists"
            value={query} maxLength={150} autoComplete="off" enterKeyHint="search"
            onChange={event => filter(event.target.value, genre)}
            onKeyDown={event => { if (event.key === "Escape") filter("", genre) }} />
          {query ? (
            <button type="button" aria-label="Clear search" onClick={() => { filter("", genre); input.current?.focus() }}>
              <Icon name="clear" />
            </button>
          ) : <kbd aria-hidden="true">/</kbd>}
        </form>
      </div>
      <div className="controls">
        <nav className="genres" aria-label="Filter by genre">
          {genres.map(category => (
            <a key={category} href={catalogURL(query, category)} aria-current={genre === category ? "true" : undefined}
              onClick={event => pickGenre(event, category)}>{category || "All records"}</a>
          ))}
        </nav>
        <label className="genre-picker">
          <span className="visually-hidden">Filter by genre</span>
          <select value={genre} onChange={event => filter(query, event.target.value)}>
            {genres.map(category => <option key={category} value={category}>{category || "All records"}</option>)}
          </select>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M2 5l6 6 6-6" stroke="currentColor" strokeWidth="1.8" />
          </svg>
        </label>
        <ViewOptions count={matches.length} />
      </div>
      {matches.length > 0 ? (
        <Shelf records={matches} />
      ) : (
        <div className="blank">
          <h2>No records found</h2>
          <p>Try another title or artist, or browse the full collection.</p>
          <a href="/" className="action" onClick={event => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            filter("", "")
            input.current?.focus()
          }}>
            Clear all filters
          </a>
        </div>
      )}
      {data.testing && <nav className="test-links">
        <Link href="/slow">Slow route</Link>
        <Link href="/broken">Broken route</Link>
        <Link href="/broken?retry=1">Retry route</Link>
        <Link href="/records/missing">Missing record</Link>
      </nav>}
    </main>
  )
}
