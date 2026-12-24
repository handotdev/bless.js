// Reuse the 100-page build and the same direct adapter. Swap only the
// native host on a private copy of the payload.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {root,json,hash,digest,label} from '../../vessel/shared.mjs'
import {area} from '../../frameworks/setup.mjs'
import {evidence,layout} from '../../frameworks/collect.mjs'
import {inventoryVessel,appName} from '../../frameworks/vessel.mjs'
import {extract,switchHost} from '../../frameworks/io.mjs'
import {resources,exercise,score,report} from '../../frameworks/trials.mjs'
import {design,inputs} from './design.mjs'
const target='darwin-arm64'
const from=tag=>join(evidence(label(tag)),'run.json')
const spec=id=>({id,exe:id==='early'?id:appName})
const identify=(proof,build)=>inputs(proof,target,[join(root,'standalone/frameworks/io.mjs'),from(build),import.meta.filename])

function review(r){
  const parent=json(from(r.build))
  const {host,info,source}=identify(r.proof,r.build)
  assert(parent.passed&&parent.ended<r.started&&parent.test.mode==='study'&&parent.test.pages===100)
  assert.equal(r.pack,parent.pack)
  assert.deepEqual(parent.inventory.vessel,r.inventory)
  for(const k of ['cpu','os','arch','cores','memory','macOS','kernel','sdk'])
    assert.deepEqual(parent.machine[k],r.machine[k])
  for(const [k,v] of Object.entries(source))assert.equal(r.source[k],v,k)
  assert.equal(r.early.run,host)
  assert.equal(r.early.template,info.sha256)
  assert.equal(r.payload,r.early.data)
  assert.match(r.payload,/^[a-f0-9]{64}$/)
  assert.equal(r.original,parent.inventory.vessel.sha256)
  assert.notEqual(r.original,r.early.sha256)
}
async function measure(tag,mode,proof,build){
  const ctx=resources(tag,design(mode),import.meta.filename)
  const {base,data:r}=ctx
  r.proof=label(proof)
  r.build=label(build)
  const {host,source}=identify(proof,build)
  Object.assign(r.source,source)
  await exercise(ctx,()=>{
    const apps=layout(join(area,build))
    r.inventory=inventoryVessel(apps.vessel.dir)
    r.original=digest(apps.vessel.exe)
    r.pack=json(from(build)).pack
    const contents=extract(apps.vessel.exe)
    r.payload=hash(contents.data)
    const exe=join(base,'early')
    r.early=switchHost(host,contents,exe)
    apps.early={...apps.vessel,id:'early',exe}
    review(r)
    return apps
  })
}
export function audit(tag){
  const r=json(from(tag))
  review(r)
  const s=score(tag,design(r.test.mode),spec,'early')
  assert.equal(s.errors,0)
  return {...s,build:r.build,proof:r.proof,early:r.early,original:r.original,payload:r.payload}
}
if(import.meta.filename===process.argv[1]){
  const [tag,mode,proof,build]=process.argv.slice(2)
  if(!['--check','--score'].includes(mode))await measure(tag,mode,proof,build)
  report(audit(tag),mode==='--check')
}
