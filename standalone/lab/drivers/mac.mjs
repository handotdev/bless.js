// Interleave one and four load threads using the exact builds from the
// production study. The generator and the server tree get separate clocks.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {root,hash,text,digest,label,json,save,print,replace,replay,path} from '../../vessel/shared.mjs'
import {evidence,layout} from '../../frameworks/collect.mjs'
import {resources} from '../../frameworks/trials.mjs'
import {auditTiming} from '../../frameworks/replay.mjs'
import {inventoryVessel} from '../../frameworks/vessel.mjs'
import {inventory,peers} from '../../frameworks/projects.mjs'
import {area} from '../../frameworks/setup.mjs'
import {count,compare} from './shared.mjs'

const trial=join(root,'standalone/frameworks/trials.mjs')
const shared=join(import.meta.dirname,'shared.mjs')
const from=tag=>join(evidence(label(tag)),'run.json')
function design(mode){
  assert(['test','study'].includes(mode))
  const brief=mode==='test'
  return {mode,pages:100,arms:['vessel','next','router','start','router-node','node'],
    rounds:brief?2:24,samples:brief?4096:10000,warmup:brief?512:1024,idleMs:brief?200:900,
    coldRounds:0,lanes:[['ssr',32],['json',32],['static',32],['wave',32]]}
}
function adapt(){
  let code=count.toString()+'\n'+text(trial)
  code=replace(code,'const read=()=>snapshot(s.pid,meter)','const read=()=>({...snapshot(s.pid,meter),driver:process.cpuUsage()})')
  code=replace(code,'const threads=concurrency===1?1:test.drivers','const threads=count(index,test.rounds)')
  code=replace(code,'data.http.push({...metrics,index,id,start,end,busy:', 'data.http.push({...metrics,drivers:threads,index,id,start,end,busy:')
  return code
}
async function collect(tag,mode,source){
  const ctx=resources(label(tag),design(mode),import.meta.filename)
  const {data:r,base}=ctx
  r.build=label(source)
  r.program=hash(adapt())
  for(const f of [shared,from(r.build)])r.source[path(f)]=digest(f)
  const body=adapt().replace(/from '([.][^']+)'/g,(_,f)=>'from '+JSON.stringify(new URL(f,pathToFileURL(trial)).href))
  const file=save(join(base,'program.mjs'),body)
  const {exercise}=await import(pathToFileURL(file))
  await exercise(ctx,()=>{
    const ref=json(from(r.build))
    assert(ref.passed&&ref.test.pages===r.test.pages&&ref.test.mode==='study'&&ref.ended<r.started)
    const apps=layout(join(area,r.build))
    r.inventory={vessel:inventoryVessel(apps.vessel.dir),...Object.fromEntries(peers.map(id=>[id,inventory(apps[id].dir,id)]))}
    assert.deepEqual(r.inventory,ref.inventory)
    r.pack=ref.pack
    return apps
  })
}
function audit(tag){
  const file=from(tag),r=json(file),parent=from(r.build),ref=json(parent)
  replay(r.source)
  assert(r.passed&&r.tag===tag&&r.ended>r.started)
  assert.deepEqual(r.test,design(r.test.mode))
  assert.deepEqual(r.program,hash(adapt()))
  assert.equal(r.source[path(parent)],digest(parent))
  assert.equal(r.source[path(shared)],digest(shared))
  assert.deepEqual(r.inventory,ref.inventory)
  assert.equal(r.pack,ref.pack)
  for(const f of ['cpu','os','arch','cores','memory','macOS','kernel','sdk'])assert.deepEqual(r.machine[f],ref.machine[f])
  const stats=auditTiming(r,evidence(tag))
  return compare({tag,run:digest(file),test:r.test,machine:r.machine,started:r.started,ended:r.ended,
    build:r.build,inventory:r.inventory,power:[...new Set(r.power.map(p=>p.source))],...stats})
}
if(import.meta.filename===process.argv[1]){
  const [tag,mode,base]=process.argv.slice(2)
  if(tag==='--source')console.log(hash(adapt()))
  else{
    if(!['--check','--score'].includes(mode))await collect(tag,mode,base)
    const s=audit(tag),f=join(evidence(tag),'summary.json')
    if(mode!=='--check')save(f,print(s))
    assert.deepEqual(json(f),JSON.parse(print(s)))
    console.log('Verified',s.requests,'timed responses,',s.errors,'errors,',s.test.rounds,'rounds')
    for(const b of s.changes)console.log(b.arm,b.workload,b.rate.median,b.wins,b.p95.median)
  }
}
