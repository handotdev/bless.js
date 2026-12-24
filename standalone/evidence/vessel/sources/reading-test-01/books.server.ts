import { DatabaseSync } from "node:sqlite"
import { eq } from "drizzle-orm"
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"
import { drizzle } from "drizzle-orm/sqlite-proxy"

const books = sqliteTable("books", {
  id: integer("id").primaryKey(),
  title: text("title").notNull(),
  finished: integer("finished", { mode: "boolean" }).notNull().default(false)
})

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
    // This driver runs locally. Only the SELECT below returns rows. Drizzle
    // expects column positions, while DatabaseSync returns named fields.
    return drizzle(async (statement, params, method) => {
      const prepared = sqlite.prepare(statement)
      if (method === "run") {
        prepared.run(...params)
        return { rows: [] }
      }
      if (method !== "all") throw new Error("Only run and all are supported in this example")
      const rows = prepared.all(...params).map(row => [row.id, row.title, row.finished])
      return { rows }
    })
  } catch (error) {
    sqlite.close()
    throw error
  }
}

let connection: ReturnType<typeof open> | undefined
const db = () => connection ??= open()

export function listBooks() {
  return db().select({ id: books.id, title: books.title, finished: books.finished })
    .from(books).orderBy(books.id).all()
}

type Change = { add: string } | { id: number, finished: boolean } | { remove: number }

export async function changeBook(change: Change) {
  if ("add" in change) {
    await db().insert(books).values({ title: change.add }).run()
  } else if ("remove" in change) {
    await db().delete(books).where(eq(books.id, change.remove)).run()
  } else {
    await db().update(books).set({ finished: change.finished }).where(eq(books.id, change.id)).run()
  }
  return listBooks()
}
