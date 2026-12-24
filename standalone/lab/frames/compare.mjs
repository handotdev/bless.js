// Split each observation before aggregating. Contributions to a mean
// add up. Different percentiles can come from different observations.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {json,text,digest} from '../../vessel/shared.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {times} from './run.mjs'
import {spread} from '../../../bench/report.mjs'

const tags=['frames-repeat-02','frames-varied-01']
const file=join(import.meta.dirname,'RESULTS.md')
const names={vessel:'Vessel',prior:'Earlier server',node:'Direct Node'}
const ms=x=>x.toFixed(2)
const sign=x=>(x>0?'+':'')+ms(x)
const table=(columns,rows)=>[columns,columns.map(()=>'---'),...rows].map(r=>{
  assert.equal(r.length,columns.length)
  return '| '+r.join(' | ')+' |'
}).join('\n')
export function load(tag){
  const d=evidence(tag),raw=join(d,'run.json')
  const s=json(join(d,'summary.json')),r=json(raw)
  assert.equal(s.source,digest(raw))
  assert(r.passed&&r.tag===tag)
  let n=0
  for(const {arm,phases:p} of s.details){
    const rebuild=s.rebuilds.find(q=>q.arm===arm)
    const visits=r.rows.filter(row=>row.arm===arm)
    assert.deepEqual(rebuild.groups,visits.map(b=>(b.log.match(/Updated in [0-9]+ ms/g)??[]).length))
    assert.equal(rebuild.total,rebuild.groups.reduce((a,b)=>a+b,0))
    assert.equal(rebuild.edits,visits.length*s.test.edits)
    const samples=r.rows.filter(row=>row.arm===arm).flatMap(b=>times(b,r.test))
    n+=samples.length
    for(const key of Object.keys(p)){
      assert.equal(p[key].median,spread(samples.map(v=>v[key])).median)
      assert.equal(p[key].n,samples.length)
    }
    assert(Math.abs(p.elapsed.mean-p.rebuild.mean-p.remaining.mean-p.first.mean-p.second.mean)<.0001)
  }
  assert.equal(n,s.edits)
  return s
}
export function section(s){
  const medians=table(['Development server','Total','p95','First save','Later saves','Build','DOM estimate','Wait 1','Wait 2'],
    s.details.map(({arm,phases:p})=>[names[arm],ms(p.elapsed.median),ms(p.elapsed.p95),ms(p.elapsed.firstSave.median),
      ms(p.elapsed.later.median),ms(p.rebuild.median),ms(p.lower.median)+'–'+ms(p.upper.median),
      ms(p.first.median),ms(p.second.median)]))
  const totals=table(['Development server','Mean total','Rebuild','Other work','First frame wait','Second frame wait'],
    s.details.map(({arm,phases:p})=>[names[arm],...['elapsed','rebuild','remaining','first','second'].map(key=>ms(p[key].mean))]))
  const callbacks=table(['Development server','Saves','Build messages','Extra messages','Saves with multiple messages','First message after observation'],
    s.rebuilds.map(({arm,total,edits,multiple,delayed})=>[names[arm],edits,total,total-edits,multiple,delayed]))
  const comparisons=table(['Vessel minus','Mean total','Rebuild','Other work','Frame waits','Paired change','Wins'],
    s.deltas.map(({arm,differences:p})=>[names[arm],...['elapsed','rebuild','remaining','frames'].map(key=>sign(p[key].meanChange)),
      sign(p.elapsed.median.median),p.elapsed.wins+'/'+s.test.rounds]))
  return [
    s.test.mode==='varied'?'## Variable pause between saves':'## Fixed pause between saves',
    '[Measurements](../../evidence/bench/'+s.tag+'/summary.json) · [All saves](../../evidence/bench/'+s.tag+'/run.json). The DOM estimate gives the medians of the per-save lower and upper estimates. Total and both frame waits are medians. The p95 column covers the entire save. Each first save follows the initial hydration check.',
    medians,'The next table uses arithmetic means. Other work covers the driver, filesystem notification, transport, UI update and any other time outside the recorded rebuild and frame waits. Rounding can affect the sum.',totals,
    'Positive differences mean Vessel took longer. The first four numeric columns attribute the change in the mean. The paired column compares the two median edit times within each round, then takes the median difference. Wins count rounds with a shorter median on Vessel.',comparisons,
    'Each save has at least one logged update before the next edit. The rebuild column uses the first one. More than one message can arrive between saves. This table also counts cases where even the first log message arrived after Chrome returned the result.',callbacks
  ].join('\n\n')
}
function timeline(){
  const tag='frames-repeat-01',dir=evidence(tag)
  const s=json(join(dir,'timeline.json')),r=json(join(dir,'run.json'))
  assert.equal(s.source,digest(join(dir,'run.json')))
  assert.equal(s.edits,540)
  assert.equal(s.test.mode,'repeat')
  assert.equal(s.rebuilds.find(b=>b.arm==='prior').groups[8],12)
  const rows=s.details.map(({arm,phases:p})=>{
    assert(!p.rebuild)
    const all=r.rows.filter(row=>row.arm===arm).flatMap(b=>times(b,r.test,false))
    assert.equal(p.elapsed.median,spread(all.map(b=>b.elapsed)).median)
    return [names[arm],all.length,s.rebuilds.find(b=>b.arm===arm).total,
      ms(p.elapsed.median),ms(p.elapsed.p95),ms(p.outside.mean),ms(p.frames.mean)]
  })
  return ['## Initial run with ambiguous logs',
    'The [first fixed-pause run](../../evidence/bench/'+tag+'/timeline.json) checked another 540 changes. The earlier server logged twelve rebuilds for ten saves in round nine. The [initial analysis](../../evidence/vessel/sources/frames-repeat-01/run.mjs.txt) refused to assign rebuild durations by position. We retain every browser observation and omit the server split for this run. Both runs above count messages between saves.',
    table(['Development server','Saves','Build messages','Median','p95','Mean outside frames','Mean frame waits'],rows)].join('\n\n')
}
function report(){
  const studies=tags.map(load)
  const [a,b]=studies
  assert(a.test.mode==='repeat'&&b.test.mode==='varied')
  assert.equal(a.chrome,b.chrome)
  assert.deepEqual({...a.test,mode:b.test.mode},b.test)
  assert(a.test.pages===1000&&a.test.rounds===18&&a.test.edits===10)
  return [
    '# Where the edit time goes',
    '[Measurement details](README.md) · [Original development study](../../frameworks/results.html#dev-edit/paint/next)',
    'These two tests made '+(a.edits+b.edits).toLocaleString('en-US')+' verified changes in 1,000-page projects. Each test used '+a.test.rounds+' rounds with '+a.test.edits+' changes per server visit. Only the pause between saves changes across schedules. Chrome '+a.chrome+' waited for the new heading and two animation callbacks. It checked the existing search, selection count and document on every visit.',
    '**Times are in milliseconds.** These measurements include the server, the browser and the measurement harness. They cannot identify when an external display actually changed. Every server uses Node for development. The standalone V8 executable is a production build option.',
    ...studies.map(section),timeline(),
    'The original [180-edit comparison](../../evidence/bench/vessel-devlarge-01/edits.json) remains unchanged. These instrumented observations have separate clocks, samples and denominators.'
  ].join('\n\n')+'\n'
}
if(import.meta.filename===process.argv[1]){
  const mode=process.argv[2]
  assert(!mode||mode==='--check')
  const body=report()
  if(!mode)writeFileSync(file,body)
  assert.equal(text(file),body)
  console.log('Verified edit breakdown',digest(file))
}
