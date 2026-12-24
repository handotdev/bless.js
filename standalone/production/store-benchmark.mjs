// Reuse the original shop's React adapters, browser checks and customer
// workload. Only use packages from this release and the offline lab cache.
// Each configuration gets its own process, project and disposable database.
import assert from 'node:assert/strict'
import {mkdtempSync,realpathSync,renameSync,rmSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openBrowser} from '../../bench/browser.mjs'
import {prepareMeter,snapshot} from '../../bench/system.mjs'
import {provenance,counters,saveRecord} from '../frameworks/collect.mjs'
import {inventory} from '../frameworks/projects.mjs'
import {runServer} from '../frameworks/server.mjs'
import {auditFlow,shopFlow} from '../frameworks/store-browser.mjs'
import {adapt,checkAdaptation,framework,key,orderOfArms} from '../frameworks/storefront.mjs'
import {cli} from '../frameworks/vessel.mjs'
import {install,command} from '../vessel/apps.mjs'
import {packageEnv} from '../vessel/pack.mjs'
import {copy,current,digest,json,label,make,root,save,stamp} from '../vessel/shared.mjs'
import {evidence,releasePath} from './release.mjs'
import {measureStores,verifyStore} from './store-requests.mjs'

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
for(const path of ['standalone/production/store-benchmark.mjs','standalone/production/store-requests.mjs',
    'standalone/bench/shop-traffic.mjs',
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

async function serve(app,phase,fn){
  assert(!existsSync(join(app.dir,'.data')))
  const expected=await runServer(app,fn)
  const sessions=verifyStore(app.dir,expected)
  renameSync(join(app.dir,'.data'),join(temp,'done-'+phase))
  return sessions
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
  await measureStores({config,apps,serve,counters,snapshot:pid=>snapshot(pid,meter),
    onBlock(row,bytes){
      assert.equal(digest(save(join(directory,row.file),bytes)),row.sample)
      record.blocks.push(row)
      console.log(row.index+1,row.id,row.clients,Math.round(row.rate),'requests/s',row.traffic.completion.p95,'ms p95')
    },
    onServer(row){
      record.servers.push(row)
      persist()
    }})
  for(const [id,control] of Object.entries(record.controls))assert.deepEqual(inventory(apps[id].dir,framework(id)),control.output)
  for(const id of ['vessel','vessel8'])assert.equal(digest(apps[id].exe),record.binary)
  record.passed=true
}finally{
  record.ended=stamp()
  persist()
  rmSync(temp,{recursive:true,force:true})
}
