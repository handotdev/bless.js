// Used for the internal adapter comparison, transport experiments and
// parallel client tests. The public framework comparison keeps its original
// serial generator so both client policies can be reviewed independently.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {setTimeout as pause} from 'node:timers/promises'
import {stamp,label,root,path,digest,make,replay} from '../vessel/shared.mjs'
import {area,encode,json} from './setup.mjs'
import {measure,counters,power,provenance,evidence,utilization,saveRecord} from './collect.mjs'
import {order} from '../../bench/options.mjs'
import {trial,round} from '../../bench/http.mjs'
import {processCost} from '../../bench/report.mjs'
import {rates} from '../bench/compare.mjs'
import {prepareMeter,identifyServer,snapshot} from '../../bench/system.mjs'
import {failures} from '../bench/trials.mjs'
import {protocol,runServer} from './server.mjs'
import {concurrent} from './clients.mjs'
import {paired,auditTiming,verifyCommand} from './replay.mjs'

export function identify(s,meter){
  if(s.engine!=='blood')return identifyServer(s,meter)
  const run=(file,...args)=>execFileSync(file,args,{encoding:'utf8'}).trim()
  const ids=snapshot(s.pid,meter).processes.map(p=>p[0])
  assert.equal(ids.length,3)
  assert(ids.includes(s.pid))
  const listener=Number(run('lsof','-nP','-tiTCP:'+s.port,'-sTCP:LISTEN'))
  assert(ids.includes(listener)&&listener!==s.pid)
  const renderer=ids.find(id=>id!==listener&&id!==s.pid)
  const command=id=>run('ps','-p',String(id),'-o','command=')
  assert(command(listener).includes('/vessel-darwin-arm64 '+s.port+' '))
  assert.match(command(renderer),/\/renderer\.mjs\s/)
  return {listener,supervisor:s.pid,renderer}
}
export function verifyProgram(app,args,port){
  const {id,workers,exe}=app
  if(['vessel','node','router','router-node','next','start'].includes(id)&&!workers)return verifyCommand(id,args,port)
  const p=args[args.indexOf('--port')+1]
  assert.match(p,/^\d+$/)
  assert(+p>0&&+p<65536)
  if(port)assert.equal(+p,port)
  const address=['--host','127.0.0.1','--port',p]
  if(id==='blood')assert.deepEqual(args,['node','node_modules/vesseljs/bin/vessel.mjs','start','--engine','blood',...address])
  else assert.deepEqual(args,['./'+exe.split('/').at(-1),...address,...workers?['--workers',String(workers)]:[]])
}
export function resources(tag,test,program){
  const base=make(join(area,label(tag)))
  const out=make(evidence(tag))
  mkdirSync(join(out,'samples'))
  const data={tag,test,started:stamp(),...provenance(),checks:[],browser:[],processes:[],power:[],http:[],passed:false}
  for(const file of [program,import.meta.filename,join(import.meta.dirname,'clients.mjs')]){
    data.source[path(file)]=digest(file)
  }
  const save=()=>saveRecord(out,data)
  save()
  return {data,base,out,save}
}
export async function exercise(context,prepare){
  const {data,out,base,save}=context
  const {test}=data
  try{
    const apps=await prepare(context)
    const pre={...data,test:{...test,rounds:0}}
    await measure(apps,pre,out,base,save)
    if(pre.chrome)data.chrome=pre.chrome
    const meter=join(base,'meter')
    data.machine.meter=prepareMeter(meter)
    const seen=new Set([...data.checks.map(c=>c.extra.id),...data.browser.map(b=>b.serial)])
    for(let index=0;index<test.rounds;index++){
      data.power.push({at:stamp(),source:power()})
      for(const id of order(test.arms,index)){
        await runServer(apps[id],async s=>{
          const read=()=>snapshot(s.pid,meter)
          const startup=read(),roles=identify(s,meter)
          const before=read(),begin=performance.now()
          await pause(test.idleMs)
          const ms=round(performance.now()-begin),after=read()
          data.processes.push({id,index,roles,pid:s.pid,port:s.port,argv:s.argv,startup,ready:s.readyMs,
            idle:{before,after,ms,cost:processCost({before,after,ms})}})
          for(const [workload,concurrency] of order(test.lanes,index)){
            const start=counters(),logged=s.logged()
            const threads=concurrency===1?1:test.drivers
            const task=threads>1?concurrent:trial
            const result=await task({engine:s.engine,port:s.port,workload,concurrency,seen,threads,
              count:test.samples,warmup:test.warmup,timeout:15000,snapshot:read})
            const end=counters(),logBytes=s.logged()-logged
            const file='samples/'+[index,id,workload,concurrency].join('-')+'.json.gz'
            const {samples,...metrics}=result
            writeFileSync(join(out,file),gzipSync(JSON.stringify(samples),{level:1}),{flag:'wx'})
            const cost=processCost(result)
            data.http.push({...metrics,index,id,start,end,busy:utilization(start,end),logBytes,cost,
              ...failures(samples),file,sha256:digest(join(out,file))})
            console.log(index+1,id,workload,concurrency,Math.round(result.okPerSecond),result.complete?.p95,
              result.failed,Math.round(cost.cpuMs*1e3/test.samples),Math.round(utilization(start,end)))
            save()
            assert.equal(result.failed,0,result.errors?.join(' · '))
          }
        })
      }
    }
    data.passed=true
  }catch(error){
    data.failure=error.stack.replaceAll(root,'.').slice(0,2400)
    throw error
  }finally{data.ended=stamp();save()}
}

function checkLanes(row,threads,dir){
  if(threads===1)return assert.equal(row.lanes,undefined)
  assert.equal(row.lanes.length,threads)
  const input=JSON.parse(gunzipSync(readFileSync(join(dir,row.file))))
  assert.deepEqual(row.columns.slice(-2),['driver','localIndex'])
  assert.equal(new Set(row.lanes.map(l=>l.prefix)).size,threads)
  let sum=0
  for(const [index,lane] of row.lanes.entries()){
    assert.equal(lane.driver,index)
    assert.equal(lane.count,row.count/threads)
    assert.equal(lane.clients,row.concurrency/threads)
    assert(lane.start>=0&&lane.end<=row.ms+.001&&lane.end-lane.start+.001>=lane.duration&&lane.duration>0)
    const samples=input.filter(s=>s[11]===index)
    assert.equal(samples.length,lane.count)
    assert.equal(lane.failures,0)
    assert.equal(lane.reused,samples.filter(s=>s[7]).length)
    for(const [i,s] of samples.entries()){
      assert.equal(s[12],row.warmup/threads+i)
      assert(s[1]>=lane.start&&s[1]+s[4]<=lane.end+.001)
    }
    sum+=samples.length
  }
  assert.equal(sum,row.count)
}
export function score(tag,test,spec,candidate='vessel'){
  const out=evidence(tag),f=join(out,'run.json'),r=json(f)
  assert(r.passed&&r.tag===tag&&r.ended>r.started)
  replay(r.source)
  assert.deepEqual(r.test,test)
  const commands=(id,a,p)=>verifyProgram(spec(id),a,p)
  const metrics=auditTiming(r,out,{commands,candidate})
  for(const row of r.http)checkLanes(row,row.concurrency===1?1:test.drivers,out)
  const blocks=rates('comparisons',{http:r.http.map(b=>({...b,engine:b.id}))})
  const controls=Object.fromEntries(test.arms.map(id=>[id,paired(blocks,test.arms,test.lanes,id)]))
  const teams=Object.fromEntries(test.arms.map(id=>[id,protocol(id)]))
  return {tag,run:digest(f),started:r.started,ended:r.ended,test,machine:r.machine,teams,chrome:r.chrome,
    power:[...new Set(r.power.map(p=>p.source))],controls,...metrics}
}
export function report(summary,check){
  const out=join(evidence(summary.tag),'summary.json')
  if(!check)writeFileSync(out,encode(summary))
  assert.deepEqual(json(out),JSON.parse(encode(summary)))
  console.log(summary.tag,summary.requests,summary.errors,summary.coldLoads,summary.busy)
  console.table(summary.rows.map(r=>({id:r.arm,work:r.workload,c:r.clients,rate:r.rate.median,
    p95:r.full.p95.median,cpu:r.cpu.median,rss:r.rss.median})))
}
