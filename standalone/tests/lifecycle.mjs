import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { withStressApp } from './stress.mjs'
import { launch } from './service.mjs'

const health = async (s,path='/health')=>{
  const r=await s.get(path)
  assert.equal(r.status,200,s.logs())
  const result=await r.json()
  assert(result.ok && result.id)
  return result.id
}

await withStressApp(async(file,cwd,check)=>{
  const env={PATH:'',LANG:'en_US.UTF-8'}
  function run(args,code,match,extra={}) {
    const r=spawnSync(file,args,{env:{...env,...extra},encoding:'utf8',cwd,timeout:5500})
    assert.ifError(r.error)
    assert.equal(r.status,code,r.stdout+r.stderr)
    assert.match(r.stdout+r.stderr,match)
    if(code)assert.doesNotMatch(r.stdout,/READY/)
  }
  run(['--help'],0,/--port/)
  run(['--version'],0,/Blood .*QuickJS-NG/)
  run(['--workers','17'],2,/1 through 16/)
  run(['--port','65536'],2,/65535/)
  run(['--port','-1'],2,/65535/)
  run(['--port'],2,/Missing/)
  run(['--engine','node'],2,/Unknown option/)
  run(['--host','::1'],2,/127.0.0.1/)
  run([],2,/65535/,{PORT:'eight'})
  run([],2,/workers/,{BLESS_WORKERS:'0'})
  run(['--port','0'],1,/initialization|BLESS_ORIGIN/,{BLESS_ORIGIN:'https://bad.invalid/path'})
  const occupied=createServer()
  occupied.listen(0,'127.0.0.1')
  await once(occupied,'listening')
  const port=occupied.address().port
  try { run(['--port',String(port)],1,/Check the port/) }
  finally { await new Promise(resolve=>occupied.close(resolve)) }
  check('CLI, invalid configuration, malformed origin and occupied port produce a nonzero exit without readiness')

  for (let n=0;n<6;n++) {
    const child=spawn(file,['--port',String(port),'--workers','8'],{env,cwd,stdio:'ignore'})
    const close=once(child,'close')
    await once(child,'spawn')
    await delay(n*3)
    child.kill('SIGTERM')
    const timer=setTimeout(()=>child.kill('SIGKILL'),5000)
    const [code,signal]=await close
    clearTimeout(timer)
    assert(signal==='SIGTERM'||code===0,JSON.stringify({code,signal}))
  }
  for(let i=0;i<5;i++) {
    const s=await launch(file,{cwd,env:{PORT:String(port)},args:[],workers:i%2?4:1})
    try { assert.equal(s.port,port); await health(s) }
    finally { await s.stop(i%2?'SIGINT':'SIGTERM') }
  }
  check('Six interrupted startups and five clean restarts with the same port, including SIGINT and SIGTERM')

  const s=await launch(file,{cwd})
  try {
    const one=await health(s)
    for(const path of ['/health?throw','/problem','/throws']) {
      const problem=await s.get(path)
      assert.equal(problem.status,500)
      assert.doesNotMatch(await problem.text(),/PRIVATE-BLESS/)
      assert.notEqual(await health(s),one)
    }
    assert.equal((await s.get('/missing.css')).status,404)
    assert.doesNotMatch(s.logs(),/PRIVATE-BLESS/)
    check('Rejected loader, throwing API and component, missing asset, generic failures and fresh requests afterwards')

    const waiting=health(s,'/health?wait=650')
    await delay(30)
    const start=performance.now()
    const blocked=s.get('/health?spin')
    await delay(130)
    const banner=await s.get('/banner.txt')
    assert.equal((await banner.text()).length, 'Bless test · isolated\n'.repeat(1024).length)
    assert(performance.now()-start<1200,'Blood static request stalled behind CPU-bound JS')
    const timeout=await blocked
    assert.equal(timeout.status,504,s.logs())
    assert(performance.now()-start<3000,'CPU interrupt failed to bound a synchronous handler')
    assert.notEqual(await waiting,one)
    await health(s)
    check('CPU deadline returned 504, Blood served a file during the busy loop and the overlapping timer request survived')

    const late=s.get('/health?wait=18000')
    await delay(100)
    await health(s)
    assert.equal((await late).status,504,s.logs())
    await health(s)
    check('An unresolved API was aborted at the application deadline while later API requests succeeded')
  } finally { await s.stop() }

  for (const workers of [1,8]) {
    const s=await launch(file,{cwd,workers})
    const waiting=Promise.all(Array.from({length:12},()=>health(s,'/health?wait=500')))
    await delay(180)
    const [answers]=await Promise.all([waiting,s.stop()])
    assert.equal(new Set(answers).size,12)
    check(workers+' workers drained 12 in-flight responses before shutdown')
  }

  const slow=await launch(file,{cwd})
  const pending=slow.get('/health?wait=21000').catch(()=>null)
  await delay(100)
  const start=performance.now()
  await slow.stop()
  assert(performance.now()-start<4000)
  await pending
  check('Long-running request did not prevent the two-second shutdown cutoff')
})
