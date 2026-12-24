// A different fixture from the official 1,000-page release comparison.
// Keep the generated app, both renderers, raw columns and client counts
// fixed between the two hosts. All 997 set routes have two parameters.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {digest,path,json,make,text,root,artifacts,label} from '../../vessel/shared.mjs'
import {receipt} from '../../vessel/native.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {appName} from '../../frameworks/vessel.mjs'
import {resources,score,report} from '../../frameworks/trials.mjs'
import {audit as host} from './build.mjs'
import {build} from './fixture.mjs'
import {local} from './transform.mjs'
import {programs,program,pages,sets} from './traffic.mjs'

const target='darwin-arm64'
const arms=['vessel','node','indexed','blood']
const artifact=join(artifacts,'packages/manifest.json')
function spec(id){return {id,exe:id==='indexed'?id:appName}}
function design(mode){
  assert(['test','study'].includes(mode))
  const brief=mode==='test'
  return {mode,pages,sets,drivers:4,arms,rounds:brief?2:16,samples:sets*(brief?4:12),
    warmup:sets*(brief?4:8),idleMs:brief?200:800,coldRounds:brief?1:3,
    lanes:[['ssr',1],['ssr',32],['json',32]]}
}
function checkDriver(t){
  // Every department appears equally often in every timed HTML block.
  // The stride is coprime to 997. Each lane covers the whole corpus.
  for(const drivers of [1,t.drivers])for(let driver=0;driver<drivers;driver++){
    const total=new Array(sets).fill(0)
    for(let i=0;i<t.samples/drivers;i++)total[((i+t.warmup/drivers)*97+driver*251)%sets]++
    assert(total.every(x=>x===t.samples/drivers/sets))
  }
}
function compare(r,out){
  const m=json(artifact),h=host(r.host,target)
  const {project:v,inventory:i,indexed:p}=r
  assert.equal(r.build.log,digest(join(out,'build.txt')))
  assert.equal(v.archive,m.framework.sha256)
  assert.equal(v.generator,m.generator.sha256)
  assert.equal(v.pinned,m.hosts[target].sha256)
  assert.equal(v.pinned,r.build.executable.host)
  assert.equal(r.build.executable.sha256,i.sha256)
  assert.equal(i.routes,pages+1)
  assert.equal(r.patterns,pages-1)
  for(const f of ['order','inputDigest','additions','payload'])assert.match(r[f],/^[a-f0-9]{64}$/)
  assert.notEqual(p.sha256,i.sha256)
  assert.equal(p.template,h.info.sha256)
  assert.equal(p.receipt,digest(receipt(r.host,target)))
  assert.equal(p.data,r.payload)
  assert.equal(p.run,r.host)
  assert.equal(h.info.licenseSha256,json(receipt('release-01',target)).info.licenseSha256)
  const {original,transformed}=programs()
  assert.deepEqual(r.transforms,transformed)
  for(const [name,v] of Object.entries(original))assert.equal(r.source[name],v)
  checkDriver(r.test)
}
export async function collect(tag,mode,template){
  const ctx=resources(tag,design(mode),import.meta.filename)
  const {base,data:r}=ctx
  r.host=label(template)
  const {original,transformed}=programs()
  Object.assign(r.source,original)
  for(const f of [artifact,receipt(template,target),receipt('release-01',target),local('traffic.mjs'),
    local('fixture.mjs'),local('build.mjs'),local('transform.mjs'),join(root,'standalone/frameworks/io.mjs')])
    r.source[path(f)]=digest(f)
  r.transforms=transformed
  const {exercise}=await program(make(join(base,'traffic')))
  await exercise(ctx,job=>{
    const apps=build(job)
    compare(r,job.out)
    return apps
  })
}
export function audit(tag){
  const out=evidence(tag),r=json(join(out,'run.json'))
  compare(r,out)
  const metrics=score(tag,design(r.test.mode),spec,'indexed')
  assert.equal(metrics.requests,r.test.samples*r.test.rounds*r.test.lanes.length*r.test.arms.length)
  assert.equal(metrics.errors,0)
  return {...metrics,patterns:r.patterns,archive:r.project.archive,payload:r.payload,
    release:r.inventory.sha256,indexed:r.indexed.sha256,host:r.host,checks:r.checks.map(x=>x.requests+1)}
}
if(import.meta.filename===process.argv[1]){
  const [tag,mode,template]=process.argv.slice(2)
  if(!['--check','--score'].includes(mode))await collect(tag,mode,template)
  report(audit(tag),mode==='--check')
}
