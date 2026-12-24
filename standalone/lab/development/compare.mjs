// Compare separate local development processes using the same app and
// browser workflow. This report accounts for wall time in each visit.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {stats} from '../../../bench/http.mjs'
import {spread} from '../../../bench/report.mjs'
import {digest,text,json} from '../../vessel/shared.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {phases} from './run.mjs'

const names={vessel:'Vessel',node:'Direct Node',prior:'Earlier server'}
const results=join(import.meta.dirname,'RESULTS.md')
const ms=x=>x.toFixed(2)
const table=(head,body)=>[head,head.map(()=>'---'),...body].map(row=>{
  assert.equal(row.length,head.length)
  return '| '+row.join(' | ')+' |'
}).join('\n')
const sum=(values,field)=>values.reduce((a,b)=>a+b[field],0)
const avg=(values,field)=>sum(values,field)/values.length
const md=(values,field)=>spread(values.map(b=>b[field])).median
function split(b){
  const cli=b.entry+b.cli+b.setup+b.imports+b.start
  const phases=[b.outside,cli,b.compiler,b.describe,b.refresh]
  assert(Math.abs(phases.reduce((x,y)=>x+y,0)-b.observed)<.001)
  return phases
}
function row(label,boots){
  if(!boots.length)return [label,0,...Array(7).fill('—')]
  const columns=boots.map(split)
  return [label,boots.length,...[avg(boots,'observed'),...columns[0].map((_,i)=>columns.reduce((n,c)=>n+c[i],0)/columns.length),
    avg(boots,'hydrate')].map(ms)]
}
export function load(tag){
  const dir=evidence(tag),run=join(dir,'run.json')
  const s=json(join(dir,'summary.json')),r=json(run)
  assert.equal(s.tag,tag)
  assert.equal(s.source,digest(run))
  assert(r.passed&&s.edits===s.test.rounds*s.test.arms.length*s.test.edits)
  const groups=s.breakdown.map(({arm,launch,builds,active})=>{
    const visits=r.rows.filter(b=>b.arm===arm).map(b=>phases(b,r.test))
    const boot=visits.map(q=>q.boot),edits=visits.flatMap(q=>q.edits),routes=visits.flatMap(q=>q.activated)
    assert.equal(boot.length,r.test.rounds)
    for(const [stats,rows,key] of [[launch,boot,'observed'],[active,routes,'total'],[builds,edits,'total']]){
      assert.equal(stats[key].n,rows.length)
      assert.equal(stats[key].median,md(rows,key))
      assert(Math.abs(stats[key].mean-avg(rows,key))<.0001)
    }
    return {name:names[arm],arm,boot,edits,routes,launch,builds,active}
  })
  return {s,groups}
}

export function section({s,groups}){
  const columns=['Server','First ready','Later ready','Ready','Fastest','Slowest','Activate route','First click']
  const launch=table(columns,groups.map(({name,boot,routes})=>[name,...[boot[0].observed,
    boot.length>1?md(boot.slice(1),'observed'):boot[0].observed,md(boot,'observed'),Math.min(...boot.map(b=>b.observed)),
    Math.max(...boot.map(b=>b.observed)),md(routes,'total'),md(boot,'firstClick')].map(ms)]))
  const durations=table(['Server','Launches','Mean ready','Outside','CLI and imports','Compiler','Manifest','Install','Ready to click'],
    groups.flatMap(({name,boot})=>[
      row(name+' · first',boot.slice(0,1)),row(name+' · later',boot.slice(1))
    ]))
  const rebuilds=table(['Server','Builds','Median','p95','Mean','Compiler','Manifest','Install','Bundle alone'],
    groups.map(({name,edits})=>[name,edits.length,...[md(edits,'total'),stats(edits.map(b=>b.total)).p95,
      ...['total','compiler','describe','refresh','bundle'].map(k=>avg(edits,k))].map(ms)]))
  const detail=table(['Server','Imports','Bootstrap','Bundle','Runtime import','Listener','Outside'],
    groups.map(({name,boot})=>[name,...['imports','bootstrap','bundle','runtime','listener','outside']
      .map(k=>ms(Math.max(...boot.map(b=>b[k]))))]))
  return ['## '+s.test.pages.toLocaleString('en-US')+' pages',
    '[Summary](../../evidence/bench/'+s.tag+'/summary.json) · [Raw measurements](../../evidence/bench/'+s.tag+'/run.json) · '+
      s.test.rounds+' visits per server and '+s.edits+' verified saves. The first visit runs after installation. Later visits still use a new process and a clean output directory. Times below are medians except where noted.',
    launch,
    'Outside, CLI, compiler, manifest and install add up to the mean time to ready, allowing for rounding. Ready to click includes loading the page, activating its route, hydration and a browser interaction.',
    durations,
    'Largest single interval for each stage, in milliseconds. These maxima can come from different runs. Listener includes starting the native process and waiting for the port announcement. On direct Node the socket already listens before the native stage begins.',
    detail,
    'Builds count every completed rebuild. A save can emit more than one update. Compiler, manifest and install are means. Bundle alone is the portion of the compiler interval spent waiting for the two graphs to finish. The p95 describes this sample of updates.',
    rebuilds].join('\n\n')
}
function report(){
  const samples=['development-study-01','development-large-01'].map(load)
  assert.deepEqual(samples.map(({s})=>s.test.pages),[100,1000])
  assert.deepEqual(samples.map(({s})=>s.test.rounds),[18,12])
  assert.equal(samples[0].s.chrome,samples[1].s.chrome)
  return ['# What happens inside the development server',
    '[Setup and limitations](README.md) · [Browser frame analysis](../frames/README.md) · [Unmodified release timings](../../frameworks/results.html#dev-edit/paint/prior)',
    'Each number is in milliseconds. On the same Mac, three configurations start in a rotating order. Vessel and the earlier server use a Blood listener and a Node renderer. Direct Node uses the current Vessel package. The V8 standalone executable is absent during development. Chrome '+samples[0].s.chrome+' verifies every change.',
    ...samples.map(section),
    'The tests add timing calls and a short log line to each build. Use them to understand costs within the instrumented server. Use the release timings for comparisons with other frameworks.'].join('\n\n')+'\n'
}
if(import.meta.filename===process.argv[1]){
  const mode=process.argv[2]
  assert(!mode||mode==='--check')
  const body=report()
  if(!mode)writeFileSync(results,body)
  assert.equal(text(results),body)
  console.log('Verified development phase report',digest(results))
}
