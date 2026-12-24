import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { root } from '../../bench/fixture.mjs'
import { configFrom, probes } from '../bench/config.mjs'
import { prepare, probeBody } from '../bench/apps.mjs'
import { readyPort } from '../bench/processes.mjs'
import { extension, failures } from '../bench/trials.mjs'

test('production measurement defaults and independent controls are explicit',()=>{
  const defaults = configFrom([])
  assert.deepEqual(defaults.engines,['node','blood','standalone'])
  assert.deepEqual(defaults.targets,['bless','standalone'])
  assert.deepEqual(defaults.concurrency,[1,32])
  assert.equal(defaults.pages,100)
  assert.equal(defaults.rounds,5)
  assert.equal(defaults.samples,10000)
  assert.equal(configFrom(['--quick']).pages,5)
  assert.equal(configFrom(['--quick','--pages=1000']).pages,1000)
  assert.deepEqual(configFrom(['--engines=standalone,next']).targets,['standalone','next'])
  for (const args of [['--engines=next','--probes'],['--label=../escape'],['--rounds=0'],
    ['--engines=node,node'],['--workloads=bogus'],['--concurrency=2,2'],['--samples=3']])
    assert.throws(()=>configFrom(args))
})

test('readiness waits for complete port announcements without an HTTP request',()=>{
  assert.equal(readyPort('standalone','READY 124'),undefined)
  assert.equal(readyPort('standalone','READY 0\n'),undefined)
  assert.equal(readyPort('standalone','READY 12475\n'),12475)
  assert.equal(readyPort('node','✦ Bless · production · node\n  http://127.0.0.1:11100\n'),11100)
  const next = '- Local:         http://127.0.0.1:38200\n'
  assert.equal(readyPort('next',next),undefined)
  assert.equal(readyPort('next',next+'✓ Ready in 50ms\n'),38200)
})

test('isolated optional probes share the original Listening Room sources and validate bytes',t=>{
  mkdirSync(join(root,'.work'),{recursive:true})
  const work = mkdtempSync(join(root,'.work/bench-test-'))
  t.after(()=>rmSync(work,{force:true,recursive:true}))
  const config = configFrom(['--quick','--workloads=delay','--delay-ms=15','--probes'])
  const ordinary = prepare(join(work,'bless'),'bless',config)
  const single = prepare(join(work,'standalone'),'standalone',config)
  assert.deepEqual(single,ordinary)
  assert.deepEqual(single.additions,['delay',...probes])
  const base = prepare(join(work,'base'),'bless',configFrom(['--quick']))
  assert.equal(base.sha256,single.sha256)
  assert.notEqual(base.app.sha256,single.app.sha256)
  const read = file=>readFileSync(join(work,'standalone',file),'utf8')
  assert.equal(read('public/pair.html'),probeBody)
  assert.match(read('app/delay/[slug]/page.tsx'),/setTimeout\(resolve, 15\)/)
  assert.doesNotMatch(read('app/records/[slug]/page.tsx'),/setTimeout/)
  const result = {body:probeBody,status:200,headers:{'x-bless-engine':'node','content-type':'text/html'}}
  for (const name of probes) {
    const {verify} = extension(name,config)
    assert.equal(verify(result,{engine:'node'}),null)
    assert.throws(()=>verify(result,{engine:'standalone'}))
    assert.throws(()=>verify({...result,body:'mismatch'},{engine:'node'}))
  }
  assert.throws(()=>extension('delay',config).verify({total:1},{}),/before the expected wait/)
  assert.deepEqual(failures([{9:'deadline exceeded'},{9:'ECONNRESET'},{9:'bad UUID'}]),{timeouts:1,disconnects:1})
})
