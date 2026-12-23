// Black-box CLI checks also run against the installed, local tarball.
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import assert from 'node:assert/strict'
import { cli, root, evidence, serve, build, text, explain } from './support.mjs'

const area = mkdtempSync(join(process.env.BLESS_TEST_TREE ?? join(root,'.work'),'lifecycle-'))
const app = join(area,'example')
const out = join(app,'.bless')
const marker = 'LIFECYCLE_SYNTHETIC_PRIVATE_71d2'
const report = {started:new Date(),platform:process.platform,node:process.version, runtime:process.env.BLESS_TEST_SHA ?? 'working tree',checks:[]}
const put = (file,src) => {
  mkdirSync(dirname(join(app,file)),{recursive:true})
  writeFileSync(join(app,file),src)
}
function check(name,details={}) {
  console.log('  ✓ '+name)
  report.checks.push({name,...details})
}
function runDirs() {
  return readdirSync(out).filter(name=>name.startsWith('run-'))
}
async function portNumber() {
  const socket = createServer().listen(0,'127.0.0.1')
  await once(socket,'listening')
  const port = socket.address().port
  await new Promise(resolve=>socket.close(resolve))
  return port
}

async function interrupt(engine,mode,atCreation=false) {
  const port = await portNumber()
  const args = [cli,mode,'--port',String(port),'--engine',engine]
  if (atCreation) args.unshift('--import',new URL('./interrupt-at-create.mjs',import.meta.url).href)
  let log = ''
  const child = spawn(process.execPath,args,{cwd:app,stdio:['ignore','pipe','pipe'],detached:true})
  const exited = once(child,'close')
  for (const stream of [child.stdout,child.stderr]) stream.on('data',data=>log+=data)
  const timeout = setTimeout(()=>{ try { process.kill(-child.pid,'SIGKILL') } catch {} },10000)
  try {
    const start = performance.now()
    const timing = {atCreation}
    if (!atCreation) {
      while (!runDirs().length && performance.now()-start < 3000 && child.exitCode===null) await wait(1)
      assert.ok(runDirs().length,'startup must own a run directory')
      timing.signalAfterMs = Math.round(performance.now()-start)
      child.kill('SIGTERM')
    }
    const [code,signal] = await exited
    const details = engine+' '+mode+' · code '+code+', signal '+signal+', leftover directories '+runDirs().length+'\n'+log
    if (atCreation) assert.match(log,/Interrupt at run directory creation/)
    assert.equal(code,0,details)
    assert.equal(signal,null,details)
    assert.doesNotMatch(log,/http:\/\//)
    assert.deepEqual(runDirs(),[])
    // Check the whole isolated test process group, including renderer, file
    // watcher service and native listener, before immediately reusing the port.
    await wait(50)
    assert.throws(()=>process.kill(-child.pid,0),{code:'ESRCH'})
    const again = await serve(app,{engine,mode,port})
    try { assert.equal((await again.get('/')).status,200) }
    finally { await again.stop() }
    assert.deepEqual(runDirs(),[])
    check(engine+' '+mode+' interrupted '+(atCreation?'at run directory creation':'before readiness')+' and immediately restarted',timing)
  } finally {
    clearTimeout(timeout)
    if (child.exitCode===null && !child.signalCode) child.kill('SIGTERM')
  }
}

function reject(command,pattern) {
  const result = spawnSync(process.execPath,[cli,command,...(command==='build'?[]:['--port','0'])],
    {cwd:app,timeout:6000,encoding:'utf8'})
  assert.equal(result.status,1,result.stderr)
  assert.match(result.stderr,pattern)
  assert.ok(!result.stderr.includes(marker))
}
function release(label) {
  put('app/page.tsx',`export default function Home() { return <h1>${label}</h1> }`)
  put('app/lazy/page.tsx',`export default function Lazy() { return <h1>Lazy ${label}</h1> }`)
  put('public/large.bin',Buffer.alloc(2*1024*1024+9,label.charCodeAt(0)))
  put('public/requests.json',JSON.stringify({label}))
  build(app)
}

try {
  put('tsconfig.json',text('tests/fixture/tsconfig.json'))
  mkdirSync(out)
  mkdirSync(join(area,'unrelated'))
  for (const [command,target] of [['build','build'],['start','build'],['dev','dev']]) {
    const path = join(out,target)
    symlinkSync(join(area,'unrelated'),path)
    try { reject(command,/symlink/) } finally { rmSync(path) }
    assert.deepEqual(readdirSync(join(area,'unrelated')),[])
  }
  check('All writing commands rejected linked output directories before modifying other files')
  for (const pattern of ['{ load }','{ x: load }','{ x: {cache} }','[load]']) {
    put('app/page.tsx',`export const ${pattern} = JSON.parse('{"load":"${marker}"}'); export default () => null`)
    reject('dev',/app\/page\.tsx:1:\d+ .*Declare load and cache directly/)
    reject('build',/Declare load and cache directly/)
  }
  put('../shared/db.server.ts',`export const title = '${marker}'`)
  put('../shared/bridge.ts','export {title} from "./db.server"')
  put('app/page.tsx','import {title} from "../../shared/bridge"; export default function Page(){ return <h1>{title}</h1> }')
  for (const command of ['dev','build']) reject(command,/bridge.ts:1:\d+.*page\.tsx → ..\/shared\/bridge\.ts → .*db\.server.*load\(\)/)
  assert.deepEqual(runDirs(),[])
  check('Development and production refused reserved destructuring and a sibling re-export with a source chain')
  release('first')
  const initialID = explain(app,'/').build.id
  put('public/requests.json',JSON.stringify({label:'other'}))
  build(app)
  assert.notEqual(explain(app,'/').build.id,initialID)
  put('public/requests.json',JSON.stringify({label:'first'}))
  build(app)
  assert.equal(explain(app,'/').build.id,initialID)
  check('A same-size public edit changed the release ID. Reverting it restored the original ID.')
  for (const engine of ['blood','node'])
    for (const mode of ['dev','start']) await interrupt(engine,mode,true)
  for (const engine of ['blood','node']) await interrupt(engine,'dev')
  await interrupt('blood','start')
  const running = []
  try {
    for (const engine of ['blood','node']) running.push(await serve(app,{engine}))
    const old = explain(app,'/lazy').build
    release('second')
    const fresh = explain(app,'/lazy').build
    assert.notEqual(old.id,fresh.id)
    for (const server of running) {
      assert.match(await (await server.get('/lazy')).text(),/Lazy first/)
      const bytes = Buffer.from(await (await server.get('/large.bin')).arrayBuffer())
      assert.deepEqual(bytes,Buffer.alloc(2*1024*1024+9,'f'))
      assert.deepEqual(await (await server.get('/requests.json')).json(),{label:'first'})
      for (const chunk of old.browser.chunks) assert.equal((await server.get(chunk.url)).status,200)
    }
    const newer = await serve(app)
    try {
      assert.match(await (await newer.get('/lazy')).text(),/Lazy second/)
      await wait(90)
      await (await running[0].get('/lazy')).text()
      await wait(90)
      assert.equal(explain(app,'/lazy').observed.engine,'blood')
    } finally { await newer.stop() }
    check('Old listeners retained lazy pages, chunks and streamed bytes during a live rebuild. A new listener served the new build.')
  } finally { for (const server of running) await server.stop() }
  assert.deepEqual(runDirs(),[])
  report.passed = true
} catch(error) {
  report.passed = false
  report.failure = error.message.slice(0,400)
  throw error
} finally {
  rmSync(area,{recursive:true,force:true})
  const name = process.env.BLESS_TEST_SHA ? 'packed-lifecycle.json' : 'lifecycle.json'
  report.finished = new Date()
  mkdirSync(join(evidence,'integration'),{recursive:true})
  writeFileSync(join(evidence,'integration',name),JSON.stringify(report,null,2)+'\n')
}
