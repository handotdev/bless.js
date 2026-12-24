// Generate a fresh application from the public archive. For each arm patch
// the private copy of the SDK, then restore it. The transport and VM are
// unchanged. Never optimize based on a particular route or payload.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {make,digest,path,text,hash,copy,here,json} from '../vessel/shared.mjs'
import {files,update,experiments} from '../vessel/request-path.mjs'
import {appName,generateVessel,buildVessel,inventoryVessel} from './vessel.mjs'
import {evidence} from './collect.mjs'
import {resources,exercise,score,report} from './trials.mjs'

export function policy(mode,arms){
  assert(arms[0]==='base'&&arms.every(id=>Object.hasOwn(experiments,id))&&new Set(arms).size===arms.length)
  const [rounds,samples,warmup,coldRounds,idleMs]={
    test:[1,1024,256,1,150],screen:[6,5000,1024,1,300],study:[12,10000,2048,2,600],
    paired:[16,10000,2048,2,700],cache:[10,10000,1024,1,750]
  }[mode]
  const lanes=mode==='cache'?[['miss',32],['hit',32],['json',32],['ssr',1]]:
    [['ssr',32],['json',32],['ssr',1]]
  return {mode,pages:100,arms,drivers:4,rounds,samples,warmup,coldRounds,idleMs,lanes}
}
export function track(data){
  for(const file of [import.meta.filename,join(here,'render.mjs'),join(here,'request-path.mjs')])data.source[path(file)]=digest(file)
}
function extract(exe){
  const bytes=readFileSync(exe)
  const at=bytes.indexOf('BLESS-SINGLE-EXECUTABLE!')
  assert(at>0&&bytes.readUInt32LE(at+24)===1)
  const start=Number(bytes.readBigUInt64LE(at+32))
  const entry=start+5+bytes.readUInt32LE(start)
  return bytes.subarray(entry+4,entry+4+bytes.readUInt32LE(entry)).toString()
}
export async function prepare({data,base,out,save},realm=false){
  const {test,pack}=data
  const home=make(join(base,'home')),dir=join(base,appName),sdk=join(dir,'node_modules/vesseljs')
  const apps={}
  track(data)
  data.app=generateVessel(pack,base,test.pages)
  const original=Object.fromEntries(files.map(f=>[f,text(join(sdk,f))]))
  const serialization=text(join(sdk,'src/serialize.mjs'))
  data.inputs=Object.fromEntries(files.map(f=>[f,hash(original[f])]))
  data.builds={}
  let bundle,manifest
  try{
    for(const id of test.arms){
      const changes={}
      for(const f of files){
        const file=join(sdk,f)
        writeFileSync(file,update(id,f,original[f],serialization))
        changes[f]=digest(file)
      }
      let production
      if(!realm||id==='base'){
        const build=buildVessel(dir,home,join(out,id+'.txt')),inventory=inventoryVessel(dir)
        data.builds[id]={id,changes,build,inventory}
        const binary=join(dir,'dist',appName)
        if(realm){
          production=extract(binary)
          assert.equal(hash(production),inventory.server)
          manifest=json(join(dir,'.vessel/build/manifest.json'))
          bundle=(await import(pathToFileURL(join(sdk,'src/standalone/bundle.mjs')))).bundle
        }else{
          const target=make(join(base,id)),exe=copy(binary,join(target,id))
          assert.equal(digest(exe),inventory.sha256)
          apps[id]={id,dir:target,home,exe}
        }
      }
      if(realm){
        const {source}=await bundle(dir,manifest)
        const server=hash(source)
        if(production)assert.equal(server,hash(production),'isolated code differs from production JS')
        else data.builds[id]={id,changes,server}
        apps[id]={source,manifest}
      }
      const item=data.builds[id]
      console.log(id,item.inventory?.server??item.server)
      save()
    }
  }finally{
    for(const f of files)writeFileSync(join(sdk,f),original[f])
  }
  return apps
}

export function auditBuilds(r,realm=false){
  const base=r.builds.base,scripts=new Set()
  assert.deepEqual(base.changes,r.inputs)
  assert.equal(base.inventory.routes,r.test.pages+1)
  assert.deepEqual(Object.keys(r.builds),r.test.arms)
  for(const id of r.test.arms){
    const {changes,build,inventory,server}=r.builds[id]
    assert.deepEqual(Object.keys(changes),files)
    if(!realm||id==='base'){
      assert.equal(digest(join(evidence(r.tag),id+'.txt')),build.log)
      assert.equal(inventory.sha256,build.executable.sha256)
      assert.equal(build.view,base.build.view)
      assert.equal(build.executable.host,base.build.executable.host)
      assert.equal(inventory.browser,base.inventory.browser)
      assert.equal(inventory.routeHash,base.inventory.routeHash)
    }
    const code=inventory?.server??server
    assert.match(code,/^[0-9a-f]{64}$/)
    scripts.add(code)
  }
  assert.equal(scripts.size,r.test.arms.length)
}
export function audit(tag){
  const r=json(join(evidence(tag),'run.json'))
  const {arms,mode}=r.test
  const summary=score(tag,policy(mode,arms),id=>({id,exe:id}),arms.at(-1))
  auditBuilds(r)
  return {...summary,pack:r.pack,builds:r.builds}
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode='test',pack='local',variants='base,total,hex,everything']=process.argv.slice(2)
  if(!mode.startsWith('--')){
    const ctx=resources(tag,policy(mode,variants.split(',')),import.meta.filename)
    ctx.data.pack=pack
    await exercise(ctx,prepare)
  }
  report(audit(tag),mode==='--check')
}
