// Alternating, same-machine regression check. All responses are verified.
// A JS load generator shares this machine. Do not infer global rankings.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {trial,round} from '../../bench/http.mjs'
import {shopClients,shopStats} from '../bench/shop-traffic.mjs'
import {launch} from '../tests/service.mjs'

const [prior,current,repeats='6']=process.argv.slice(2)
const count=Number(repeats)
assert(Number.isSafeInteger(count)&&count>0&&count<=32)
const folders={prior:resolve(prior),current:resolve(current)}
const report={started:new Date(),target:process.platform+'-'+process.arch,node:process.version,
  driver:digest(import.meta.filename),hashes:{},runs:[],summary:[]}
function digest(path){return createHash('sha256').update(readFileSync(path)).digest('hex')}
const clock=()=>performance.now()
const modes=[{workers:1,concurrency:1},{workers:8,concurrency:32}]
async function exercise(variant,repeat,{workers,concurrency}){
  const cwd=mkdtempSync(join(tmpdir(),'vessel-paired-'))
  const run={variant,workers,concurrency,repeat,measurements:{}}
  try{
    for(const app of ['stress','record-shop']){
      const file=join(folders[variant],app)
      const start=clock()
      const s=await launch(file,{cwd,env:{VESSEL_SHOP_DB:join(cwd,'catalog.sqlite')},workers})
      const ready=clock()
      try{
        const r=await s.get(app==='stress'?'/health':'/')
        assert.equal(r.status,200,s.logs())
        await r.text()
        run[app]={readyMs:round(ready-start),firstMs:round(clock()-start)}
        const n=concurrency===1?1600:6400
        if(app==='stress'){
          for(const [workload,path] of [['api','/health'],['ssr','/?vary=1'],['static','/banner.txt']]){
            const seen=new Set()
            const verify=r=>{
              assert.equal(r.status,200)
              if(workload==='static')return assert(r.body.length>1024)
              const data=workload==='api'?JSON.parse(r.body):JSON.parse(r.body.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)[1]).data
              assert.match(data.id,/^[0-9a-f-]{36}$/)
              assert(!seen.has(data.id),'Stale response')
              seen.add(data.id)
            }
            const t=await trial({port:s.port,engine:'standalone',workload,path,concurrency,count:n,warmup:400,verify})
            assert.equal(t.failed,0,t.errors.join(' '))
            run.measurements[workload]={count:n,rps:t.okPerSecond,p50:t.complete.p50,p95:t.complete.p95,p99:t.complete.p99,ttfb:t.ttfb.p50}
          }
        }else{
          const clients=shopClients(s.port,'standalone',concurrency)
          try{
            await clients.init()
            const lanes=Array.from({length:concurrency},(_,i)=>i)
            async function batch(size){
              const origin=clock()
              const tails=await Promise.all(lanes.map(async lane=>{
                const rows=[]
                for(let i=0;i<size/concurrency;i++)rows.push(await clients.step(lane,origin))
                return rows
              }))
              return {ms:clock()-origin,rows:tails.flat()}
            }
            await batch(20*concurrency)
            const {ms,rows}=await batch(n)
            await clients.verify()
            const {completion:c,ttfb,counts}=shopStats(rows)
            assert.equal(rows.length,n)
            run.measurements.shop={count:n,rps:round(n*1000/ms),p50:c.p50,p95:c.p95,p99:c.p99,ttfb:ttfb.p50,counts}
          }finally{clients.close()}
        }
      }finally{await s.stop()}
    }
    report.runs.push(run)
    console.error(variant,repeat,workers,'workers',Object.values(run.measurements).map(r=>r.rps.toFixed(0)).join(' '))
  }finally{rmSync(cwd,{recursive:true,force:true})}
}
const median=a=>{a=a.slice().sort((a,b)=>a-b);return round((a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2)}
try{
  for(const [name,dir] of Object.entries(folders))
    report.hashes[name]=Object.fromEntries(['stress','record-shop'].map(a=>[a,digest(join(dir,a))]))
  for(const mode of modes){
    for(let i=0;i<count;i++){
      const order=i%2?['current','prior']:['prior','current']
      for(const name of order)await exercise(name,i,mode)
    }
    const runs=report.runs.filter(r=>r.workers===mode.workers)
    for(const workload of ['api','ssr','static','shop']){
      const row={...mode,workload}
      for(const v of ['prior','current']){
        const group=runs.filter(r=>r.variant===v).map(r=>r.measurements[workload])
        row[v]=Object.fromEntries(['rps','p50','p95','p99','ttfb'].map(k=>[k,median(group.map(r=>r[k]))]))
      }
      row.changePercent=Object.fromEntries(Object.keys(row.prior).map(k=>[k,round(100*(row.current[k]/row.prior[k]-1))]))
      report.summary.push(row)
    }
  }
  report.verified=report.runs.reduce((n,run)=>n+Object.values(run.measurements).reduce((a,b)=>a+b.count,0),0)
  report.passed=true
}finally{
  report.ended=new Date()
  console.log(JSON.stringify(report))
}
