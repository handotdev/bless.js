// Run against the installed shop executable. The test process alone uses Node
// and opens an independent SQLite connection to verify committed state.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as delay} from 'node:timers/promises'
import {launch} from '../tests/service.mjs'

const [file, mode = 'verify', rounds = '20'] = process.argv.slice(2)
assert(file && ['verify', 'observe'].includes(mode))
assert(Number.isSafeInteger(+rounds) && +rounds > 0)
const tmp = mkdtempSync(join(tmpdir(), 'vessel-store-'))
const hash = f => createHash('sha256').update(readFileSync(f)).digest('hex')
const report = {started:new Date(), target:process.platform + '-' + process.arch, mode, sha256:hash(file), cases:[], rolling:[]}
const launchShop = (path, workers) => launch(file,{cwd:tmp, workers, env:{VESSEL_SHOP_DB:path}})
const post = (s, slug = 'blue-hour', cookie, saved = true) => s.get('/api/records', {
  method:'POST', headers:{'content-type':'application/json', ...(cookie && {cookie})}, body:JSON.stringify({slug, saved})
})
const visitor = async (r, slug = 'blue-hour') => {
  assert.equal(r.status, 200)
  assert.deepEqual((await r.json()).picks, [slug])
  const cookie = r.headers.get('set-cookie')?.split(';')[0]
  assert.match(cookie, /^runout=[a-f0-9]{48}$/)
  return {cookie, slug}
}
const checkReads = async (s, visitors) => Promise.all(visitors.map(async ({cookie, slug}) => {
  const r = await s.get('/api/records', {headers:{cookie}})
  assert.equal(r.status, 200, s.logs())
  assert.deepEqual((await r.json()).picks, [slug])
}))

const slugs = ['blue-hour', 'after-rain', 'soft-focus', 'melt-index']
const counts = db => ['sessions','picks'].map(table => db.prepare('SELECT count(*) AS n FROM ' + table).get().n)
function check(db) {
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
}
async function checkFailures(workers) {
  const path = join(tmp, 'private-' + workers + '.sqlite')
  const s = await launchShop(path, workers)
  const record = {workers}
  const users = []
  let db
  try {
    const first = await post(s)
    users.push(await visitor(first))
    await Promise.all(Array.from({length:workers*3}, async () => {
      const r = await s.get('/records/blue-hour')
      assert.equal(r.status, 200)
      assert.match(await r.text(), /Blue Hour/)
    }))
    db = new DatabaseSync(path, {timeout:1500})
    assert.deepEqual(counts(db), [1,1])
    db.exec(`CREATE TRIGGER pick_failure BEFORE INSERT ON picks BEGIN SELECT RAISE(ABORT, 'PRIVATE_FAILURE'); END;`)
    const failed = await post(s)
    assert.equal(failed.status, 500)
    assert.equal(failed.headers.get('set-cookie'), null)
    assert.doesNotMatch(await failed.text(), /PRIVATE_FAILURE|sqlite|INSERT INTO/i)
    record.countsAfterAbort = counts(db)
    db.exec('DROP TRIGGER pick_failure')
    assert(!s.logs().includes('PRIVATE_FAILURE'))
    if (mode === 'verify') assert.deepEqual(record.countsAfterAbort, [1,1], 'A failed pick must also roll back the session.')
    const before = counts(db)
    db.exec('BEGIN IMMEDIATE')
    try {
      const start = performance.now()
      const pending = post(s)
      await delay(80)
      const r = await s.get('/runout.svg')
      assert.equal(r.status, 200)
      await r.arrayBuffer()
      const locked = await pending
      record.waitMs = Math.round(performance.now()-start)
      record.busyStatus = locked.status
      record.retryAfter = locked.headers.get('retry-after')
      assert.equal(locked.headers.get('set-cookie'), null)
      assert.doesNotMatch(await locked.text(), /sqlite|INSERT INTO|BEGIN IMMEDIATE/i)
      assert.deepEqual(counts(db), before)
      if (mode === 'verify') {
        assert.equal(locked.status, 503)
        assert.equal(record.retryAfter, '1')
        assert.match(locked.headers.get('cache-control'), /no-store/)
        assert(record.waitMs >= 1200 && record.waitMs < 4000)
      }
    } finally { db.exec('ROLLBACK') }
    // Existing sessions take the prepared write path, with no initial
    // transaction callback. Check its own wait cap and absence of replay.
    if (mode === 'verify') {
      db.exec('BEGIN IMMEDIATE')
      try {
        const start = performance.now()
        const r = await post(s, 'after-rain', users[0].cookie)
        record.existingWaitMs = Math.round(performance.now()-start)
        assert.equal(r.status,503)
        assert.equal(r.headers.get('retry-after'),'1')
        assert.equal(r.headers.get('set-cookie'),null)
        assert.match(r.headers.get('cache-control'),/no-store/)
        await r.arrayBuffer()
        assert(record.existingWaitMs >= 1200 && record.existingWaitMs < 4000)
      } finally { db.exec('ROLLBACK') }
      await checkReads(s,users)
      db.exec('BEGIN IMMEDIATE')
      const addition = post(s,'after-rain',users[0].cookie)
      await delay(130)
      db.exec('ROLLBACK')
      const added = await addition
      assert.equal(added.status,200)
      assert.deepEqual((await added.json()).picks,['after-rain','blue-hour'])
      assert.deepEqual(counts(db),[1,2])
      const removed = await post(s,'after-rain',users[0].cookie,false)
      assert.equal(removed.status,200)
      assert.deepEqual((await removed.json()).picks,['blue-hour'])
    }
    // A short lock should wait once, then commit exactly once.
    db.exec('BEGIN IMMEDIATE')
    const pending = post(s, 'after-rain')
    await delay(120)
    db.exec('ROLLBACK')
    users.push(await visitor(await pending, 'after-rain'))
    await checkReads(s, users)
    check(db)
    record.final = counts(db)
    if (mode === 'verify') assert.deepEqual(record.final, [2,2])
    record.diagnostics = s.logs().split('\n').filter(s => s.startsWith('sql-probe '))
  } finally {
    db?.close()
    await s.stop()
  }
  const next = await launchShop(path, workers)
  try { await checkReads(next, users) } finally { await next.stop() }
  report.cases.push(record)
}
async function rolling(n) {
  // Two listeners opening the same empty store, as can happen on rollout.
  const path = join(tmp, 'rolling-' + n + '.sqlite')
  const services = []
  const result = {n, writes:0, errors:[], probes:[]}
  try {
    for(let i=0;i<2;i++) services.push(await launchShop(path, 8))
    const visitors = (await Promise.all(Array.from({length:32}, async (_,i) => {
      const slug = slugs[i%slugs.length]
      const r = await post(services[i%2], slug)
      if (r.status === 200) return visitor(r,slug)
      assert.equal(r.headers.get('set-cookie'), null)
      result.errors.push(r.status)
      await r.text()
    }))).filter(Boolean)
    result.writes = visitors.length
    assert.equal(new Set(visitors.map(v => v.cookie)).size, visitors.length)
    for (const s of services) await checkReads(s, visitors)
  } finally {
    await Promise.all(services.map(s => s.stop()))
    for (const s of services) result.probes.push(...s.logs().split('\n').filter(x => x.startsWith('sql-probe ')))
  }
  const db = new DatabaseSync(path, {readOnly:true})
  try {
    check(db)
    result.counts = counts(db)
  } finally { db.close() }
  report.rolling.push(result)
  if (mode === 'verify') {
    assert.equal(result.writes, 32, JSON.stringify(result))
    assert.deepEqual(result.counts, [32,32])
  }
}

try {
  for (const workers of [1,8]) await checkFailures(workers)
  for (let n=0; n<+rounds; n++) await rolling(n)
  assert.equal(hash(file), report.sha256)
  report.passed = mode === 'verify'
} finally {
  report.ended = new Date()
  console.log(JSON.stringify(report))
  rmSync(tmp, {recursive:true,force:true})
}
