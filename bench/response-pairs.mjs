// Compare two local runtime archives side by side against one checked app.
// Within each pair only one server receives requests. Alternate who goes first.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { join,dirname } from 'node:path'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { gzipSync } from 'node:zlib'
import { generate,root,appPath } from './fixture.mjs'
import { trial,round } from './http.mjs'
import { spread,processCost } from './report.mjs'
import { checkSamples } from './audit.mjs'
import { identifyServer,prepareMeter,provenance,snapshot,sha } from './system.mjs'
import { build,json,serve } from '../tests/support.mjs'

const [label='response-alternating',before='1681b7f',after='local']=process.argv.slice(2)
assert.match(label,/^[a-z0-9-]+$/)
const output=join(root,'evidence/bench',label)
const file=join(output,'run.json')
const sides=['before','after']
const engines=['blood','node']
const cases=[['json',1],['ssr',32],['json',32],['ssr',1]]
const config={rounds:10,count:4096,warmup:512,timeout:10000}
const rotate=(items,n)=>[...items.slice(n%items.length),...items.slice(0,n%items.length)]
function analyze(report) {
  assert.deepEqual(report.config,config)
  const seen=new Set(),order=[],summary=[]
  for(const row of report.rows) {
    checkSamples(row,output,seen)
    assert.equal(row.failed,0)
    assert.equal(row.count,config.count)
    assert.equal(row.warmup,config.warmup)
    const ids=row.before.processes.map(p=>p[0])
    for (const pid of Object.values(report.servers[row.engine][row.side])) assert.ok(ids.includes(pid))
    order.push([row.index,row.engine,row.workload,row.concurrency,row.side])
  }
  assert.deepEqual(order,schedule())
  assert.equal(seen.size,config.count*report.rows.length)
  for (const engine of engines) for(const [workload,concurrency] of cases) {
    const pick=side=>report.rows.filter(r=>r.side===side&&r.workload===workload&&r.concurrency===concurrency&&r.engine===engine)
    const first=pick('before'),second=pick('after')
    const measures={p95:r=>r.ttfb.p95,p50:r=>r.ttfb.p50,p99:r=>r.ttfb.p99,
      completion:r=>r.complete.p95,okPerSecond:r=>r.okPerSecond,cpuUs:r=>1000*r.cost.cpuMs/r.count,
      cpuPercent:r=>r.cost.cpuPercent,rssMiB:r=>r.cost.rssMiB}
    const row={engine,workload,concurrency}
    for (const [name,value] of Object.entries(measures)) {
      const a=spread(first.map(value)),b=spread(second.map(value))
      row[name]={before:a,after:b,changePct:round(100*(b.median/a.median-1)),
        pairedPercent:spread(first.map((r,i)=>100*(value(second[i])/value(r)-1))),
        lower:second.filter((r,i)=>value(r)<value(first[i])).length}
    }
    summary.push(row)
    console.log(engine,workload,concurrency,'p95',row.p95.before.median,'→',row.p95.after.median,
      row.p95.lower+'/'+config.rounds+' lower · CPU µs',row.cpuUs.before.median,'→',row.cpuUs.after.median)
  }
  return {requests:seen.size,blocks:report.rows.length,summary}
}
function schedule() {
  const out=[]
  for (let i=0;i<config.rounds;i++) {
    for(const engine of rotate(engines,i)) {
      for (const [workload,c] of rotate(cases,i)) {
        for (const side of rotate(sides,i+(engine==='node'?1:0)+(c===1?1:0))) out.push([i,engine,workload,c,side])
      }
    }
  }
  return out
}
function archive(rev,directory) {
  assert.match(rev,/^(?:[a-f0-9]{7,40}|local)$/)
  const read=name=>rev==='local'?readFileSync(join(root,name)):
    execFileSync('git',['show',rev+':'+name],{maxBuffer:4*1024*1024})
  const {framework,native}=JSON.parse(read('artifacts/manifest.json'))
  mkdirSync(directory)
  const path=join(directory,framework.file)
  writeFileSync(path,read('artifacts/'+framework.file))
  assert.equal(sha(path),framework.sha256)
  execFileSync('tar',['-xzf',path],{cwd:directory})
  const binary='bless-'+process.platform+'-'+process.arch
  const listener=sha(join(directory,'package/bin',binary))
  assert.equal(listener,native.find(n=>n.file===binary).sha256)
  return {rev,artifact:framework.sha256,listener}
}
async function collect() {
  mkdirSync(output)
  mkdirSync(join(output,'samples'))
  const temp=mkdtempSync(join(root,'.work/pairs-'))
  const report={started:new Date(),passed:false,config,host:provenance(engines),meter:prepareMeter(),archives:{},servers:{},rows:[]}
  const save=()=>writeFileSync(file,JSON.stringify(report,null,2)+'\n')
  const live={},seen=new Set()
  const env={HOME:temp,PATH:dirname(process.execPath)+':/usr/bin:/bin',LANG:'en_US.UTF-8'}
  try {
    for(const side of sides) report.archives[side]=archive(side==='before'?before:after,join(temp,side))
    assert.equal(report.archives.before.listener,report.archives.after.listener)
    report.fixture=generate('bless',100)
    const app=appPath('bless')
    build(app,env)
    const built=join(app,'.bless/build')
    report.build=json(join(built,'manifest.json')).id
    report.manifest=sha(join(built,'manifest.json'))
    for(const engine of engines) {
      report.servers[engine]={}
      for(const side of sides) {
        const dir=join(temp,side,engine)
        const bin=join(temp,side,'package/bin/bless.mjs')
        cpSync(built,join(dir,'.bless/build'),{recursive:true})
        assert.equal(sha(join(dir,'.bless/build/manifest.json')),report.manifest)
        // Process identification verifies both TCP ownership and the port
        // argument, so allocate a concrete loopback port before CLI startup.
        const probe=createServer().listen(0,'127.0.0.1')
        await once(probe,'listening')
        const port=probe.address().port
        await new Promise(resolve=>probe.close(resolve))
        const app=await serve(dir,{bin,engine,env,port})
        live[engine+side]=app
        app.port=Number(new URL(app.url).port)
        assert.equal(app.port,port)
        report.servers[engine][side]=identifyServer({...app,engine})
      }
    }
    for (const [index,engine,workload,concurrency,side] of schedule()) {
      const app=live[engine+side]
      const started=new Date()
      const {samples,...result}=await trial({...config,engine,port:app.port,workload,concurrency,seen,snapshot:()=>snapshot(app.pid)})
      const name='samples/'+[index,engine,workload,concurrency,side].join('-')+'.json.gz'
      writeFileSync(join(output,name),gzipSync(JSON.stringify(samples),{level:1}))
      report.rows.push({...result,started,index,side,cost:processCost(result),file:name,sha256:sha(join(output,name))})
      if(report.rows.length%16===0) {save();console.log('Checked round',index+1,'of',config.rounds)}
    }
    report.audit=analyze(report)
    report.passed=true
  } catch(error) {
    report.failure=error.message.slice(0,600)
    throw error
  } finally {
    await Promise.all(Object.values(live).map(s=>s.stop()))
    report.finished=new Date()
    save()
    rmSync(temp,{recursive:true,force:true})
  }
}
if (before==='audit') {
  const report=json(file)
  assert.ok(report.passed)
  assert.deepEqual(analyze(report),report.audit)
} else await collect()
