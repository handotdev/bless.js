// Exercise the local archive in a new directory with no workspace ancestors.
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {realpathSync,mkdtempSync,existsSync,writeFileSync,renameSync,readFileSync,symlinkSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {execFileSync,spawnSync} from 'node:child_process'
import {serve,watchErrors} from '../../tests/support.mjs'
import {openBrowser} from '../../bench/browser.mjs'
import {runServer} from '../frameworks/server.mjs'
import {area,version,evidence,label,stamp,make,text,json,digest,file,print,save,engine} from './shared.mjs'
import {inspectPack,packageEnv,bundles} from './pack.mjs'
import {create} from './create.mjs'
const name='hello-vessel'
const root=realpathSync(tmpdir())
const [tag,run]=process.argv.slice(2)
const resultDir=make(join(evidence,'starter',label(tag)))
const audit={tag,run,driver:digest(import.meta.filename),started:stamp(),passed:false,proof:[]}
const devdir=mkdtempSync(join(root,'vessel-try-'))
const app=join(devdir,name)
const work=make(join(area,'starter',tag))
const home=make(join(devdir,'home'))
const env=packageEnv(home)
const bin=join(app,'node_modules/vesseljs/bin/vessel.mjs')
const exe=join(app,'dist',name)
const pageSrc=join(app,'app/page.tsx')
const command=(program,...args)=>execFileSync(program,args,{cwd:app,env,encoding:'utf8',
  stdio:['ignore','pipe','pipe'],maxBuffer:6<<20,timeout:120000})
function log(step,proof={}){
  audit.proof.push({step,at:stamp(),...proof})
  writeFileSync(join(resultDir,'run.json'),print(audit))
  console.log(step)
}
const route=`import { Link, type LoadContext, type PageProps } from "vesseljs"
import { useState } from "react"
export async function load({ params }: LoadContext<"name">) {
  return { name:params.name, visit: crypto.randomUUID() }
}
export default function Greet({ data }:PageProps<typeof load>) {
  const [stars,setStars]=useState(0)
  return <main><h1>{data.name}</h1><output>{data.visit}</output>
    <button onClick={()=>setStars(n=>n+1)}>Stars {stars}</button><Link href="/">Home</Link></main>
}
`
let browser
try{
  const manifest=inspectPack(run)
  audit.archive=manifest.framework.sha256
  audit.generator=manifest.generator.sha256
  for(let d=dirname(app);;d=dirname(d)){
    assert(!existsSync(join(d,'node_modules')),d)
    if(d===dirname(d))break
  }
  const t0=performance.now()
  assert.equal(create(bundles(run),[name,'--offline'],{cwd:devdir}),0)
  assert.equal(digest(join(app,'vendor/vesseljs.tgz')),audit.archive)
  assert.equal(command(process.execPath,bin,'--version').trim(),version)
  const help=command(process.execPath,bin,'--help')
  for(const part of ['Vessel','vessel dev','vessel build --standalone','vessel explain'])assert(help.includes(part))
  assert(!/bless/i.test(help))
  const pkg=json(join(app,'package.json'))
  assert.equal(pkg.dependencies.vesseljs,'file:vendor/vesseljs.tgz')
  assert(text(join(app,'.gitignore')).includes('.vessel/'))
  assert.equal(realpathSync(join(app,'node_modules/.bin/vessel')),bin)
  for(const f of ['README.md','app/page.tsx','tsconfig.json','package.json','package-lock.json']){
    assert(!/bless/i.test(text(join(app,f))),f)
  }
  log('Offline starter', {installMs:performance.now()-t0,lock:digest(join(app,'package-lock.json'))})
  function build(){
    const result=command('npm','run','build','--','--standalone')
    assert(result.includes('Vessel')&&result.includes(engine)&&result.includes('Run ./dist/'+name))
    const report=json(join(app,'.vessel/build/standalone.json'))
    assert.equal(report.framework,'Vessel')
    assert.equal(report.sha256,digest(exe))
    assert.equal(report.hostSha256,manifest.hosts['darwin-arm64'].sha256)
    return report
  }
  const first=build()
  const built=performance.now()
  assert.equal(command(exe,'--version').trim(),'Vessel standalone '+version+' / Blood 0.0.19 / '+engine)
  const info=JSON.parse(command(exe,'--inspect'))
  assert.equal(info.build,first.build)
  const notices=command(exe,'--licenses')
  for(const phrase of ['V8','Blood','React','Temporal','Rust','SQLite','curl','Mbed TLS'])assert(notices.toLowerCase().includes(phrase.toLowerCase()),phrase)
  const position=readFileSync(exe).indexOf('BLESS-SINGLE-EXECUTABLE!')
  assert(position>0)
  log('Real Blood + V8 executable',{...file(exe),position,buildMs:first.totalMs,creationMs:built-t0})
  browser=await openBrowser()
  const checkView=async(s,width,fresh=false)=>{
    const p=await browser.newPage({viewport:{width,height:width===1360?830:860},reducedMotion:'reduce'})
    try{
      const errors=watchErrors(p)
      const documents=[]
      p.on('request',r=>{if(r.resourceType()==='document')documents.push(r.url())})
      const response=await p.goto(s.url,{waitUntil:'load'})
      assert.equal(response.status(),200)
      const html=await response.text()
      assert(html.includes('Vessel')&&!html.includes('Hello, world. · Bless'))
      await p.locator('html[data-bless-ready]').waitFor()
      assert.equal(await p.title(),'Hello, world. · Vessel')
      assert.equal(await p.locator('header').innerText(),'Vessel')
      await p.evaluate(()=>document.fonts.ready)
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      if(fresh)await p.screenshot({path:join(work,'starter-'+width+'.png'),fullPage:true})
      const b=p.getByRole('button',{name:/Add a star/})
      await b.click()
      await b.click()
      await p.waitForFunction(()=>document.querySelector('button span').textContent.endsWith('2'))
      return {p,errors,documents}
    }catch(error){await p.close();throw error}
  }
  const runtime=async fn=>runServer({id:'vessel',dir:devdir,exe,home},fn)
  await runtime(async s=>{
    for(const width of [1360,390,320]){
      const {p,errors}=await checkView(s,width,true)
      assert.deepEqual(errors,[])
      await p.close()
    }
  })
  log('Hydration, hooks and viewport fit',{sizes:[1360,390,320],chrome:browser.version()})
  const second=build()
  assert.equal(second.sha256,first.sha256)
  log('Byte-identical repeat build',{sha256:second.sha256,buildMs:second.totalMs})
  const initial=text(pageSrc)
  for(const engine of ['blood','node']){
    const server=await serve(app,{engine,mode:'dev',env,bin})
    try{
      const {p,errors,documents}=await checkView(server,760)
      const delta=initial.replace('"Hello"','"Welcome"')
      writeFileSync(pageSrc+'.next',delta)
      renameSync(pageSrc+'.next',pageSrc)
      await p.waitForFunction(()=>document.title==='Welcome, world. · Vessel')
      assert.equal(await p.locator('button span').innerText(),'✦ 2')
      assert.equal(documents.length,1)
      assert.deepEqual(errors,[])
      await p.close()
      log('Atomic edit retained state',{engine})
    }finally{await server.stop();writeFileSync(pageSrc,initial)}
  }
  const saved=join(devdir,'last-good')
  renameSync(exe,saved)
  const fail=(part)=>{
    const r=spawnSync(process.execPath,[bin,'build','--standalone'],{cwd:app,env,encoding:'utf8',timeout:90000})
    assert.equal(r.status,1)
    assert.match(r.stdout+r.stderr,part)
    assert.equal(digest(saved),first.sha256)
  }
  save(exe,'personal file')
  fail(/Refusing to replace an unrelated/)
  assert.equal(text(exe),'personal file')
  renameSync(exe,join(devdir,'personal'))
  symlinkSync(saved,exe)
  fail(/Refusing to replace an unrelated/)
  renameSync(exe,join(devdir,'pointer'))
  save(exe,readFileSync(saved).subarray(0,first.hostBytes+100))
  fail(/Refusing to replace an unrelated/)
  renameSync(exe,join(devdir,'incomplete'))
  save(exe,readFileSync(saved),0o755)
  writeFileSync(pageSrc,'const bad: string = 5\n'+initial)
  fail(/assignable to type/)
  assert.equal(digest(exe),first.sha256)
  writeFileSync(pageSrc,initial)
  log('Refused unrelated, symlink and truncated destinations, then preserved installed app on type error')
  save(join(app,'app/hello/[name]/page.tsx'),route)
  const extra=build()
  command('npm','run','check')
  const test=async s=>{
    const url=s.url+'/hello/Emi'
    const html=await (await fetch(url)).text()
    assert(html.includes('<h1>Emi</h1>'))
    for(const accept of ['application/vnd.vessel+json','application/vnd.bless+json']){
      const res=await fetch(url,{headers:{accept}})
      assert.equal(res.status,200)
      assert.equal((await res.json()).data.name,'Emi')
    }
    const p=await browser.newPage()
    const errors=watchErrors(p)
    const navigations=[]
    p.on('request',r=>{if(r.resourceType()==='document')navigations.push(r.url())})
    await p.goto(url)
    await p.locator('html[data-bless-ready]').waitFor()
    await p.getByRole('button').click()
    await p.getByText('Stars 1').waitFor()
    await p.getByRole('link',{name:'Home'}).click()
    await p.getByRole('button',{name:/Add a star/}).waitFor()
    assert.equal(navigations.length,1)
    assert.deepEqual(errors,[])
    await p.close()
  }
  await runtime(test)
  log('Dynamic route and both navigation types',{sha256:extra.sha256})
  command('npm','run','build')
  for(const engine of ['node','blood']){
    const s=await serve(app,{engine,env,bin})
    try{await test(s)}finally{await s.stop()}
    log('Ordinary development package, production routes and hooks',{engine})
  }
  audit.passed=true
}catch(e){
  audit.failure=e.stack.replaceAll(devdir,'<isolated>').slice(0,2000)
  throw e
}finally{
  await browser?.close()
  audit.ended=stamp()
  writeFileSync(join(resultDir,'run.json'),print(audit))
  console.log('Local scratch directory',devdir)
}
