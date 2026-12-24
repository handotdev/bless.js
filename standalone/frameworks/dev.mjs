// Cold dev server to verified SSR, first interactive click, then stateful
// edits. Import the archived browser stopwatch into private fixture copies.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFileSync,rmSync} from 'node:fs'
import {createServer,connect} from 'node:net'
import {setTimeout as wait} from 'node:timers/promises'
import {openBrowser} from '../../bench/browser.mjs'
import {spread} from '../../bench/report.mjs'
import {stats,round} from '../../bench/http.mjs'
import {order} from '../../bench/options.mjs'
import {area,environment,node} from './setup.mjs'
import {appName,generateVessel,cli} from './vessel.mjs'
import {generateControl,cleanControl,peers} from './projects.mjs'
import {installRefresh} from '../bench/refresh-input.mjs'
import {evidence,saveRecord,provenance,counters,utilization} from './collect.mjs'
import {root,make,label,json,replay,digest,path,hash,text,print,stamp,save} from '../vessel/shared.mjs'

const config=mode=>{
  const [rounds,edits,pages,arms]={
    smoke:[1,3,100],screen:[3,10,100],study:[12,10,100],
    focused:[8,12,100,['vessel','prior','node','next']],
    large:[6,10,1000,['vessel','node','prior']],
    peers:[1,3,100,['router','start','next']],
    internal:[2,5,100,['vessel','prior','node']]
  }[mode]
  return {mode,rounds,edits,pages,arms:arms??['vessel','next','router','start','node','prior']}
}
const group=id=>id==='node'?'vessel':id
const adapter=id=>id==='prior'||id==='vessel'?'blood':id==='node'?'node':'next'
const devArgs=(id,port)=>{
  const common=['--host','127.0.0.1','--port',String(port)]
  const command=id==='router'?['node_modules/@react-router/dev/bin.cjs','dev',...common,'--strictPort']:
    id==='start'?['node_modules/vite/bin/vite.js','dev',...common,'--strictPort']:
    id==='next'?['node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port',String(port)]:
    [id==='prior'?'node_modules/blessjs/bin/bless.mjs':cli,'dev',...common,...id==='node'?['--engine','node']:[]]
  return ['node',...command]
}
const alive=new Set()
function kill(child,signal){
  if(!child.pid)return
  try{process.kill(-child.pid,signal)}
  catch(e){if(e.code!=='ESRCH')throw e}
}
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>{
  for(const c of alive)kill(c,'SIGTERM')
  setTimeout(()=>{for(const c of alive)kill(c,'SIGKILL');process.exit(1)},5500)
})
async function free(){
  const server=createServer()
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const {port}=server.address()
  await new Promise(resolve=>server.close(resolve))
  return port
}
const ready=port=>new Promise(resolve=>{
  const s=connect(port,'127.0.0.1')
  const done=ok=>{s.destroy();resolve(ok)}
  s.once('connect',()=>done(true))
  s.once('error',()=>done(false))
  s.setTimeout(100,()=>done(false))
})
async function withDev(dir,home,id,fn){
  const port=await free()
  const argv=devArgs(id,port)
  const env={...environment(home),npm_config_offline:'true',NODE_ENV:'development'}
  const start=performance.now()
  const child=spawn(node,argv.slice(1),{cwd:dir,env,detached:true,stdio:['ignore','pipe','pipe']})
  let log='',exit,problem,value
  alive.add(child)
  const read=chunk=>{log=(log+chunk).slice(-7500)}
  child.stdout.on('data',read)
  child.stderr.on('data',read)
  const closed=new Promise(resolve=>{
    child.once('error',e=>read(e.message))
    child.once('close',(code,signal)=>{alive.delete(child);exit={code,signal};resolve(exit)})
  })
  try{
    // A Vite port-availability probe can briefly accept TCP before the
    // actual server starts. Require the same printed URL and live socket
    // in every arm. The browser still sends the first HTTP request.
    const url='http://127.0.0.1:'+port
    while(!log.includes(url)||!await ready(port)){
      if(exit||performance.now()-start>75000)throw Error('Dev server did not become ready')
      await wait(2)
    }
    const announced=log.slice(-1200).replaceAll(dir,'<app>').replaceAll(root,'<root>')
    value=await fn({url,engine:adapter(id),start,argv,port,readyMs:round(performance.now()-start)})
    value.announced=announced
    value.log=log.slice(-1300).replaceAll(dir,'<app>').replaceAll(root,'<root>')
    if(exit)throw Error('Server terminated during the test')
  }catch(e){problem=Error(id+' · '+e.message+'\n'+log,{cause:e})}
  finally{
    if(!exit)child.kill('SIGTERM')
    const timeout=setTimeout(()=>kill(child,'SIGKILL'),10000)
    const result=await closed
    clearTimeout(timeout)
    if(result.signal==='SIGKILL'&&!problem)problem=Error(id+' failed to shut down')
  }
  if(problem)throw problem
  return value
}
// Keep the exact two-animation-frame observer, initial hydration and
// CSS checks. Only module resolution changes with the driver location.
function stopwatch(){
  const source=text(join(root,'bench/browser.mjs'))
  return source.replaceAll('from "./','from "../../../../bench/')+'\nexport {edit,firstPage,search}\n'
}
function prepare(r,base){
  const all={}
  for(const id of new Set(r.test.arms.map(group))){
    const here=make(join(base,id))
    const dir=join(here,appName)
    let input=peers.includes(id)?generateControl(id,dir,r.test.pages):generateVessel(r.pack,here,r.test.pages)
    const view=join(dir,id==='start'?'src':'app','view.tsx')
    if(id==='prior'){
      const before=installRefresh('baseline',dir)
      for(const file of Object.keys(input.inputs)){
        const f=join(dir,'app',file)
        const body=text(f)
        if(body.includes('"vesseljs"'))writeFileSync(f,body.replaceAll('"vesseljs"','"blessjs"'))
        input.inputs[file]=digest(f)
      }
      input={...input,id,baseline:before,edit:digest(view)}
      assert.equal(before.tracked,digest(join(root,'standalone/evidence/baseline/preserve.patch')))
      assert.equal(before.bootstrap,digest(join(root,'standalone/evidence/baseline/preserve-dev-deps.mjs')))
    }
    assert.equal(input.edit,digest(view))
    assert.equal(input.source.pages,r.test.pages)
    assert(text(view).includes('<h1>Listening room</h1>'))
    assert.equal(digest(join(dir,id==='start'?'src':'app','style.css')),digest(join(root,'bench/shared/style.css')))
    r.inputs[id]=input
    all[id]={dir,view,home:make(join(here,'home'))}
  }
  return all
}

async function trial(browser,driver,{dir,home,view},arm,edits){
  const id=group(arm)
  if(peers.includes(id))cleanControl(id,dir)
  else rmSync(join(dir,id==='prior'?'.bless':'.vessel'),{recursive:true,force:true})
  const tab=await driver.newPage(browser)
  const original=text(view),logs=[]
  tab.page.on('request',r=>{if(r.resourceType()==='document')logs.push(new URL(r.url()).pathname)})
  try{
    return await withDev(dir,home,arm,async s=>{
      const first=await driver.firstPage(tab,s,'/records/blue-hour','blue-hour',s.start)
      await driver.search(tab.page)
      const identity=await tab.page.evaluate(()=>window.__devStudy=crypto.randomUUID())
      await tab.page.waitForTimeout(350)
      const samples=[]
      for(let i=1;i<=edits;i++){
        const start=counters()
        const elapsed=await driver.edit(tab.page,view,original,first.button,i)
        const end=counters()
        samples.push({i,elapsed,start,end})
        await tab.page.waitForTimeout(120)
      }
      assert.deepEqual(logs,['/records/blue-hour'])
      assert.equal(identity,await tab.page.evaluate(()=>window.__devStudy))
      assert.deepEqual(tab.errors,[])
      return {arm,argv:s.argv,port:s.port,ready:s.readyMs,html:first.verifiedMs,click:first.interactiveMs,
        serial:first.serial,style:first.textAndStyle,button:first.button,samples,documents:logs}
    })
  }finally{
    if(text(view)!==original)writeFileSync(view,original)
    await tab.context.close()
  }
}

async function collect(tag,pack,mode){
  const out=make(evidence(tag)),base=make(join(area,label(tag)))
  const r={tag,pack,test:config(mode),started:stamp(),...provenance(),inputs:{},rows:[],passed:false}
  for(const file of [import.meta.filename,join(root,'standalone/bench/refresh-input.mjs')])r.source[path(file)]=digest(file)
  const stopwatchFile=save(join(base,'stopwatch.mjs'),stopwatch())
  r.browserDriver=digest(stopwatchFile)
  let browser
  try{
    const scratch=await import(pathToFileURL(stopwatchFile))
    const apps=prepare(r,base)
    saveRecord(out,r)
    browser=await openBrowser()
    r.chrome=browser.version()
    for(let index=0;index<r.test.rounds;index++)for(const arm of order(r.test.arms,index)){
      const start=counters()
      console.log('starting',arm,index+1)
      const row=await trial(browser,scratch,apps[group(arm)],arm,r.test.edits)
      console.log(arm,index+1,Math.round(row.click),spread(row.samples.map(s=>s.elapsed)).median)
      r.rows.push({...row,index,start,end:counters()})
      saveRecord(out,r)
    }
    r.passed=true
  }catch(e){r.failure=e.message.replaceAll(root,'<root>').slice(-3000);throw e}
  finally{
    await browser?.close()
    r.ended=stamp()
    saveRecord(out,r)
  }
}

function audit(tag){
  const file=join(evidence(tag),'run.json')
  const r=json(file)
  assert.equal(r.tag,tag)
  assert(r.passed)
  const t=config(r.test.mode)
  assert.deepEqual(t,r.test)
  const sources={...r.source}
  const driver=path(import.meta.filename)
  const historical=sources[driver]===digest(join(root,'standalone/evidence/vessel/sources/dev-smoke-01/dev.mjs.txt'))
  if(historical)delete sources[driver]
  else assert.equal(sources[driver],digest(import.meta.filename))
  replay(sources)
  assert.equal(r.browserDriver,hash(stopwatch()))
  assert.equal(r.rows.length,t.arms.length*t.rounds)
  const ids=new Set()
  let n=0
  for(let i=0;i<t.rounds;i++)for(const arm of order(t.arms,i)){
    const b=r.rows[n++]
    assert.deepEqual([b.arm,b.index],[arm,i])
    assert.deepEqual(b.argv,devArgs(arm,b.port))
    if(!historical)assert(b.announced.includes('http://127.0.0.1:'+b.port))
    assert.deepEqual(b.style,r.rows[0].style)
    assert.deepEqual(b.documents,['/records/blue-hour'])
    assert.match(b.button,/^Picks [1-9]/)
    assert(b.click>b.ready&&b.html>b.ready)
    assert(!ids.has(b.serial))
    ids.add(b.serial)
    assert.equal(b.samples.length,t.edits)
    for(const [pos,s] of b.samples.entries())assert(s.i===pos+1&&s.elapsed>0&&s.elapsed<12000)
  }
  if(t.arms.includes('prior')){
    assert.equal(r.inputs.prior.baseline.tracked,digest(join(root,'standalone/evidence/baseline/preserve.patch')))
    assert.equal(r.inputs.prior.baseline.bootstrap,digest(join(root,'standalone/evidence/baseline/preserve-dev-deps.mjs')))
  }
  const rows=[]
  for(const arm of t.arms){
    const group=r.rows.filter(b=>b.arm===arm)
    const times=group.flatMap(b=>b.samples.map(s=>s.elapsed))
    rows.push({arm,edits:times.length,latency:stats(times),timings:spread(times),
      medians:group.map(b=>spread(b.samples.map(s=>s.elapsed)).median),
      ready:spread(group.map(b=>b.ready)),html:spread(group.map(b=>b.html)),click:spread(group.map(b=>b.click)),
      busy:spread(group.map(b=>utilization(b.start,b.end)))})
  }
  const main=rows.find(r=>r.arm==='vessel')
  const matches=main?rows.filter(r=>r!==main).map(b=>{
    const delta=main.medians.map((v,i)=>round(v-b.medians[i]))
    return {control:b.arm,difference:spread(delta),wins:delta.filter(v=>v<0).length}
  }):[]
  return {tag,pack:r.pack,source:digest(file),test:t,chrome:r.chrome,edits:rows.reduce((n,b)=>n+b.edits,0),rows,matches}
}
if(process.argv[1]===import.meta.filename){
  const [tag,pack,mode='smoke']=process.argv.slice(2)
  if(!['--check','--score'].includes(pack))await collect(tag,pack,mode)
  const data=audit(tag)
  const summary=join(evidence(tag),'summary.json')
  if(pack==='--check')assert.deepEqual(json(summary),data)
  else save(summary,print(data))
  console.log('Verified',data.edits,'state-preserving repaints')
  console.table(data.rows.map(b=>[b.arm,b.timings.median,b.latency.p95,b.html.median,b.click.median]))
}

// Share the exact same page checks and stopwatch with private SDK trials.
export {stopwatch,trial,withDev}
