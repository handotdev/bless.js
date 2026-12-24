import { DatabaseSync } from "node:sqlite"
import { sql, type SQL } from "drizzle-orm/sql"
import { CasingCache } from "drizzle-orm/casing"
import * as v from "valibot"

function open() {
  const sqlite = new DatabaseSync(process.env.VESSEL_READING_DB ?? "books.sqlite", { timeout: 1500 })
  try {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS books (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        finished INTEGER NOT NULL DEFAULT 0 CHECK(finished IN (0, 1))
      ) STRICT
    `)
    return sqlite
  } catch (error) {
    sqlite.close()
    throw error
  }
}

let connection: DatabaseSync | undefined
const casing = new CasingCache()

// Use Drizzle's SQL templates with SQLite positional parameters.
// The projection and all identifiers are fixed by the application.
function prepare(query: SQL) {
  const built = query.toQuery({
    casing,
    escapeName: name => '"' + name.replaceAll('"', '""') + '"',
    escapeParam: () => "?",
    escapeString: value => "'" + value.replaceAll("'", "''") + "'"
  })
  const values = built.params.map(value => {
    if (typeof value === "string" || typeof value === "number") return value
    throw new TypeError("Books only bind text and numbers")
  })
  const statement = (connection ??= open()).prepare(built.sql)
  return { statement, values }
}

const row = v.object({
  id: v.number(),
  title: v.string(),
  finished: v.pipe(v.picklist([0, 1]), v.transform(flag => flag === 1))
})

export async function listBooks() {
  const { statement, values } = prepare(sql`SELECT id, title, finished FROM books ORDER BY id`)
  return v.parse(v.array(row), statement.all(...values))
}

type Change = { add: string } | { id: number, finished: boolean } | { remove: number }

export async function changeBook(change: Change) {
  const query = "add" in change
    ? sql`INSERT INTO books (title) VALUES (${change.add})`
    : "remove" in change
      ? sql`DELETE FROM books WHERE id = ${change.remove}`
      : sql`UPDATE books SET finished = ${Number(change.finished)} WHERE id = ${change.id}`
  const { statement, values } = prepare(query)
  statement.run(...values)
  return listBooks()
}
