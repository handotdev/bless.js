// Reuse one already-tested build, preserving Node, Blood and the browser
// bundle. The prototype bridge selection is internal, never a published SDK.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {root,hash,label,digest,copy} from '../vessel/shared.mjs'
import {evidence,layout} from './collect.mjs'
import {area,json} from './setup.mjs'
import {appName,cli,inventoryVessel} from './vessel.mjs'
import {resources,exercise,score,report} from './trials.mjs'
import {extract} from './io.mjs'

function design(mode){
  const drivers=4
  const pages=mode==='large'?1000:100
  const lanes=[['ssr',32],['json',32],['static',32]]
  const settings={
    test:[2,1024,256,100,0,['vessel','node','blood','two'],lanes],
    screen:[4,5000,512,300,0,['node','vessel','two','four','router-node'],lanes],
    bridge:[12,10000,2048,500,0,['base','headers','values','fast'],lanes.slice(0,2)],
    parallel:[12,10000,2048,1000,2,['vessel','node','blood','two','four','router-node'],lanes],
    large:[10,10000,2048,750,5,['vessel','node','blood','two','four'],[...lanes,['ssr',1]]],
    serial:[10,10000,512,1000,10,['vessel','node','blood','two','four'],[['ssr',1],['ssr',32],['json',1],['json',32]]],
    cache:[10,10000,512,1000,0,['vessel','node','blood','two','four'],[['hit',1],['hit',32],['miss',1],['miss',32]]],
    stress:[12,10000,2048,750,0,['vessel','node','two','four','next','start'],[['ssr',32],['json',32]]]
  }[mode]
  assert(settings)
  const [rounds,samples,warmup,idleMs,coldRounds,arms,work]=settings
  return {mode,pages,arms,drivers:['serial','cache'].includes(mode)?1:drivers,
    lanes:work,rounds,samples,warmup,idleMs,coldRounds}
}
const spec=id=>({id,exe:['fast','headers','base','values'].includes(id)?id:appName,
  workers:({two:2,four:4})[id]})
function validate(run,meta){
  assert.equal(run.inventory.routes,run.test.pages+1)
  assert.equal(run.original,run.inventory.sha256)
  assert.equal(run.original,meta.inventory.vessel.sha256)
  assert.equal(run.inventory.browser,meta.inventory.vessel.browser)
  assert.equal(run.inventory.server,meta.inventory.vessel.server)
  assert.equal(run.version,meta.input.vessel.versions.vesseljs)
  assert.equal(run.pack,meta.pack)
  for(const id of run.test.arms){
    if(['node','blood','next','router-node','start'].includes(id))continue
    const host=run.hosts[id]
    assert.equal(host.payload,run.payload)
    if(!run.bridge)assert.equal(host.app,run.original)
    else{
      const [name,variant]=run.bridge.split('/')
      const file=join(evidence(name),'summary.json')
      assert.equal(run.bridgeHash,digest(file))
      const variantName=run.test.mode==='bridge'?id:variant
      assert.equal(host.app,json(file).hosts[variantName].sha256)
    }
  }
}
async function prepare({data:r,base}){
  const {test,build:source,bridge}=r
  const session=join(area,label(source)),apps=layout(session)
  const {home,dir}=apps.node
  const previous=join(evidence(source),'run.json')
  const meta=json(previous)
  assert(meta.passed)
  r.sourceHash=digest(previous)
  r.inventory=inventoryVessel(dir)
  r.version=meta.input.vessel.versions.vesseljs
  r.pack=meta.pack
  r.original=digest(apps.vessel.exe)
  r.payload=hash(extract(apps.vessel.exe).data)
  r.hosts={}
  apps.blood={id:'blood',dir,home,cli}
  for(const id of test.arms){
    if(['node','blood','next','router-node','start'].includes(id))continue
    let exe=apps.vessel.exe
    if(bridge){
      const [name,version]=bridge.split('/')
      const variant=test.mode==='bridge'?id:version
      const bin=join(area,label(name),label(variant),variant)
      r.bridgeHash=digest(join(evidence(name),'summary.json'))
      exe=copy(bin,join(base,id,spec(id).exe))
    }
    apps[id]={...spec(id),dir,home,exe}
    r.hosts[id]={app:digest(exe),payload:hash(extract(exe).data)}
  }
  validate(r,meta)
  return apps
}
export async function collect(tag,mode,source,bridge){
  const ctx=resources(tag,design(mode),import.meta.filename)
  ctx.data.source['standalone/frameworks/io.mjs']=digest(join(root,'standalone/frameworks/io.mjs'))
  ctx.data.build=source
  ctx.data.bridge=bridge
  await exercise(ctx,prepare)
}
export function audit(tag){
  const r=json(join(evidence(tag),'run.json'))
  const file=join(evidence(r.build),'run.json')
  assert.equal(digest(file),r.sourceHash)
  validate(r,json(file))
  return {...score(tag,design(r.test.mode),spec,r.test.mode==='bridge'?'fast':'vessel'),source:r.build,
    sourceHash:r.sourceHash,bridge:r.bridge,inventory:r.inventory,hosts:r.hosts}
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode,build,bridge]=process.argv.slice(2)
  if(!mode.startsWith('--'))await collect(tag,mode,build,bridge)
  report(audit(tag),mode==='--check')
}
