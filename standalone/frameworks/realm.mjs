// Diagnostic only. Compare adjacent blocks of the *same* emitted application
// graph in separate warm V8 realms, with the transport replaced by a shim.
// Charge only the calling JavaScript thread. This leaves out helper threads,
// kernel sockets, the Blood parser, embedding and the embedded VM's watchdog.
// Use the actual binary comparison to make a release decision.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {Script,createContext} from 'node:vm'
import {randomBytes} from 'node:crypto'
import {setImmediate as next} from 'node:timers/promises'
import {order} from '../../bench/options.mjs'
import {round,validate} from '../../bench/http.mjs'
import {spread} from '../../bench/report.mjs'
import {stamp,make,label,digest,hash,path,replay} from '../vessel/shared.mjs'
import {experiments} from '../vessel/request-path.mjs'
import {area,encode,json,node} from './setup.mjs'
import {evidence,provenance,counters,utilization,saveRecord} from './collect.mjs'
import {prepare,auditBuilds} from './tune.mjs'

const sets={
  smoke:[2,100,100],
  screen:[8,1000,2000],
  study:[18,3000,4000],
  paired:[24,6000,6000]
}
const lanes=['ssr','navigation','json']
function policy(mode,arms){
  const [rounds,samples,warmup]=sets[mode]
  assert(arms[0]==='base'&&arms.every(k=>Object.hasOwn(experiments,k))&&new Set(arms).size===arms.length)
  return {mode,arms,rounds,samples,warmup,pages:100,lanes}
}
const marker=/[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}/g
function realm({source,manifest}){
  let issued=0,done=0,timer=0,last
  const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{ignoreBOM:true})
  const native={
    now:()=>performance.now(),env:()=>undefined,log:s=>{throw Error(s)},pid:1,workers:1,
    encode:s=>encoder.encode(s),decode:b=>decoder.decode(b),executing:()=>{},
    random:n=>new Uint8Array(randomBytes(n)),
    timer(ms,callback){
      if(ms!==9000||typeof callback!=='function'||timer)throw Error('unexpected timer')
      return timer=issued
    },
    cancelTimer(which){
      if(timer!==which)throw Error('bad timer')
      timer=0
    },
    respond(id,status,pairs,body){
      if(status!==200||id!==issued||id!==done+1||typeof body!=='string')throw Error('invalid render')
      done++
      last={status,pairs,body}
    }
  }
  const ctx=createContext({__blessNative:native,Uint8Array,ArrayBuffer,DataView,Float32Array,Float64Array})
  new Script(source).runInContext(ctx)
  const dispatch=ctx.__blessDispatch
  const route=pattern=>manifest.routes.find(r=>r.pattern===pattern).id
  const inputs=Object.fromEntries(lanes.map(lane=>{
    const page=lane!=='json'
    const key=route(page?'/records/[slug]':'/api/pulse')
    const pairs=[['Host','127.0.0.1:3030'],['Accept-Encoding','identity']]
    if(lane==='navigation')pairs.push(['accept','application/vnd.vessel+json'])
    const target=page?'/records/blue-hour':'/api/pulse'
    return [lane,{key,target,pairs}]
  }))
  return async(lane,samples)=>{
    const {key,target,pairs}=inputs[lane]
    const start=counters(),wall=performance.now(),before=process.threadCpuUsage()
    for(let i=0;i<samples;i++)await dispatch(++issued,key,'GET',target,pairs,undefined)
    const cpu=process.threadCpuUsage(before),ms=performance.now()-wall,end=counters()
    assert(!timer&&done===issued)
    const {body,status}=last
    const headers=Object.fromEntries(last.pairs)
    const uuid=body.match(marker)
    assert(uuid?.length&&new Set(uuid).size===1)
    if(lane==='navigation'){
      assert.match(headers['content-type'],/^application\/json/)
      const {data}=JSON.parse(body)
      assert.equal(data.slug,'blue-hour')
      assert.equal(data.serial,uuid[0])
      assert.equal(data.tracks.length,12)
    }else{
      // The engine header is added by Blood. This diagnostic only checks
      // the JS layer. Use the framework-independent checks on returned data.
      validate({body,status,headers},{engine:'next',workload:lane,slug:'blue-hour',seen:new Set()})
    }
    delete headers['server-timing']
    const response=hash(encode([headers,body.replace(marker,'<id>')]))
    return {lane,samples,issued,done,cpu,ms,start,end,busy:utilization(start,end),
      cost:(cpu.user+cpu.system)/samples,response,last:uuid[0]}
  }
}
async function run(tag,pack,mode,arms){
  const test=policy(mode,arms)
  const data={tag,pack,test,started:stamp(),...provenance(),node:process.version,vm:process.versions.v8,
    trials:[],passed:false}
  assert.equal(digest(process.execPath),digest(node))
  data.source[path(import.meta.filename)]=digest(import.meta.filename)
  const base=make(join(area,label(tag))),out=make(evidence(tag))
  const save=()=>saveRecord(out,data)
  try{
    const applications=await prepare({data,base,out,save},true)
    const invoke=Object.fromEntries(arms.map(id=>[id,realm(applications[id])]))
    for(let index=-1;index<test.rounds;index++){
      const samples=index===-1?test.warmup:test.samples
      for(const lane of order(lanes,index+1)){
        for(const id of order(arms,index+1)){
          await next()
          data.trials.push({id,index,...await invoke[id](lane,samples)})
        }
      }
      console.log(index+1,'of',test.rounds)
      save()
    }
    data.passed=true
  }catch(error){data.failure=error.message.slice(-500);throw error}
  finally{data.ended=stamp();save()}
}
export function score(tag){
  const file=join(evidence(tag),'run.json'),r=json(file)
  assert(r.passed&&r.tag===tag)
  replay(r.source)
  const {arms,mode,rounds,samples,warmup}=r.test
  assert.deepEqual(policy(mode,arms),r.test)
  auditBuilds(r,true)
  const seen=new Set(),shapes={},count=new Map(),sequence=[]
  for(let i=-1;i<rounds;i++)for(const lane of order(lanes,i+1))for(const id of order(arms,i+1))sequence.push([i,id,lane])
  assert.deepEqual(r.trials.map(t=>[t.index,t.id,t.lane]),sequence)
  for(const t of r.trials){
    const n=t.index===-1?warmup:samples
    count.set(t.id,(count.get(t.id)??0)+n)
    assert.equal(t.samples,n)
    assert.equal(t.issued,count.get(t.id))
    assert.equal(t.done,t.issued)
    assert(!seen.has(t.last))
    seen.add(t.last)
    shapes[t.lane]??=t.response
    assert.equal(t.response,shapes[t.lane])
    assert.equal(t.busy,utilization(t.start,t.end))
    assert.equal(t.cost,(t.cpu.user+t.cpu.system)/n)
    assert(t.cost>0&&t.ms>0)
  }
  const measured=r.trials.filter(t=>t.index>=0)
  const rows=[]
  for(const lane of lanes){
    const series=id=>measured.filter(t=>t.id===id&&t.lane===lane)
    for(const id of arms){
      const group=series(id)
      const ratios={}
      for(const peer of arms){
        const other=series(peer)
        const compare=group.map((t,i)=>t.cost/other[i].cost)
        ratios[peer]={...spread(compare),wins:compare.filter(x=>x<1).length}
      }
      rows.push({lane,id,cpu:spread(group.map(t=>t.cost)),wall:spread(group.map(t=>t.ms*1000/samples)),ratios})
    }
  }
  return {tag,run:digest(file),node:r.node,vm:r.vm,test:r.test,shapes,
    calls:measured.length*samples,busy:spread(measured.map(t=>t.busy)),rows}
}

if(process.argv[1]===import.meta.filename){
  const [tag,mode='smoke',pack='local',variants='base,url,tasks,timing,single,total,hex,loaded,verbs,incoming,trail,everything']=process.argv.slice(2)
  if(!mode.startsWith('--'))await run(tag,pack,mode,variants.split(','))
  const f=join(evidence(tag),'summary.json'),data=score(tag)
  if(mode==='--check')assert.deepEqual(json(f),data)
  else writeFileSync(f,encode(data))
  console.log(tag,data.calls,data.busy)
  console.table(data.rows.map(r=>({lane:r.lane,id:r.id,cpu:r.cpu.median,base:r.ratios.base.median,
    total:r.ratios.total?.median,wins:r.ratios.total?.wins})))
}
