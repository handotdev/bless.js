import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { settings, targets, plan, validate, adapters, fingerprint } from './suite.mjs'
import { fixture, lockFor, checkLock } from './fixture.mjs'
import { compare, seriesFor, summarizeTarget } from './analysis.mjs'
import { historyFor, changes, snapshot } from './report.mjs'

const config = () => structuredClone(settings)
test('paired order is deterministic, complete and exactly reversed on alternate rounds', () => {
  const suite = config()
  const rows = plan(suite,'monitor','example')
  const ids = targets(suite).map(t=>t.id).sort()
  const { rounds,workloads } = suite.profiles.monitor
  assert.equal(rows.length,ids.length*rounds*workloads.length)
  assert.deepEqual(rows,plan(suite,'monitor','example'))
  assert.notDeepEqual(rows,plan(suite,'monitor','different'))
  for (const w of workloads) {
    const order = r => rows.filter(b=>b.round===r && b.workload===w).map(b=>b.id)
    for (let r=1;r<=rounds;r+=2) {
      assert.deepEqual(order(r),order(r+1).reverse())
      assert.deepEqual(order(r).sort(),ids)
      for (const target of targets(suite).filter(t=>t.role==='candidate')) {
        assert.equal(Math.abs(order(r).indexOf(target.id)-order(r).indexOf('reference-'+target.id)),1)
      }
    }
  }
})

test('can change roster, reject duplicate targets, unsupported lanes and unbalanced schedules',()=>{
  const c = config()
  c.targets=['default','next-pages']
  assert.deepEqual(targets(validate(c)).map(t=>t.id),['default','reference-default','next-pages'])
  for (const targets of [['next-app'],['default','default'],['default','../x'],['default','toString']])
    assert.throws(()=>validate({...c,targets}))
  c.profiles.check.rounds=3
  assert.throws(()=>validate(c))
  c.profiles.check.rounds=4
  c.profiles.check.workloads=['bad']
  assert.throws(()=>validate(c))
})

test('all peer and release locks are pinned and all fixtures can be generated in isolation', t=>{
  const dir = mkdtempSync(join(tmpdir(),'vessel-fixture-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const output = targets(settings).filter(t=>t.role!=='candidate').map(target=>
    fixture(settings,target,join(dir,target.id)))
  assert(output.every(r=>r.react===output[0].react && r.reactDom===r.react))
  for (const family of new Set(settings.targets.map(id=>adapters[id].family))) {
    const lock=lockFor(settings,family)
    lock.packages['node_modules/react'].resolved='file:bad'
    assert.throws(()=>checkLock(lock))
  }
})

const samples = (p50ByRound,role='candidate')=>({
  p50ByRound, p50:1000, flags:[], workload:'ssr', id:role, role
})
const reference = samples([1000,1000,1000,1000],'reference')
const decision = (values,against=reference)=>compare(samples(values),against,settings.policy)
test('a slowdown must clear both margins, agree across rounds and beat the signal checks',()=>{
  const signal = decision([1120,1150,850,1180])
  assert.equal(signal.delta,13.5)
  assert.equal(signal.status,'investigate')
  assert.equal(decision([1180,1180,1050,1050]).status,'measured')
  assert.equal(decision([130,130,130,130],samples([100,100,100,100],'reference')).status,'measured')
  assert.equal(decision([1400,1400,1400,1400],{...reference,flags:['driver lag']}).status,'noisy')
  assert.equal(decision([1400,1400,1400,1400],{...reference,role:'peer'}).status,'measured')
  assert.equal(decision([1400],samples([1000],'reference')).status,'exploratory')
  assert.equal(compare({...samples([]),p50:null},reference,settings.policy).status,'invalid')
})
test('paired ratios preserve reversals instead of pooling requests',()=>{
  const result = decision([100,300,750,800],samples([200,600,1500,800],'reference'))
  assert.equal(result.delta,-50)
  assert.equal(result.absoluteUs,-200)
})
test('short samples hide p99 and invalid data suppresses the entire ranking',()=>{
  const block = { result:{ scheduled:300,validated:300,errors:0,invalid:0,worker_cpu_pct_one_core:[90],
    worker_start_lag_ms:[1],p50_us:30,p95_us:60,p99_us:90,valid_per_second:300,bytes:300 },readyMs:30 }
  const result=summarizeTarget([block],settings.policy)
  assert.equal(result.p99,null)
  assert.equal(result.p50,30)
  assert.deepEqual(result.flags,['driver CPU'])
  block.result.invalid=1
  block.result.validated--
  const failed=summarizeTarget([block],settings.policy)
  assert.equal(failed.p50,null)
  assert.equal(failed.rate,null)
  assert.equal(failed.invalid,1)
})

test('history separates sources, hardware and package revisions while tracking checkout changes',()=>{
  const run={config:config(),profile:'check',host:{cpu:'one'},harness:'a'}
  const build={builds:{candidate:{id:'v',role:'candidate',integrity:'0'},peer:{id:'p',role:'peer',integrity:'0'}}}
  const id=seriesFor(run,build)
  build.builds.candidate.integrity='1'
  assert.equal(id,seriesFor(run,build))
  build.builds.peer.integrity='1'
  assert.notEqual(id,seriesFor(run,build))
  build.builds.peer.integrity='0'
  assert.notEqual(id,seriesFor({...run,host:{cpu:'two'}},build))
  assert.notEqual(id,seriesFor({...run,harness:'b'},build))
  const sample = (n,delta)=>({series:id,started:new Date(10000*n).toISOString(),status:'measured',
    sha:'b'.repeat(40),manifest:fingerprint(n),host:{arch:'x64'},results:[],profile:'check',
    comparisons:[{...decision([1000,1000,1000,1000]),delta}]})
  const current=sample(5,-40)
  const earlier=[1,2,3].map(n=>snapshot(sample(n,-50)))
  const history=historyFor(current,[...earlier,earlier[0],snapshot(sample(6,-50)),
    {...snapshot(sample(4,-20)),series:fingerprint('changed')}])
  assert.equal(history.length,5)
  assert.equal(changes(current,history),3)
  assert(Math.abs(current.comparisons[0].changePct-20)<1e-8)
  changes(current,history.slice(1))
  assert.equal(current.comparisons[0].changePct,null)
})
