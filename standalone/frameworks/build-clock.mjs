// The CLI prints how long compilation and assembly take. Users also pay
// for startup and for work after the executable has been generated. Capture
// both and vary only the command used to invoke the packaged compiler.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {join} from 'node:path'
import {rmSync} from 'node:fs'
import {order} from '../../bench/options.mjs'
import {round} from '../../bench/http.mjs'
import {spread} from '../../bench/report.mjs'
import {stamp,digest,text,save,path,make,replay,json,print,label,artifacts,hash,files} from '../vessel/shared.mjs'
import {evidence,saveRecord,provenance,counters,utilization,power} from './collect.mjs'
import {editControl} from './projects.mjs'
import {appName,cli,generateVessel} from './vessel.mjs'
import {area,node,pkg,environment} from './setup.mjs'

const phases=['clean','repeat','edit','restore']
const programs={npm:['npm','run','build','--','--standalone'],direct:['node',cli,'build','--standalone']}
const options=mode=>{
  assert(['test','study'].includes(mode))
  return {mode,rounds:mode==='study'?12:1,phases,pages:100,programs}
}
const name=(i,id,p)=>'commands/'+[i,id,p].join('-')+'.txt'
const parse=log=>{
  const rows=[...log.matchAll(/^✦ Vessel · 101 routes · (\d+) ms$/gm)]
  assert.equal(rows.length,1)
  return Number(rows[0][1])
}
function history(group,out){
  const dir=join(area,group,'build-logs')
  const current=join(evidence(group),'run.json')
  const r=json(current)
  assert.equal(r.test.mode,'builds')
  assert(r.passed)
  const old=r.builds.filter(b=>b.id==='vessel')
  for(const b of old){
    const log=join(dir,[b.index,b.id,b.phase].join('-')+'.txt')
    assert.equal(digest(log),b.log)
    save(join(out,name(b.index,'original',b.phase)),text(log))
  }
  return {group,sha:digest(current),samples:old.length}
}
async function runOne(dir,home,id,phase,i,out){
  if(phase==='clean')for(const item of ['.vessel','dist','tsconfig.tsbuildinfo'])rmSync(join(dir,item),{force:true,recursive:true})
  const env={...environment(home),NODE_ENV:'production',npm_config_offline:'true'}
  const command=programs[id]
  const args=[...id==='npm'?[pkg]:[],...command.slice(1)]
  const before=counters()
  const start=performance.now()
  if(phase==='edit'||phase==='restore')editControl('vessel',dir,phase==='edit')
  const elapsed=()=>round(performance.now()-start)
  const child=spawn(node,args,{env,cwd:dir,stdio:['ignore','pipe','pipe']})
  let output='',stderr='',first,printed,exit
  child.stdout.setEncoding('utf8')
  child.stdout.on('data',s=>{
    if(first===undefined)first=elapsed()
    output+=s
    if(printed===undefined&&output.includes('✦ Vessel · 101 routes · '))printed=elapsed()
  })
  child.stderr.on('data',s=>{stderr+=s})
  child.once('exit',()=>{exit=elapsed()})
  const [status,signal]=await once(child,'close')
  const ms=elapsed()
  const after=counters()
  assert(status===0&&!signal,'Failed '+id+' '+stderr.slice(-420))
  const log=name(i,id,phase)
  const sha=digest(save(join(out,log),output))
  const report=json(join(dir,'.vessel/build/standalone.json'))
  const sha256=digest(join(dir,'dist',appName))
  assert.equal(sha256,report.sha256)
  assert.equal(report.totalMs,parse(output))
  return {i,id,phase,sha256,view:digest(join(dir,'app/view.tsx')),command,ms,first,printed,exit,
    log,sha,stderr:stderr.slice(-300),inside:report.totalMs,before,after,busy:utilization(before,after)}
}
async function measure(tag,mode,group){
  const base=make(join(area,label(tag)))
  const out=make(evidence(tag))
  const dir=join(base,appName),home=make(join(base,'home'))
  const r={tag,started:stamp(),...provenance(),test:options(mode),power:[],blocks:[],passed:false}
  r.source[path(import.meta.filename)]=digest(import.meta.filename)
  const record=()=>saveRecord(out,r)
  try{
    r.old=history(label(group),out)
    r.source[path(join(evidence(group),'run.json'))]=r.old.sha
    r.input=generateVessel('local',base,r.test.pages)
    record()
    for(let i=0;i<r.test.rounds;i++){
      r.power.push({at:stamp(),source:power()})
      for(const id of order(Object.keys(programs),i)){
        for(const phase of phases){
          const b=await runOne(dir,home,id,phase,i,out)
          r.blocks.push(b)
          console.log(i+1,id,phase,Math.round(b.ms),'ms,',b.inside,'inside,',Math.round(b.printed-b.inside),
            'until build,',Math.round(b.ms-b.printed),'after,',Math.round(b.busy),'% busy')
          record()
        }
      }
    }
    r.passed=true
  }catch(e){
    r.failure=e.stack.slice(-2200)
    throw e
  }finally{r.ended=stamp();record()}
}
export function audit(tag){
  const out=evidence(tag)
  const f=join(out,'run.json'),r=json(f)
  assert(r.tag===tag&&r.passed&&r.ended>r.started)
  replay(r.source)
  const t=options(r.test.mode)
  assert.deepEqual(r.test,t)
  const file=join(evidence(r.old.group),'run.json'),b=json(file)
  assert.equal(r.old.sha,digest(file))
  assert(b.passed&&b.ended<r.started)
  assert.equal(b.input.vessel.archive,r.input.archive)
  assert.equal(json(join(artifacts,'packages/manifest.json')).framework.sha256,r.input.archive)
  assert.deepEqual(b.input.vessel.inputs,r.input.inputs)
  assert.deepEqual(r.machine.sdk,b.machine.sdk)
  const old=b.builds.filter(v=>v.id==='vessel')
  assert.equal(old.length,r.old.samples)
  const covered=[],base=[],series={}
  for(const {index,phase,ms,log,executable,view} of old){
    const fn=name(index,'original',phase)
    covered.push(fn.slice(9))
    const message=text(join(out,fn))
    assert.equal(hash(message),log)
    const inside=parse(message)
    assert(inside>0&&ms>inside)
    const x=series[phase]??={app:executable.sha256,view}
    assert.equal(x.app,executable.sha256)
    assert.equal(x.view,view)
    base.push({index,phase,ms,inside,extra:round(ms-inside)})
  }
  const app=series.clean.app
  assert.equal(series.repeat.app,app)
  assert.equal(series.restore.app,app)
  assert.notEqual(series.edit.app,app)
  let k=0,last=r.started
  for(let i=0;i<t.rounds;i++)for(const id of order(Object.keys(programs),i))for(const phase of phases){
    const x=r.blocks[k++]
    assert.deepEqual([x.i,x.id,x.phase,x.log,x.command],[i,id,phase,name(i,id,phase),programs[id]])
    assert(x.before.at>=last&&x.after.at>x.before.at)
    last=x.after.at
    assert.equal(x.busy,utilization(x.before,x.after))
    assert.equal(x.sha256,series[phase].app)
    assert.equal(x.view,series[phase].view)
    const body=text(join(out,x.log))
    assert.equal(hash(body),x.sha)
    covered.push(x.log.slice(9))
    assert.equal(x.inside,parse(body))
    assert(x.inside>0&&x.inside<x.printed&&x.first>0&&x.first<=x.printed&&x.ms>=x.printed&&x.ms>=x.exit&&x.exit>0)
  }
  assert(last<=r.ended&&r.blocks.length===k)
  assert.deepEqual(covered.sort(),files(join(out,'commands')))
  const rows=phases.map(phase=>{
    const data=id=>(id==='original'?base:r.blocks).filter(b=>b.phase===phase&&(id==='original'||b.id===id))
    const sample=id=>{
      const rows=data(id)
      const dist=fn=>spread(rows.map(fn))
      return {wall:dist(b=>b.ms),inside:dist(b=>b.inside),extra:dist(b=>round(b.ms-b.inside)),
        ...id==='original'?{}:{pre:dist(b=>round(b.printed-b.inside)),post:dist(b=>round(b.ms-b.printed)),first:dist(b=>b.first)}}
    }
    const pairs=data('npm').map((b,i)=>round(b.ms-data('direct')[i].ms))
    return {phase,original:sample('original'),npm:sample('npm'),direct:sample('direct'),
      win:pairs.filter(n=>n>0).length,pairedMsSaved:spread(pairs)}
  })
  return {tag,run:digest(f),original:r.old,executable:app,test:t,rows,busy:spread(r.blocks.map(b=>b.busy))}
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode,group]=process.argv.slice(2)
  if(!['--score','--check'].includes(mode))await measure(tag,mode,group)
  const r=audit(tag),f=join(evidence(tag),'summary.json')
  if(mode!=='--check')save(f,print(r))
  assert.deepEqual(r,json(f))
  console.table(r.rows.map(b=>({phase:b.phase,npm:b.npm.wall.median,direct:b.direct.wall.median,pre:b.npm.pre.median,
    inside:b.npm.inside.median,post:b.npm.post.median,win:b.win,pair:b.pairedMsSaved.median})))
}
