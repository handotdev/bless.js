// Copy this file with the executable and expected.json. Node is only the
// local test driver. The process under test sees an empty PATH and a new DB.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const file=join(import.meta.dirname,'listening-shelf')
const meta=JSON.parse(readFileSync(join(import.meta.dirname,'expected.json')))
const target=process.platform+'-'+process.arch
assert.equal(target,meta.target)
const sha256=createHash('sha256').update(readFileSync(file)).digest('hex')
assert.equal(sha256,meta.sha256)
const env={LANG:'C.UTF-8',PATH:'/absent'}
const {version}=meta
const inspect=JSON.parse(execFileSync(file,['--inspect'],{env,timeout:20000}))
assert.equal(inspect.version,version)
assert.equal(inspect.target,target)
assert.equal(inspect.name,'listening-shelf')
const cwd=mkdtempSync(join(tmpdir(),'vessel-shelf-'))
const workers=4
const ids=new Set()
const sessions=16
const accept='application/vnd.vessel+json'

async function check(restart) {
  const server=spawn(file,['--port','0','--workers',String(workers)],{env,cwd,stdio:['ignore','pipe','inherit']})
  const closed=once(server,'exit')
  try {
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(20000)})
    const origin='http://127.0.0.1:'+line.toString().match(/^READY (\d+)/)[1]
    async function send(path,status,headers={},body) {
      const response=await fetch(origin+path,{method:body?'POST':'GET',headers,body,redirect:'manual',
        signal:AbortSignal.timeout(20000)})
      assert.equal(response.status,status,path)
      assert.equal(response.headers.get('x-bless-engine'),'standalone')
      const id=response.headers.get('x-vessel-request-id')
      assert.match(id,/^\d+$/)
      const unique=(restart?'B':'A')+id
      assert(!ids.has(unique))
      ids.add(unique)
      return response
    }
    const post=(title,cookie,code,extra={},intent='save')=>send('/',code,{origin,...cookie?{cookie}:{},...extra},
      new URLSearchParams({title,intent}))
    async function read(cookie,titles) {
      const response=await send('/',200,cookie?{cookie}:{})
      assert.match(response.headers.get('cache-control'),/no-store/)
      const html=await response.text()
      assert.doesNotMatch(html,/<script|modulepreload|__bless/)
      assert.match(html,/<h1>Listening shelf<\/h1>/)
      assert.deepEqual([...html.matchAll(/<li><span>([^<]+)<\/span>/g)].map(m=>m[1]),titles)
    }
    if (restart) {
      await Promise.all(restart.map((cookie,i)=>read(cookie,['Record '+i])))
      return
    }
    const bytes={}
    for(const [path,plan] of Object.entries(meta.routes)) {
      const html=await (await send(path,200)).text()
      const scripts=[...html.matchAll(/(?:src|href)="([^"]+\.js)"/g)].map(m=>m[1])
      assert.deepEqual(scripts.sort(),Object.keys(plan.scripts).sort())
      let total=0
      for(const script of scripts) {
        const response=await send(script,200,{'accept-encoding':'gzip'})
        assert.equal(Number(response.headers.get('content-length')),plan.scripts[script])
        total+=plan.scripts[script]
        assert.doesNotMatch(await response.text(),/node:sqlite|INSERT OR IGNORE|shelf\.sqlite/)
      }
      assert.equal(plan.bytes,total)
      bytes[path]=total
      if(path==='/tempo') {
        assert.match(html,/data-vessel-root="0"/)
        assert.match(html,/"islands":\[\[\]\]/)
      } else assert.doesNotMatch(html,/data-vessel-root=/)
    }
    await read(null,[])
    await (await post('Crossed','',403,{origin:'https://elsewhere.example'})).arrayBuffer()
    const invalid=await post('','',422)
    assert.match(await invalid.text(),/role="alert"/)
    const cookies=await Promise.all(Array.from({length:sessions},async(_,i)=>{
      const response=await post('Record '+i,'',303)
      assert.equal(response.headers.get('location'),'/')
      assert.match(response.headers.get('cache-control'),/no-store/)
      const cookie=response.headers.get('set-cookie').split(';')[0]
      assert.match(cookie,/^shelf=[0-9a-f]{48}$/)
      await response.arrayBuffer()
      return cookie
    }))
    assert.equal(new Set(cookies).size,sessions)
    await Promise.all(cookies.map(async(cookie,i)=>{
      const item='Record '+i
      await read(cookie,[item])
      for(const [intent,expected] of [['save',['Same',item]],['save',['Same',item]],['remove',[item]]]) {
        const response=await post('Same',cookie,200,{accept},intent)
        assert.match(response.headers.get('cache-control'),/no-store/)
        assert.deepEqual((await response.json()).data.titles,expected)
      }
      const state=await (await send('/search',200,{cookie,accept})).json()
      assert.deepEqual(state.data.titles,[item])
    }))
    await read(null,[])
    return {cookies,bytes}
  } finally {
    server.kill('SIGTERM')
    const timer=setTimeout(()=>server.kill('SIGKILL'),7000).unref()
    try { assert.deepEqual(await closed,[0,null]) } finally { clearTimeout(timer) }
  }
}
try {
  const {cookies,bytes}=await check()
  await check(cookies)
  console.log(JSON.stringify({target,version,sha256,workers,sessions,requests:ids.size,bytes,restarted:true}))
} finally {rmSync(cwd,{recursive:true,force:true})}
