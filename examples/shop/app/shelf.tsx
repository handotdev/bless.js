import { Link } from "blessjs"
import type { listRecords } from "../lib/catalog.server"
import { Icon } from "./icons"
import { Save, useShelf } from "./picks"

type Records = ReturnType<typeof listRecords>

export function ViewOptions({ count }: { count: number }) {
  const { view, setView } = useShelf()
  return (
    <div className="view-options">
      <span role="status">{count} {count === 1 ? "record" : "records"}</span>
      <div className="view-buttons" role="group" aria-label="Record layout">
        <button aria-label="Grid view" aria-pressed={view === "grid"} onClick={() => setView("grid")}>
          <Icon name="grid" fill />
        </button>
        <button aria-label="List view" aria-pressed={view === "list"} onClick={() => setView("list")}>
          <Icon name="list" />
        </button>
      </div>
    </div>
  )
}

export function Shelf({ records }: { records: Records }) {
  const { view } = useShelf()
  return (
    <ul className="shelf" aria-label="Records" data-view={view}>
      {records.map(({ slug, title, artist, genre, year, format, price }, index) => (
        <li key={slug} data-slug={slug}>
          <span className="sleeve">
            <img src={`/sleeves/${slug}.svg`} width="720" height="720" alt=""
              loading={index < 4 ? "eager" : "lazy"} />
          </span>
          <span className="credit">
            <strong><Link href={`/records/${slug}`} aria-describedby={`artist-${slug} price-${slug}`}>{title}</Link></strong>
            <span id={`artist-${slug}`}>{artist}</span>
          </span>
          <span className="edition">{genre} <i>·</i> {year} <i>·</i> {format}</span>
          <span className="price" id={`price-${slug}`}>${price}</span>
          <Save slug={slug} title={title} />
        </li>
      ))}
    </ul>
  )
}
