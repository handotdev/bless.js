import { createContext, useContext, useState, type ReactNode } from "react"
import { Icon } from "./icons"

type Shelf = {
  picks: string[]
  view: "list" | "grid"
  setView: (view: Shelf["view"]) => void
}
type PickState = { data?: { initial?: string[] }, actionData?: { error: string } }

const Store = createContext<Shelf | null>(null)

export function useShelf() {
  const shelf = useContext(Store)
  if (!shelf) throw Error("Mount the shop layout before rendering a shelf.")
  return shelf
}

// This shop has one layout. Its child is the selected page. Every page
// returns the current shopper's picks, so the header and all the cards
// update together, including on the very first HTML response.
export function ShelfProvider({ children, page }: { children: ReactNode, page: PickState }) {
  const [view, setView] = useState<Shelf["view"]>("grid")
  const picks = page.data?.initial ?? []
  return (
    <Store.Provider value={{ picks, view, setView }}>
      <span role="status" className="visually-hidden">{picks.length} saved records</span>
      {page.actionData && <p role="alert" className="notice">{page.actionData.error}</p>}
      {children}
    </Store.Provider>
  )
}

export function Save({ slug, title, expanded = false }: { slug: string, title: string, expanded?: boolean }) {
  const saved = useShelf().picks.includes(slug)
  const label = `${saved ? "Remove" : "Save"} ${title}`
  return (
    <form method="post" className="pick">
      <input type="hidden" name="slug" value={slug} />
      <button type="submit" data-save={slug} className={expanded ? "save action" : "save heart"}
        title={label} aria-label={label} aria-pressed={saved}
        name="intent" value={saved ? "remove" : "save"}>
        <Icon name="heart" fill={saved} />
        {expanded && (saved ? "Remove" : "Save")}
      </button>
    </form>
  )
}
