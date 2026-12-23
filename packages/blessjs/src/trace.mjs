import { createHash } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const key = target => createHash('sha256').update(target).digest('hex')
export const roundMs = number => number == null ? null : Math.round(number * 1000) / 1000

export function traceLog(directory, id) {
  const file = join(directory, 'requests.json')
  let queue
  const entries = new Map()
  function flush() {
    if (!queue) return
    clearTimeout(queue)
    queue = undefined
    try {
      const tmp = file + '.' + process.pid
      writeFileSync(tmp, JSON.stringify({ build: id, entries: Object.fromEntries(entries) }), { mode: 0o600 })
      renameSync(tmp, file)
    } catch {
      // An app may run from a read-only build. Diagnostics must never fail a request.
    }
  }
  return {
    flush,
    record(target, facts) {
      const digest = key(target)
      entries.delete(digest)
      entries.set(digest, { ...facts, at: new Date().toISOString() })
      if (entries.size > 128) entries.delete(entries.keys().next().value)
      if (!queue) queue = setTimeout(flush, 35).unref()
    }
  }
}

export function inspectTrace(directory, id, target) {
  const file = join(directory, 'requests.json')
  if (!existsSync(file)) return null
  try {
    const json = JSON.parse(readFileSync(file, 'utf8'))
    return json.build === id ? json.entries[key(target)] ?? null : null
  } catch { return null }
}
