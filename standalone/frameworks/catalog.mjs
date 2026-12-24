// Keep the thousand-page build separate from the public hundred-page table.
// The standalone service, direct Node, and adapter all come from one project.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {area} from './setup.mjs'
import {layout,provenance,evidence,counters,utilization,saveRecord} from './collect.mjs'
import {generateVessel,buildVessel,inventoryVessel} from './vessel.mjs'
import {interactions,preflight} from './test-app.mjs'
import {openBrowser} from '../../bench/browser.mjs'
import {root,make,label,stamp,digest,json,replay,path,save,print,hash} from '../vessel/shared.mjs'

const arms=['vessel','node','blood']
const pages=1000
async function collect(tag,pack){
  const base=make(join(area,label(tag))),out=make(evidence(tag))
  const r={tag,pack,pages,...provenance(),arms,started:stamp(),checks:[],browser:[],builds:[],passed:false}
  r.source[path(import.meta.filename)]=digest(import.meta.filename)
  let browser
  try{
    const apps=layout(base)
    apps.blood={...apps.node,id:'blood'}
    r.input={vessel:generateVessel(pack,base,pages)}
    const {dir,home}=apps.vessel
    for(const phase of ['clean','repeat','edit','restore']){
      const before=counters()
      const b=buildVessel(dir,home,join(out,phase+'.txt'),phase)
      const after=counters()
      r.builds.push({...b,before,after,busy:utilization(before,after)})
      saveRecord(out,r)
      console.log(pages,phase,Math.round(b.ms),b.executable.sha256)
    }
    r.inventory={vessel:inventoryVessel(dir)}
    const seen=new Set()
    for(const id of arms){
      const check=await preflight(apps[id],pages,seen)
      r.checks.push(check)
      console.log(id,check.requests+1,'checks')
      saveRecord(out,r)
    }
    browser=await openBrowser()
    r.chrome=browser.version()
    for(const id of arms)for(const detail of [false,true]){
      const b=await interactions(browser,apps[id],detail,seen)
      r.browser.push(b)
      saveRecord(out,r)
    }
    r.passed=true
  }catch(e){
    r.failure=e.message.replaceAll(root,'<root>').slice(-900)
    throw e
  }finally{
    await browser?.close()
    r.ended=stamp()
    saveRecord(out,r)
  }
}
function audit(tag){
  const dir=evidence(tag),file=join(dir,'run.json'),r=json(file)
  assert(r.passed&&r.tag===tag&&r.pages===pages)
  replay(r.source)
  assert.deepEqual(r.arms,arms)
  const v=r.inventory.vessel,input=r.input.vessel
  assert.equal(v.routes,pages+1)
  assert.equal(input.source.pages,pages)
  assert.deepEqual(r.builds.map(b=>b.phase),['clean','repeat','edit','restore'])
  for(const b of r.builds){
    assert.equal(b.log,digest(join(dir,b.phase+'.txt')))
    assert.equal(b.executable.sha256===v.sha256,b.phase!=='edit')
    assert.equal(b.view===input.edit,b.phase!=='edit')
    assert.equal(b.executable.host,input.pinned)
  }
  assert.deepEqual(r.checks.map(x=>x.framework),arms)
  const ids=new Set()
  for(const c of r.checks){
    assert.equal(c.requests,pages+7)
    assert(c.extra.slug.startsWith('after-')&&!ids.has(c.extra.id))
    ids.add(c.extra.id)
  }
  assert.equal(r.browser.length,arms.length*2)
  for(const id of arms){
    const group=r.browser.filter(b=>b.id===id)
    assert.deepEqual(group.map(b=>b.slug),['index','blue-hour'])
    for(const b of group){
      const ref=r.browser.find(u=>u.slug===b.slug)
      assert(!ids.has(b.serial)&&b.interactiveMs>b.ready)
      ids.add(b.serial)
      assert.deepEqual(b.textAndStyle,ref.textAndStyle)
      assert.equal(b.initial.jsGzip,ref.initial.jsGzip)
      assert.equal(b.navigation.jsGzip,ref.navigation.jsGzip)
    }
  }
  return {tag,pack:r.pack,pages,source:digest(file),framework:input.archive,app:v.sha256,inventory:v,
    checks:arms.length*(pages+8),browser:r.browser.length,
    builds:r.builds.map(b=>({phase:b.phase,ms:b.ms,sha256:b.executable.sha256,busy:b.busy})),
    interactive:r.browser.map(b=>({id:b.id,slug:b.slug,html:b.verifiedMs,click:b.interactiveMs,nav:b.navMs,
      jsGzip:b.initial.jsGzip,navGzip:b.navigation.jsGzip,style:hash(JSON.stringify(b.textAndStyle))}))}
}
if(process.argv[1]===import.meta.filename){
  const [tag,pack]=process.argv.slice(2)
  if(!['--check','--score'].includes(pack))await collect(tag,pack)
  const summary=audit(tag),file=join(evidence(tag),'summary.json')
  if(pack==='--check')assert.deepEqual(json(file),summary)
  else save(file,print(summary))
  console.log('Verified',summary.checks,'responses and',summary.browser,'interactive cold loads')
}
