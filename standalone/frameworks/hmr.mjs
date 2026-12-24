// Retain the exact stateful edit observer, including both animation frames.
// Log resource timing *after* the stopwatch so changes in request overlap
// can be compared to the end-to-end result.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
import {openBrowser} from '../../bench/browser.mjs'
import {order} from '../../bench/options.mjs'
import {spread} from '../../bench/report.mjs'
import {stats,round} from '../../bench/http.mjs'
import {text,digest,stamp,save,print,hash,json,path,label,make,replay,here} from '../vessel/shared.mjs'
import {variants,refresh} from '../vessel/refresh.mjs'
import {area} from './setup.mjs'
import {stopwatch,trial} from './dev.mjs'
import {evidence,provenance,counters,utilization,saveRecord} from './collect.mjs'
import {appName,generateVessel} from './vessel.mjs'

const settings=mode=>{
  const [rounds,edits,arms]={
    smoke:[1,3,variants],screen:[6,10,variants],study:[12,12,variants],
    preload:[14,12,['normal','preload']],eager:[14,12,['normal','import']]
  }[mode]
  return {mode,rounds,edits,arms,pages:100}
}
const sources=['src/client.mjs','src/dev.mjs']
function timeline(watch,evidence){
  return {...watch,async edit(page,...args){
    const elapsed=await watch.edit(page,...args)
    const result=await page.evaluate(()=>{
      const all=performance.getEntriesByType('resource')
      const poll=all.filter(e=>e.name.includes('/_bless/dev?')).at(-1)
      if(!poll)throw Error('No refresh notification')
      return {route:poll.name.includes('&route='),bytes:poll.decodedBodySize,
        fetched:all.filter(e=>e.startTime>=poll.responseEnd-0.1).map(e=>({
          kind:e.initiatorType,path:new URL(e.name).pathname,
          start:e.startTime-poll.responseEnd,end:e.responseEnd-poll.responseEnd,n:e.decodedBodySize
        }))}
    })
    evidence.push(result)
    return elapsed
  }}
}
async function collect(tag,pack,mode){
  const test=settings(mode)
  const out=make(evidence(tag)),base=make(join(area,label(tag)))
  const r={tag,pack,test,started:stamp(),...provenance(),rows:[],inputs:{},passed:false}
  const record=()=>saveRecord(out,r)
  for(const f of [import.meta.filename,join(import.meta.dirname,'dev.mjs'),join(here,'refresh.mjs')])r.source[path(f)]=digest(f)
  const clock=save(join(base,'stopwatch.mjs'),stopwatch())
  const watch=await import(pathToFileURL(clock))
  r.browserDriver=digest(clock)
  let browser
  const dir=join(base,appName),view=join(dir,'app/view.tsx'),home=make(join(base,'home'))
  const sdk=join(dir,'node_modules/vesseljs')
  const original={}
  try{
    r.app=generateVessel(pack,base,test.pages)
    for(const f of sources)original[f]=text(join(sdk,f))
    for(const id of test.arms)r.inputs[id]=Object.fromEntries(sources.map(f=>[f,hash(refresh(id,f,original[f]))]))
    record()
    browser=await openBrowser()
    r.chrome=browser.version()
    for(let index=0;index<test.rounds;index++)for(const id of order(test.arms,index)){
      for(const f of sources){
        const file=join(sdk,f)
        writeFileSync(file,refresh(id,f,original[f]))
        assert.equal(digest(file),r.inputs[id][f])
      }
      const trace=[],start=counters()
      const row=await trial(browser,timeline(watch,trace),{dir,view,home},'vessel',test.edits)
      const end=counters()
      r.rows.push({...row,id,index,start,end,trace})
      record()
      console.log(index+1,id,spread(row.samples.map(t=>t.elapsed)).median,
        'poll bytes',trace[0].bytes,'first',trace[0].fetched.map(e=>e.kind+' '+e.path).join(' '))
    }
    r.passed=true
  }catch(e){r.failure=e.stack.replaceAll(base,'<work>').slice(-2000);throw e}
  finally{
    if(browser)await browser.close()
    for(const [f,body] of Object.entries(original))writeFileSync(join(sdk,f),body)
    r.ended=stamp()
    record()
  }
}
export function audit(tag){
  const dir=evidence(tag),f=join(dir,'run.json'),r=json(f)
  assert(r.tag===tag&&r.passed)
  replay(r.source)
  assert.equal(r.browserDriver,hash(stopwatch()))
  assert.deepEqual(settings(r.test.mode),r.test)
  const {arms,rounds,edits}=r.test
  assert.deepEqual(r.rows.map(x=>[x.index,x.id]),Array.from({length:rounds},(_,i)=>order(arms,i).map(id=>[i,id])).flat())
  const seen=new Set()
  for(const row of r.rows){
    assert.equal(row.arm,'vessel')
    assert.equal(row.samples.length,edits)
    assert.equal(row.trace.length,edits)
    assert.deepEqual(row.documents,['/records/blue-hour'])
    assert(!seen.has(row.serial))
    seen.add(row.serial)
    assert(row.announced.includes('http://127.0.0.1:'+row.port))
    assert(row.samples.every(t=>t.elapsed>0))
    assert(row.trace.every(t=>t.bytes>0&&t.route===(row.id!=='normal')))
    for(const v of row.trace){
      assert(v.fetched.some(t=>t.path==='/records/blue-hour'&&t.kind==='fetch'))
      assert(v.fetched.some(t=>t.path.endsWith('.js')&&t.n>0))
    }
  }
  const groups={}
  for(const id of arms){
    const group=r.rows.filter(x=>x.id===id)
    const paints=group.map(b=>b.samples.map(t=>t.elapsed))
    const costs=group.map(b=>[...b.log.matchAll(/Updated in (\d+) ms/g)].map(m=>Number(m[1])))
    const blocks=paints.map(values=>spread(values).median)
    const hints=group.flatMap(b=>b.trace)
    const scripts=hints.map(h=>h.fetched.find(e=>e.path.endsWith('.js')))
    const data=hints.map(h=>h.fetched.find(e=>e.path==='/records/blue-hour'))
    const ratio=blocks.map((t,i)=>t/(groups.normal?.blocks[i]??t))
    groups[id]={blocks,latency:stats(paints.flat()),median:spread(paints.flat()).median,perRound:spread(blocks),
      jsStart:spread(scripts.map(s=>s.start)),jsEnd:spread(scripts.map(s=>s.end)),dataEnd:spread(data.map(s=>s.end)),
      overlap:scripts.filter((x,i)=>x.start<data[i].end).length,
      css:hints.filter(h=>h.fetched.some(x=>x.path.endsWith('.css'))).length,
      poll:spread(hints.map(h=>h.bytes)),rebuild:costs.every(v=>v.length===edits)?spread(costs.flat()):null,
      relative:spread(ratio),wins:ratio.filter(v=>v<1).length,
      busy:spread(group.map(b=>utilization(b.start,b.end)))}
  }
  return {tag,run:digest(f),test:r.test,pack:r.pack,chrome:r.chrome,edits:r.rows.length*edits,groups}
}
if(process.argv[1]===import.meta.filename){
  const [tag,pack='local',mode='smoke']=process.argv.slice(2)
  if(!pack.startsWith('--'))await collect(tag,pack,mode)
  const data=audit(tag),file=join(evidence(tag),'summary.json')
  if(pack==='--check')assert.deepEqual(json(file),data)
  else save(file,print(data))
  console.table(Object.entries(data.groups).map(([id,g])=>({id,n:g.latency.n,median:g.median,p95:g.latency.p95,
    script:g.jsStart.median,overlap:g.overlap,compile:g.rebuild?.median,wins:g.wins,ratio:round(g.relative.median)})))
}
