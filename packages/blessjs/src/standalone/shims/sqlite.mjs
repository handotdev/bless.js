import { native } from '../web-base.mjs'
import { rememberFailure } from '../db-errors.mjs'

// Only split an unambiguous, leading WAL transition. The native helper
// receives no caller SQL. All other statements execute exactly once.
const wal = /^[\t\r\n ]*PRAGMA[\t\r\n ]+journal_mode[\t\r\n ]*=[\t\r\n ]*WAL[\t\r\n ]*(?:;|$)/i

// The scope is a small, synchronous SQLite surface for the embedded application.
// The native bridge owns all connections and statements and checks each handle.
export class DatabaseSync {
  #id
  constructor(path, options = {}) {
    if (typeof path !== 'string' || !path || path.includes('\0')) throw new TypeError('Expected a SQLite path.')
    if (Object.keys(options).some(key => key !== 'timeout'))
      throw new TypeError('Standalone SQLite supports only the timeout option.')
    if (path === ':memory:' && native.workers > 1) {
      const message = 'Each worker has separate memory. Use a SQLite file or run with --workers 1 for :memory:.'
      native.log('Bless · ' + message)
      throw new TypeError(message)
    }
    const timeout = options.timeout ?? 0
    if (!Number.isInteger(timeout) || timeout < 0 || timeout > 1500) throw new RangeError('Use a SQLite timeout from 0 to 1500 ms.')
    try { this.#id = native.dbOpen(path, timeout) }
    catch (error) {
      native.log('Bless · SQLite could not open the database. Check the database path and writable data directory.')
      throw rememberFailure(error, 'open')
    }
  }
  #handle() {
    if (this.#id == null) throw new Error('Database closed.')
    return this.#id
  }
  close() {
    native.dbClose(this.#handle())
    this.#id = null
  }
  get isOpen() { return this.#id != null }
  get isTransaction() { return native.dbTransaction(this.#handle()) }
  exec(sql) {
    const id = this.#handle()
    let query = statement(sql)
    const prefix = native.dbWal && wal.exec(query)
    if (prefix) {
      try { native.dbWal(id) }
      catch (error) { throw rememberFailure(error, 'wal') }
      query = query.slice(prefix[0].length)
    }
    if (!query) return
    try { native.dbExec(id, query) }
    catch (error) {
      if (!native.issue) native.log('Bless · SQLite exec failed. Check SQL syntax, locks and write access to the database directory.')
      throw rememberFailure(error, 'exec')
    }
  }
  prepare(sql) {
    this.#handle()
    const query = statement(sql)
    const call = (mode, args) => {
      try { return native.dbQuery(this.#handle(), query, args, mode) }
      catch (error) { throw rememberFailure(error, mode) }
    }
    return { all:(...args) => call('all', args), get:(...args) => call('get', args), run:(...args) => call('run', args) }
  }
}

function statement(sql) {
  if (typeof sql !== 'string' || sql.includes('\0')) throw new TypeError('Expected a SQL string.')
  return sql
}
