// Compare two verified SDKs on the same host. Nothing here changes a
// production app or the original performance fixtures.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, release } from 'node:os'
import { join } from 'node:path'
import { generate } from '../../../bench/fixture.mjs'
import { trial, round } from '../../../bench/http.mjs'
import { tabIcon } from '../../../standalone/frameworks/projects.mjs'
import { launch } from '../../../standalone/tests/service.mjs'
import { command, digest, json, root, serve, text, watchErrors } from '../../../tests/support.mjs'
import { cloneTestHost } from '../../../tests/clone-test-host.mjs'
import { testSDK } from '../../../tests/test-sdk.mjs'
import { editTrial, stopwatch } from './browser.mjs'
import { recordSource } from './record-source.mjs'

const smoke=process.argv.includes('--quick')
const followup=process.argv.includes('--repeat')
const work=join(root,'.work')
const target=process.platform+'-'+process.arch
const upstream=process.argv.includes('--main')
const previous=json(join(import.meta.dirname,'results',upstream?'delivery-reference.json':'matched-packages.json'))
const candidate=json(join(work,'npm-release/manifest.json'))
if (upstream) assert.equal(previous.version,candidate.version)
else assert.deepEqual(previous.runtimes[target],candidate.runtimes[target])
const options={pages:100,workers:4,rounds:smoke?1:12,requests:smoke?250:5000,warmup:smoke?50:800,edits:smoke?3:10}
if (followup) Object.assign(options,{rounds:smoke?1:24,requests:smoke?250:10000,warmup:smoke?50:1500,edits:0})
const details={
  target,cpu:cpus()[0].model,os:release(),node:process.version,options,
  reference:previous.revision ?? previous.version,
  runtime:candidate.runtimes[target],previous:previous.framework,candidate:candidate.framework,
  dependencies:Object.fromEntries(['react','react-dom','typescript','esbuild'].map(name=>
    [name,json(join(root,'node_modules',name,'package.json')).version])),
  apps:{},build:[],http:[],edit:[],wire:{}
}
const arms={previous,candidate}
const order=i=>i%2?['candidate','previous']:['previous','candidate']
const home=mkdtempSync(join(work,'bench-delivery-'))
const env={...process.env,VESSEL_RUNTIME_CACHE:join(home,'cache'),npm_config_offline:'true'}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')

function prepare(arm) {
  const app=join(home,arm,'listening-room')
  const fixture=generate('bless',options.pages,app)
  for (const file of readdirSync(join(app,'app'),{recursive:true})) {
    if (!file.endsWith('.tsx')) continue
    const path=join(app,'app',file)
    writeFileSync(path,text(path).replaceAll('from "blessjs"','from "vessel-react"'))
  }
  copyFileSync(join(root,'bench/bless/tsconfig.json'),join(app,'tsconfig.json'))
  tabIcon(app)
  const embedded=upstream && arm==='previous'
  const sdkDir=embedded ? join(work,'npm-benchmarks','main-'+previous.revision.slice(0,7)) : undefined
  const bin=testSDK(app,{manifest:arms[arm],sdkDir})
  const runtime=candidate.runtimes[target]
  const folder=embedded ? join(app,'node_modules/vessel-react/bin/standalone',target) :
    join(env.VESSEL_RUNTIME_CACHE,target+'-'+runtime.descriptor)
  if (!embedded) command(app,['runtime','--offline'],env,bin)
  const host=digest(join(folder,'vessel'))
  assert.equal(host,json(join(root,'standalone/production/packages/manifest.json')).hosts[target].sha256)
  if (followup) {
    // No build timings here. Reclaim the temporary archives and verify
    // the cached host before preparing a private copy-on-write clone.
    if (!embedded) rmSync(join(app,'vendor',runtime.filename))
    cloneTestHost(join(folder,'vessel'),target)
    details.clonedHosts=!!process.env.VESSEL_BENCH_HOSTS
  }
  details.apps[arm]={fixture,host}
  return {app,bin,env,embedded,exe:join(app,'dist/listening-room'),view:join(app,'app/view.tsx')}
}

function clear({app}) {
  for(const dir of ['.vessel','dist','tsconfig.tsbuildinfo']) rmSync(join(app,dir),{recursive:true,force:true})
}
function compile({app,bin,embedded}) {
  const start=performance.now()
  command(app,['build','--standalone',...embedded?[]:['--offline']],env,bin)
  return round(performance.now()-start)
}

function initial(app,pattern) {
  const graph=json(join(app,'.vessel/build/manifest.json'))
  const route=graph.routes.find(r=>r.pattern===pattern)
  assert(route,pattern)
  const js=route.js.map(path=>{
    const asset=graph.assets.find(a=>a.path===path)
    return {path,bytes:asset.compressed?asset.gzip:asset.bytes,decoded:asset.bytes}
  })
  return {mode:route.browser.islands?'islands':js.length?'full':'html',
    jsBytes:js.reduce((sum,x)=>sum+x.bytes,0),js}
}

async function http(job,arm,i) {
  const server=await launch(job.exe,{cwd:job.app,workers:options.workers})
  try {
    const seen=new Set()
    for(const concurrency of Math.floor(i/2)%2?[32,1]:[1,32]) {
      const run=await trial({engine:'standalone',port:server.port,workload:'ssr',concurrency,
        count:options.requests,warmup:options.warmup,seen,timeout:15000})
      const {okPerSecond,complete,failed}=run
      assert.equal(failed,0,run.errors.join(', '))
      assert.equal(complete.n,options.requests)
      details.http.push({arm,i,concurrency,okPerSecond,complete,failed})
      console.error('http',i,arm,concurrency,Math.round(okPerSecond))
    }
  } finally {await server.stop()}
}

// Use the very same source on both SDKs, including the separate HTML POST
// handler. Exercise the new action syntax independently in the shop study.
async function wire(job,arm,variant,browser) {
  clear(job)
  const {app,exe}=job
  rmSync(join(app,'app'),{recursive:true})
  const {source}=recordSource(app,variant)
  compile(job)
  const info=initial(app,'/')
  const cwd=join(home,arm,variant)
  mkdirSync(cwd)
  const server=await launch(exe,{cwd,workers:options.workers})
  const page=await browser.newPage()
  const errors=watchErrors(page)
  page.setDefaultTimeout(7000)
  try {
    const response=await page.goto(server.url+'/')
    assert.equal(response.status(),200)
    const html=await response.text()
    if(info.mode==='html') assert.doesNotMatch(html,/<script|modulepreload|__bless/i)
    else await page.locator('html[data-bless-ready="true"]').waitFor()
    assert.equal(await page.textContent('h1'),'Blue Hour')
    const markup=await page.locator('#bless').innerHTML()
    const js=await page.evaluate(()=>performance.getEntriesByType('resource')
      .filter(e=>new URL(e.name).pathname.endsWith('.js'))
      .map(e=>({path:new URL(e.name).pathname,bytes:e.encodedBodySize,decoded:e.decodedBodySize})))
    const byPath=(a,b)=>a.path.localeCompare(b.path)
    assert.deepEqual(js.sort(byPath),info.js.sort(byPath))
    if (variant==='control') {
      await page.locator('aside button').click()
      assert.equal(await page.locator('aside button').textContent(),'Count 1')
    }
    await Promise.all([page.waitForEvent('load'),page.locator('form button').click()])
    assert.equal(await page.textContent('form button'),'Remove')
    assert.equal(await page.textContent('strong'),'1')
    assert.deepEqual(errors,[])
    return {source,markup:hash(markup.replaceAll(/ data-vessel-root="\d+"/g,'')),
      htmlBytes:Buffer.byteLength(html),...info}
  } finally {await page.close();await server.stop()}
}

// Additional matched runs of the noisier measurements. Time readiness
// separately from the first response and real browser-confirmed click.
async function startup(jobs) {
  const driver=await stopwatch()
  const browser=await driver.openBrowser()
  details.chrome=browser.version()
  details.startup=[]
  try {
    for (let i=0;i<options.rounds;i++) for(const arm of order(i)) {
      clear(jobs[arm])
      const {app,bin}=jobs[arm]
      const tab=await driver.newPage(browser)
      let server
      try {
        const start=performance.now()
        server=await serve(app,{bin,env,mode:'dev'})
        const readyMs=round(performance.now()-start)
        const {verifiedMs,interactiveMs}=await driver.firstPage(tab,{...server,engine:'blood'},
          '/records/blue-hour','blue-hour',start)
        await driver.search(tab.page)
        assert.deepEqual(tab.errors,[])
        details.startup.push({arm,i,readyMs,verifiedMs,interactiveMs})
        console.error('start',i,arm,readyMs,verifiedMs,interactiveMs)
      } finally {try {await server?.stop()} finally {await tab.context.close()}}
    }
  } finally {await browser.close()}
}

async function study() {
  const jobs={}
  for(const arm of order(0)) {
    jobs[arm]=prepare(arm)
    compile(jobs[arm])
  }
  assert.deepEqual(details.apps.previous.fixture,details.apps.candidate.fixture)
  if (!followup) for(let i=0;i<options.rounds;i++) for(const arm of order(i)) {
    const job=jobs[arm]
    clear(job)
    const clean=compile(job)
    const timings=()=>json(join(job.app,'.vessel/build/standalone.json')).totalMs
    const cleanCompiler=timings()
    const warm=compile(job)
    details.build.push({arm,i,clean,warm,cleanCompiler,warmCompiler:timings()})
    console.error('build',i,arm,clean,warm)
  }
  for(const arm of order(0)) {
    const job=jobs[arm]
    const info=initial(job.app,'/records/[slug]')
    assert.equal(info.mode,'full')
    Object.assign(details.apps[arm],{exe:digest(job.exe),...info})
  }
  for(let i=0;i<options.rounds;i++)
    for(const arm of order(i)) await http(jobs[arm],arm,i)
  for(const job of Object.values(jobs)) clear(job)
  if (followup) {
    await startup(jobs)
    console.log(JSON.stringify(details,null,2))
    return
  }
  const driver=await stopwatch()
  const browser=await driver.openBrowser()
  details.chrome=browser.version()
  try {
    for(let i=0;i<options.rounds;i++) for(const arm of order(i)) {
      const row=await editTrial(jobs[arm],driver,browser,options.edits,i)
      const {interactiveMs,verifiedMs,rebuilds,samples}=row
      details.edit.push({arm,i,interactiveMs,verifiedMs,rebuilds,samples:samples.map(
        ({elapsed,lower,upper})=>({elapsed,lower,upper}))})
      console.error('edit',i,arm,samples.length)
    }
    for(const variant of ['form','control']) {
      const pair=details.wire[variant]={}
      for(const arm of order(0)) pair[arm]=await wire(jobs[arm],arm,variant,browser)
      assert.equal(pair.previous.source,pair.candidate.source)
      assert.equal(pair.previous.markup,pair.candidate.markup)
      assert.equal(pair.previous.mode,'full')
      assert.equal(pair.candidate.mode,variant==='control'?'islands':'html')
      console.error(variant,pair.previous.jsBytes,pair.candidate.jsBytes)
    }
  } finally {await browser.close()}
  console.log(JSON.stringify(details,null,2))
}
try {await study()} finally {rmSync(home,{recursive:true,force:true})}
