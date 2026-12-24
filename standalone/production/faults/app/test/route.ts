// Fault injection for the local production checks only. Never shipped in a starter.
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as wait } from 'node:timers/promises'

const db = new DatabaseSync('checks.sqlite', {timeout:500})
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS changes (n INTEGER PRIMARY KEY, marker TEXT UNIQUE)')
const statement = db.prepare('INSERT INTO changes(marker) VALUES(?)')
let resume:(() => void) | undefined
let state = 'idle'

export async function GET(request:Request) {
  const mode = new URL(request.url).searchParams.get('case') ?? 'read'
  if (mode === 'state') return new Response(state)
  if (mode === 'resume') {
    resume?.()
    return new Response('released')
  }
  if (mode === 'hold' || mode === 'cancel') {
    if (resume) return new Response(null,{status:409})
    if (mode==='hold') {
      db.exec('BEGIN IMMEDIATE')
      statement.run('pending')
    }
    state = 'waiting'
    await new Promise<void>(resolve => { resume = resolve })
    resume = undefined
    // Deliberately ignore request.signal to check cancellation at the
    // database boundary even with a non-cooperative handler.
    try {
      statement.run('stale-'+mode)
      state = 'escaped'
    } catch { state = 'blocked' }
    return new Response('not public')
  }
  if (mode === 'read') return Response.json({
    active: db.isTransaction, changes: db.prepare('SELECT marker FROM changes ORDER BY n').all()
  })
  if (mode === 'write') {
    db.exec('BEGIN IMMEDIATE')
    statement.run('ok')
    db.exec('COMMIT')
    return new Response('ok')
  }
  if (mode === 'conflict') statement.run('ok')
  if (mode === 'badSQL') db.exec('SELECT SECRET_COLUMN FROM PRIVATE_TABLE')
  if (mode === 'foreign') db.exec('CREATE TABLE IF NOT EXISTS refs(n REFERENCES changes(n)); INSERT INTO refs VALUES(999)')
  if (mode === 'deferred') {
    db.exec('CREATE TABLE deferred(n REFERENCES changes(n) DEFERRABLE INITIALLY DEFERRED)')
    db.prepare('INSERT INTO deferred VALUES (?) RETURNING n').get(999)
    return new Response('must not acknowledge')
  }
  if (mode === 'statements') {
    for (let n=0; n<40; n++) {
      const other = new DatabaseSync(':memory:')
      try {
        other.exec('CREATE TABLE rows (entry TEXT)')
        other.prepare('INSERT INTO rows VALUES (?)').run(String(n))
        const stmt = other.prepare('SELECT * FROM rows WHERE entry = ?')
        if (stmt.get(String(n))?.entry !== String(n) || stmt.get('absent')) throw Error('Binding mismatch')
        other.exec('ALTER TABLE rows ADD COLUMN extra INTEGER DEFAULT 7')
        if (stmt.get(String(n))?.extra !== 7) throw Error('Stale statement')
        if (db.prepare('SELECT ? AS value, '+n+' AS literal').get(n)?.value !== n) throw Error('Pool mismatch')
      } finally { other.close() }
    }
    return new Response('ok')
  }
  if (mode === 'timeouts') {
    const other = new DatabaseSync('checks.sqlite', {timeout:120})
    try {
      const duration = () => other.prepare('PRAGMA busy_timeout').get()?.timeout
      const write = other.prepare('DELETE FROM changes WHERE marker = ?')
      write.run('absent')
      if (duration()!==120) throw Error('Initial timeout lost')
      let invalid=false
      try { other.exec('SELECT 1; PRAGMA main.busy_timeout = 1501') } catch { invalid=true }
      if (!invalid || duration()!==120) throw Error('Timeout ceiling bypassed')
      other.exec('SELECT 1; PRAGMA main.busy_timeout = 25')
      write.run('absent')
      if (duration()!==25) throw Error('Manual timeout lost')
      db.exec('BEGIN IMMEDIATE')
      try {
        let busy=false
        try { write.run('absent') } catch (err) { busy=((err as {errcode:number}).errcode & 255)===5 }
        if (!busy || duration()!==25) throw Error('Did not return a typed busy result')
      } finally { db.exec('ROLLBACK') }
    } finally { other.close() }
    return new Response('ok')
  }
  if (mode === 'rollback') {
    db.exec('BEGIN')
    statement.run('rolled-back')
    db.exec('ROLLBACK')
    return new Response('ok')
  }
  if (mode === 'count') {
    db.exec("PRAGMA journal_mode=WAL; INSERT INTO changes(marker) VALUES('before'); INSERT INTO changes(marker) VALUES('ok')")
  }
  if (mode === 'orphan' || mode === 'later' || mode === 'cross' || mode === 'micro' || mode === 'thrown') {
    if (mode === 'later' || mode === 'cross') await wait(1)
    db.exec('BEGIN IMMEDIATE')
    statement.run(mode)
    if (mode === 'thrown') throw new Error('PRIVATE_FAILURE')
    if (mode === 'later' || mode === 'cross') await wait(40)
    if (mode === 'micro') await Promise.resolve()
    if (mode === 'cross' || mode === 'micro') {
      statement.run('escaped-'+mode)
      db.exec('COMMIT')
    }
    return new Response('must not acknowledge')
  }
  if (mode === 'getter') throw Object.defineProperty({}, 'message', { get() { throw Error('PRIVATE_FAILURE') } })
  if (mode === 'proxy') throw new Proxy({}, {getPrototypeOf(){throw Error('PRIVATE_FAILURE')}})
  if (mode === 'expected') throw new Response('not public', {status:409})
  if (mode === 'deadline') await wait(11000, undefined, {signal:request.signal})
  if (mode === 'headers') return new Response('not public',{headers:{'x-note':'x'.repeat(70000)}})
  if (mode === 'huge') return new Response(new Uint8Array(16*1024*1024))
  if (mode === 'first') return new Response(new ReadableStream({
    start(c){ c.enqueue(new Uint8Array(16*1024*1024)); c.close() }
  }))
  if (mode === 'stream') return new Response(new ReadableStream({
    start(c){ c.enqueue(new Uint8Array([65])); c.enqueue(new Uint8Array([66])); c.close() }
  }))
  if (mode === 'reset') return new Response(null,{status:205})
  return new Response('not public')
}
