import { randomBytes } from "node:crypto"
import { mkdirSync } from "node:fs"
import { dirname } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { releases } from "./seed.server"

type Release = (typeof releases)[number]

// Lazy and shared across rebuilt route modules. Running a build never creates
// a database. One process uses one synchronous connection for this tiny store.
const scope = globalThis as typeof globalThis & { runoutDB?: DatabaseSync }
function db() {
  if (scope.runoutDB) return scope.runoutDB
  const path = process.env.BLESS_SHOP_DB ?? ".data/shop.sqlite"
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const sql = new DatabaseSync(path, { timeout: 1500 })
  try {
    sql.exec(`
      /* BLESS_SHOP_SERVER_ONLY_7f4219 */
      PRAGMA journal_mode = WAL;
      BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS releases (
        slug TEXT PRIMARY KEY, album TEXT NOT NULL CHECK(json_valid(album))
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY, expires INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS picks (
        session TEXT REFERENCES sessions(id) ON DELETE CASCADE,
        slug TEXT REFERENCES releases(slug), PRIMARY KEY (session, slug)
      ) STRICT;
    `)
    const seed = sql.prepare("INSERT OR IGNORE INTO releases VALUES (?, ?)")
    for (const release of releases) seed.run(release.slug, JSON.stringify(release))
    sql.exec("COMMIT")
  } catch (error) {
    sql.close()
    throw error
  }
  return scope.runoutDB = sql
}

function read(json: unknown): Release {
  if (typeof json !== "string") throw Error("Invalid record in the shop database")
  return JSON.parse(json)
}

export function listRecords() {
  return db().prepare("SELECT album FROM releases ORDER BY rowid").all().map(row => {
    const { slug, title, artist, genre, price, year, tracks } = read(row.album)
    return { slug, title, artist, genre, price, year, format: tracks.length > 4 ? "LP" : "12″ EP" }
  })
}

export function findRecord(slug: string) {
  const row = db().prepare("SELECT album FROM releases WHERE slug = ?").get(slug)
  return row && read(row.album)
}

export function changeTitle(slug: string, title: string) {
  return db().prepare("UPDATE releases SET album = json_set(album, '$.title', ?) WHERE slug = ?")
    .run(title, slug).changes === 1
}

const lifetime = 30 * 24 * 60 * 60

function session(request: Request) {
  const token = request.headers.get("cookie")?.match(/(?:^|;\s*)runout=([0-9a-f]{48})(?:;|$)/)?.[1]
  if (token && db().prepare("SELECT 1 FROM sessions WHERE id = ? AND expires > unixepoch()").get(token)) {
    return token
  }
}

function picks(id?: string) {
  if (!id) return []
  return db().prepare("SELECT slug FROM picks WHERE session = ? ORDER BY rowid DESC").all(id)
    .map(row => String(row.slug))
}

export function readPicks(request: Request) {
  return picks(session(request))
}

export function setPick(request: Request, slug: string, saved: boolean, headers: Headers) {
  let id = session(request)
  if (!id) {
    if (!saved) return []
    id = randomBytes(24).toString("hex")
    db().exec("DELETE FROM sessions WHERE expires <= unixepoch()")
    db().prepare("INSERT INTO sessions VALUES (?, unixepoch() + ?)").run(id, lifetime)
    const secure = new URL(request.url).protocol === "https:" ? "; Secure" : ""
    headers.append("Set-Cookie", `runout=${id}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${lifetime}${secure}`)
  }
  const sql = saved ? "INSERT OR IGNORE INTO picks VALUES (?, ?)" :
    "DELETE FROM picks WHERE session = ? AND slug = ?"
  db().prepare(sql).run(id, slug)
  return picks(id)
}
