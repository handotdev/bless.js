import { DatabaseSync } from "node:sqlite"
import { drizzle } from "drizzle-orm/sqlite-proxy"
import { blob, integer, sqliteTable } from "drizzle-orm/sqlite-core"
import { eq } from "drizzle-orm"
import * as v from "valibot"

const details = v.strictObject({ title: v.string() })
const books = sqliteTable("books", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  details: blob("details", { mode: "json" }).$type<v.InferOutput<typeof details>>().notNull(),
  finished: integer("finished", { mode: "boolean" }).notNull().default(false),
})

function open() {
  const sqlite = new DatabaseSync(process.env.VESSEL_READING_DB ?? "library.sqlite", { timeout: 1500 })
  try {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS books (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        details BLOB NOT NULL CHECK(json_valid(CAST(details AS TEXT))),
        finished INTEGER NOT NULL DEFAULT 0 CHECK(finished IN (0, 1))
      ) STRICT
    `)
    // The proxy runs locally. DatabaseSync returns named fields. This app
    // has just one projection, so give Drizzle the exact column order.
    return drizzle(async (statement, params, method) => {
      const prepared = sqlite.prepare(statement)
      if (method === "run") {
        prepared.run(...params)
        return { rows: [] }
      }
      if (method !== "all") throw new Error("This library supports run and all")
      return { rows: prepared.all(...params).map(row => [row.id, row.details, row.finished]) }
    })
  } catch (error) {
    sqlite.close()
    throw error
  }
}

let connection: ReturnType<typeof open> | undefined
const db = () => connection ??= open()

export async function listBooks() {
  const rows = await db().select({ id: books.id, details: books.details, finished: books.finished })
    .from(books).orderBy(books.id).all()
  return rows.map(({ id, details: value, finished }) => {
    const { title } = v.parse(details, value)
    return { id, title, finished }
  })
}

type Change = { add: string } | { id: number, finished: boolean } | { remove: number }

export async function changeBook(change: Change) {
  if ("add" in change) {
    await db().insert(books).values({ details: { title: change.add } }).run()
  } else if ("remove" in change) {
    await db().delete(books).where(eq(books.id, change.remove)).run()
  } else {
    await db().update(books).set({ finished: change.finished }).where(eq(books.id, change.id)).run()
  }
  return listBooks()
}
