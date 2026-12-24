// Reuse the original shop's React adapters, browser checks and customer
// workload. Only use packages from this release and the offline lab cache.
// Each configuration gets its own process, project and disposable database.
import assert from 'node:assert/strict'
import {mkdtempSync,realpathSync,renameSync,rmSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {gzipSync} from 'node:zlib'
import {openBrowser} from '../../bench/browser.mjs'
import {round,stats} from '../../bench/http.mjs'
import {order} from '../../bench/options.mjs'
import {processCost} from '../../bench/report.mjs'
import {prepareMeter,snapshot} from '../../bench/system.mjs'
import {shopStats} from '../bench/shop-traffic.mjs'
import {provenance,counters,utilization,saveRecord} from '../frameworks/collect.mjs'
import {inventory} from '../frameworks/projects.mjs'
import {runServer} from '../frameworks/server.mjs'
import {auditFlow,shopFlow} from '../frameworks/store-browser.mjs'
import {catalog,customers} from '../frameworks/store-traffic.mjs'
import {adapt,checkAdaptation,framework,key,orderOfArms} from '../frameworks/storefront.mjs'
import {cli} from '../frameworks/vessel.mjs'
import {install,command} from '../vessel/apps.mjs'
import {packageEnv} from '../vessel/pack.mjs'
import {copy,current,digest,hash,json,label,make,root,save,stamp} from '../vessel/shared.mjs'
import {evidence,releasePath} from './release.mjs'

const [tag,mode='test']=process.argv.slice(2)
assert(['test','study'].includes(mode))
const target=process.platform+'-'+process.arch
assert.equal(target,'darwin-arm64','Use the Mac with the pinned comparison toolchain')
const release=json(releasePath)
const name='record-shop'
const pinned=json(join(evidence,'apps.json')).apps[name]
const directory=make(join(root,'.work/p0/stores',label(tag)))
const config={arms:[...orderOfArms,'vessel8'],clients:[1,32],rounds:mode==='study'?14:1,
  samples:mode==='study'?10240:640,warmup:640}
const record={tag,mode,target,version:release.version,manifest:digest(join(current,'manifest.json')),
  started:stamp(),...provenance(),config,controls:{},browser:{},servers:[],blocks:[],passed:false}
assert.equal(record.manifest,release.manifest)
for(const path of ['standalone/production/store-benchmark.mjs','standalone/bench/shop-traffic.mjs',
    ...['storefront','store-traffic','store-browser'].map(n=>'standalone/frameworks/'+n+'.mjs'),
    ...['create','apps','pack','shared'].map(n=>'standalone/vessel/'+n+'.mjs')]){
  record.source[path]=digest(join(root,path))
}
const temp=realpathSync(mkdtempSync(join(tmpdir(),'vessel-compare-')))
const meter=join(temp,'meter')
const persist=()=>saveRecord(directory,record)
function prepare(){
  const home=make(join(temp,'home'))
  const env=packageEnv(home)
  const {app,source}=install(current,temp,name,env)
  assert.deepEqual(source,pinned.source)
  record.inputs=source.sha256
  command(app,env,'npm','run','build','--','--standalone')
  record.binary=digest(join(app,'dist',name))
  assert.equal(record.binary,pinned.outputs[target].sha256)
  const manifest=join(app,'.vessel/build/manifest.json')
  const first=json(manifest)
  const apps={node:{id:'node',dir:app,cli,home}}
  for(const workers of [1,8]){
    const id=workers===1?'vessel':'vessel8'
    const dir=make(join(temp,id))
    const exe=copy(join(app,'dist',name),join(dir,name))
    assert.equal(digest(exe),record.binary)
    apps[id]={id:'vessel',dir,exe,workers,home}
  }
  command(app,env,'npm','run','build')
  const second=json(manifest)
  for(const field of ['id','assets','routes'])assert.deepEqual(second[field],first[field])
  for(const id of config.arms.filter(framework)){
    console.log('Building',id)
    const dir=join(temp,id)
    const control=adapt(id,dir,directory)
    checkAdaptation(control,directory,source)
    record.controls[id]=control
    apps[id]={id:key(id),dir,home}
    persist()
  }
  return apps
}

// Compare actual saved lists on disk with the isolated clients' expected
// state. Session values and even their digests stay out of the report.
function verifyStore(dir,expected){
  const db=new DatabaseSync(join(dir,'.data/shop.sqlite'),{readOnly:true})
  try{
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
    assert.equal(db.prepare('PRAGMA user_version').get().user_version,1)
    assert.deepEqual(db.prepare('SELECT slug FROM releases ORDER BY rowid').all().map(r=>r.slug),catalog.map(r=>r.slug))
    const privateLists=new Map(expected.map(row=>[row.id,row.list]))
    assert.equal(privateLists.size,expected.length)
    const query=db.prepare('SELECT slug FROM picks WHERE session=? ORDER BY rowid DESC')
    for(const {id} of db.prepare('SELECT id FROM sessions').all()){
      const key=hash(id)
      assert.deepEqual(query.all(id).map(r=>r.slug),privateLists.get(key))
      assert(privateLists.delete(key))
    }
    assert.equal(privateLists.size,0)
    return expected.length
  }finally{db.close()}
}
async function serve(app,phase,fn){
  assert(!existsSync(join(app.dir,'.data')))
  const expected=await runServer(app,fn)
  const sessions=verifyStore(app.dir,expected)
  renameSync(join(app.dir,'.data'),join(temp,'done-'+phase))
  return sessions
}
async function block(index,id,clients,s){
  const group=customers(s,clients)
  async function issue(count){
    const start=performance.now()
    const data=await Promise.all(Array.from({length:clients},async(_,lane)=>{
      const rows=[]
      for(let i=0;i<count/clients;i++)rows.push(await group.step(lane,start))
      return rows
    }))
    return {ms:round(performance.now()-start),rows:data.flat()}
  }
  try{
    await group.init()
    await issue(config.warmup)
    const beforeUsers=await group.check()
    const begin=counters(),before=snapshot(s.pid,meter)
    const {ms,rows}=await issue(config.samples)
    const after=snapshot(s.pid,meter),end=counters()
    const afterUsers=await group.check()
    assert.deepEqual(afterUsers.map(u=>u.id),beforeUsers.map(u=>u.id))
    const cost=processCost({ms,before,after})
    assert(cost.stable && cost.processes===1 && cost.cpuMs>0)
    const traffic=shopStats(rows)
    assert.equal(traffic.count,config.samples)
    for(const k of ['add','remove'])assert.equal(traffic.counts[k],config.samples/10)
    const file=['samples',index,id,clients].join('-')+'.json.gz'
    const sample=digest(save(join(directory,file),gzipSync(JSON.stringify(rows),{level:1})))
    const row={index,id,clients,ms,begin,end,before,after,cost,busy:utilization(begin,end),file,sample,
      traffic,bytes:stats(rows.map(r=>r[6])),rate:round(1000*traffic.count/ms)}
    record.blocks.push(row)
    console.log(index+1,id,clients,Math.round(row.rate),'requests/s',traffic.completion.p95,'ms p95')
    return afterUsers
  }finally{group.close()}
}
try{
  const apps=prepare()
  record.machine.meter=prepareMeter(meter)
  const browser=await openBrowser()
  try{
    record.chrome=browser.version()
    for(const id of config.arms){
      console.log('Checking browser and durable state',id)
      const count=await serve(apps[id],'browser-'+id,async s=>{
        const flow=await shopFlow(browser,s)
        auditFlow(flow)
        const {sessions,...checks}=flow
        record.browser[id]=checks
        return sessions
      })
      assert.equal(count,2)
      persist()
    }
  }finally{await browser.close()}
  record.warmed=stamp()
  for(let index=0;index<config.rounds;index++){
    for(const id of order(config.arms,index)){
      const row={index,id}
      row.sessions=await serve(apps[id],index+'-'+id,async s=>{
        row.argv=s.argv
        row.ready=s.readyMs
        const expected=[]
        for(const n of order(config.clients,index))expected.push(...await block(index,id,n,s))
        return expected
      })
      assert.equal(row.sessions,33)
      record.servers.push(row)
      persist()
    }
  }
  for(const [id,control] of Object.entries(record.controls))assert.deepEqual(inventory(apps[id].dir,framework(id)),control.output)
  for(const id of ['vessel','vessel8'])assert.equal(digest(apps[id].exe),record.binary)
  record.passed=true
}finally{
  record.ended=stamp()
  persist()
  rmSync(temp,{recursive:true,force:true})
}
