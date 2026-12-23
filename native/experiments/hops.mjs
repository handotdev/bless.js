// Calibrate the two private socket directions on the checked production SSR
// fixture. The application and client are unchanged. A separate compiler output
// and a separate renderer process carry clocks. Neither is part of the package.
import assert from 'node:assert/strict'
import { execFileSync, fork, spawn } from 'node:child_process'
import { once } from 'node:events'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { gzipSync, gunzipSync } from 'node:zlib'
import { stats, trial } from '../../bench/http.mjs'
import { root, appPath, generate } from '../../bench/fixture.mjs'
import { sha, provenance } from '../../bench/system.mjs'
import { spread } from '../../bench/report.mjs'
import { readBuild, writeNativeRoutes } from '../../packages/blessjs/src/manifest.mjs'
import { buildProbe } from './hop-build.mjs'

const [label='hop-local',mode='collect']=process.argv.slice(2)
assert.match(label,/^[a-z0-9-]+$/)
assert.ok(['quick','collect','audit'].includes(mode))
const quick=mode==='quick'
const folder=join(root,quick?'.work':'evidence/bench',label)
const rawFile=join(folder,'samples.json.gz')
const reportFile=join(folder,'run.json')
const read=path=>JSON.parse(readFileSync(path,'utf8'))
const source=join(root,'native/experiments')
const stages=['route','dispatchToNode','nodeToEnd','endToNative','replyCheck','socketWrite','dispatchToWrite']
const variants=['stock','probe']
const clients=[1,32]

function recompute(report,raw) {
  const {count,rounds,warmup}=report
  const expected=clients.length*rounds*(count+warmup)
  assert.equal(raw.native.length,expected)
  assert.equal(raw.renderer.length,expected)
  assert.equal(raw.blocks.length,clients.length*variants.length*rounds)
  // The absolute nanosecond stamp is the join key. Keep it as a string through
  // JSON and use BigInt before subtracting. Socket scheduling can reorder reads.
  const js=new Map(raw.renderer.map(([id,enter,end])=>[id,[BigInt(enter),BigInt(end)]]))
  assert.equal(js.size,expected)
  const arrivals=raw.native.map(row=>{
    const [route,dispatch,read,send,written]=row.map(BigInt)
    const [enter,end]=js.get(row[1])
    js.delete(row[1])
    const values=[route,enter-dispatch,end-enter,read-end,send-read,written-send,written-dispatch]
    assert.ok(values.every(v=>v>=0n),'Clocks disagree · '+row[1])
    return { dispatch,us:values.map(v=>Number(v)/1000) }
  }).sort((a,b)=>a.dispatch<b.dispatch?-1:1)
  assert.equal(js.size,0)
  let offset=0
  const measurements=[]
  const uuids=new Set()
  for (const block of raw.blocks) {
    const {variant,concurrency,round,samples}=block
    assert.equal(samples.length,count)
    for(const [index,,first,,end,status,bytes,,uuid,failure] of samples){
      assert.ok(index>=warmup && first>0 && end>=first && status===200 && bytes>0)
      assert.equal(failure,null)
      assert.ok(uuid && !uuids.has(uuid))
      uuids.add(uuid)
    }
    const cell={variant,concurrency,round,first:stats(samples.map(r=>r[2])),end:stats(samples.map(r=>r[4]))}
    if(variant==='probe'){
      // No other traffic reaches either listener. Each warm-up and block
      // drains before the next begins. Arrival order within a block is free.
      const window=arrivals.slice(offset+warmup,offset+warmup+count)
      assert.equal(window.length,count)
      offset+=count+warmup
      cell.us=Object.fromEntries(stages.map((name,i)=>[name,stats(window.map(r=>r.us[i]))]))
    }
    measurements.push(cell)
  }
  assert.equal(offset,arrivals.length)
  const summary=[]
  for (const concurrency of clients) {
    const items=variant=>measurements.filter(m=>m.concurrency===concurrency&&m.variant===variant)
    const stock=items('stock'),probe=items('probe')
    for(const rows of [stock,probe])assert.deepEqual(rows.map(m=>m.round),Array.from({length:rounds},(_,i)=>i))
    const phases=Object.fromEntries(stages.map(name=>[name,Object.fromEntries(['p50','p95','p99'].map(q=>
      [q,spread(probe.map(m=>m.us[name][q]))]))]))
    summary.push({concurrency,phases,stockFirstMs:spread(stock.map(v=>v.first.p95)),probeFirstMs:spread(probe.map(v=>v.first.p95)),
      stockEndMs:spread(stock.map(v=>v.end.p95)),probeEndMs:spread(probe.map(v=>v.end.p95))})
  }
  return {checked:uuids.size,joinedIncludingWarmup:arrivals.length,timedJoins:count*rounds*clients.length,summary,measurements}
}

async function collect() {
  assert.equal(process.platform,'darwin')
  assert.equal(process.arch,'arm64')
  assert.ok(!existsSync(folder),'Use a new label for each run')
  mkdirSync(folder,{recursive:true})
  const work=mkdtempSync(join(root,'.work/hop-'))
  const raw={blocks:[],native:[],renderer:[]}
  const report={started:new Date(),host:provenance(['blood']),passed:false,count:quick?128:4096,warmup:quick?64:512,
    rounds:quick?2:8,command:'node native/experiments/hops.mjs '+label+' '+mode,
    nativeColumns:['routeNs','dispatchNs','firstReadNs','firstWriteStartNs','firstWriteEndNs'],
    rendererColumns:['dispatchNs','requestEventNs','beforeEndNs'],sources:{}}
  const save=()=>writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n')
  const children=[]
  const add=child=>{
    const exited=once(child,'close')
    const stop=async()=>{
      if(child.exitCode===null && child.signalCode===null) child.kill('SIGTERM')
      const timer=setTimeout(()=>child.kill('SIGKILL'),15000).unref()
      try { const [code]=await exited;assert.equal(code,0) } finally { clearTimeout(timer) }
    }
    children.unshift(stop)
    return async signal=>{
      const timer=setTimeout(()=>child.kill('SIGKILL'),12000)
      try {return await Promise.race([signal,exited.then(()=>{throw Error('Process exited before readiness')})])}
      finally {clearTimeout(timer)}
    }
  }
  try {
    for(const path of ['native/package.blood',...readdirSync('native/src').map(f=>'native/src/'+f),
      ...['hops','hop-renderer','hop-build'].map(f=>'native/experiments/'+f+'.mjs')]) report.sources[path]=sha(join(root,path))
    save()
    const binaries={stock:join(root,'packages/blessjs/bin/bless-darwin-arm64'),probe:buildProbe(work)}
    report.binary=Object.fromEntries(variants.map(v=>[v,sha(binaries[v])]))
    report.fixture=generate('bless',100)
    assert.deepEqual(report.fixture,read(join(root,'evidence/bench/release-final/run.json')).fixtures.bless)
    const env={NODE_ENV:'production',HOME:work,PATH:process.env.PATH}
    execFileSync(process.execPath,[join(root,'packages/blessjs/bin/bless.mjs'),'build'],{cwd:appPath('bless'),env})
    const base=join(appPath('bless'),'.bless/build')
    report.build=readBuild(base).id
    const ports={}
    const trace=join(work,'renderer.json')
    for (const variant of variants) {
      const dir=join(work,variant)
      cpSync(base,dir,{recursive:true,filter:f=>!f.endsWith('requests.json')})
      const table=join(work,variant+'.tsv'), socket=variant+'.sock'
      const manifest=readBuild(dir)
      assert.equal(manifest.dev,false)
      assert.equal(manifest.id,report.build)
      writeNativeRoutes(table,dir,manifest)
      const instrument=variant==='probe'
      const file=instrument?join(source,'hop-renderer.mjs'):join(root,'packages/blessjs/src/renderer.mjs')
      const worker=fork(file,[dir,socket,instrument?trace:dir],{cwd:work,env,stdio:['ignore','ignore','inherit','ipc']})
      const ready=add(worker)
      assert.equal((await ready(once(worker,'message')))[0],'ready')
      const listener=spawn(binaries[variant],['0',socket,table],{cwd:work,env:{BLESS_PARENT:String(process.pid)},stdio:['ignore','pipe','inherit']})
      const started=add(listener)
      const lines=createInterface({input:listener.stdout})
      lines.on('line',line=>{ if(line.startsWith('H ')) raw.native.push(line.slice(2).split(' ')) })
      const [first]=await started(once(lines,'line'))
      assert.match(first,/^READY \d+$/)
      ports[variant]=Number(first.slice(6))
    }
    const seen=new Set()
    for(let i=0;i<report.rounds;i++) {
      for(const c of i%2?[...clients].reverse():clients) {
        for(const variant of (i+clients.indexOf(c))%2?[...variants].reverse():variants) {
          const result=await trial({engine:'blood',workload:'ssr',port:ports[variant],concurrency:c,count:report.count,
            warmup:report.warmup,seen,timeout:10000})
          report.clientColumns=result.columns
          raw.blocks.push({round:i,variant,concurrency:c,samples:result.samples})
          assert.equal(result.failed,0,'Invalid response')
          console.log(i+1,variant,'c'+c,'first-byte p95',result.ttfb.p95,'ms')
        }
      }
    }
    for(const stop of children) await stop()
    children.length=0
    raw.renderer=read(trace)
    writeFileSync(rawFile,gzipSync(JSON.stringify(raw)))
    report.rawSHA256=sha(rawFile)
    report.audit=recompute(report,raw)
    report.passed=true
    return report
  } catch(error) {
    report.failure=error.message.replaceAll(root,'<project>').slice(0,400)
    throw error
  } finally {
    await Promise.allSettled(children.map(stop=>stop()))
    report.finished=new Date()
    save()
    rmSync(work,{recursive:true,force:true})
  }
}
const report=mode==='audit'?read(reportFile):await collect()
assert.ok(report.passed)
assert.equal(sha(rawFile),report.rawSHA256)
assert.deepEqual(report.audit,recompute(report,JSON.parse(gunzipSync(readFileSync(rawFile)))))
console.log(report.audit.checked+' checked HTML responses, '+report.audit.timedJoins+' measured private round trips')
for(const row of report.audit.summary) console.log(row.concurrency+' clients',Object.fromEntries(stages.map(k=>[k,[row.phases[k].p50.median,row.phases[k].p95.median]])))
