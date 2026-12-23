import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { Icon } from "./icons"

type Shelf = {
  picks: string[] | null
  pending: boolean
  save: (slug: string, title: string, saved: boolean) => void
  view: "list" | "grid"
  setView: (view: Shelf["view"]) => void
}

const Store = createContext<Shelf | null>(null)

export function useShelf() {
  const shelf = useContext(Store)
  if (!shelf) throw Error("Mount the shop layout before rendering a shelf.")
  return shelf
}

async function loadPicks(init?: RequestInit): Promise<string[]> {
  const response = await fetch("/api/records", { ...init, cache: "no-store" })
  if (!response.ok) throw Error("Could not reach the shop")
  return (await response.json()).picks
}

// This provider lives in the persistent layout. Public, cacheable loaders
// never receive a shopper's saved records.
export function ShelfProvider({ children }: { children: ReactNode }) {
  const [picks, setPicks] = useState<string[] | null>(null)
  const [pending, setPending] = useState(false)
  const [view, setView] = useState<Shelf["view"]>("grid")
  const [failure, setFailure] = useState("")
  const [notice, setNotice] = useState("")
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    loadPicks({ signal: controller.signal }).then(setPicks).catch(() => {
      if (!controller.signal.aborted) setFailure("Couldn’t load your saved picks.")
    })
    return () => controller.abort()
  }, [attempt])

  async function save(slug: string, title: string, saved: boolean) {
    // Serialize writes, including the first one which creates a session.
    if (pending || !picks) return
    setPending(true)
    setFailure("")
    try {
      setPicks(await loadPicks({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, saved })
      }))
      setNotice(saved ? `Saved ${title}` : `Removed ${title}`)
    } catch {
      setFailure("Couldn’t update your picks. Check your connection and reload them.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Store.Provider value={{ picks, pending, save, view, setView }}>
      <span role="status" className="visually-hidden">{notice}</span>
      {failure && <div className="notice" role="alert">
        {failure} <button onClick={() => { setFailure(""); setPicks(null); setAttempt(n => n + 1) }}>Reload picks</button>
      </div>}
      {children}
    </Store.Provider>
  )
}

export function Save({ slug, title, expanded = false }: { slug: string, title: string, expanded?: boolean }) {
  const { picks, save, pending } = useShelf()
  const saved = picks?.includes(slug) ?? false
  const label = `${saved ? "Remove" : "Save"} ${title}`
  return (
    <button type="button" data-save={slug} className={expanded ? "save action" : "save heart"}
      title={label} aria-label={label} aria-pressed={saved} disabled={!picks}
      aria-disabled={!picks || pending} onClick={() => save(slug, title, !saved)}>
      <Icon name="heart" fill={saved} />
      {expanded && (saved ? "Remove" : "Save")}
    </button>
  )
}
