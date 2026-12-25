// Local, serial production browser rerun. No network installs. Use npm archive pinned by the launch study.
// Usage: node browser.mjs [/path/to/new-results.json] [--pilot]
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync,readFileSync,writeFileSync,renameSync,rmSync,cpSync,copyFileSync,mkdtempSync,mkdirSync,symlinkSync,constants,statfsSync } from 'node:fs'
import { cpus,release,loadavg,totalmem } from 'node:os'
import { resolve,join } from 'node:path'
import { gzipSync } from 'node:zlib'

const root=resolve(process.env.VESSEL_ROOT??process.cwd())
const old=resolve(process.env.VESSEL_BENCH_ROOT??root)
const lab=join(old,'.work/standalone/frameworks'), bench=join(lab,'vessel-production-01')
const seed=resolve(process.env.VESSEL_INPUT??join(root,'.work/launch-verify'))
const here=seed
const json=f=>JSON.parse(readFileSync(f,'utf8'))
const hash=(f,algo='sha256',format='hex')=>createHash(algo).update(readFileSync(f)).digest(format)
const time=()=>new Date().toISOString()
const cp={recursive:true,verbatimSymlinks:true,mode:constants.COPYFILE_FICLONE}
const {runServer}=await import(join(old,'standalone/frameworks/server.mjs'))
const {inventory}=await import(join(old,'standalone/frameworks/projects.mjs'))
const {node,environment}=await import(join(old,'standalone/frameworks/setup.mjs'))
const {validate}=await import(join(root,'bench/http.mjs'))
const {openBrowser,newPage}=await import(join(root,'bench/browser.mjs'))
const args=process.argv.slice(2)
const pilot=args.includes('--pilot')
const file=resolve(args.find(a=>!a.startsWith('--'))??join(here,pilot?'pilot.json':'results.json'))
assert(!existsSync(file)&&!existsSync(file+'.part'),'Use a new output file')
const arms=['vessel','blood','next','pages','start','router-node']
const base=[0,1,5,2,4,3]
const order=Array.from({length:pilot?1:12},(_,i)=>base.map(k=>arms[(k+(i<6?i:11-i))%6]))
const slug='blue-hour',route='/records/'+slug, seen=new Set()
const report={started:time(),complete:false,pilot,route,arms,order,
  method:{
    launch:'One fresh production process per cell, six arms serially. Every arm occupies every slot twice in 12 rounds and every directed adjacent pair occurs twice within rounds. The one-round pilot is excluded.',
    controls:'100-page Listening Room production builds. Reuse archived Next App Router, Next Pages Router, TanStack Start and React Router Node. Rebuild Vessel with the launch npm package. Both Vessel configurations serve the same fixture.',
    serverWarmup:'Eight verified dynamic GET requests followed by one unmeasured fresh Chrome context loading all page assets and completing an interaction. Time starts after warmup in a second new context on the same server.',
    browser:'Single headless installed Chrome, isolated incognito context per load, 1024x900, no throttling, IPv4 loopback HTTP, identity encoding. No connection or asset reuse between contexts.',
    firstClickMs:'Navigation start to DOM observation of the first Picks counter increment. Native button.click() is retried once per animation frame after SSR has all 12 rows. This synthetic application-ready probe excludes launch, is frame-sensitive, and measures neither user input latency nor physical paint.',
    jsBytes:'External JavaScript response body bytes over identity encoding. Excludes headers, HTML, inline scripts and framing. Per-file gzip level 6 is an offline estimate only. Total initial body bytes include HTML, styles, scripts and any other tracked initial resources. Capture before search, after network idle.',
    correctness:'Check fresh UUIDs, all ordered tracks, unchanged UUID after hydration, clickable counter, styles, correct search result and no page or hydration errors.',
    summaries:'Medians across paired rounds. wins counts lower values, ties separate. Exact paired sign p-values exclude ties. Descriptive, without multiplicity adjustment.'
  },host:{platform:process.platform,arch:process.arch,kernel:release(),cpu:cpus()[0]?.model,threads:cpus().length,memoryBytes:totalmem(),driver:process.version},
  sources:{scriptHash:hash(import.meta.filename),browserHarness:hash(join(root,'bench/browser.mjs')),serverHarness:hash(join(old,'standalone/frameworks/server.mjs')),oracle:hash(join(root,'bench/http.mjs'))},
  builds:{},trials:[]}
const save=()=>{writeFileSync(file+'.part',JSON.stringify(report,null,2)+'\n');renameSync(file+'.part',file)}
const scratch=mkdtempSync(join(here,'scratch-'))
const home=join(scratch,'home')
const cleanup=()=>rmSync(scratch,{force:true,recursive:true,maxRetries:2})
process.once('exit',cleanup)
mkdirSync(home)
let browser,visual

function build() {
  const app=join(scratch,'listening-room'),cli='node_modules/vessel-react/bin/vessel.mjs'
  const archive=join(seed,'alpha6/vessel-react.tgz'),pin=json(join(seed,'alpha6/vessel-react.json'))
  const lock=json(join(seed,'input/apps/vessel/package-lock.json')).packages
  assert.equal(pin.version,'0.2.0-alpha.6')
  assert.equal(pin.integrity,lock['node_modules/vessel-react'].integrity)
  assert.equal('sha512-'+hash(archive,'sha512','base64'),pin.integrity)
  cpSync(join(seed,'input/apps/vessel'),app,cp)
  if(!existsSync(join(app,'public/favicon.ico')))copyFileSync(join(bench,'listening-room/public/favicon.ico'),join(app,'public/favicon.ico'))
  const ok=(s,v)=>!s||(!s.includes('!'+v)&&(s.includes(v)||s.every(t=>t.startsWith('!'))))
  const versions={}
  for(const [key,d] of Object.entries(lock)){
    if(!key||key==='node_modules/vessel-react'||!ok(d.os,process.platform)||!ok(d.cpu,process.arch))continue
    assert(key.startsWith('node_modules/')&&!key.split('/').includes('..'))
    if(!key.includes('/node_modules/'))cpSync(join(root,key),join(app,key),cp)
    versions[key]=json(join(app,key,'package.json')).version
    assert.equal(versions[key],d.version,key)
  }
  const sdk=join(app,'node_modules/vessel-react')
  mkdirSync(sdk)
  execFileSync('/usr/bin/tar',['-xzf',archive,'-C',sdk,'--strip-components','1','--exclude','package/bin/standalone/linux-*','--exclude','package/bin/vessel-linux-*'])
  assert.equal(json(join(sdk,'package.json')).version,pin.version)
  const env={...environment(home),CI:'1',NODE_ENV:'production',npm_config_offline:'true'}
  const host=json(join(sdk,'bin/standalone/darwin-arm64/host.json'))
  const build=(...opts)=>execFileSync(node,[cli,'build',...opts],{cwd:app,env,timeout:90000,encoding:'utf8'}).trim()
  const standaloneLog=build('--standalone')
  const info=json(join(app,'.vessel/build/standalone.json'))
  const exe=join(app,'dist/listening-room')
  assert.equal(info.hostSha256,host.sha256)
  assert.equal(info.routes,101)
  const defaultLog=build()
  assert.equal(hash(exe),info.sha256)
  report.builds.vessel={pin,hostVersion:host.version,hostSha256:host.sha256,executable:info.sha256,blood:info.blood,js:info.js,routes:info.routes,standaloneLog,defaultLog,lock:hash(join(app,'package-lock.json')),versions}
  const apps={vessel:{id:'vessel',dir:app,exe,home},blood:{id:'blood',dir:app,cli,home}}
  const history=tag=>json(join(old,'standalone/evidence/bench',tag,'run.json'))
  const production=history('vessel-production-01'),pages=history('vessel-pages-01')
  const pinned=json(join(lab,'next.json')).toolchain
  assert.equal(hash(node),pinned.node)
  report.host.serverNode=pinned.version
  report.host.nodeSha256=pinned.node
  for(const [key,id,out,pkg] of [
    ['next','next','.next','next'],['pages','next','.next','next'],['start','start','.output','@tanstack/react-start'],['router-node','router','build','react-router']
  ]){
    const source=join(key==='pages'?join(lab,'vessel-pages-01'):bench,id)
    const dir=join(scratch,key)
    mkdirSync(dir)
    for(const f of [out,'public','package.json',...(id==='next'?['next.config.mjs']:id==='router'?['router-node.mjs']:[])]){
      cpSync(join(source,f),join(dir,f),cp)
    }
    symlinkSync(join(source,'node_modules'),join(dir,'node_modules'),'dir')
    const recorded=key==='pages'?pages.next:production.inventory[id]
    const fresh=inventory(dir,id)
    assert.deepEqual(fresh,recorded,key+' output differs from the original benchmark build')
    const version=json(join(dir,'node_modules',pkg,'package.json')).version
    const row=key==='pages'?pages.apps.next:production.input[id]
    assert.equal(version,row.versions[pkg])
    const src=id==='start'?'src':'app'
    for(const name of ['catalog.server.ts','style.css'])assert.equal(hash(join(app,'app',name)),hash(join(source,src,name)))
    report.builds[key]={name:pkg,version,react:row.versions.react,compiledReact:row.compiledReact,inventory:fresh}
    apps[key]={id:key==='router-node'?key:id,dir,home}
  }
  return apps
}

// This observer runs inside the document, before any app script. No automation round-trip enters its clock.
function installProbe(slug){
  if(location.protocol!=='http:')return
  window.__firstWorkingClick=new Promise(resolve=>{
    const attempts=[]
    let done=false
    const observe=()=>{
      if(done||!attempts.length)return
      const main=document.querySelector('main')
      const label=main?.querySelector('button')?.textContent
      if(!/^Picks [1-9]/.test(label??''))return
      const firstClickMs=performance.now()
      done=true
      observer.disconnect()
      resolve({firstClickMs,attempts,serial:main.dataset.serial,label})
    }
    const observer=new MutationObserver(observe)
    observer.observe(document,{subtree:true,characterData:true,childList:true})
    const retry=()=>{
      if(done)return
      if(performance.now()>12000){done=true;observer.disconnect();resolve({failure:'No increment within 12 seconds',attempts});return}
      const main=document.querySelector('main')
      if(main?.dataset.record===slug&&main.querySelectorAll('li').length===12){
        const button=main.querySelector('button')
        if(button?.textContent==='Picks 0'){attempts.push(performance.now());button.click()}
        observe()
      }
      if(!done)requestAnimationFrame(retry)
    }
    requestAnimationFrame(retry)
  })
}
function check(s,status,headers,body){
  return validate({status,headers,body},{engine:s.engine,workload:'ssr',slug,seen})
}
const gzip=b=>gzipSync(b,{level:6}).length
async function visit(s,measured){
  const {context,page,errors,responses}=await newPage(browser)
  try{
    page.setDefaultTimeout(12000)
    await page.addInitScript(installProbe,slug)
    const response=await page.goto(s.url+route,{waitUntil:'commit',timeout:20000})
    await page.waitForFunction(()=>!!window.__firstWorkingClick)
    const [click,html]=await Promise.all([page.evaluate(()=>window.__firstWorkingClick),response.body()])
    assert.ok(click&&!click.failure,JSON.stringify(click))
    const serial=check(s,response.status(),response.headers(),html.toString())
    assert.equal(click.serial,serial)
    await page.waitForLoadState('load')
    if(!measured){assert.deepEqual(errors,[]);return serial}
    await page.waitForLoadState('networkidle')
    const detail=await page.evaluate(()=>{
      const main=document.querySelector('main'),style=s=>getComputedStyle(document.querySelector(s))
      const n=performance.getEntriesByType('navigation')[0]
      const inline=[...document.scripts].filter(s=>!s.src&&(!s.type||/(java|ecma)script|module/.test(s.type))).map(s=>s.textContent)
      return {ttfbMs:n.responseStart,htmlEndMs:n.responseEnd,domContentLoadedMs:n.domContentLoadedEventEnd,
        fcpMs:performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null,
        inlineBytes:inline.reduce((sum,text)=>sum+new TextEncoder().encode(text).length,0),
        visual:{text:main.innerText.replace(main.dataset.serial,'<uuid>').replace(/Picks \d+/,'Picks <count>'),
          header:document.querySelector('header').innerText,font:style('h1').font,paper:style('body').backgroundColor,button:style('button').backgroundColor}}
    })
    assert.equal(detail.visual.paper,'rgb(250, 246, 236)')
    assert.equal(detail.visual.button,'rgb(172, 34, 21)')
    assert.equal(detail.visual.header,'FREQUENCY FM')
    if(!visual){visual=detail.visual;report.appearance=visual}
    assert.deepEqual(detail.visual,visual)
    delete detail.visual
    const resources=[]
    for(const item of responses.slice()){
      const kind=item.request().resourceType(),h=item.headers(),path=new URL(item.url()).pathname
      assert.equal(new URL(item.url()).origin,s.url)
      assert.equal(item.status(),200,path)
      assert.equal(h['content-encoding']??'identity','identity',path)
      const js=kind==='script'||/(?:java|ecma)script/.test(h['content-type']??'')
      const body=await item.body()
      resources.push({path,kind,js,bytes:body.length,gzip:gzip(body)})
    }
    const js=resources.filter(r=>r.js)
    assert(js.length>0)
    assert.equal(resources.filter(r=>r.kind==='document').length,1)
    const sum=(rows,key)=>rows.reduce((s,r)=>s+r[key],0)
    await page.getByRole('textbox',{name:'Search'}).fill('blue')
    await page.waitForFunction(()=>document.querySelectorAll('li').length===1)
    assert.equal(await page.locator('li').textContent(),'Blue Hour')
    assert.deepEqual(errors,[])
    return {...click,...detail,jsBytes:sum(js,'bytes'),jsGzipBytes:sum(js,'gzip'),htmlBytes:html.length,totalBytes:sum(resources,'bytes'),resources}
  }finally{await context.close()}
}
async function cell(app,key,index,slot){
  const started=time()
  return runServer(app,async s=>{
    const warmSerials=[]
    for(let n=0;n<8;n++){
      const r=await fetch(s.url+route,{headers:{'accept-encoding':'identity','connection':'close'},signal:AbortSignal.timeout(12000)})
      warmSerials.push(check(s,r.status,Object.fromEntries(r.headers),await r.text()))
    }
    const chromeWarmup=await visit(s,false)
    const result=await visit(s,true)
    return {arm:key,index,slot,started,finished:time(),pid:s.pid,argv:s.argv,serverReadyMs:s.readyMs,warmSerials,chromeWarmup,...result}
  })
}
const median=a=>{const v=[...a].sort((x,y)=>x-y),k=Math.floor(v.length/2);return v.length%2?v[k]:(v[k-1]+v[k])/2}
function signP(w,l){
  const n=w+l,k=Math.min(w,l)
  let coeff=1,sum=1
  for(let j=1;j<=k;j++){coeff=coeff*(n-j+1)/j;sum+=coeff}
  return Math.min(1,2*sum/2**n)
}
function summarize(){
  const rows=Object.fromEntries(arms.map(key=>[key,report.trials.filter(t=>t.arm===key)]))
  report.medians={}
  for(const [key,v] of Object.entries(rows)){
    assert.equal(v.length,order.length)
    report.medians[key]=Object.fromEntries(['firstClickMs','ttfbMs','htmlEndMs','fcpMs','jsBytes','jsGzipBytes','htmlBytes','inlineBytes','totalBytes','serverReadyMs'].map(metric=>{
      const all=v.map(t=>t[metric])
      return [metric,all.every(Number.isFinite)?median(all):null]
    }))
  }
  report.paired=[]
  for(const key of ['vessel','blood'])for(const peer of arms.filter(k=>k!==key)){
    const d=rows[key].map((r,i)=>r.firstClickMs-rows[peer][i].firstClickMs)
    const w=d.filter(x=>x<0).length,l=d.filter(x=>x>0).length
    report.paired.push({arm:key,peer,wins:w,ties:d.length-w-l,losses:l,medianDifferenceMs:median(d),signP:signP(w,l)})
  }
}
try {
  const z=statfsSync(here)
  assert(z.bavail*z.bsize>210*1024*1024,'Too little temporary space')
  save()
  const apps=build()
  browser=await openBrowser()
  report.host.chrome=browser.version()
  report.measuredFrom=time()
  for(const [index,keys] of order.entries()){
    for(const [slot,key] of keys.entries()){
      report.current={index,slot,key,load:loadavg(),at:time()}
      save()
      const row=await cell(apps[key],key,index,slot)
      report.trials.push(row)
      console.log(index+1,key,row.firstClickMs.toFixed(1)+'ms',row.jsBytes+'B')
    }
    save()
  }
  assert.equal(seen.size,order.length*arms.length*10)
  summarize()
  report.complete=true
  delete report.current
  console.table(report.medians)
  console.table(report.paired)
}catch(e){
  report.error=[e,e.cause].filter(Boolean).map(x=>x.stack??String(x))
  throw e
}finally{
  report.finished=time()
  save()
  console.log(file)
  if(browser)await browser.close()
  cleanup()
  process.removeListener('exit',cleanup)
}
