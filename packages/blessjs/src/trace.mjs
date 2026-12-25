import { hash } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const key = target => hash('sha256', target, 'hex')
export const roundMs = number => number == null ? null : Math.round(number * 1000) / 1000

export function traceLog(directory, id) {
  const file = join(directory, 'requests.json')
  const manifest = join(directory, 'manifest.json')
  const inode = statSync(manifest, { throwIfNoEntry:false })?.ino
  let queue
  const entries = new Map()
  function flush() {
    if (!queue) return
    clearTimeout(queue)
    queue = undefined
    try {
      if (inode && statSync(manifest).ino !== inode) return
      const tmp = file + '.' + process.pid
      writeFileSync(tmp, JSON.stringify({ build: id, entries: Object.fromEntries(entries) }), { mode: 0o600, flag:'wx' })
      renameSync(tmp, file)
    } catch {
      // An app may run from a read-only build. Diagnostics must never fail a request.
    }
  }
  return {
    flush,
    complete(entry, reply) {
      entry.reply = reply
      if (!queue) queue = setTimeout(flush, 35).unref()
    },
    interrupted(entry) {
      // Mutate the original record only. Another response for the same URL
      // may already be newer than the failed stream.
      entry.interrupted = true
      if (!queue) queue = setTimeout(flush, 35).unref()
    },
    record(target, facts) {
      const digest = key(target)
      entries.delete(digest)
      const entry = { ...facts, at: new Date().toISOString() }
      entries.set(digest, entry)
      if (entries.size > 128) entries.delete(entries.keys().next().value)
      if (!queue) queue = setTimeout(flush, 35).unref()
      return entry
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
