// Challenge the cold-navigation tradeoff of partitioning a large route index.
// Compare the immediately preceding local artifact with the current one.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { join,dirname } from 'node:path'
import { execFileSync } from 'node:child_process'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { root,digest,json,execute,serve,build,watchErrors,explain } from '../tests/support.mjs'
import { spread } from '../bench/report.mjs'
import { round } from '../bench/http.mjs'

const previous='7300062'
const label=process.argv[2]??'section-confirm'
assert.match(label,/^[a-z0-9-]+$/)
const output=join(root,'evidence/bench',label)
mkdirSync(output)
const temp=mkdtempSync('/tmp/bless-sections-')
const env={HOME:temp,LANG:'en_US.UTF-8',PATH:[dirname(process.execPath),'/usr/local/bin','/usr/bin','/bin'].join(':'),
  npm_config_cache:join(root,'.work/npm'),npm_config_offline:'true',npm_config_userconfig:'/dev/null'}
const report={start:new Date(),script:digest('tools/section-check.mjs'),previous,node:process.version,artifacts:{},rows:[],passed:false}
const save=()=>writeFileSync(join(output,'run.json'),JSON.stringify(report,null,2)+'\n')
const fromGit=path=>execFileSync('git',['show',previous+':'+path],{cwd:root,maxBuffer:4*1024*1024})
const roles=['single','sections']
const alive={}
let browser
async function setup(role) {
  const work=join(temp,role)
  mkdirSync(work)
  const app=join(work,'app')
  const archive=join(work,'generator.tgz')
  const data=role==='single'?JSON.parse(fromGit('artifacts/manifest.json')):json('artifacts/manifest.json')
  const source='artifacts/'+data.generator.file
  writeFileSync(archive,role==='single'?fromGit(source):readFileSync(source))
  assert.equal(digest(archive),data.generator.sha256)
  execute('tar',['-xzf',archive],work,env)
  execute(process.execPath,[join(work,'package/bin/create-bless.mjs'),app,'--offline'],work,env)
  const bin=join(app,'node_modules/blessjs/bin/bless.mjs')
  assert.equal(digest(join(app,'vendor/blessjs.tgz')),data.framework.sha256)
  report.artifacts[role]=data.framework.sha256
  const put=(file,code)=>{
    const full=join(app,file)
    mkdirSync(dirname(full),{recursive:true})
    writeFileSync(full,code)
  }
  put('app/page.tsx',`import {Link} from "blessjs"
    export default function Home(){return <main><h1>Sets</h1>
      <Link href="/sets/s0001">Open set</Link>
      <Link href="/sets/other">Other</Link>
    </main>}`)
  put('app/[artist]/[item]/page.tsx',`import {type LoadContext,type PageProps} from "blessjs"
    export async function load({params}:LoadContext<"artist"|"item">){return params}
    export default function Fallback({data}:PageProps<typeof load>){return <main><h1>Fallback {data.item}</h1></main>}`)
  put('app/sets/up-next/route.ts',`export function GET(){return Response.json({title:'Only once'})}`)
  for(let i=1;i<=998;i++) {
    const name='s'+String(i).padStart(4,'0')
    put('app/sets/'+name+'/page.tsx',`import {useState} from "react"
      import type {PageProps} from "blessjs"
      export async function load(){return {slug:"${name}"}}
      export default function SetPage({data}:PageProps<typeof load>){
        const [count,set]=useState(0)
        return <main><h1>{data.slug}</h1><button onClick={()=>set(n=>n+1)}>Play {count}</button></main>
      }`)
  }
  build(app,env,bin)
  if (role==='sections') {
    const {index}=explain(app,'/sets/s0001',env,bin).build.browser
    assert.equal(index.deferred.count,1)
    assert.equal(index.deferred.forPath.prefix,'sets')
    assert.equal(explain(app,'/',env,bin).build.browser.index.deferred.forPath,null)
    report.index=index
  }
  alive[role]=await serve(app,{engine:'blood',bin,env})
  const dataPage=await alive[role].get('/sets/s0001')
  assert.equal(dataPage.status,200)
  assert.match(await dataPage.text(),/s0001/)
}
async function checkUnavailable(section) {
  const tab=await browser.newPage()
  const server=alive.sections
  tab.setDefaultTimeout(6000)
  const missing=server.url+(section?report.index.deferred.forPath.url:report.index.url)
  const requests=[]
  tab.on('request',req=>{if(req.url().endsWith('/sets/up-next')) requests.push(req.resourceType())})
  let failures=0
  try {
    await tab.route(missing,route=>{failures++;return route.fulfill({status:503,body:'deliberately unavailable'})})
    await tab.goto(server.url)
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await tab.evaluate(()=>{
      const anchor=document.createElement('a')
      anchor.href='/sets/up-next'
      anchor.dataset.blessLink=''
      document.body.append(anchor)
      anchor.click()
    })
    await tab.waitForURL(server.url+'/sets/up-next')
    assert.match(await tab.locator('body').innerText(),/Only once/)
    assert.deepEqual(requests,['document'])
    assert.ok(failures>0)
    return {map:section?'section':'root',failures,requests}
  } finally {await tab.close()}
}
async function visit(role,intent,trial) {
  const server=alive[role]
  const tab=await browser.newPage({extraHTTPHeaders:{'accept-encoding':'identity'},viewport:{width:1180,height:820}})
  const errors=watchErrors(tab)
  const responses=[]
  tab.on('response',response=>responses.push(response))
  const index=r=>r.url().includes('/_bless/routes-')
  try {
    tab.setDefaultTimeout(10000)
    const primary=tab.waitForResponse(index)
    await tab.goto(server.url)
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await (await primary).finished()
    const split=responses.length
    if (intent) {
      const pending=role==='sections' ? tab.waitForResponse(index) : null
      await tab.locator('a').first().focus()
      if(pending) await (await pending).finished()
    }
    assert.ok(!responses.some(r=>r.url().includes('/sets/')),'Intent should never request a page')
    const click=responses.length
    const ms=await tab.evaluate(()=>new Promise((resolve,reject)=>{
      const started=performance.now()
      const timer=setTimeout(()=>{observer.disconnect();reject(Error('Navigation failed'))},6500)
      const observer=new MutationObserver(()=>{
        const button=document.querySelector('button')
        if (button?.textContent==='Play 0') button.click()
        else if (button?.textContent==='Play 1') {
          clearTimeout(timer)
          observer.disconnect()
          resolve(performance.now()-started)
        }
      })
      observer.observe(document.body,{subtree:true,childList:true,characterData:true})
      document.querySelector('a').click()
    }))
    assert.equal(await tab.locator('h1').textContent(),'s0001')
    assert.equal(tab.url(),server.url+'/sets/s0001')
    assert.equal(responses.filter(r=>r.request().resourceType()==='document').length,1)
    assert.equal(responses.filter(index).length,role==='single'?1:2)
    assert.equal(responses.slice(click).filter(index).length,role==='sections'&&!intent?1:0)
    const assets=[]
    for (const [i,response] of responses.entries()) {
      assert.equal(response.status(),200)
      assert.equal(response.headers()['x-bless-engine'],'blood')
      const buffer=await response.body()
      assets.push({path:new URL(response.url()).pathname,phase:i<split?'initial':i<click?'intent':'navigation',
        index:index(response),raw:buffer.length,gzip:gzipSync(buffer).length})
    }
    if (trial===0) {
      await tab.goBack()
      await tab.getByRole('heading',{name:'Sets'}).waitFor()
      await tab.getByText('Other').click()
      await tab.getByRole('heading',{name:'Fallback other'}).waitFor()
    }
    assert.deepEqual(errors,[])
    return {role,trial,intent,clickToStateMs:round(ms),assets}
  } finally {await tab.close()}
}
try {
  for(const role of roles) await setup(role)
  browser=await chromium.launch({channel:'chrome',headless:true})
  report.chrome=browser.version()
  report.recovery=[await checkUnavailable(false),await checkUnavailable(true)]
  for(let trial=0;trial<10;trial++) {
    for(const role of trial%2?[...roles].reverse():roles)
      for(const intent of Math.floor(trial/2)%2?[true,false]:[false,true]) {
        report.rows.push(await visit(role,intent,trial))
        save()
      }
  }
  report.summary=[]
  const pieces=report.rows.find(r=>r.role==='sections').assets.filter(a=>a.index)
  assert.deepEqual(pieces.map(a=>[a.path,a.raw,a.gzip]),
    [report.index,report.index.deferred.forPath].map(a=>[a.url,a.bytes,a.gzip]))
  for(const role of roles) for(const intent of [false,true]){
    const rows=report.rows.filter(r=>r.role===role&&r.intent===intent)
    const bytes=phase=>spread(rows.map(r=>r.assets.filter(a=>a.index&&a.phase===phase).reduce((s,a)=>s+a.gzip,0)))
    report.summary.push({role,intent,initial:bytes('initial'),anticipation:bytes('intent'),navigation:bytes('navigation'),
      ms:spread(rows.map(r=>r.clickToStateMs))})
  }
  report.passed=true
  for(const r of report.summary) console.log(r.role,r.intent,r.initial.median,r.anticipation.median,r.navigation.median,r.ms)
} catch(error) {
  report.failure=String(error.message).slice(0,400)
  throw error
} finally {
  for(const proc of Object.values(alive)) await proc.stop()
  await browser?.close()
  rmSync(temp,{recursive:true,force:true})
  report.finish=new Date()
  save()
}
