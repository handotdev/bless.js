// Test one change at a time in disposable copies of the same installed SDK.
// Keep the browser code, host, route definitions, TS checks and app fixed.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {make,digest,path,text,hash,copy,here} from '../vessel/shared.mjs'
import {renderVariant,toggles} from '../vessel/render.mjs'
import {appName,generateVessel,buildVessel,inventoryVessel} from './vessel.mjs'
import {evidence} from './collect.mjs'
import {json} from './setup.mjs'
import {resources,exercise,score,report} from './trials.mjs'

const sourceFiles=['src/standalone/web-http.mjs','src/standalone/renderer.mjs']
function policy(mode,arms){
  assert(arms[0]==='base'&&arms.every(id=>Object.hasOwn(toggles,id))&&new Set(arms).size===arms.length)
  const [rounds,samples,warmup,coldRounds,idleMs]={
    test:[1,1024,256,1,150],screen:[6,5000,1024,0,300],study:[12,10000,2048,1,600],
    paired:[14,10000,2048,2,600],cache:[10,10000,1024,0,750]
  }[mode]
  const lanes=mode==='cache'?[['miss',32],['hit',32],['json',32],['ssr',1]]:
    [['ssr',32],['json',32],['ssr',1]]
  return {mode,pages:100,arms,drivers:4,rounds,samples,warmup,coldRounds,idleMs,lanes}
}
async function prepare({data,base,out,save}){
  const {test,pack}=data
  const home=make(join(base,'home')),dir=join(base,appName),sdk=join(dir,'node_modules/vesseljs')
  const apps={}
  data.app=generateVessel(pack,base,test.pages)
  const original=Object.fromEntries(sourceFiles.map(f=>[f,text(join(sdk,f))]))
  data.inputs=Object.fromEntries(sourceFiles.map(f=>[f,hash(original[f])]))
  data.builds={}
  try{
    for(const id of test.arms){
      const changes={}
      for(const f of sourceFiles){
        const file=join(sdk,f)
        writeFileSync(file,renderVariant(id,f,original[f]))
        changes[f]=digest(file)
      }
      const build=buildVessel(dir,home,join(out,id+'.txt'))
      const inventory=inventoryVessel(dir)
      const target=make(join(base,id)),exe=copy(join(dir,'dist',appName),join(target,id))
      assert.equal(digest(exe),inventory.sha256)
      apps[id]={id,dir:target,home,exe}
      data.builds[id]={id,changes,build,inventory}
      console.log(id,build.ms,inventory.sha256,inventory.browser)
      save()
    }
  }finally{
    for(const f of sourceFiles)writeFileSync(join(sdk,f),original[f])
  }
  return apps
}
export function audit(tag){
  const out=evidence(tag),r=json(join(out,'run.json'))
  const {arms,mode}=r.test
  const test=policy(mode,arms)
  const summary=score(tag,test,id=>({id,exe:id}),arms.at(-1))
  const base=r.builds.base
  const scripts=new Set()
  assert.deepEqual(base.changes,r.inputs)
  assert.equal(base.inventory.routes,r.test.pages+1)
  for(const id of arms){
    const {changes,build,inventory}=r.builds[id]
    assert.equal(digest(join(out,id+'.txt')),build.log)
    assert.deepEqual(Object.keys(changes),sourceFiles)
    assert.equal(inventory.sha256,build.executable.sha256)
    assert.equal(build.view,base.build.view)
    assert.equal(build.executable.host,base.build.executable.host)
    assert.equal(inventory.browser,base.inventory.browser)
    assert.equal(inventory.routeHash,base.inventory.routeHash)
    scripts.add(inventory.server)
  }
  assert.equal(scripts.size,arms.length)
  return {...summary,pack:r.pack,builds:r.builds}
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode='test',pack='local',variants='base,url,tasks,timing,single,total']=process.argv.slice(2)
  if(!mode.startsWith('--')){
    const ctx=resources(tag,policy(mode,variants.split(',')),import.meta.filename)
    const recipe=join(here,'render.mjs')
    ctx.data.source[path(recipe)]=digest(recipe)
    ctx.data.pack=pack
    await exercise(ctx,prepare)
  }
  report(audit(tag),mode==='--check')
}
