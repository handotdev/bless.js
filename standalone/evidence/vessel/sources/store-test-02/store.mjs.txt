// A second comparison, using the real store's components, SQLite queries,
// POST handlers and signed-in HTTP pages across six production adapters.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,realpathSync,rmSync,readFileSync,renameSync,existsSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {DatabaseSync} from 'node:sqlite'
import {round,stats} from '../../bench/http.mjs'
import {order} from '../../bench/options.mjs'
import {processCost,spread} from '../../bench/report.mjs'
import {prepareMeter,snapshot} from '../../bench/system.mjs'
import {openBrowser} from '../../bench/browser.mjs'
import {shopStats} from '../bench/shop-traffic.mjs'
import {artifacts,root,digest,path,hash,label,stamp,save,copy,make,files,replay,print,json} from '../vessel/shared.mjs'
import {command,install} from '../vessel/apps.mjs'
import {packageEnv} from '../vessel/pack.mjs'
import {published,proof} from '../vessel/release.mjs'
import {adapt,key,checkAdaptation,framework,orderOfArms} from './storefront.mjs'
import {columns,kinds,catalog,customers,plan} from './store-traffic.mjs'
import {auditFlow,shopFlow} from './store-browser.mjs'
import {provenance,power,evidence,saveRecord,counters,utilization} from './collect.mjs'
import {inventory} from './projects.mjs'
import {identify,verifyProgram} from './trials.mjs'
import {paired} from './replay.mjs'
import {cli} from './vessel.mjs'
import {runServer} from './server.mjs'

const name='record-shop'
const shipped=join(artifacts,'darwin-arm64',name)
const protocol=id=>id==='pages'?'next-pages':id
function settings(mode){
  assert(['test','study'].includes(mode))
  return {mode,rounds:mode==='test'?1:12,samples:mode==='test'?640:10240,warmup:640,
    clients:[1,32],arms:orderOfArms,columns}
}
function checkout(r,dir,out){
  const home=make(join(dir,'home'))
  const sdk=join(artifacts,'packages')
  const env=packageEnv(home)
  const {app,source}=install(sdk,dir,name,env)
  const input=json(join(proof(r.release),name+'-inputs.json'))
  assert.deepEqual(source.rows,input.rows)
  r.inputs=input.sha256
  command(app,env,'npm','run','build','--','--standalone')
  r.binary=digest(shipped)
  assert.equal(digest(join(app,'dist',name)),r.binary)
  const service=make(join(dir,'service'))
  const exe=copy(shipped,join(service,name))
  assert.equal(digest(exe),r.binary)
  const manifest=join(app,'.vessel/build/manifest.json')
  const m=json(manifest)
  command(app,env,'npm','run','build')
  const n=json(manifest)
  assert.deepEqual(n.routes,m.routes)
  assert.deepEqual(n.assets,m.assets)
  assert.equal(n.id,m.id)
  r.browserId=m.id
  r.manifest=digest(manifest)
  const apps={vessel:{id:'vessel',dir:service,exe,home},node:{id:'node',dir:app,cli,home}}
  for(const a of r.test.arms.filter(framework)){
    const folder=join(dir,a)
    console.log('Building shop',a)
    const trial=adapt(a,folder,out)
    r.controls[a]=trial
    checkAdaptation(trial,out,input)
    apps[a]={id:key(a),dir:folder,home}
    saveRecord(out,r)
  }
  return apps
}
const sort=entries=>[...entries].sort((a,b)=>a.id.localeCompare(b.id))
function database(dir){
  const file=join(dir,'.data/shop.sqlite')
  assert(existsSync(file))
  const db=new DatabaseSync(file,{readOnly:true})
  try{
    const rows=sql=>db.prepare(sql).all()
    const saved=rows('SELECT id FROM sessions ORDER BY rowid').map(({id})=>({
      id:hash(id),list:db.prepare('SELECT slug FROM picks WHERE session = ? ORDER BY rowid DESC').all(id).map(x=>x.slug)
    }))
    const integrity=rows('PRAGMA integrity_check').map(r=>r.integrity_check)
    const orphans=rows('PRAGMA foreign_key_check').length
    const albums=rows('SELECT slug FROM releases ORDER BY rowid').map(x=>x.slug)
    return {integrity,orphans,albums,saved:sort(saved)}
  }finally{db.close()}
}
function checkDatabase(saved,expected){
  assert.deepEqual(saved.integrity,['ok'])
  assert.equal(saved.orphans,0)
  assert.deepEqual(saved.albums,catalog.map(c=>c.slug))
  for(const item of expected){
    assert.match(item.id,/^[a-f0-9]{64}$/)
    assert(item.list.length>0)
  }
  assert.equal(new Set(expected.map(b=>b.id)).size,expected.length)
  assert.deepEqual(saved.saved,sort(expected))
}
async function use(app,dir,meter,fn){
  const data=join(app.dir,'.data')
  assert(!existsSync(data))
  const trial=await runServer(app,async s=>{
    const start={pid:s.pid,port:s.port,argv:s.argv,ready:s.readyMs,roles:identify(s,meter)}
    return {...start,...await fn(s)}
  })
  trial.database=database(app.dir)
  checkDatabase(trial.database,trial.expected)
  renameSync(data,dir)
  return trial
}
const sample=(index,id,c)=>'samples/'+[index,id,c].join('-')+'.json.gz'
async function block(t,index,id,clients,s,meter,out){
  const users=customers(s,clients)
  async function issue(count){
    const t0=performance.now()
    const rows=await Promise.all(Array.from({length:clients},async(_,i)=>{
      const values=[]
      for(let j=0;j<count/clients;j++)values.push(await users.step(i,t0))
      return values
    }))
    const ms=round(performance.now()-t0)
    return {ms,rows:rows.flat()}
  }
  try{
    await users.init()
    await issue(t.warmup)
    const initial=await users.check()
    const start=counters(),before=snapshot(s.pid,meter)
    const {ms,rows}=await issue(t.samples)
    const after=snapshot(s.pid,meter),end=counters()
    const saved=await users.check()
    const file=sample(index,id,clients)
    const sha=digest(save(join(out,file),gzipSync(JSON.stringify(rows),{level:1})))
    return {id,index,clients,initial,saved,file,sha,ms,before,after,start,end,cost:processCost({ms,before,after}),
      stats:shopStats(rows)}
  }finally{users.close()}
}
function references(r){
  const add=f=>r.source[path(f)]=digest(f)
  for(const file of ['store','storefront','store-browser','store-traffic','trials','replay'])add(join(import.meta.dirname,file+'.mjs'))
  for(const name of ['pack','apps','release','create','shared'])add(join(root,'standalone/vessel',name+'.mjs'))
  for(const f of [join(root,'standalone/bench/shop-traffic.mjs'),shipped,
    join(proof(r.release),name+'-inputs.json'),join(proof(r.release),'release.json')])add(f)
}
async function measure(tag,mode){
  const out=make(evidence(label(tag)))
  const base=realpathSync(mkdtempSync(join(tmpdir(),'vessel-store-')))
  const release=published().tag
  const info=json(join(proof(release),'release.json'))
  const r={tag,started:stamp(),test:settings(mode),...provenance(),pack:'local',release,archive:info.framework,
    generator:info.generator,controls:{},checks:[],servers:[],power:[],blocks:[],passed:false}
  const record=()=>saveRecord(out,r)
  try{
    references(r)
    record()
    const apps=checkout(r,base,out)
    const meter=join(base,'meter')
    r.machine.meter=prepareMeter(meter)
    const browser=await openBrowser()
    try{
      r.chrome=browser.version()
      for(const id of r.test.arms){
        console.log('Checking interactions',id)
        const result=await use(apps[id],join(base,'browser-'+id),meter,async s=>{
          const flow=await shopFlow(browser,s)
          auditFlow(flow)
          return {flow,expected:flow.sessions}
        })
        r.checks.push({id,...result})
        record()
      }
    }finally{await browser.close()}
    r.warmed=stamp()
    for(let index=0;index<r.test.rounds;index++){
      r.power.push({at:stamp(),source:power()})
      for(const id of order(r.test.arms,index)){
        const result=await use(apps[id],join(base,'db-'+id+'-'+index),meter,async s=>{
          const expected=[]
          for(const clients of order(r.test.clients,index)){
            const b=await block(r.test,index,id,clients,s,meter,out)
            console.log(index+1,id,clients,Math.round(1000*r.test.samples/b.ms),b.stats.completion.p95,'ms p95')
            expected.push(...b.saved)
            r.blocks.push(b)
            record()
          }
          return {expected}
        })
        r.servers.push({index,id,...result})
        record()
      }
    }
    assert.equal(digest(apps.vessel.exe),r.binary)
    assert.equal(digest(join(apps.node.dir,'.vessel/build/manifest.json')),r.manifest)
    for(const [id,trial] of Object.entries(r.controls))assert.deepEqual(inventory(apps[id].dir,framework(id)),trial.output)
    r.passed=true
  }catch(e){
    r.failure=(String(e.stack)+'\n'+(e.cause?.stack??'')).replaceAll(root,'<root>').replaceAll(base,'<work>').slice(0,3200)
    throw e
  }finally{
    r.ended=stamp()
    record()
    rmSync(base,{force:true,recursive:true})
  }
}

const breakdown=(blocks,key)=>Object.fromEntries(['p50','p95','p99'].map(q=>[q,spread(blocks.map(b=>b[key][q]))]))
function verifyServer(s){
  assert(s.pid>0&&s.port>0&&s.port<=65535&&s.ready>0)
  if(s.id==='vessel'){
    assert.deepEqual(s.argv,['./record-shop','--host','127.0.0.1','--port',String(s.port)])
  }else verifyProgram({id:key(s.id)},s.argv,s.port)
  assert.equal(s.pid,s.roles.main)
  assert.equal(s.pid,s.roles.listener)
  checkDatabase(s.database,s.expected)
}
function verifyBlock(b,s,t,dir,actions){
  assert.equal(b.file,sample(b.index,b.id,b.clients))
  const bytes=readFileSync(join(dir,b.file))
  assert.equal(hash(bytes),b.sha)
  const rows=JSON.parse(gunzipSync(bytes))
  const n=b.clients,group=t.samples/n,first=t.warmup/n
  assert.equal(b.initial.length,n)
  assert.equal(b.saved.length,n)
  assert.equal(rows.length,t.samples)
  assert.deepEqual(b.stats,shopStats(rows))
  assert.equal(b.stats.counts.add,t.samples/10)
  assert.equal(b.stats.counts.remove,t.samples/10)
  assert.deepEqual(b.cost,processCost(b))
  assert(b.cost.stable&&b.cost.cpuMs>0&&b.cost.processes===1)
  assert.equal(b.before.processes[0][0],s.pid)
  const paths=Object.fromEntries(kinds.map(k=>[k,[]]))
  assert(Number.isInteger(group)&&group%10===0)
  for(let i=0;i<n;i++){
    assert.equal(b.initial[i].id,b.saved[i].id)
    assert.deepEqual(b.initial[i].list,plan(i,first-1).saved)
    assert.deepEqual(b.saved[i].list,plan(i,first+group-1).saved)
    let prev=-1
    for(let k=0;k<group;k++){
      const row=rows[i*group+k]
      assert.equal(row.length,columns.length)
      const [at,kind,status,ttfb,headers,total,size,cache,reuse,customer,step,slug,visible]=row
      assert(at>=0&&at>=prev-.001&&at+total<=b.ms+.001)
      prev=at+total
      assert(ttfb>0&&ttfb<=headers&&headers<=total&&Number.isInteger(size)&&size>0)
      assert.equal(status,200)
      assert.equal(typeof reuse,'boolean')
      assert.equal(customer,i)
      assert.equal(step,first+k)
      const op=plan(i,step)
      assert.equal(kind,op.kind)
      assert.equal(slug,op.item.slug)
      assert.deepEqual(visible,op.visible)
      if(b.id==='node'||b.id==='vessel'){
        if(op.url!=='/api/records')assert.equal(cache,kind==='saved'?'fresh':'bypass')
      }else assert.equal(cache,null)
      paths[kind].push(row)
    }
  }
  for(const [kind,items] of Object.entries(paths)){
    const {completion,ttfb}=shopStats(items)
    actions.push({kind,id:b.id,index:b.index,clients:n,count:items.length,full:completion,ttfb,bytes:stats(items.map(d=>d[6]))})
  }
  return {arm:b.id,index:b.index,clients:b.clients,workload:'store',busy:utilization(b.start,b.end),
    full:b.stats.completion,ttfb:b.stats.ttfb,rate:round(t.samples*1000/b.ms),reused:b.stats.reused,
    rss:b.cost.rssMiB,cpu:round(b.cost.cpuMs*1000/t.samples)}
}
export function audit(tag){
  const dir=evidence(tag),file=join(dir,'run.json'),r=json(file)
  assert(r.tag===tag&&r.passed&&r.started<r.warmed&&r.warmed<r.ended)
  replay(r.source)
  const t=settings(r.test.mode)
  assert.deepEqual(t,r.test)
  assert.equal(r.pack,'local')
  assert.equal(r.release,published().tag)
  const input=json(join(proof(r.release),name+'-inputs.json'))
  const release=json(join(proof(r.release),'release.json'))
  const releaseApp=release.builds.find(x=>x.target==='darwin-arm64'&&x.name===name)
  assert(releaseApp&&release.passed)
  assert.equal(releaseApp.inputs,r.inputs)
  assert.equal(input.sha256,r.inputs)
  assert.equal(r.binary,digest(shipped))
  assert.equal(releaseApp.sha256,r.binary)
  assert.equal(r.archive,release.framework)
  assert.equal(r.generator,release.generator)
  assert.deepEqual(Object.keys(r.controls),t.arms.filter(framework))
  for(const [id,a] of Object.entries(r.controls)){
    assert.equal(a.id,id)
    checkAdaptation(a,dir,input)
  }
  assert.deepEqual(r.checks.map(b=>b.id),t.arms)
  for(const s of r.checks){
    verifyServer(s)
    auditFlow(s.flow)
    assert.deepEqual(s.flow.tracks,r.checks[0].flow.tracks)
    assert.deepEqual(s.flow.style,r.checks[0].flow.style)
    assert.deepEqual(s.expected,s.flow.sessions)
  }
  const blocks=[],actions=[],rows=[],paths=[]
  let cursor=0,last=r.warmed
  const identities=new Set()
  assert.equal(r.power.length,t.rounds)
  for(let i=0;i<t.rounds;i++){
    assert(r.power[i].at>=last)
    for(const id of order(t.arms,i)){
      const s=r.servers[cursor++]
      verifyServer(s)
      assert.equal(s.id,id)
      assert.equal(s.index,i)
      const expected=[]
      for(const n of order(t.clients,i)){
        const b=r.blocks[blocks.length]
        assert.deepEqual([b.id,b.index,b.clients],[s.id,i,n])
        assert(b.start.at>=last&&b.end.at>b.start.at)
        last=b.end.at
        expected.push(...b.saved)
        blocks.push(verifyBlock(b,s,t,dir,actions))
      }
      assert.deepEqual(s.expected,expected)
      for(const {id} of expected){
        assert(!identities.has(id))
        identities.add(id)
      }
    }
  }
  assert(last<=r.ended)
  assert.equal(r.servers.length,cursor)
  assert.equal(r.blocks.length,blocks.length)
  assert.deepEqual(files(join(dir,'samples')),r.blocks.map(b=>b.file.slice(8)).sort())
  for(const arm of t.arms)for(const clients of t.clients){
    const group=blocks.filter(b=>b.arm===arm&&b.clients===clients)
    assert.equal(group.length,t.rounds)
    const metric=f=>spread(group.map(f))
    rows.push({arm,clients,workload:'store',requests:t.samples*t.rounds,errors:0,
      rate:metric(b=>b.rate),cpu:metric(b=>b.cpu),rss:metric(b=>b.rss),reused:metric(b=>b.reused),
      full:breakdown(group,'full'),ttfb:breakdown(group,'ttfb')})
    for(const kind of kinds){
      const list=actions.filter(b=>b.id===arm&&b.clients===clients&&b.kind===kind)
      assert.equal(list.length,t.rounds)
      paths.push({arm,clients,kind,requests:list.reduce((n,x)=>n+x.count,0),full:breakdown(list,'full'),
        ttfb:breakdown(list,'ttfb'),bytes:breakdown(list,'bytes')})
    }
  }
  const requests=t.samples*blocks.length
  assert.equal(paths.reduce((n,x)=>n+x.requests,0),requests)
  const lanes=t.clients.map(n=>['store',n])
  const matches=paired(blocks,t.arms,lanes,'vessel')
  return {tag,started:r.started,ended:r.ended,test:t,run:digest(file),machine:r.machine,chrome:r.chrome,checks:r.checks.length,
    archive:r.archive,generator:r.generator,binary:r.binary,inputs:r.inputs,apps:Object.keys(r.controls),rows,paths,matches,
    blocks:blocks.length,requests,errors:0,writes:requests/5,sessions:identities.size,
    busy:spread(blocks.map(b=>b.busy)),power:[...new Set(r.power.map(x=>x.source))]}
}
if(process.argv[1]===import.meta.filename){
  const [tag,source,mode]=process.argv.slice(2)
  if(!['--score','--check'].includes(source)){
    assert.equal(source,'local')
    await measure(tag,mode)
  }
  const report=audit(tag)
  const f=join(evidence(tag),'summary.json')
  if(source!=='--check')save(f,print(report))
  assert.deepEqual(report,json(f))
  console.log(report.tag,report.requests,'responses,',report.sessions,'saved lists,',report.writes,'timed changes')
  console.table(report.rows.map(b=>({id:protocol(b.arm),clients:b.clients,rate:b.rate.median,
    p95:b.full.p95.median,cpu:b.cpu.median,rss:b.rss.median})))
}
