// Only native SQLite calls can register an error. Exceptions from application
// code can be any value, even objects whose getters throw.
const failures = new WeakMap()

export function databaseFailure(error) {
  return failures.get(error)
}

export function rememberFailure(error, operation) {
  if (error?.code === 'ERR_SQLITE_ERROR' && Number.isInteger(error.errcode)) {
    failures.set(error, { operation, code:error.errcode, busy:(error.errcode & 255) === 5 })
  }
  return error
}
