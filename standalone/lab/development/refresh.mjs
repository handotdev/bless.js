// Compare two independent, otherwise identical installations. Keep the
// ordinary two-frame browser observer and the full development launcher.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,rmSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {spread} from '../../../bench/report.mjs'
import {round,stats} from '../../../bench/http.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {label,json,save,text,digest,hash,root,replace,print,artifacts,path} from '../../vessel/shared.mjs'
import {variant} from './jsx.mjs'

const source=join(root,'standalone/frameworks/dev.mjs')
const patch=join(import.meta.dirname,'jsx.mjs')
const sdk=join(artifacts,'packages/manifest.json')
const tracked=[import.meta.filename,patch,sdk]
function config(mode){
  const [rounds,edits,pages]={test:[2,5,100],study:[24,12,100],large:[18,12,1000]}[mode]
  return {mode,rounds,edits,pages,arms:['vessel','shared']}
}
function program(){
  let js=text(source).replace(/from '([.][^']+)'/g,(_,f)=>"from '"+new URL(f,pathToFileURL(source)).href+"'")
    .replaceAll('import.meta.filename',JSON.stringify(source))
  js=replace(js,/const config=mode=>[^]*?(?=const group=id)/,[config.toString(),
    "import {apply} from '"+pathToFileURL(patch).href+"'",''].join('\n'))
  js=replace(js,"id==='prior'||id==='vessel'?", "id==='prior'||id==='vessel'||id==='shared'?")
  js=replace(js,'for(const file of [','for(const file of ['+tracked.map(f=>JSON.stringify(f)).join(',')+',')
  js=replace(js,'    r.inputs[id]=input','    input.modules=apply(dir,id,evidence(r.tag))\n    r.inputs[id]=input')
  js=replace(js,'value=await fn({url,engine:',String.raw`const cursor=()=>log.split(/Updated in [0-9]+ ms/).length-1
    value=await fn({url,cursor,engine:`)
  js=replace(js,'        const elapsed=await driver.edit','        const before=s.cursor()\n        const elapsed=await driver.edit')
  js=replace(js,'        samples.push({i,elapsed,start,end})\n        await tab.page.waitForTimeout(120)',String.raw`        const after=s.cursor()
        const wait=95+((i*23+index*17)%51)
        await tab.page.waitForTimeout(wait)
        samples.push({i,elapsed,start,end,wait,before,after,settled:s.cursor()})`)
  js=replace(js,'view},arm,edits){','view},arm,edits,index){')
  js=replace(js,'apps[group(arm)],arm,r.test.edits)','apps[group(arm)],arm,r.test.edits,index)')
  js=replace(js,'      const samples=[]','      const initial=tab.responses.length\n      const samples=[]')
  js=replace(js,'        const before=s.cursor()','        const mark=tab.responses.length\n        const before=s.cursor()')
  js=replace(js,'samples.push({i,elapsed,start,end,wait,before,','samples.push({i,elapsed,start,end,wait,mark,before,')
  js=replace(js,'      return {arm,argv:s.argv,',String.raw`      const shared=await tab.page.evaluate(()=>typeof globalThis.__blessRefresh.dependencies.JSXDevRuntime?.jsxDEV==='function')
      const js=[]
      for(const [pos,res] of tab.responses.entries()){
        if(res.request().resourceType()!=='script')continue
        assert.equal(res.status(),200)
        const body=await res.body()
        js.push({pos,bytes:body.length,bridge:body.includes('__blessRefresh.dependencies.JSXDevRuntime')})
      }
      return {arm,client:{shared,initial,js},argv:s.argv,`)
  return js+'\nexport {collect,audit}\n'
}

function analyze(tag,summary){
  const dir=evidence(tag),r=json(join(dir,'run.json'))
  const t=config(r.test.mode),{vessel,shared}=r.inputs
  assert.deepEqual(t,r.test)
  for(const p of tracked)assert.equal(digest(p),r.source[path(p)])
  assert.equal(vessel.archive,json(sdk).framework.sha256)
  for(const key of ['archive','generator','edit','source','inputs','versions','pinned'])assert.deepEqual(vessel[key],shared[key])
  assert.deepEqual(Object.keys(vessel.modules),['src/build.mjs','src/dev-deps.mjs'])
  for(const f of Object.keys(vessel.modules)){
    const raw=text(join(dir,'original',f+'.txt'))
    assert.equal(hash(raw),vessel.modules[f])
    assert.equal(hash(raw),json(sdk).framework.members[f])
    assert.equal(hash(variant(f,raw)),shared.modules[f])
    assert.notEqual(shared.modules[f],vessel.modules[f])
  }
  const perArm=t.arms.map(arm=>{
    const blocks=r.rows.filter(q=>q.arm===arm)
    const runs=blocks.map(b=>{
      const {shared,initial,js}=b.client
      assert.equal(shared,arm==='shared')
      assert.equal(js.some(v=>v.bridge),shared)
      assert.equal(b.samples[0].mark,initial)
      const bytes=(lo,hi)=>js.filter(s=>lo<=s.pos&&s.pos<hi).reduce((u,v)=>u+v.bytes,0)
      const firstBytes=bytes(0,initial)
      const editBytes=b.samples.map(({mark},i)=>bytes(mark,b.samples[i+1]?.mark??Infinity))
      assert(firstBytes>0&&editBytes.every(v=>v>0))
      const log=[...b.log.matchAll(/Updated in (\d+) ms/g)].map(m=>Number(m[1]))
      const builds=b.samples.map(({i,before,after,settled,wait},j)=>{
        assert.equal(i,j+1)
        assert.equal(wait,95+((i*23+b.index*17)%51))
        assert([before,after,settled].every(Number.isSafeInteger))
        assert((j?b.samples[j-1].settled:0)<=before&&before<=after&&after<=settled)
        assert(before<settled&&settled<=log.length)
        return log[before]
      })
      return {index:b.index,edits:b.samples.length,logged:log.length,builds,ready:b.ready,click:b.click,firstBytes,editBytes,js:spread(editBytes).median,
        rebuild:spread(builds).median,elapsed:spread(b.samples.map(q=>q.elapsed)).median}
    })
    const build=runs.flatMap(b=>b.builds)
    return {arm,runs,build:{...stats(build),...spread(build)},logs:runs.reduce((n,q)=>n+q.logged,0)}
  })
  const effect={}
  for(const key of ['rebuild','elapsed','ready','click','firstBytes','js']){
    const pairs=perArm[0].runs.map((b,i)=>{
      const x=perArm[1].runs[i]
      assert.equal(b.index,x.index)
      return {first:r.rows[2*i].arm==='shared',delta:round(x[key]-b[key])}
    })
    const change=p=>spread(p.map(v=>v.delta))
    effect[key]={wins:pairs.filter(p=>p.delta<0).length,ties:pairs.filter(p=>!p.delta).length,
      all:change(pairs),first:change(pairs.filter(p=>p.first)),second:change(pairs.filter(p=>!p.first))}
  }
  return {...summary,perArm,effect}
}
async function study(tag,mode){
  const dir=mkdtempSync(join(tmpdir(),'vessel-jsx-'))
  try{
    const {collect,audit}=await import(pathToFileURL(save(join(dir,'trial.mjs'),program())))
    if(!['--check','--score'].includes(mode))await collect(tag,'local',mode)
    const s=analyze(tag,audit(tag)),out=join(evidence(tag),'summary.json')
    if(mode!=='--check')save(out,print(s))
    assert.deepEqual(json(out),s)
    console.log('Verified',s.edits,'saves in',s.test.rounds,'rounds.')
    for(const [k,e] of Object.entries(s.effect))console.log(k,e.wins,e.ties,e.all.median,e.first.median,e.second.median)
  }finally{rmSync(dir,{recursive:true,force:true})}
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode]=process.argv.slice(2)
  if(tag==='--source')console.log(hash(program()))
  else await study(label(tag),mode)
}
