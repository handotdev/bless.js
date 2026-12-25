// Compare production visits to the same dynamic record. All services bind
// to loopback and run one at a time. The Next lockfile is the repository's.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { cpus, release } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { launch } from '../../../standalone/tests/service.mjs'
import { command, digest, eventually, json, root, serve, text } from '../../../tests/support.mjs'
import { testSDK } from '../../../tests/test-sdk.mjs'
import { recordSource } from './record-source.mjs'
import { visit } from './record-browser.mjs'
import { readers } from './record-traffic.mjs'

const quick=process.argv.includes('--quick')
const engines=['next','node','blood','standalone']
const options={visits:quick?1:3,rounds:quick?1:8,warmup:quick?32:192,count:quick?64:1536,workers:1}
const target=process.platform+'-'+process.arch
const input=join(root,'bench/next')
const releaseInfo=json(join(root,'.work/npm-release/manifest.json'))
const home=mkdtempSync(join(root,'.work/record-'))
const next=join(home,'next')
const vessel=join(home,'record')
const nextBin=join(next,'node_modules/next/dist/bin/next')
const env={HOME:home,PATH:process.env.PATH,LANG:'en_US.UTF-8',CI:'1',NO_COLOR:'1',
  NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',VESSEL_RUNTIME_CACHE:join(home,'cache'),
  npm_config_offline:'true',npm_config_update_notifier:'false'}
const details={target,cpu:cpus()[0].model,os:release(),node:process.version,options,
  sdk:releaseInfo.framework,runtime:releaseInfo.runtimes[target],lock:digest(join(input,'package-lock.json')),
  apps:{},wire:[],http:[]}

function setup() {
  mkdirSync(next)
  for(const name of ['package.json','package-lock.json','tsconfig.json','next.config.mjs'])
    copyFileSync(join(input,name),join(next,name))
  // No network or unpinned dependency resolution during the comparison.
  execFileSync('npm',['ci','--offline','--ignore-scripts','--include=dev','--include=optional',
    '--no-audit','--no-fund'],{cwd:next,env:{...env,npm_config_cache:process.env.npm_config_cache ||
      join(process.env.HOME,'.npm')},stdio:['ignore','ignore','inherit'],timeout:120000})
  const dependencies=['next','react','react-dom','typescript']
  details.versions=Object.fromEntries(dependencies.map(name=>
    [name,json(join(next,'node_modules',name,'package.json')).version]))
  for(const name of dependencies.slice(1))
    assert.equal(details.versions[name],json(join(root,'node_modules',name,'package.json')).version)
  const compiled=join(next,'node_modules/next/dist/compiled/react/cjs/react.production.js')
  details.versions.bundledReact=/exports\.version\s*=\s*"([^"]+)"/.exec(text(compiled))?.[1] ?? 'unknown'
  mkdirSync(vessel)
  copyFileSync(join(root,'bench/bless/tsconfig.json'),join(vessel,'tsconfig.json'))
  return testSDK(vessel)
}

function build(variant,bin) {
  for(const dir of [vessel,next])
    for(const name of ['app','lib','.next','.vessel','dist','tsconfig.tsbuildinfo'])
      rmSync(join(dir,name),{recursive:true,force:true})
  const a=recordSource(vessel,variant)
  const b=recordSource(next,variant,true)
  assert.equal(a.shared,b.shared)
  const output=command(next,['build'],env,nextBin)
  assert.match(output,/ƒ\s+\/(\s|$)/,'The App Router page must render dynamically')
  command(vessel,['build','--standalone','--offline'],env,bin)
  const exe=join(vessel,'dist/record')
  details.apps[variant]={vessel:a.source,next:b.source,shared:a.shared,exe:digest(exe)}
  return exe
}

async function nextServer(environment) {
  const socket=createServer()
  socket.listen(0,'127.0.0.1')
  await once(socket,'listening')
  const {port}=socket.address()
  await new Promise(resolve=>socket.close(resolve))
  const url='http://127.0.0.1:'+port
  const child=spawn(process.execPath,[nextBin,'start','--hostname','127.0.0.1','--port',String(port)],
    {cwd:next,env:environment,stdio:['ignore','pipe','pipe']})
  const exit=once(child,'close')
  let logs=''
  const record=data=>{logs=(logs+data).slice(-12000)}
  child.stdout.on('data',record)
  child.stderr.on('data',record)
  async function stop() {
    const started=child.exitCode===null && !child.signalCode
    if(started) child.kill('SIGTERM')
    const timer=setTimeout(()=>child.kill('SIGKILL'),6000).unref()
    try {
      const [code,signal]=await exit
      assert(started && (code===0 || code===143 || signal==='SIGTERM'), 'Next stop '+code+' '+signal+'\n'+logs)
    } finally {clearTimeout(timer)}
  }
  try {
    await Promise.race([eventually(()=>/ready in/i.test(logs),20000),exit.then(()=>{throw Error(logs)})])
    return {url,stop}
  } catch(error) { await stop(); throw new Error(logs,{cause:error}) }
}

async function withServer(engine,bin,exe,fn) {
  const cwd=mkdtempSync(join(home,'db-'))
  const vars={BLESS_SHOP_DB:join(cwd,'shop.sqlite')}
  const environment={...env,...vars}
  const server=engine==='next' ? await nextServer(environment) : engine==='standalone'
    ? await launch(exe,{cwd,workers:options.workers,env:vars})
    : await serve(vessel,{engine,bin,env:environment})
  let value
  // Next normalizes a loopback IP in Request.url to localhost. Address
  // every app as localhost so Origin equals the URL the handler sees.
  try { value=await fn(server.url.replace('127.0.0.1','localhost')) }
  catch (error) {
    try { await server.stop() } catch (cleanup) { throw new AggregateError([error,cleanup]) }
    throw error
  }
  await server.stop()
  return value
}

async function study() {
  const bin=setup()
  for(const variant of ['form','control']) {
    const exe=build(variant,bin)
    const chrome=await chromium.launch({channel:'chrome'})
    details.chrome=chrome.version()
    try {
      const observed=[]
      for (const engine of engines) await withServer(engine,bin,exe,async url=>{
        for (let i=0;i<options.visits;i++) for (const enabled of [true,false]) {
          const row=await visit(chrome,url,variant==='control',enabled)
          observed.push(row.markup)
          details.wire.push({variant,engine,i,...row})
          console.error(variant,engine,enabled,row.jsBytes,row.htmlBytes,row.markup.slice(0,8))
        }
      })
      assert.equal(new Set(observed).size,1,'Rendered <main> markup differs')
    } finally { await chrome.close() }
    if(variant!=='form') continue
    // Four balanced sequences. Each serving mode occupies each position
    // twice, once per ordering of the two client counts.
    for (let i=0;i<options.rounds;i++) {
      const order=[0,1,3,2].map(index=>engines[(index+i)%4])
      for(const engine of order) await withServer(engine,bin,exe,async url=>{
        const read=await readers(url)
        for(const clients of i<4?[1,16]:[16,1]) {
          const row=await read(clients,options.warmup,options.count)
          details.http.push({i,engine,...row})
          console.error(i,engine,clients,Math.round(row.perSecond),row.p95)
        }
      })
    }
  }
  console.log(JSON.stringify(details,null,2))
}

try { await study() }
finally { rmSync(home,{recursive:true,force:true}) }
