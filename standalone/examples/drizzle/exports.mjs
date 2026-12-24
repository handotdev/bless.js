// Shared ESM entry and declaration source. Limit this to reviewed SQLite
// helpers so the browser and server cannot accidentally select two drivers.
export { drizzle } from 'drizzle-orm/sqlite-proxy'
export { blob, check, index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
export {
  and, asc, between, count, desc, eq, gt, gte, inArray, isNotNull, isNull,
  like, lt, lte, ne, not, or, sql
} from 'drizzle-orm'
