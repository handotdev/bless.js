import { hash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const key = target => hash('sha256', target, 'hex')
export const roundMs = number => number == null ? null : Math.round(number * 1000) / 1000

export function accessLogEnabled(env = process.env) {
  const value = env.VESSEL_ACCESS_LOG
  if (value === undefined || value === 'off') return false
  if (value === 'json') return true
  throw new Error('Set VESSEL_ACCESS_LOG to json or off.')
}

// One completion record per renderer request. Only include fields from the
// route manifest and the framework. Raw targets, params, headers, application
// errors, request bodies and loader values never enter this record.
export function accessLog(engine, output = process.stdout) {
  let dropped = 0
  return (req, res) => {
    const start = performance.now()
    const requestId = randomUUID()
    const event = { requestId }
    res.setHeader('X-Vessel-Request-Id',requestId)
    res.once('close', () => {
      // A stuck collector must not grow an unbounded logging queue.
      if (output.writableNeedDrain || output.destroyed) { dropped++; return }
      const trace = event.trace
      const outcome = event.timeout ? 'timeout' : event.failed ? 'interrupted' :
        res.writableFinished ? 'complete' : 'disconnected'
      const row = {
        event:'vessel.request', at:new Date().toISOString(), requestId, engine,
        method:req.method, route:event.route ?? null, kind:trace?.kind ?? 'other',
        status:res.headersSent ? res.statusCode : null, outcome,
        durationMs:roundMs(performance.now() - start), handlerMs:trace?.timings.handler,
        cache:trace?.reuse.decision, stoppedAt:trace?.stoppedAt, dropped:dropped || undefined
      }
      try {
        output.write(JSON.stringify(row) + '\n')
        dropped = 0
      } catch { dropped++ }
    })
    return event
  }
}

export function traceLog(directory, id) {
  const file = join(directory, 'requests.json')
  const manifest = join(directory, 'manifest.json')
  const inode = statSync(manifest, { throwIfNoEntry:false })?.ino
  let queue
  const entries = new Map()
  const literals = new WeakMap()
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
    record(target, entry, route) {
      // Only the exact, immutable pattern can share a key across requests.
      // Never retain a query, encoded spelling or parameter value as a key.
      let digest
      if (route && route.pattern === target && !target.includes('[')) {
        digest = literals.get(route)
        if (!digest) {
          digest = key(target)
          literals.set(route, digest)
        }
      } else digest = key(target)
      entries.delete(digest)
      // The caller hands over a fresh record. JSON.stringify formats only
      // the timestamps that survive until the next flush.
      entry.at = new Date()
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
