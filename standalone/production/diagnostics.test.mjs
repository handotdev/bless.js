import assert from 'node:assert/strict'
import test from 'node:test'
import {spawnSync} from 'node:child_process'
import {appendFileSync,mkdtempSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {diagnose} from './diagnostics.mjs'

const id='18446744073709551615'
const http={id,v:1,at:10,event:'http',outcome:'complete',status:500,us:157}
const fault={id,v:1,at:10,event:'error',worker:1,phase:'api',cause:'sqlite',sqlite:2067,operation:'run'}
const secret='PRIVATE_VALUE'
const format=r=>JSON.stringify({...r,exception:secret,token:secret})+'\n'
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'vessel-diag-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return {log:join(dir,'events'),trace:join(dir,'spans'),metrics:join(dir,'metrics')}
}

test('correlates 64-bit IDs across files and counts shared counters once',t=>{
  const paths=fixture(t)
  const {log,trace,metrics}=paths
  const sample={time:10,worker:1,heap:1,allocated:2,active:0,queue:0,queuePeak:1,stopPending:0,
    timers:0,fetches:0,served:2,aborted:0,errors:0,faults:1,timeouts:0,dbBusy:0,dbErrors:1,dbRetries:0,
    dbRollbacks:0,dbPrepares:1,dbReuses:3,droppedEvents:5,capacityRefusals:2,uploadBytes:0,inputBytes:0,responseBytes:0}
  const ms={routing:.04,ingress:.2,handler:1,modules:0,load:0,render:0}
  writeFileSync(log,format(fault)+format(http)+format({...http,id:'2',status:0,outcome:'disconnect'}))
  writeFileSync(metrics,format(sample)+format({...sample,worker:0,time:12,capacityRefusals:3})+
    format({...sample,time:9,served:1})+format({...sample,worker:0,time:11}))
  writeFileSync(trace,format({requestId:id,worker:1,at:10,status:500,route:secret,...ms}))
  const result=diagnose({...paths,id})
  assert.deepEqual(result.invalid,{log:0,metrics:0,trace:0})
  assert.equal(result.http,2)
  assert.equal(result.faults,1)
  assert.deepEqual(result.sqlite,{2067:1})
  assert.deepEqual(result.causes,{sqlite:1})
  assert.deepEqual(result.statuses,{0:1,500:1})
  assert.deepEqual(result.outcomes,{complete:1,disconnect:1})
  assert.equal(result.latestProcess.capacityRefusals,3)
  assert.equal(result.latestProcess.droppedEvents,5)
  assert.deepEqual(result.latestByWorker.map(r=>[r.worker,r.time,r.served]),[[0,12,2],[1,10,2]])
  assert.deepEqual(result.request.events.map(r=>r.event),['error','http','trace'])
  assert.deepEqual(result.request.events[2].ms,ms)
  assert(!JSON.stringify(result).includes(secret))
  assert(!diagnose({log}).request)
  assert.throws(()=>diagnose({log,trace}),/request ID/)
})

test('recovers after bad input, bounds matching records and drops unknown fields',t=>{
  const paths=fixture(t)
  const {log,trace,metrics}=paths
  const valid=format(http)
  // Cross a read boundary in a valid event after a long damaged line.
  writeFileSync(log,'x'.repeat(2*65536-17)+'\n'+valid.repeat(10)+format({...fault,cause:'__proto__'})+
    format({...http,id:42})+format({...http,us:secret})+format({...fault,worker:16})+
    format({...fault,operation:secret})+format({...http,v:2})+'null\n'+valid.slice(0,-1))
  writeFileSync(metrics,format({worker:1}))
  writeFileSync(trace,format({requestId:id,status:200}))
  const result=diagnose({...paths,id})
  assert.deepEqual(result.invalid,{log:9,metrics:1,trace:1})
  assert.equal(result.http,10)
  assert.equal(result.request.events.length,4)
  assert.equal(result.request.extra,6)
  assert(!JSON.stringify(result).includes(secret))
  for(const value of ['0','01','-1','18446744073709551616','1.23','3\n',12,secret])
    assert.throws(()=>diagnose({log,id:value}),/Request-Id/)
  const link=log+'-link'
  symlinkSync(log,link)
  assert.throws(()=>diagnose({log:link}))
})

test('CLI reports separate argument, missing ID and incomplete file errors without echoing input',t=>{
  const {log}=fixture(t)
  const cmd=(...args)=>{
    const {status,stdout,stderr}=spawnSync(process.execPath,[join(import.meta.dirname,'diagnostics.mjs'),...args],{encoding:'utf8'})
    assert(![stdout,stderr].some(v=>v.includes(secret)))
    return status
  }
  writeFileSync(log,format(http))
  assert.equal(cmd(log,'--id',id),0)
  assert.equal(cmd(log,'--id',secret),1)
  assert.equal(cmd(log,'--id','100'),2)
  appendFileSync(log,secret+'\n')
  assert.equal(cmd(log,'--id',id),3)
})
