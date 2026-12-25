import { randomBytes } from "node:crypto"
import { DatabaseSync } from "node:sqlite"
import type { ActionContext, LoadContext, PageProps } from "blessjs"
import { RecordRow } from "./record-row"
import "./style.css"

function database() {
  const db = new DatabaseSync(process.env.SHELF_DB ?? "shelf.sqlite", { timeout: 1500 })
  db.exec("CREATE TABLE IF NOT EXISTS records (shelf TEXT, title TEXT, PRIMARY KEY(shelf, title))")
  return db
}

function shelf(request: Request) {
  return request.headers.get("cookie")?.match(/(?:^|;\s*)shelf=([0-9a-f]{48})(?:;|$)/)?.[1]
}

export function load({ request }: LoadContext) {
  const id = shelf(request)
  if (!id) return { titles: [] as string[] }
  const db = database()
  try {
    const rows = db.prepare("SELECT title FROM records WHERE shelf = ? ORDER BY rowid DESC").all(id)
    return { titles: rows.map(row => String(row.title)) }
  } finally {
    db.close()
  }
}

export function action({ formData, request, headers }: ActionContext) {
  const title = formData.get("title")?.trim()
  const intent = formData.get("intent")
  if (formData.getAll("title").length !== 1 || !title || title.length > 96) {
    return { error: "Enter a record title between 1 and 96 characters." }
  }
  if (formData.getAll("intent").length !== 1 || (intent !== "save" && intent !== "remove")) {
    return { error: "Choose Save or Remove." }
  }
  const candidate = shelf(request)
  const db = database()
  try {
    // Only reuse a key that already has a shelf. After the last removal
    // the next save will mint a new key, even for a well-formed cookie.
    const current = candidate && db.prepare("SELECT 1 FROM records WHERE shelf = ?").get(candidate)
      ? candidate : undefined
    const id = current ?? randomBytes(24).toString("hex")
    if (intent === "remove") {
      db.prepare("DELETE FROM records WHERE shelf = ? AND title = ?").run(id, title)
    } else {
      db.prepare("INSERT OR IGNORE INTO records VALUES (?, ?)").run(id, title)
      if (!current) {
        const secure = new URL(request.url).protocol === "https:" ? "; Secure" : ""
        headers.append("Set-Cookie", `shelf=${id}; HttpOnly; Path=/; SameSite=Lax${secure}`)
      }
    }
  } finally {
    db.close()
  }
}

export default function Shelf({ data, actionData }: PageProps<typeof load, typeof action>) {
  return (
    <main>
      <title>Listening shelf</title>
      <h1>Listening shelf</h1>
      <form method="post">
        <label htmlFor="title">Record title</label>
        <div>
          <input id="title" name="title" maxLength={96} placeholder="Blue Hour" />
          <button name="intent" value="save">Save</button>
        </div>
        {actionData && <p role="alert">{actionData.error}</p>}
      </form>
      <h2>Saved records ({data.titles.length})</h2>
      <ul>
        {data.titles.map(title => <RecordRow key={title} title={title} />)}
      </ul>
    </main>
  )
}
