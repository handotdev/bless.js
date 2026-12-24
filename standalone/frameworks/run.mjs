// The same public entry point collects new studies and checks saved ones.
// Each child runs to completion before the next starts. Never mix timing
// jobs, silently reuse an old trial, or select rounds by observed speed.
import assert from 'node:assert/strict'
import {existsSync,statfsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join,relative} from 'node:path'
import {root,artifacts,version,json,digest,label} from '../vessel/shared.mjs'

export const plan=[
  ['main','production','collect','study','100 pages, six production configurations, fresh Chrome and HTTP'],
  ['pages','pages','pages','study','Next.js Pages Router with per-request data and both browser visits'],
  ['build','builds','collect','builds','Clean, unchanged, edited and restored production builds'],
  ['dev','dev','dev','study','Preserve search and React state across 720 edits'],
  ['linux','linux','linux','study','Offline native arm64 guest, eight production configurations'],
  ['pool','pool','scale','parallel','Four load generators, one, two and four V8 workers','main'],
  ['direct','direct','scale','serial','One load generator, one and 32 clients on both dynamic routes','main'],
  ['cache','cache','scale','cache','Coalescing and explicit data policy, hits separate from misses','main'],
  ['stress','stress','scale','stress','Four load generators with Next.js App Router and TanStack Start','main'],
  ['replicas','replicas','replicas','study','Four distributed clients with four independent server processes per framework','main'],
  ['arrival','arrival','arrival','study','Equal arrival rates and bursts with client and server delay','main'],
  ['shop','shop','shop','study','Released SQLite store, private sessions and controlled timers'],
  ['store','store','store','study','Private SQLite shop and browser flow on six production servers'],
  ['catalog','catalog','catalog',null,'1,000-page build plus browser and route verification'],
  ['large','large','scale','large','HTTP at 1,000 pages with the verified catalog build','catalog'],
  ['assets','assets','collect','assets','Static SVGs of two sizes and single-client JSON'],
  ['devlarge','devlarge','dev','large','Stateful edits in 1,000-page Vessel and baseline projects']
].map(([id,name,script,mode,description,requires])=>({id,name,script,mode,description,requires}))

export const stages=Object.fromEntries(plan.map(p=>[p.id,p]))
const local=join(artifacts,'packages')
const results=join(root,'standalone/evidence/bench')
const manifest=join(import.meta.dirname,'studies.json')
const temp=join(root,'.work/standalone/frameworks')
const file=f=>join(import.meta.dirname,f+'.mjs')
const read=(tag,f='summary')=>json(join(results,label(tag),f+'.json'))
const run=(script,...args)=>{
  const entry=file(script)
  console.log('\nnode',relative(root,entry),...args)
  execFileSync(process.execPath,[entry,...args],{cwd:root,stdio:'inherit'})
}
export function tagOf(id,group='vessel'){
  assert(Object.hasOwn(stages,id),'Unknown study '+id)
  assert(/^[a-z0-9][a-z0-9-]{1,38}$/.test(group),'Use a short lowercase series name, e.g. replica')
  return label(group+'-'+stages[id].name+'-01')
}
export function selection(group='vessel'){
  return {preview:false,...Object.fromEntries(plan.map(t=>[t.id,tagOf(t.id,group)]))}
}
function release(){
  const m=json(join(local,'manifest.json'))
  assert.equal(m.version,version)
  for(const item of [m.generator,m.framework])assert.equal(digest(join(local,item.name)),item.sha256)
  return m
}
const same=(x,y,what)=>assert.equal(x,y,'Wrong '+what)
export function validate(id,group,inv){
  const t=stages[id],tag=tagOf(id,group)
  const s=read(tag),r=read(tag,'run')
  same(s.tag,tag,'summary')
  same(r.tag,tag,'raw run')
  same(s.run??s.source,digest(join(results,tag,'run.json')),'run identity')
  assert(r.passed&&r.started<r.ended,tag)
  if(t.mode)same(s.test.mode,t.mode,'mode')
  if(t.requires){
    const built=read(tagOf(t.requires,group),'run')
    same(r.build,built.tag,'source tag')
    same(r.original,built.inventory.vessel.sha256,'build')
    same(built.input.vessel.archive,inv.framework.sha256,'package')
    assert(!r.bridge)
  }else{
    const archive=s.archive??s.framework??r.inputs?.vessel?.archive
    same(archive,inv.framework.sha256,'release in '+tag)
    if(t.script==='shop'||t.script==='store'){
      if(t.script==='shop')same(r.build,'local','shop source')
      else {
        same(r.pack,'local','shop pack')
        same(r.generator,inv.generator.sha256,'shop installer')
        same(s.writes,s.requests/5,'shop changes')
        same(s.checks,s.test.arms.length,'shop browser checks')
      }
      same(s.binary,digest(join(artifacts,'darwin-arm64/record-shop')),'shop')
    }else same(r.pack,'local','package provenance')
    if(t.script==='collect'||t.script==='catalog'||t.script==='dev'){
      const p=(r.input??r.inputs).vessel
      same(p.pinned,inv.hosts['darwin-arm64'].sha256,'template')
      same(p.generator,inv.generator.sha256,'installer')
    }
    if(t.script==='linux'){
      same(r.identity.generator,inv.generator.sha256,'Linux installer')
      same(r.identity.host,inv.hosts['linux-arm64'].sha256,'Linux template')
    }
  }
  if(typeof s.requests==='number'){
    same(s.errors,0,'error count')
    const {rounds,samples,arms,lanes,clients}=s.test
    if(id==='arrival'){
      same(s.pages,tagOf('pages',group),'Pages build tag')
      same(s.inventory.vessel.sha256,r.original,'fixed rate executable')
      same(s.requests,rounds*s.test.count*lanes.reduce((n,b)=>n+b.arms.length,0),'scheduled request count')
      assert(rounds>=10&&s.test.count>=10000)
    }else{
      same(s.requests,rounds*samples*arms.length*(lanes??clients).length,'request count')
      if(s.requests>0)assert(rounds>=10&&samples>=10000,tag)
    }
    if(s.coldLoads!==undefined)same(s.coldLoads,s.test.coldRounds*arms.length*2,'browser count')
  }
  if(t.script==='dev'){
    const {rounds,arms,edits}=s.test
    same(s.edits,rounds*arms.length*edits,'edit count')
    same(read(tag,'edits').summary,digest(join(results,tag,'summary.json')),'edit detail')
  }
  return s
}
export function schedule(config){
  const records=Object.entries(config).filter(([key])=>key!=='preview').map(([key,tag])=>{
    const run=read(tag,'run')
    const start=Date.parse(key==='linux'?run.prepared:run.started)
    const end=Date.parse(key==='linux'?run.finished:run.ended)
    assert(Number.isFinite(start)&&Number.isFinite(end)&&start<end,tag)
    return {key,tag,run,start,end}
  }).sort((a,b)=>a.start-b.start)
  const main=records.find(i=>i.key==='main').run
  for(const [i,{key,tag,start,run}] of records.entries()){
    if(i)assert(start>=records[i-1].end,'Overlapping measurements in '+records[i-1].tag+' and '+tag)
    if(key==='linux'){
      same(run.machine.node,'v'+main.machine.sdk.version,'Linux Node version')
      continue
    }
    for(const field of ['os','arch','kernel','cores','cpu','memory','macOS','sdk'])
      assert.deepEqual(run.machine[field],main.machine[field],tag+' machine '+field)
    if(run.chrome)same(run.chrome,main.chrome,'Chrome version in '+tag)
  }
  return records.map(({key,tag,start,end})=>({key,tag,start,end}))
}
function measure(stage,group){
  const {script,mode,id,requires}=stage
  const tag=tagOf(id,group)
  assert(!existsSync(join(results,tag))&&!existsSync(join(temp,tag)),'Label already exists. Use a new series for '+tag)
  const fs=statfsSync(root)
  assert(fs.bavail*fs.bsize>3*2**30,'Less than 3 GiB free')
  if(requires){
    const name=tagOf(requires,group)
    assert(existsSync(join(temp,name)),'Collect '+requires+' on this host first')
    if(id==='arrival'){
      const pages=tagOf('pages',group)
      assert(existsSync(join(temp,pages)),'Collect pages on this host first')
      run(script,tag,mode,name,pages)
    }else run(script,tag,mode,name)
  }else run(script,tag,'local',...mode?[mode]:[])
  if(script==='collect')run('replay',tag)
  if(script==='dev')run('edits',tag)
}
function verify(stage,group){
  const tag=tagOf(stage.id,group)
  run(stage.script==='collect'?'replay':stage.script,tag,'--check')
  if(stage.script==='dev')run('edits',tag,'--check')
}
function usage(){
  console.log('Vessel performance studies\n')
  console.log('npm run bench:vessel -- --check [STAGE|all] [SERIES]')
  console.log('npm run bench:vessel -- --prepare [--linux]')
  console.log('npm run bench:vessel -- --run STAGE|all SERIES')
  console.log('npm run bench:vessel -- --list\n')
  console.log('Checks replay recorded samples. Collection requires the Mac toolchain, Chrome and prepared fixtures.')
  console.log('Use a new name for collection. Existing measurements are never overwritten.\n')
  for(const {id,description,requires} of plan)console.log(id.padEnd(11),description,requires?'(after '+requires+(id==='arrival'?' and pages':'')+')':'')
}
function main(args){
  const [verb,which,series]=args
  if(!verb||verb==='--help'||verb==='--list')return usage()
  assert.equal(process.cwd(),root,'Run from the repository root')
  if(verb==='--prepare'){
    assert(args.length===1||args.length===2&&which==='--linux')
    run('setup','--fetch')
    run('prepare-starter','--fetch')
    if(which)run('linux-inputs','local','--fetch')
    return
  }
  assert(args.length<=3&&['--check','--run'].includes(verb),'See --help')
  const group=series??'vessel'
  if(verb==='--run')assert(which&&series,'Supply a new series name after the stage')
  const jobs=which&&which!=='all'?plan.filter(t=>t.id===which):plan
  assert(jobs.length,'Unknown stage. See --list')
  const inv=release()
  let requests=0,edits=0,browsers=0
  for(const stage of jobs){
    if(verb==='--run')measure(stage,group)
    verify(stage,group)
    const result=validate(stage.id,group,inv)
    requests+=result.requests??0
    edits+=result.edits??0
    browsers+=result.coldLoads??0
  }
  if(jobs===plan)schedule(selection(group))
  if(jobs===plan&&group==='vessel'){
    assert.deepEqual(json(manifest),selection(group),'Release chart selection must match the verified studies')
    run('tails','--check')
    run('results','--check')
    run('score','--check')
  }
  console.log('\nVerified',jobs.length,'studies,',requests,'timed HTTP responses,',browsers,'timed cold visits and',edits,'stateful edits')
}
if(process.argv[1]===import.meta.filename)main(process.argv.slice(2))
