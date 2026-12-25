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

test('only exact existing dependency pins can change without rewriting the app or original lock', async ()=>{
  const { updateProject } = await import('./pins.mjs')
  const pkg = {dependencies:{'@tanstack/react-start':'1.0.0',react:'19.0.0','react-dom':'19.0.0'},devDependencies:{vite:'8.0.0'}}
  const next = updateProject(pkg,['@tanstack/react-start@1.1.0','vite@8.0.1'])
  assert.equal(next.dependencies['@tanstack/react-start'],'1.1.0')
  assert.equal(next.devDependencies.vite,'8.0.1')
  assert.equal(pkg.devDependencies.vite,'8.0.0')
  for (const spec of [['react@18.0.0'],['new@1.1.1'],['vite@latest'],['vite@file:other'],['vite@7.0.0','vite@8.0.0']])
    assert.throws(()=>updateProject(pkg,spec))
})

test('a busy driver or host flags otherwise valid observations',()=>{
  const row={result:{p50_us:300,p95_us:400,p99_us:600,errors:0,invalid:0,scheduled:5000,validated:5000,
    bytes:450000,valid_per_second:5000,worker_cpu_pct_one_core:[40,40,40,40],driver_cpu_pct_one_core:160,
    worker_start_lag_ms:[1,1,1,1]},before:{cpuTicks:50,stealTicks:0},after:{cpuTicks:150,stealTicks:8},readyMs:20}
  const result=summarizeTarget([row],settings.policy,{cpus:8,quota:'200000 100000'})
  assert.equal(result.peakDriverShare,80)
  assert.equal(result.peakSteal,8)
  assert.deepEqual(result.flags,['driver share','CPU steal'])
})

test('history alerts require persistent paired changes and an absolute effect',()=>{
  const h=Array.from({length:3},(_,i)=>({series:'s',manifest:String(i),status:'measured',
    pairs:[{against:'p',candidate:'c',workload:'json',delta:-50,status:'measured'}]}))
  const make=(latency)=>({series:'s',manifest:'new',status:'measured',policy:settings.policy,
    comparisons:[{against:'p',candidate:'c',workload:'json',delta:-40,status:'measured'}],
    results:[{id:'c',workload:'json',p50ByRound:latency.map(x=>x*.6)},
      {id:'p',workload:'json',p50ByRound:latency}]})
  const summary=make([1000,1000,1000,1000])
  changes(summary,h)
  assert.equal(summary.status,'investigate')
  assert.equal(summary.comparisons[0].status,'check trend')
  const tiny=make([100,100,100,100])
  changes(tiny,h)
  assert.equal(tiny.status,'measured')
})

test('saved history retains a trend alert and reuses the valid measurement next time',()=>{
  const make=(index,delta)=>({
    series:'f'.repeat(64),manifest:fingerprint(index),sha:'a'.repeat(40),profile:'monitor',
    started:new Date(10000*index).toISOString(),host:{arch:'x64'},status:'measured',policy:settings.policy,
    comparisons:[{candidate:'default',against:'reference-default',workload:'ssr',delta,status:'measured'}],
    results:[{id:'default',workload:'ssr',p50ByRound:Array(4).fill(1000+10*delta)},
      {id:'reference-default',workload:'ssr',p50ByRound:Array(4).fill(1000)}]
  })
  const original=[1,2,3].map(i=>snapshot(make(i,-40)))
  const slow=make(4,-20)
  const history=historyFor(slow,original)
  changes(slow,history)
  assert.equal(history.at(-1).status,'investigate')
  assert.equal(history.at(-1).pairs[0].status,'check trend')
  const next=make(5,-40)
  const reloaded=historyFor(next,JSON.parse(JSON.stringify(history)))
  changes(next,reloaded)
  assert.equal(next.comparisons[0].historyCount,4)
  assert.equal(reloaded.at(-2).pairs[0].status,'check trend')
  assert.equal(reloaded.at(-1).status,'measured')
})

test('p95 can alert independently when p50 is flat, with agreement and absolute change required',()=>{
  const c = {...samples([1000,1000,1000,1000]), p95ByRound:[2200,2200,2200,1500]}
  const base = {...reference,p95ByRound:[1600,1600,1600,1600]}
  const out = compare(c,base,settings.policy)
  assert.deepEqual(out.reasons,['p95'])
  assert.equal(out.status,'investigate')
  assert.equal(out.tailDelta,37.5)
  assert.equal(out.delta,0)
  assert.equal(compare({...c,flags:['driver share']},base,settings.policy).status,'noisy')
  assert.equal(compare({...c,p95ByRound:[2200,2200,1700,1700]},base,settings.policy).status,'measured')
})

test('CPU model fallback uses Arm part codes without exposing machine IDs or matching unclassified hosts',async()=>{
  const {cpuModel}=await import('./measure.mjs')
  assert.equal(cpuModel('unknown','CPU implementer : 0x41\nCPU part : 0xd49\nSerial : 1234'),'Arm 0x41/0xd49/?/?')
  assert.equal(cpuModel('AMD EPYC','Serial : 1234'),'AMD EPYC')
  assert.equal(cpuModel('unknown','Serial : 1234'),'unknown')
  const r={profile:'check',host:{cpu:'unknown'},config:settings}
  assert.notEqual(seriesFor({...r,started:'1'},{builds:{}}),seriesFor({...r,started:'2'},{builds:{}}))
})

test('calibration covers both workloads and multi-host matching excludes unrelated revisions',async()=>{
  const {comparable}=await import('./compare.mjs')
  const group=plan(settings,'control','same-code')
  assert.deepEqual(new Set(group.map(b=>b.workload)),new Set(['ssr','json']))
  const run={config:settings,profile:'control',harness:'abc',host:{arch:'arm64'}}
  const build={sha:'abc',builds:{target:{id:'x',sourceHash:'source',lockHash:'deps',integrity:'bytes',buildMs:234}}}
  const sample=comparable({run,build})
  run.host.arch='x64'
  build.builds.target.buildMs=500
  assert.deepEqual(sample,comparable({run,build}))
  assert.notDeepEqual(sample,comparable({run,build:{...build,sha:'different'}}))
  build.builds.target.integrity='other'
  assert.notDeepEqual(sample,comparable({run,build}))
})
