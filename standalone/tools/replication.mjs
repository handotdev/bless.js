// Independent repeats of the primary, shop and editor trials. Never
// replace the first run, pool rounds or change the product's score.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {root,json,digest} from '../../tests/support.mjs'
import {spread} from '../../bench/report.mjs'
import {rates,throughput,cold} from '../bench/compare.mjs'
import {analyze} from './sensitivity.mjs'
import {replay as replayShop} from './shop-paths.mjs'

const dir=join(root,'standalone/evidence/bench')
function sameMachine(run,origin){
  for(const k of ['os','release','arch','cpu','cores','memory','macOS','node','standalone','versions'])
    assert.deepEqual(run.host[k],origin.host[k],k)
  assert.equal(run.host.hashes['Node executable'],origin.host.hashes['Node executable'])
}
function shop(){
  const read=prefix=>json(join(dir,prefix+'-shop/run.json'))
  const origin=read('release')
  const actions=json(join(dir,'shop-paths.json'))
  assert.equal(actions.source,digest(join(import.meta.dirname,'shop-paths.mjs')))
  return ['release','repeat'].map(prefix=>{
    const label=prefix+'-shop',path=join(dir,label)
    const run=read(prefix)
    const samples=json(join(path,'host.json')).readings
    assert(run.passed)
    assert(samples[0].at<=run.started && run.started<run.ended && run.ended<=samples.at(-1).at)
    sameMachine(run,origin)
    for(const k of ['release','framework','generator','executable','rounds','samples','warmup','arms','concurrency','columns'])
      assert.deepEqual(run[k],origin[k],k)
    const check=prefix==='release'?actions:replayShop(label)
    assert.equal(check.run,digest(join(path,'run.json')))
    assert.equal(check.requests,819200)
    assert.equal(check.executable,run.executable)
    assert.deepEqual(check.sequences,actions.sequences)
    assert.equal(run.blocks.length,80)
    const {rows,ratios}=throughput(rates('shop',run))
    const busy=samples.slice(1).map(({cpuTotals:b},i)=>{
      const a=samples[i].cpuTotals
      const sum=Object.keys(a).reduce((t,k)=>t+b[k]-a[k],0)
      assert(sum>0)
      return (1-(b.idle-a.idle)/sum)*100
    })
    return {label,started:samples[0].at,ended:samples.at(-1).at,raw:check.run,
      host:digest(join(path,'host.json')),busy:spread(busy),requests:check.requests,
      executable:run.executable,manifest:run.manifest,sequences:check.sequences,
      rows,ratios,sensitivity:analyze('shop',run),actions:check.rows}
  })
}
// The first refresh run had nearly identical medians, but its slowest
// edits moved in opposite directions on each adapter. Keep the individual
// session counts, including the sessions where several slow edits cluster.
function refresh(){
  const origin=json(join(dir,'release-refresh/run.json'))
  return ['release','repeat'].map(prefix=>{
    const label=prefix+'-refresh',path=join(dir,label)
    const run=json(join(path,'run.json'))
    const {readings}=json(join(path,'host.json'))
    const started=readings[0].at,ended=readings.at(-1).at
    assert(run.passed && started<=run.started && run.started<run.finished && run.finished<=ended)
    assert.deepEqual(run.command,[label,'collect','12','10'])
    assert.deepEqual(run.packages,origin.packages)
    assert.deepEqual(run.packages.baseline.browser,run.packages.release.browser)
    assert.equal(run.chrome,origin.chrome)
    assert.equal(run.rows.length,48)
    assert.deepEqual(run.rows.map(r=>[r.engine,r.side,r.i,r.textAndStyle]),
      origin.rows.map(r=>[r.engine,r.side,r.i,r.textAndStyle]))
    sameMachine(run,origin)
    const cells=[]
    for(const {engine,baseline,release,pairedDeltaMs} of run.summary){
      for(const [side,{n,editMs,p95,updates}] of Object.entries({baseline,release})){
        const bySession=run.rows.filter(r=>r.engine===engine&&r.side===side).map(r=>r.editsMs)
        assert.equal(bySession.length,12)
        assert(bySession.every(xs=>xs.length===10))
        const times=bySession.flat().sort((a,b)=>a-b)
        assert.equal(n,times.length)
        assert.deepEqual(spread(times),editMs)
        assert.equal(times[Math.ceil(times.length*.95)-1],p95)
        const over35ms=bySession.map(row=>row.filter(ms=>ms>35).length)
        cells.push({engine,side,editMs,p95,updates,over35ms,pairedDeltaMs})
      }
    }
    assert.equal(cells.length,4)
    return {label,started,ended,raw:digest(join(path,'run.json')),host:digest(join(path,'host.json')),
      edits:run.rows.length*run.edits,browser:run.packages.release.browser,cells}
  })
}
export function compare(){
  const read=prefix=>json(join(dir,prefix+'-primary/run.json'))
  const origin=read('release')
  const result={source:digest(import.meta.filename),app:origin.artifacts.standalone.executable.sha256,
    framework:origin.installed.archive,trials:[]}
  for(const prefix of ['release','repeat']){
    const label=prefix+'-primary',path=join(dir,label)
    const run=read(prefix)
    const samples=json(join(path,'host.json')).readings
    assert.equal(run.status,'checked')
    assert.deepEqual(run.config,{...origin.config,label})
    assert.equal(run.chrome,origin.chrome)
    sameMachine(run,origin)
    assert.equal(run.installed.archive,result.framework)
    assert.deepEqual(run.fixtures,origin.fixtures)
    assert.deepEqual(run.artifacts.standalone.browser,origin.artifacts.standalone.browser)
    assert.equal(digest(join(root,run.savedExecutable)),result.app)
    assert.equal(run.artifacts.standalone.executable.sha256,result.app)
    assert.equal(run.audit.requests,3600000)
    assert.equal(run.audit.errors+run.audit.timeouts+run.audit.disconnects,0)
    assert.equal(run.audit.browserLoads,60)
    if(prefix==='repeat')assert(run.started>origin.finished)
    const summary=json(join(path,'summary.json'))
    const {rows,ratios}=throughput(rates('primary',run))
    assert(samples[0].at<=run.started && run.started<run.finished && run.finished<=samples.at(-1).at)
    result.trials.push({label,started:samples[0].at,ended:samples.at(-1).at,raw:digest(join(path,'run.json')),
      host:digest(join(path,'host.json')),audit:run.audit,
      busy:spread(run.http.map(b=>b.hostBusyPercentIncludingWarmup)),rows,ratios,
      cold:cold('primary',run,summary),sensitivity:analyze('primary',run),build:summary.build})
  }
  result.shop=shop()
  result.refresh=refresh()
  return result
}
if(import.meta.filename===process.argv[1]){
  for(const prefix of ['release','repeat'])for(const job of ['primary','shop','refresh']){
    execFileSync(process.execPath,['standalone/bench/score.mjs','--prefix='+prefix,'--job='+job],
      {cwd:root,stdio:['ignore','pipe','inherit']})
  }
  const output=compare(),file=join(dir,'replication.json')
  if(process.argv.includes('--check'))assert.deepEqual(output,json(file))
  else writeFileSync(file,JSON.stringify(output,null,2)+'\n')
  for(const t of output.trials){
    console.log(t.label,'median host busy',t.busy.median)
    for(const r of t.rows.filter(x=>x.workload==='ssr'&&x.clients===32)){
      const clicks=t.cold.filter(c=>c.arm===r.arm).map(c=>Math.round(c.click.median))
      console.log(r.arm,r.rate.median,r.cpu.median,r.rss.median,clicks)
    }
  }
  for(const t of output.shop){
    console.log(t.label,'median host busy',t.busy.median)
    for(const r of t.rows.filter(x=>x.clients===32))
      console.log(r.arm,r.rate.median,r.cpu.median,r.rss.median)
  }
  for(const t of output.refresh){
    console.log(t.label,t.edits,'edits')
    for(const r of t.cells)console.log(r.engine,r.side,r.editMs.median,r.p95,r.over35ms.join(','))
  }
}
