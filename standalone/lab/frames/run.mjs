import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,rmSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {root,json,label,text,save,digest,print,replace,artifacts} from '../../vessel/shared.mjs'
import {spread} from '../../../bench/report.mjs'
import {stats,round} from '../../../bench/http.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {instrument} from './observer.mjs'

const driver=join(root,'standalone/frameworks/dev.mjs')
const observer=join(import.meta.dirname,'observer.mjs')
const archive=join(artifacts,'packages/manifest.json')
function config(mode){
  const sizes={test:[1,5,100],small:[12,10,100],repeat:[18,10,1000],varied:[18,10,1000]}
  const [rounds,edits,pages]=sizes[mode]
  return {mode,rounds,edits,pages,arms:['vessel','prior','node']}
}
// Subsequent saves use the same offsets within matching rounds.
// The interval begins only after completing the previous observation.
function delayAfter(mode,index,i){
  if(mode!=='varied')return 120
  return 95+((index*17+i*23)%51)
}
function harness(){
  let source=text(driver)
  source=source.replace(/from '([.][^']+)'/g,(_,f)=>"from '"+new URL(f,pathToFileURL(driver)).href+"'")
  source=source.replaceAll('import.meta.filename',JSON.stringify(driver))
  source=replace(source,/const config=mode=>[^]*?(?=const group=id)/,
    [config.toString(),delayAfter.toString(),"import {instrument} from '"+pathToFileURL(observer).href+"'",''].join('\n'))
  source=replace(source,"  const source=text(join(root,'bench/browser.mjs'))",
    "  const source=instrument(text(join(root,'bench/browser.mjs')))")
  source=replace(source,'for(const file of [','for(const file of ['+
    [import.meta.filename,observer,archive].map(f=>JSON.stringify(f)).join(',')+',')
  source=replace(source,'view},arm,edits){','view},arm,edits,index,mode){')
  source=replace(source,'apps[group(arm)],arm,r.test.edits)','apps[group(arm)],arm,r.test.edits,index,mode)')
  source=replace(source,'        samples.push({i,elapsed,start,end})\n        await tab.page.waitForTimeout(120)',
    '        const wait=delayAfter(mode,index,i)\n        samples.push({i,...elapsed,start,end,wait})\n        await tab.page.waitForTimeout(wait)')
  // A write can cause multiple watcher callbacks. Sample line counts in the
  // parent without modifying any of the three servers being measured.
  source=replace(source,'value=await fn({url,engine:',[
    'const cursor=()=>log.split(/Updated in [0-9]+ ms/).length-1',
    '    value=await fn({url,cursor,engine:'
  ].join('\n'))
  source=replace(source,'        const elapsed=await driver.edit',[
    '        const before=s.cursor()',
    '        const elapsed=await driver.edit'
  ].join('\n'))
  source=replace(source,'        samples.push({i,...elapsed,start,end,wait})',[
    '        const marks={before,after:s.cursor()}',
    '        samples.push({i,...elapsed,start,end,wait,marks})'
  ].join('\n'))
  source=replace(source,'        await tab.page.waitForTimeout(wait)',[
    '        await tab.page.waitForTimeout(wait)',
    '        marks.settled=s.cursor()'
  ].join('\n'))
  // The initial two runs used the same Chrome observer. Keep their source
  // identity when replaying samples recorded before the cursors existed.
  source=replace(source,'  replay(sources)',[
    '  const previous="standalone/evidence/vessel/sources/frames-repeat-01/run.mjs.txt"',
    '  const current="standalone/lab/frames/run.mjs"',
    '  if(sources[current]===digest(join(root,previous))){',
    '    assert(["frames-repeat-01","frames-test-01"].includes(tag))',
    '    sources[previous]=sources[current]',
    '    delete sources[current]',
    '  }',
    '  replay(sources)'
  ].join('\n'))
  return source+'\nexport {collect,audit}\n'
}
async function moduleForStudy(){
  const dir=mkdtempSync(join(tmpdir(),'vessel-frames-'))
  try{return await import(pathToFileURL(save(join(dir,'run.mjs'),harness())))}
  finally{rmSync(dir,{recursive:true,force:true})}
}

export function times(b,t,hasBuild=true){
  assert.equal(b.samples.length,t.edits)
  const logs=[...b.log.matchAll(/Updated in (\d+) ms/g)].map(m=>Number(m[1]))
  const observed=b.samples.every(s=>s.marks!==undefined)
  if(observed){
    let last=0
    for(const {marks:{before,after,settled}} of b.samples){
      assert([before,after,settled].every(Number.isSafeInteger))
      assert(last<=before&&before<=after&&after<=settled&&settled<=logs.length)
      assert(before<settled,b.arm+' round '+(b.index+1)+' missing a rebuild')
      last=settled
    }
  }else if(hasBuild)assert.equal(logs.length,t.edits,b.arm+' round '+(b.index+1))
  return b.samples.map(({i,elapsed,first,second,write,arm,change,wait},pos)=>{
    assert.equal(pos+1,i)
    assert.equal(delayAfter(t.mode,b.index,i),wait)
    assert([elapsed,first,second,write,arm,change].every(v=>Number.isFinite(v)&&v>=0))
    const frames=round(first+second)
    // performance.now() in Chrome has 0.1 ms resolution in this context.
    // Arm and total are round trips. They give conservative estimates
    // without assuming synchronized clock origins in Chrome and Node.
    const lower=round(Math.max(0,change-arm-.11))
    const upper=round(Math.min(change,elapsed-frames)+.11)
    assert(lower<=upper&&upper<=elapsed+.11)
    assert(write<=elapsed)
    if(!hasBuild)return {elapsed,write,arm,lower,upper,first,second,frames,outside:round(elapsed-frames)}
    const rebuild=logs[observed?b.samples[pos].marks.before:pos]
    assert(Number.isInteger(rebuild)&&rebuild>=0)
    return {elapsed,write,arm,lower,upper,first,second,frames,rebuild,
      outside:round(elapsed-frames),remaining:round(elapsed-frames-rebuild)}
  })
}
const mean=xs=>round(xs.reduce((a,b)=>a+b,0)/xs.length)
function calculate(r,summary){
  const {test:t}=r
  const sdk=json(archive)
  assert.deepEqual(t,config(t.mode))
  assert.equal(r.pack,'local')
  assert.equal(r.inputs.vessel.archive,sdk.framework.sha256)
  assert.equal(r.inputs.vessel.generator,sdk.generator.sha256)
  assert.equal(r.inputs.vessel.source.pages,t.pages)
  const hasBuild=r.tag!=='frames-repeat-01'
  const old=!hasBuild||r.tag==='frames-test-01'
  for(const b of r.rows)for(const s of b.samples)assert.equal(s.marks===undefined,old)
  const details=t.arms.map(arm=>{
    const groups=r.rows.filter(b=>b.arm===arm).map(b=>times(b,t,hasBuild)),all=groups.flat()
    const expected=summary.rows.find(x=>x.arm===arm)
    const phases=Object.fromEntries(Object.keys(all[0]).map(k=>{
      const values=all.map(b=>b[k])
      return [k,{...spread(values),...stats(values),mean:mean(values),
        firstSave:spread(groups.map(v=>v[0][k])),later:spread(groups.flatMap(v=>v.slice(1).map(b=>b[k]))),
        rounds:groups.map(v=>spread(v.map(b=>b[k])).median)}]
    }))
    assert.deepEqual(phases.elapsed.rounds,expected.medians)
    return {arm,phases}
  })
  const deltas=details.slice(1).map(d=>{
    const differences=Object.fromEntries(Object.entries(d.phases).map(([k,v])=>{
      const a=details[0].phases[k]
      const changes=a.rounds.map((x,i)=>round(x-v.rounds[i]))
      return [k,{wins:changes.filter(x=>x<0).length,ties:changes.filter(x=>x===0).length,
        median:spread(changes),meanChange:round(a.mean-v.mean)}]
    }))
    return {arm:d.arm,differences}
  })
  const result={...summary,details,deltas}
  if(r.tag!=='frames-test-01')result.rebuilds=t.arms.map(arm=>{
    const visits=r.rows.filter(b=>b.arm===arm)
    const groups=visits.map(b=>b.log.match(/Updated in [0-9]+ ms/g)?.length??0)
    const samples=visits.flatMap(b=>b.samples)
    const total=groups.reduce((n,count)=>n+count,0)
    const delayed=old?null:samples.filter(s=>s.marks.before===s.marks.after).length
    const multiple=old?null:samples.filter(s=>s.marks.settled-s.marks.before>1).length
    return {arm,groups,edits:samples.length,total,delayed,multiple}
  })
  return result
}
export async function audit(tag,mode='--check'){
  const {collect,audit}=await moduleForStudy()
  if(!['--check','--score'].includes(mode))await collect(label(tag),'local',mode)
  const s=calculate(json(join(evidence(tag),'run.json')),audit(tag))
  const file=join(evidence(tag),tag==='frames-repeat-01'?'timeline.json':'summary.json')
  if(mode!=='--check')save(file,print(s))
  assert.deepEqual(json(file),s)
  console.log('Verified',s.edits,'state-preserving edits,',s.test.pages,'pages')
  for(const {arm,phases:p} of s.details)console.log(arm,...['elapsed','rebuild','lower','upper','first','second','remaining'].filter(k=>k in p).map(k=>k+' '+p[k].median))
  return s
}
if(import.meta.filename===process.argv[1]){
  const [tag,mode]=process.argv.slice(2)
  if(tag==='--source'){
    const {stopwatch}=await moduleForStudy()
    console.log('Generated driver',stopwatch().length,'characters')
  }else await audit(label(tag),mode)
}
