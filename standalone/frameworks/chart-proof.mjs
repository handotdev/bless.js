// Bind offline Chrome checks and representative screenshots to the
// exact HTML, report data and browser test that produced them.
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {area,digest,copy,files,evidence,json,label,print,save,text,root} from '../vessel/shared.mjs'
import {prepare,render} from './results.mjs'

const here=import.meta.dirname
const sizes=[[1360,'desktop'],[390,'mobile'],[320,'narrow']]
function capture(tag,archive){
  const dir=join(evidence,'charts'),proof=join(dir,tag+'.json')
  const r=json(proof),d=prepare(),html=join(here,'results.html')
  assert.equal(r.tag,tag)
  assert(r.passed&&Date.parse(r.ended)>Date.parse(r.started))
  assert.equal(r.html,digest(html))
  assert.equal(text(html),render(d))
  assert.equal(r.test,digest(join(here,'check-page.mjs')))
  assert.equal(r.axe,json(join(root,'node_modules/axe-core/package.json')).version)
  assert.deepEqual(r.problems,[])
  assert.deepEqual(r.views,sizes.flatMap(([width])=>d.panels.map(p=>[width,p.id,p.metrics.length])))
  const count=f=>sizes.length*d.panels.reduce((n,p)=>n+f(p),0)
  assert.equal(r.pairs,count(p=>p.rows.length-1))
  assert.equal(r.filters,count(p=>p.metrics.length))
  assert.equal(r.setups,count(p=>p.rows.filter(b=>['two','four','eight','vessel-group'].includes(b.id)).length))
  assert.equal(r.comparisons,count(p=>p.rounds?(p.rows.length-1)*p.rounds.vessel.length:0))
  assert.equal(r.deadlines,count(p=>p.deadlines?(p.rows.length-1)*p.deadlines.vessel.misses.length:0))
  const dest=join(dir,tag),file=join(dest,'images.json')
  const images={}
  const deadlines=d.panels.some(p=>p.id==='arrival-burst')
  const replica=d.panels.some(p=>p.id==='replicas-ssr-32')
  if(archive)assert(!existsSync(dest))
  for(const [width,id] of sizes){
    for(const suffix of ['','-rounds',...replica?['-replicas']:[],...deadlines?['-deadlines']:[]]){
      const name=id+suffix+'.png',out=join(dest,name)
      if(archive)copy(join(area,'screens',tag,name),out)
      const bytes=readFileSync(out)
      assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
      const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20)
      assert(suffix?w>width*.55&&w<=width:w===width&&h===1000)
      assert(h>200)
      images[name]={width:w,height:h,sha256:digest(out)}
    }
  }
  const result={tag,report:digest(proof),page:r.html,preview:d.preview,images}
  if(archive)save(file,print(result))
  assert.deepEqual(json(file),result)
  assert.deepEqual(files(dest),['images.json',...Object.keys(images)].sort())
  console.log('Verified',r.views.length,'screen checks,',r.setups,'Vessel selections,',r.comparisons,'round comparisons,',r.deadlines,'deadlines,',Object.keys(images).length,'screenshots')
  return result
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode]=process.argv.slice(2)
  assert(['--archive','--check','--final'].includes(mode))
  const outcome=capture(label(tag),mode==='--archive')
  if(mode==='--final')assert.equal(outcome.preview,false)
}
