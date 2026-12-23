import { Link, type LoadContext, type PageProps } from "blessjs"
import { listRecords, readPicks } from "../../lib/catalog.server"
import { useShelf } from "../picks"
import { Shelf, ViewOptions } from "../shelf"

export async function load({ request, headers }: LoadContext) {
  headers.set("Cache-Control", "private, no-store")
  return { records: listRecords(), initial: readPicks(request) }
}

export default function Saved({ data }: PageProps<typeof load>) {
  const { picks } = useShelf()
  const saved = picks ?? data.initial
  const records = data.records.filter(record => saved.includes(record.slug))
    .sort((a, b) => saved.indexOf(a.slug) - saved.indexOf(b.slug))

  return (
    <main className="frame catalog">
      <title>Saved picks · Runout Records</title>
      <div className="headline">
        <h1>Saved picks</h1>
        {records.length > 0 && <ViewOptions count={records.length} />}
      </div>
      {records.length > 0 ? <Shelf records={records} /> : (
        <div className="blank saved-empty">
          <svg width="144" height="116" viewBox="0 0 144 116" aria-hidden="true" fill="none" stroke="currentColor"
            strokeWidth="3" strokeLinejoin="round">
            <g transform="rotate(-12 70 55)">
              <rect x="36" y="14" width="72" height="72" fill="var(--paper)" />
              <circle cx="72" cy="50" r="29" fill="currentColor" />
              <circle cx="72" cy="50" r="10" fill="var(--red)" />
              <path stroke="var(--paper)" strokeWidth="1.5" d="M48 48a24 24 0 0 1 12-19m-7 19a19 19 0 0 1 10-15" />
            </g>
            <path fill="var(--paper)" d="M18 57h108l-7 45H25z" />
            <path strokeLinecap="round" d="M60 71h24M18 88h108" />
          </svg>
          <h2>Your crate is empty</h2>
          <p>Tap the heart beside a record to save it here on this browser.</p>
          <Link href="/" className="action">Browse records</Link>
        </div>
      )}
    </main>
  )
}
