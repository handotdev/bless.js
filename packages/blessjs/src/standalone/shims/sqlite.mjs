import { native } from '../web-base.mjs'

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
      throw error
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
  exec(sql) {
    const id = this.#handle(), query = statement(sql)
    try { native.dbExec(id, query) }
    catch (error) {
      native.log('Bless · SQLite exec failed. Check SQL syntax, locks and write access to the database directory.')
      throw error
    }
  }
  prepare(sql) {
    this.#handle()
    const query = statement(sql)
    return {
      all: (...args) => native.dbQuery(this.#handle(), query, args, 'all'),
      get: (...args) => native.dbQuery(this.#handle(), query, args, 'get'),
      run: (...args) => native.dbQuery(this.#handle(), query, args, 'run')
    }
  }
}

function statement(sql) {
  if (typeof sql !== 'string' || sql.includes('\0')) throw new TypeError('Expected a SQL string.')
  return sql
}
