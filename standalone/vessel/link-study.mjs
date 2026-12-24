// Time the guarded standalone linker as well as the full CLI. The reference
// and candidate share the exact app, host, dependencies, package and client.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFileSync,existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {generateVessel,appName,buildVessel,inventoryVessel} from '../frameworks/vessel.mjs'
import {counters,utilization} from '../frameworks/collect.mjs'
import {spread} from '../../bench/report.mjs'
import {order} from '../../bench/options.mjs'
import {evidence,area,root,here,stamp,save,text,hash,print,digest,json,copy,replay,make,label,recording} from './shared.mjs'
import {optimizeLinker} from './compiler.mjs'

const arms=['original','planned']
function output(tag){return join(evidence,'compiler',label(tag))}
const settings=(mode)=>({
  check:{pages:[1000],rounds:2,builds:1},large:{pages:[100,1000],rounds:10,builds:5},
  small:{pages:[12,64,100,256],rounds:6,builds:0}
})[mode]
async function run(tag,pack,mode){
  const home=make(join(area,'linker',label(tag)))
  const out=make(output(tag))
  const test=settings(mode)
  const {source,log}=recording()
  for(const path of [import.meta.filename,join(here,'compiler.mjs'),join(here,'resolver.mjs'),
    join(here,'../frameworks/vessel.mjs'),join(here,'../frameworks/collect.mjs'),
    join(root,'bench/fixture.mjs'),join(root,'bench/options.mjs')])log(path)
  const record={tag,mode,pack,test,started:stamp(),node:process.version,source,apps:[],passed:false}
  const note=()=>writeFileSync(join(out,'run.json'),print(record))
  try{
    note()
    for(const pages of test.pages){
      const base=make(join(home,String(pages))),dir=join(base,appName),cliHome=join(base,'home')
      const fixture=generateVessel(pack,base,pages)
      const sdk=join(dir,'node_modules/vesseljs/src/standalone')
      const file=join(sdk,'bundle.mjs'),installed=text(file)
      const planned=existsSync(join(sdk,'resolver.mjs'))?installed:optimizeLinker(installed)
      const original=existsSync(join(sdk,'resolver.mjs'))?
        text(log(join(evidence,'call01/link-baseline.txt'))):installed
      if(installed===original)copy(join(here,'resolver.mjs'),join(sdk,'resolver.mjs'))
      assert.equal(optimizeLinker(original),planned)
      assert.equal(digest(join(sdk,'resolver.mjs')),digest(join(here,'resolver.mjs')))
      const code={original,planned}
      const modules={}
      for(const id of arms){
        const temp=save(join(sdk,'link-'+id+'.mjs'),code[id])
        modules[id]=(await import(pathToFileURL(temp).href)).bundle
      }
      const item={pages,fixture,variants:{original:hash(original),planned:hash(planned)},link:[],builds:[]}
      record.apps.push(item)
      writeFileSync(file,original)
      const ref=buildVessel(dir,cliHome,join(base,'clean.log'))
      item.reference=ref.executable
      item.inventory=inventoryVessel(dir)
      const manifest=json(join(dir,'.vessel/build/manifest.json'))
      assert.equal(manifest.routes.length,pages+1)
      // One untimed call per arm initializes esbuild and both plugin paths.
      for(let index=-1;index<test.rounds;index++){
        for(const id of order(arms,Math.max(index,0))){
          const before=counters(),from=performance.now()
          const bundle=await modules[id](dir,manifest)
          const ms=performance.now()-from,end=counters()
          const info={bytes:Buffer.byteLength(bundle.source),js:hash(bundle.source),inputs:hash(print(bundle.inputs)),
            notices:hash(print(bundle.notices))}
          item.result??=info
          item.link.push({id,index,ms,before,end,busy:utilization(before,end),...info})
          note()
          console.log('link',pages,index,id,Math.round(ms),info.js.slice(0,12))
          assert.deepEqual(info,item.result)
          assert.equal(info.js,item.inventory.server)
        }
      }
      for(let index=0;index<test.builds;index++){
        for(const id of order(arms,index)){
          writeFileSync(file,code[id])
          const before=counters()
          const result=buildVessel(dir,cliHome,join(base,id+'-'+index+'.log'),'repeat')
          const end=counters()
          item.builds.push({id,index,ms:result.ms,before,end,busy:utilization(before,end),...result.executable})
          note()
          console.log('full',pages,index,id,Math.round(result.ms),result.executable.sha256.slice(0,12))
          assert.deepEqual(result.executable,ref.executable)
          assert.deepEqual(inventoryVessel(dir),item.inventory)
        }
      }
      writeFileSync(file,installed)
    }
    record.passed=true
  }catch(error){
    record.failure=error.stack.replaceAll(root,'.').slice(0,1500)
    throw error
  }finally{record.ended=stamp();note()}
}
export function audit(tag){
  const src=join(output(tag),'run.json'),r=json(src)
  assert(r.passed&&r.tag===tag&&r.ended>r.started)
  replay(r.source)
  assert.deepEqual(r.test,settings(r.mode))
  assert.deepEqual(r.apps.map(a=>a.pages),r.test.pages)
  const rows=[]
  for(const app of r.apps){
    for(const kind of ['link','builds']){
      const raw=app[kind].filter(r=>r.index>=0)
      const count=kind==='link'?r.test.rounds:r.test.builds
      assert.equal(raw.length,2*count)
      if(count===0)continue
      for(const block of raw){
        assert(block.ms>0&&block.busy===utilization(block.before,block.end))
        if(kind==='link'){
          for(const f of Object.keys(app.result))assert.equal(block[f],app.result[f])
          assert.equal(block.js,app.inventory.server)
        }else{
          for(const f of Object.keys(app.reference))assert.deepEqual(block[f],app.reference[f])
          assert.equal(block.sha256,app.inventory.sha256)
        }
      }
      const duration=id=>raw.filter(r=>r.id===id).map(r=>r.ms)
      const a=duration('original'),b=duration('planned')
      const speed=a.map((v,i)=>v/b[i])
      for(let i=0;i<count;i++)assert.deepEqual(raw.filter(r=>r.index===i).map(r=>r.id),order(arms,i))
      rows.push({pages:app.pages,kind,count,original:spread(a),planned:spread(b),speed:spread(speed),
        wins:speed.filter(v=>v>1).length,load:spread(raw.map(r=>r.busy)),sha256:app.inventory.sha256})
    }
  }
  return {tag,pack:r.pack,test:r.test,source:digest(src),rows}
}
if(process.argv[1]===import.meta.filename){
  const [tag,pack,mode]=process.argv.slice(2)
  if(!pack.startsWith('--'))await run(tag,pack,mode)
  const score=audit(tag),file=join(output(tag),'summary.json')
  if(pack!=='--check')writeFileSync(file,print(score))
  assert.deepEqual(score,json(file))
  for(const r of score.rows)console.log(r.pages,r.kind,r.original.median,r.planned.median,r.speed.median,r.wins)
}
