import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { inspectTrace, traceLog } from '../packages/blessjs/src/trace.mjs'

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'vessel-trace-'))
  t.after(() => rmSync(directory, { recursive:true, force:true }))
  const log = traceLog(directory, 'current')
  return {
    log, trace:target => inspectTrace(directory,'current',target),
    contents:() => readFileSync(join(directory,'requests.json'),'utf8')
  }
}

test('literal, encoded, query and parameter targets keep separate, anonymous observations', t => {
  const { log, trace, contents } = fixture(t)
  const literal = { id:'index', pattern:'/albums' }
  const dynamic = { id:'detail', pattern:'/albums/[id]' }
  const samples = [
    [literal,'/albums'], [literal,'/albums?viewer=customer'], [literal,'/%61lbums'],
    [dynamic,'/albums/blue'], [dynamic,'/albums/red'], [dynamic,'/albums/red?token=secret']
  ]
  for (let pass=0;pass<2;pass++) {
    samples.forEach(([route,target],i) => {
      log.record(target,{ route:route.id, status:200+i, pass },route)
    })
    log.flush()
    samples.forEach(([route,target],i) => {
      const row = trace(target)
      assert.deepEqual([row.route,row.status,row.pass],[route.id,200+i,pass])
      assert.equal(new Date(row.at).toISOString(),row.at)
    })
    assert.equal(trace('/albums?viewer=another'),null)
    assert.doesNotMatch(contents(), /albums|viewer|customer|token|secret|blue|red/)
  }
})

test('a late completion or disconnect cannot overwrite the newer trace for a literal route', t => {
  const { log, trace, contents } = fixture(t)
  const route = { pattern:'/stream' }
  const old = log.record('/stream',{ status:200 },route)
  log.record('/stream',{ status:504 },route)
  log.complete(old,{ bodyBytes:4096 })
  log.interrupted(old)
  log.flush()
  assert.equal(trace('/stream').status,504)
  assert.equal(trace('/stream').reply,undefined)
  assert.equal(trace('/stream').interrupted,undefined)
  for (let i=0;i<128;i++) {
    log.record('/stream?item='+i,{ status:200 },route)
    if (i===30) log.record('/stream',{ status:201 },route)
  }
  log.flush()
  assert.equal(Object.keys(JSON.parse(contents()).entries).length,128)
  assert.equal(trace('/stream?item=0'),null)
  assert.equal(trace('/stream').status,201)
  assert.doesNotMatch(contents(), /stream|item/)
})
