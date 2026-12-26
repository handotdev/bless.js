// Exercise the released shop, including real SQLite writes and per-client
// sessions. Keep a separate timer test so the 900 ms wait can't dominate
// the mixed traffic numbers. One process tree runs at a time.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdtempSync,rmSync,readFileSync,realpathSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {setTimeout as delay} from 'node:timers/promises'
import {Agent} from 'node:http'
import {order} from '../../bench/options.mjs'
import {processCost,spread} from '../../bench/report.mjs'
import {bloodProcesses} from '../../bench/audit.mjs'
import {round,request} from '../../bench/http.mjs'
import {prepareMeter,snapshot} from '../../bench/system.mjs'
import {shopClients,shopColumns,shopStats} from '../bench/shop-traffic.mjs'
import {decode} from '../tools/shop-paths.mjs'
import {root,artifacts,stamp,digest,hash,save,copy,json,print,make,path,files,replay} from '../vessel/shared.mjs'
import {bundles,inspectPack,packageEnv} from '../vessel/pack.mjs'
import {location,proof,published} from '../vessel/release.mjs'
import {install,command} from '../vessel/apps.mjs'
import {paired} from './replay.mjs'
import {provenance,evidence,counters,utilization,saveRecord} from './collect.mjs'
import {shopServer,program} from './shop-server.mjs'

const name='record-shop',target='darwin-arm64'
const sample=(index,arm,clients)=>'samples/'+(index+1)+'-'+arm+'-'+clients+'.json.gz'
function design(mode){
  const arms=['node','vessel','blood','two','four','eight']
  const [rounds,samples,warmup]={
    check:[2,640,640],screen:[4,3200,640],study:[12,10240,640]
  }[mode]
  return {mode,rounds,samples,warmup,arms,clients:[1,32],timerMs:900,backgroundMs:45}
}
function inputs(r){
  const local=r.build==='local'
  const tag=local?published().tag:r.build
  const sdk=local?join(artifacts,'packages'):bundles(r.pack)
  const binary=join(local?artifacts:location(tag),target,name)
  return {tag,sdk,binary,report:join(proof(tag),'release.json')}
}
function prepare(r,base){
  const local=r.build==='local'
  const tag=local?published().tag:r.build
  r.pack=json(join(proof(tag),'release.json')).pack
  const {sdk,binary,report}=inputs(r)
  r.release=tag
  const inv=inspectPack(r.pack,sdk)
  const release=json(report)
  assert(release.passed)
  const meta=release.builds.find(b=>b.pass===1&&b.target===target&&b.name===name)
  r.source[path(report)]=digest(report)
  r.framework=inv.framework.sha256
  r.generator=inv.generator.sha256
  const home=make(join(base,'home')),service=make(join(base,'service')),meter=join(base,'meter')
  const env=packageEnv(home)
  const {app,source}=install(sdk,base,name,env)
  r.inputs=source.sha256
  assert.equal(meta.inputs,r.inputs)
  command(app,env,'npm','run','build','--','--standalone')
  const executable=copy(binary,join(service,name))
  r.binary=digest(executable)
  assert.equal(r.binary,meta.sha256)
  assert.equal(digest(join(app,'dist',name)),r.binary)
  const output=join(app,'.vessel/build/manifest.json')
  const bundled=json(output)
  command(app,env,'npm','run','build')
  const ordinary=json(output)
  assert.deepEqual(ordinary.assets,bundled.assets)
  assert.deepEqual(ordinary.routes,bundled.routes)
  assert.equal(ordinary.id,bundled.id)
  r.manifest=digest(output)
  r.browser=hash(JSON.stringify(ordinary.assets))
  r.meter=prepareMeter(meter)
  return {app,service,home,meter}
}
async function background(s,test){
  const agent=new Agent({keepAlive:true,maxSockets:2})
  try{
    const start=performance.now()
    const slow=request(s.port,'/slow',agent)
    await delay(test.backgroundMs)
    const brief=await request(s.port,'/api/records',agent)
    const long=await slow
    assert.equal(long.status,200)
    assert.equal(brief.status,200)
    assert.deepEqual(JSON.parse(brief.body).picks,[])
    assert(long.body.includes('Slow pressing'))
    assert(long.total>=test.timerMs-20)
    const trace=({start:t,total,ttfb,status,bytes})=>({start:round(t-start),total,ttfb,status,bytes})
    return {slow:trace(long),api:trace(brief)}
  }finally{agent.destroy()}
}
async function block(s,arm,index,clients,test,folder,meter){
  const users=shopClients(s.port,s.engine,clients)
  const issue=async count=>{
    const t=performance.now()
    const groups=await Promise.all(users.users.map(async(_,i)=>{
      const rows=[]
      for(let j=0;j<count/clients;j++)rows.push(await users.step(i,t))
      return rows
    }))
    return {ms:round(performance.now()-t),rows:groups.flat()}
  }
  try{
    await users.init()
    await issue(test.warmup)
    await users.verify()
    const start=counters(),before=snapshot(s.pid,meter)
    const {ms,rows}=await issue(test.samples)
    const after=snapshot(s.pid,meter),end=counters()
    await users.verify()
    const file=sample(index,arm,clients)
    const sha=digest(save(join(folder,file),gzipSync(JSON.stringify(rows))))
    const stats=shopStats(rows)
    const cost=processCost({ms,before,after})
    return {arm,index,clients,ms,start,end,before,after,file,sha,stats,cost}
  }finally{users.close()}
}
export async function collect(tag,build,mode){
  const out=make(evidence(tag))
  const test=design(mode)
  const r={tag,test,build,started:stamp(),...provenance(),columns:shopColumns,blocks:[],servers:[],passed:false}
  for(const f of ['frameworks/shop','frameworks/shop-server','frameworks/trials','frameworks/replay',
    'vessel/apps','vessel/pack','vessel/create','vessel/shared','bench/shop-traffic','bench/processes','tools/shop-paths']){
    const k='standalone/'+f+'.mjs'
    r.source[k]=digest(join(root,k))
  }
  const base=realpathSync(mkdtempSync('/private/tmp/vessel-shop-'))
  try{
    const paths=prepare(r,base)
    saveRecord(out,r)
    for(let i=0;i<test.rounds;i++)for(const arm of order(test.arms,i)){
      const database=join(base,arm+'-'+i+'.sqlite')
      await shopServer({...paths,database},arm,async s=>{
        const server={index:i,arm,port:s.port,roles:s.roles,argv:s.argv,ready:s.readyMs}
        r.servers.push(server)
        for(const c of order(test.clients,i)){
          const b=await block(s,arm,i,c,test,out,paths.meter)
          r.blocks.push(b)
          console.log(i+1,arm,c,Math.round(test.samples*1000/b.ms),b.stats.completion.p95,Math.round(utilization(b.start,b.end)))
          saveRecord(out,r)
        }
        server.timer=await background(s,test)
        saveRecord(out,r)
      })
    }
    r.passed=true
  }catch(e){
    r.failure=e.message.replaceAll(base,'<test>').replaceAll(root,'<root>').slice(0,900)
    throw e
  }finally{
    r.ended=stamp()
    saveRecord(out,r)
    rmSync(base,{recursive:true,force:true})
  }
}

const metric=(rows,f)=>spread(rows.map(f))
const tails=(rows,key)=>Object.fromEntries(['p50','p95','p99'].map(k=>[k,metric(rows,r=>r[key][k])]))
export function audit(tag){
  const out=evidence(tag),file=join(out,'run.json'),r=json(file)
  assert(r.passed&&r.tag===tag)
  replay(r.source)
  const meta=json(join(proof(r.release),'release.json'))
  assert.equal(meta.pack,r.pack)
  assert.equal(meta.framework,r.framework)
  assert.equal(meta.generator,r.generator)
  const product=meta.builds.find(b=>b.target===target&&b.name===name&&b.pass===1)
  assert.equal(r.binary,product.sha256)
  assert.equal(r.inputs,product.inputs)
  const t=r.test
  assert.deepEqual(t,design(t.mode))
  assert.deepEqual(r.columns,shopColumns)
  const blocks=[],signatures={},actions=[]
  let serverIndex=0
  for(let i=0;i<t.rounds;i++)for(const arm of order(t.arms,i)){
    const s=r.servers[serverIndex++]
    assert.equal(s.arm,arm)
    assert.equal(s.index,i)
    assert.deepEqual(s.argv,program(arm,s.port))
    assert.equal(Boolean(s.roles.renderer),arm==='blood')
    assert(s.roles.listener>0&&s.ready>0)
    const {api,slow}=s.timer
    assert(slow.total>=t.timerMs-20&&api.start>=t.backgroundMs-5&&slow.status===200&&api.status===200)
    for(const c of order(t.clients,i)){
      const b=r.blocks[blocks.length]
      assert.deepEqual([b.index,b.arm,b.clients],[i,arm,c])
      assert.equal(b.file,sample(i,arm,c))
      const payload=readFileSync(join(out,b.file))
      assert.equal(hash(payload),b.sha)
      const rows=JSON.parse(gunzipSync(payload))
      const {data,sequence}=decode(rows,{clients:c,samples:t.samples,warmup:t.warmup})
      signatures[c]??=sequence
      assert.equal(sequence,signatures[c],b.file)
      assert.deepEqual(shopStats(rows),b.stats)
      assert(rows.every(row=>row[0]+row[5]<=b.ms+0.001))
      assert.deepEqual(processCost(b),b.cost)
      assert(b.cost.stable&&b.cost.cpuMs>0)
      assert.equal(b.cost.processes,arm==='blood'?bloodProcesses(s.roles):1)
      assert(b.before.processes.some(p=>p[0]===s.roles.listener))
      const rec={arm,index:i,clients:c,workload:'shop',busy:utilization(b.start,b.end),
        full:b.stats.completion,ttfb:b.stats.ttfb,rate:round(t.samples*1000/b.ms),reused:b.stats.reused,
        rss:b.cost.rssMiB,cpu:round(b.cost.cpuMs*1000/t.samples)}
      blocks.push(rec)
      for(const d of data)actions.push({arm,clients:c,index:i,...d})
    }
  }
  assert.equal(r.servers.length,serverIndex)
  assert.equal(r.blocks.length,blocks.length)
  assert.deepEqual(files(join(out,'samples')),r.blocks.map(b=>b.file.slice(8)).sort())
  const lanes=t.clients.map(c=>['shop',c])
  const rows=[],timers=[],paths=[]
  for(const arm of t.arms){
    const runs=r.servers.filter(b=>b.arm===arm)
    timers.push({arm,rounds:t.rounds,load:metric(runs,b=>b.timer.slow.total),
      api:metric(runs,b=>b.timer.api.total),overlap:runs.filter(({timer:{api,slow}})=>api.start+api.total<slow.start+slow.total).length})
    for(const c of t.clients){
      const match=b=>b.arm===arm&&b.clients===c
      const group=blocks.filter(match)
      rows.push({arm,clients:c,workload:'shop',requests:t.samples*t.rounds,errors:0,
        rate:metric(group,b=>b.rate),cpu:metric(group,b=>b.cpu),rss:metric(group,b=>b.rss),
        full:tails(group,'full'),ttfb:tails(group,'ttfb'),reused:metric(group,b=>b.reused)})
      const subset=actions.filter(match)
      for(const k of new Set(subset.map(r=>r.kind))){
        const g=subset.filter(b=>b.kind===k)
        assert.equal(g.length,t.rounds)
        paths.push({arm,clients:c,kind:k,requests:g.reduce((n,d)=>n+d.count,0),cache:g[0].cache,full:tails(g,'full'),ttfb:tails(g,'ttfb')})
      }
    }
  }
  const controls=Object.fromEntries(t.arms.filter(a=>!['node','blood'].includes(a)).map(k=>[k,paired(blocks,t.arms,lanes,k)]))
  const requests=t.samples*blocks.length
  assert.equal(paths.reduce((n,p)=>n+p.requests,0),requests)
  return {tag,run:digest(file),test:t,requests,errors:0,signatures,rows,paths,controls,timers,
    busy:metric(blocks,b=>b.busy),binary:r.binary,framework:r.framework}
}
if(import.meta.filename===process.argv[1]){
  const [tag,build,mode='check']=process.argv.slice(2)
  if(!['--score','--check'].includes(build))await collect(tag,build,mode)
  const summary=audit(tag)
  const file=join(evidence(tag),'summary.json')
  if(build==='--check')assert.deepEqual(json(file),summary)
  else save(file,print(summary))
  console.log('Verified',summary.requests,'requests and',summary.paths.length,'action summaries')
  console.table(summary.rows.map(r=>[r.arm,r.clients,Math.round(r.rate.median),r.full.p95.median,r.cpu.median,r.rss.median]))
}
