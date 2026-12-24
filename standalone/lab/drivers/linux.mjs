// Hold the number of open clients at 32. Change how many JS threads
// issue their requests, alternating against the identical Linux build.
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,rmSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {text,hash,digest,json,save,copy,replace,label,path,print} from '../../vessel/shared.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {count,compare} from './shared.mjs'

const base=join(import.meta.dirname,'../../frameworks/linux.mjs')
const folder=dirname(base)
const client=join(folder,'clients.mjs')
const parent=join(evidence('vessel-linux-01'),'summary.json')
const arms=['vessel','node','blood','two','next','start','router-node','router']
function policy(mode){
  assert(['test','study'].includes(mode))
  const test=mode==='test'
  return {mode,arms,rounds:test?2:32,samples:test?4096:10000,warmup:test?512:1024,idleMs:test?200:900,
    pages:100,coldRounds:0,lanes:[['ssr',32],['json',32],['static',32]]}
}
function guest(){
  let s="import {concurrent} from './clients.mjs'\n"+count.toString()+'\n'+text(join(folder,'linux-worker.mjs'))
  s=replace(s,'      const read=()=>tree(s.pid)','      const read=()=>({...tree(s.pid),driver:process.cpuUsage()})')
  s=replace(s,'        const result=await trial({engine:s.engine,',`        const drivers=count(index,test.rounds)
        const measure=drivers===1?trial:concurrent
        const result=await measure({engine:s.engine,`)
  s=replace(s,"row:{...info,index,id,start,end,logBytes,","row:{...info,drivers,index,id,start,end,logBytes,")
  return s
}
function prepare(r,dir){
  for(const f of [client,import.meta.filename,join(import.meta.dirname,'shared.mjs'),parent])r.source[path(f)]=digest(f)
  const lib=join(dir,'standalone/frameworks')
  copy(client,join(lib,'clients.mjs'))
  r.driverProgram=digest(save(join(lib,'drivers-worker.mjs'),guest()))
}
async function harness(){
  // Run the shared Linux producer and verifier without changing any
  // archived script. The generated host module never enters the image.
  const dir=mkdtempSync(join(tmpdir(),'vessel-drivers-'))
  try{
    let body=text(base).replace(/from '([.][^']+)'/g,(_,f)=>"from '"+new URL(f,pathToFileURL(base)).href+"'")
      .replaceAll('import.meta.dirname',JSON.stringify(folder))
    body=replace(body,/function policy\(mode\)[^]*?(?=const command=mount)/,'const policy=mode=>hooks.policy(mode)\n')
    body=replace(body,'/input/standalone/frameworks/linux-worker.mjs','/input/standalone/frameworks/drivers-worker.mjs')
    body=replace(body,'    const {identity}=await inputs(pack,base)','    const {identity}=await inputs(pack,base)\n    hooks.prepare(r,base)')
    body+='\nlet hooks\nexport function delegate(input){hooks=input;return {collect,audit}}\n'
    const module=await import(pathToFileURL(save(join(dir,'host.mjs'),body)))
    return module.delegate({policy,prepare})
  }finally{rmSync(dir,{recursive:true,force:true})}
}
function check(summary){
  const {tag,test:t,run}=summary
  const d=evidence(label(tag)),r=json(join(d,'run.json')),old=json(parent)
  assert.equal(run,digest(join(d,'run.json')))
  assert.equal(hash(guest()),r.driverProgram)
  assert.deepEqual(t,policy(t.mode))
  assert.equal(summary.archive,old.archive)
  assert.deepEqual(summary.binary,old.binary)
  assert.deepEqual(summary.versions,old.versions)
  return compare(summary)
}
if(import.meta.filename===process.argv[1]){
  const [tag,mode]=process.argv.slice(2)
  const {collect,audit}=await harness()
  if(tag==='--source')console.log(hash(guest()))
  else{
    label(tag)
    if(!['--check','--score'].includes(mode))await collect(tag,'local',mode)
    const s=check(audit(tag)),f=join(evidence(tag),'summary.json')
    if(mode!=='--check')save(f,print(s))
    assert.deepEqual(json(f),JSON.parse(print(s)))
    console.log('Verified',s.requests,'timed responses,',s.errors,'errors,',s.test.rounds,'rounds')
    for(const b of s.changes)console.log(b.arm,b.workload,b.rate.median,b.wins,b.p95.median)
  }
}
