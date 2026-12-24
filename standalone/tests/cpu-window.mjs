// What the finite 3.5 s spin test actually spent on CPU. Measure an upper
// bound for the worker via the entire process, independently of its VM code.
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {cpus,loadavg} from 'node:os'
import {setTimeout as wait} from 'node:timers/promises'
import {join} from 'node:path'
import {digest,root} from '../../tests/support.mjs'
import {snapshot,prepareMeter} from '../../bench/system.mjs'
import {launch} from './service.mjs'

const [id='cpu-window-'+Date.now()]=process.argv.slice(2)
assert.match(id,/^[a-z0-9-]+$/)
const binary=join(root,'standalone/artifacts/final/darwin-arm64/stress')
const file=join(root,'standalone/evidence/'+id+'.json')
const report={started:new Date(),sha256:digest(binary),source:digest(import.meta.filename),
  probe:digest(join(root,'standalone/tests/stress/app/health/route.ts')),turns:[],passed:false}
writeFileSync(file,'',{flag:'wx'})
const tmp=mkdtempSync(join(root,'.work/cpu-probe-'))
const meter=join(tmp,'meter')
const sum=()=>cpus().reduce(([idle,total],{times:t})=>[idle+t.idle,total+Object.values(t).reduce((x,y)=>x+y,0)],[0,0])
let service
try{
  prepareMeter(meter)
  service=await launch(binary,{cwd:tmp})
  const health=async()=>assert.equal((await (await service.get('/health')).json()).ok,true)
  await health()
  for(const pause of [0,2600,0,0]){
    let pausedMs=0
    const a=snapshot(service.pid,meter),before=sum()
    assert.equal(a.processes.length,1)
    const t=performance.now()
    const pending=service.get('/health?spin')
    if(pause) {
      await wait(145)
      const then=performance.now()
      assert(service.child.kill('SIGSTOP'))
      try{await wait(pause)} finally{service.child.kill('SIGCONT')}
      pausedMs=performance.now()-then
    }
    const res=await pending,body=await res.text()
    const elapsed=performance.now()-t
    const after=sum(),b=snapshot(service.pid,meter)
    const cpu=b.cpuMs-a.cpuMs
    const row={pauseMs:Math.round(pausedMs),status:res.status,wallMs:Math.round(elapsed),processCpuMs:Math.round(cpu),
      hostBusyPercent:Math.round(100*(1-(after[0]-before[0])/(after[1]-before[1]))),load:loadavg()[0]}
    report.turns.push(row)
    console.log(row)
    if(res.status===200){
      assert.equal(body,'missed deadline')
      assert(elapsed>=3490 && cpu<1525,'3.5s loop completed despite consuming more than its CPU allowance')
    }else{
      assert.equal(res.status,504)
      assert(cpu>=1490||elapsed>=6990,'Early interrupt')
    }
    await health()
    row.recovered=true
  }
  report.passed=true
} finally {
  await service?.stop()
  report.finished=new Date()
  writeFileSync(file,JSON.stringify(report,null,2)+'\n')
  rmSync(tmp,{recursive:true,force:true})
}
