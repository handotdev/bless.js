// A deterministic unit harness. The real executable is exercised separately.
// Bundle the production renderer and React into a fresh JS realm per test.
// Leave that realm free of Node's built-in Web APIs to catch accidental use.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { Script, createContext } from 'node:vm'
import { build } from 'esbuild'

const app = `
import './globals.mjs'
import { install } from './renderer.mjs'
import { createElement as h, useState } from 'react'
import { setTimeout as sleep } from './shims/timers-promises.mjs'
import { readFile } from './shims/fs-promises.mjs'
import { randomBytes } from './shims/crypto.mjs'
import { dirname } from './shims/path.mjs'
import { mkdirSync } from './shims/fs.mjs'
import { DatabaseSync } from './shims/sqlite.mjs'
globalThis.shims = { sleep, readFile, randomBytes, dirname, mkdirSync, DatabaseSync }
globalThis.state = { calls:0, imports:0, pulled:0, canceled:0, aborted:0 }
const layout = { default:({children}) => h('main', null, children) }
const page = {
  async load({request, params, headers}) {
    const count = ++state.calls
    const {searchParams:q} = new URL(request.url)
    const cookie = request.headers.get('cookie')
    const note = q.get('note')
    if (note === 'reject') throw new Error('PRIVATE')
    if (note === 'bad-data') return new Map()
    if (note === 'missing') throw new Response('PRIVATE', {status:404})
    if (note === 'go') throw Response.redirect(new URL('/',request.url), 307)
    if (note === 'wait') await sleep(3, null, {signal:request.signal})
    if (note === 'pause') await new Promise((resolve,reject) => {
      state.release = resolve
      request.signal.addEventListener('abort', () => { state.aborted++; reject(request.signal.reason) })
    })
    if (note === 'set') headers.append('set-cookie', 'sid=' + count)
    return { name:params.name, note, count, cookie }
  },
  default({data}) {
    if (data.note === 'render') throw new Error('PRIVATE')
    const [name] = useState(data.name)
    return h('button', null, name + ' ' + data.note)
  }
}
const api = {
  async GET(request,{params}) {
    request.signal.addEventListener('abort', () => state.aborted++)
    if (params.name === 'fetch') return fetch('http://127.0.0.1:1234/echo', {
      method:'POST', headers:{'x-app':'yes'}, body:'résumé', signal:request.signal
    })
    if (params.name === 'early') return new Response(new ReadableStream({
      pull(c) { c.error(new Error('PRIVATE')) }
    }))
    if (params.name.startsWith('stream')) return new Response(new ReadableStream({
      pull(c) {
        if (state.pulled === 1 && params.name === 'stream-error') return c.error(new Error('PRIVATE'))
        c.enqueue(new Uint8Array([++state.pulled]))
        if (state.pulled === 4) c.close()
      },
      cancel() { state.canceled++ }
    }))
    if (params.name === 'fail') return 'PRIVATE'
    if (params.name === 'write') globalThis[Symbol.for('bless.invalidate')]()
    return new Response('ok')
  },
  async POST(request) {
    const headers = new Headers()
    headers.append('Set-Cookie','a=1; HttpOnly')
    headers.append('Set-Cookie','b=2; Secure')
    headers.set('X-Bless-Engine','forged')
    headers.set('Content-Length', '42')
    return Response.json({ body:await request.json(), url:request.url }, {status:201,headers})
  }
}
const browser = {id:'p',css:['/style.css']}
install({id:'build', index:[browser], boot:'/boot.js', routes:[
  {id:'p',kind:'page',pattern:'/hi/[name]',loader:true,seconds:2,browser,js:['/boot.js','/view.js']},
  {id:'a',kind:'api',pattern:'/api/[name]'}
]}, { p:async () => { state.imports++; return [layout,page] }, a:async () => [api] })
`
const output = await build({
  stdin:{ contents:app, resolveDir:fileURLToPath(new URL('../../packages/blessjs/src/standalone/',import.meta.url)) },
  bundle:true, write:false, platform:'neutral', format:'iife', target:'es2022',
  define:{'process.env.NODE_ENV':'"production"'}, conditions:['edge-light'], mainFields:['module','main']
})
const script = new Script(output.outputFiles[0].text)
const turn = () => new Promise(resolve => setImmediate(resolve))
const navigation = [['accept','application/vnd.bless+json']]
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8',{ignoreBOM:true})

function fixture(env = {}) {
  let sequence = 0
  const calls = new Map(), timers = new Map(), pending = new Map()
  const native = {
    now:() => performance.now(), env:key => env[key], log:() => {}, pid:88,
    encode:value => encoder.encode(value), decode:data => decoder.decode(data),
    random:n => new Uint8Array(randomBytes(n)),
    timer(ms, cb) {
      const token = ++sequence
      const invoke = () => { timers.delete(token); cb() }
      timers.set(token, { ms, invoke, alarm:ms === 9000 ? undefined : setTimeout(invoke,ms) })
      return token
    },
    cancelTimer(token) { clearTimeout(timers.get(token)?.alarm); timers.delete(token) },
    fetch(url,method,pairs,body,complete) {
      const token = ++sequence
      pending.set(token, { url, method, pairs, body, finish(...args) { pending.delete(token); complete(...args) } })
      return token
    },
    cancelFetch(token) { pending.delete(token) },
    respond(id,status,pairs,body) {
      const call = calls.get(id)
      Object.assign(call, {status,headers:new Headers(pairs),body,ends:call.ends+1})
    },
    start(id,status,pairs) { Object.assign(calls.get(id), {status,headers:new Headers(pairs)}) },
    write(id,bytes,done) { const call = calls.get(id); call.chunks.push(...bytes); call.resume = done },
    end(id) { calls.get(id).ends++ },
    fail(id) { calls.get(id).failed = true }
  }
  const ctx = createContext({ __blessNative:native, Uint8Array, ArrayBuffer, DataView, Float32Array, Float64Array })
  script.runInContext(ctx)
  function start(path, method = 'GET', extra = [], body = '') {
    const id = ++sequence
    const route = path.startsWith('/api/') ? 'a' : 'p'
    const call = {id,chunks:[],ends:0,cancel:() => ctx.__blessCancel(id)}
    calls.set(id,call)
    call.done = ctx.__blessDispatch(id, route, method, path, [['host','test:8080'],...extra], encoder.encode(body))
    return call
  }
  async function send(...args) {
    const call = start(...args)
    await call.done
    assert.equal(call.ends,1)
    return call
  }
  return {ctx, start, send, timers, pending, native, state:ctx.state}
}

test('real React SSR uses layouts, hooks, safe boot data and the same navigation snapshot', async () => {
  const {send,state} = fixture()
  const path = '/hi/%E6%B1%89?note=%3C%2Fscript%3E%26'
  const response = await send(path)
  assert.equal(response.status,200)
  assert.match(response.body, /<main><button>汉 &lt;\/script&gt;&amp;<\/button><\/main>/)
  assert.match(response.body, /<link rel="stylesheet" data-bless-css href="\/style.css">/)
  assert.match(response.body, /<link rel="modulepreload" href="\/view.js">/)
  assert.match(response.headers.get('server-timing'), /load;dur=.*render;dur=.*handler;dur=/)
  const raw = response.body.match(/id="__bless" type="application\/json">([^<]+)<\/script>/)[1]
  const snapshot = await send(path,'GET',navigation)
  assert.deepEqual(JSON.parse(snapshot.body),JSON.parse(raw))
  assert.equal(JSON.parse(raw).data.note,'</script>&')
  assert.equal(snapshot.headers.get('x-bless-cache'),'hit')
  assert.equal(state.calls,1)
  assert.equal(state.imports,1)
})

test('private results stay isolated, concurrent public reads join, and mutation invalidates', async () => {
  const {send,state} = fixture()
  const read = (note,cookie) => send('/hi/A?note=' + note,'GET',cookie ? [...navigation,['cookie',cookie]] : navigation)
  const pair = await Promise.all([read('wait'),read('wait')])
  assert.equal(state.calls,1)
  assert.deepEqual(pair.map(r=>r.headers.get('x-bless-cache')),['miss','coalesced'])
  const users = await Promise.all([read('wait','a'),read('wait','b')])
  assert.deepEqual(users.map(r=>JSON.parse(r.body).data.cookie),['a','b'])
  assert.ok(users.every(r=>r.headers.get('x-bless-cache') === 'bypass'))
  assert.equal(JSON.parse((await read('wait')).body).data.cookie,null)
  const split = await send('/hi/A','GET',[...navigation,['Cookie','a=1'],['cookie','b=2']])
  assert.equal(JSON.parse(split.body).data.cookie,'a=1; b=2')
  const cookies = await Promise.all([read('set'),read('set')])
  assert.notEqual(cookies[0].headers.get('set-cookie'),cookies[1].headers.get('set-cookie'))
  await send('/api/write')
  assert.equal((await read('wait')).headers.get('x-bless-cache'),'miss')
})

test('API JSON, duplicate cookies, method negotiation and trusted origin', async () => {
  const {send} = fixture({BLESS_ORIGIN:'https://app.local/'})
  const response = await send('/api/x','POST',[['x-forwarded-host','other']], '{"text":"🙌"}')
  assert.equal(response.status,201)
  assert.deepEqual(JSON.parse(response.body),{body:{text:'🙌'},url:'https://app.local/api/x'})
  assert.deepEqual(response.headers.getSetCookie(),['a=1; HttpOnly','b=2; Secure'])
  assert.equal(response.headers.has('content-length'),false)
  assert.equal(response.headers.has('x-bless-engine'),false)
  assert.equal((await send('/api/x','OPTIONS')).status,204)
  const disallowed = await send('/api/x','PATCH')
  assert.equal(disallowed.status,405)
  assert.match(disallowed.headers.get('allow'),/HEAD/)
  assert.equal((await send('/hi/A','POST')).status,405)
  assert.equal((await send('/api/x','POST',[],'x'.repeat(1048577))).status,413)
})

test('an abandoned reader cannot cancel a peer or refill an invalidated cache', async () => {
  const {state,start,send,timers} = fixture()
  const path = '/hi/slow?note=pause'
  const first = start(path,'GET',navigation)
  const second = start(path,'GET',navigation)
  await turn()
  assert.equal(state.calls,1)
  first.cancel()
  await first.done
  assert.equal(state.aborted,0)
  assert.equal(first.ends,0)
  state.release()
  await second.done
  assert.equal(second.status,200)
  assert.equal((await send(path)).headers.get('x-bless-cache'),'hit')
  await send('/api/write')
  const stale = start(path,'GET',navigation)
  await turn()
  await send('/api/write')
  state.release()
  await stale.done
  assert.equal(stale.headers.get('x-bless-cache'),'bypass')
  const last = start(path,'GET',navigation)
  await turn()
  assert.equal(state.calls,3)
  last.cancel()
  await last.done
  assert.equal(state.aborted,1)
  assert.equal(timers.size,0)
})

test('routing and application failures are sanitized, with subsequent requests still usable', async () => {
  const {send} = fixture()
  for (const [path,status] of [
    ['/hi/%2F',400], ['/hi/%2e%2e',400], ['/wrong',404], ['/hi/y?note=missing',404],
    ['/hi/y?note=reject',500], ['/hi/y?note=render',500], ['/hi/y?note=bad-data',500],
    ['/api/fail',500], ['/api/early',500]
  ]) {
    const result = await send(path)
    assert.equal(result.status,status,path)
    assert.doesNotMatch(result.body,/PRIVATE/)
  }
  const error = await send('/hi/A?note=reject','GET',navigation)
  assert.equal(JSON.parse(error.body).error.status,500)
  assert.equal((await send('/hi/A?note=go')).headers.get('location'),'http://test:8080/')
  assert.equal((await send('/api/ok')).body,'ok')
})

test('a pending fetch permits concurrent work and is released by completion, deadline and disconnect', async () => {
  const {start,send,pending,timers,state,ctx} = fixture()
  await assert.rejects(ctx.fetch('http://example.org/'),/127\.0\.0\.1/)
  await assert.rejects(ctx.fetch('http://localhost/',{redirect:'follow'}),/redirect/)
  assert.equal(pending.size,0)
  const slow = start('/api/fetch')
  await turn()
  const [upstream] = pending.values()
  assert.equal(upstream.method,'POST')
  assert.equal(decoder.decode(upstream.body),'résumé')
  assert.equal(new Headers(upstream.pairs).get('x-app'),'yes')
  assert.equal((await send('/api/ok')).body,'ok')
  upstream.finish(null,202,[['x-upstream','1']],encoder.encode('result'))
  await slow.done
  assert.equal(slow.status,202)
  assert.equal(decoder.decode(slow.body),'result')
  const expired = start('/api/fetch')
  await turn()
  Array.from(timers.values()).find(t => t.ms === 9000).invoke()
  await expired.done
  assert.equal(expired.status,504)
  assert.equal(expired.ends,1)
  const gone = start('/api/fetch')
  await turn()
  gone.cancel()
  await gone.done
  assert.equal(gone.ends,0)
  assert.equal(state.aborted,2)
  assert.equal(timers.size,0)
  assert.equal(pending.size,0)
})

test('stream writes wait for native drain, and cancellation reaches the source', async () => {
  const {start,state} = fixture()
  const stream = start('/api/stream')
  await turn()
  assert.deepEqual(stream.chunks,[1])
  assert.equal(state.pulled,2)
  for (let i = 1; i <= 4; i++) {
    assert.equal(stream.chunks.length,i)
    stream.resume(true)
    await turn()
  }
  await stream.done
  assert.deepEqual(stream.chunks,[1,2,3,4])
  assert.equal(stream.ends,1)
  const other = fixture()
  const disconnected = other.start('/api/stream')
  await turn()
  disconnected.cancel()
  disconnected.resume(false)
  await disconnected.done
  assert.equal(other.state.canceled,1)
  assert.equal(other.state.aborted,1)
  assert.equal(disconnected.ends,0)
})

test('stream errors after an initial write truncate instead of adding a second response', async () => {
  const {start,send} = fixture()
  const call = start('/api/stream-error')
  await turn()
  call.resume(true)
  await call.done
  assert.equal(call.failed,true)
  assert.equal(call.ends,0)
  assert.deepEqual(call.chunks,[1])
  assert.equal((await send('/api/ok')).status,200)
})

test('optional native tracing contains bounded metadata and timings only', async () => {
  const {native,send} = fixture()
  const traces = []
  native.trace = (...args) => traces.push(args)
  await send('/hi/A')
  assert.equal(traces.length,0)
  native.tracing = true
  await send('/hi/CONTROL?note=PRIVATE','GET',[['cookie','SECRET']])
  await send('/hi/A','GET',navigation)
  await send('/api/x')
  assert.equal(traces.length,3)
  assert.deepEqual(traces.map(t=>[t[1],t[2],t[6]]), [
    ['html',200,'bypass'], ['data',200,'hit'], ['api',200,'none']
  ])
  assert.ok(traces[0].slice(3,6).every(ms=>typeof ms === 'number' && ms >= 0))
  assert.equal(traces[1][5],-1)
  assert.doesNotMatch(JSON.stringify(traces),/CONTROL|PRIVATE|SECRET/)
  native.trace = () => { throw new Error('observation failed') }
  assert.equal((await send('/api/x')).status,200)
  native.timer = () => { throw new Error('timer pool full') }
  assert.equal((await send('/api/x')).status,503)
})

test('HTTP URLs and query mutation match the host reference for supported inputs', () => {
  const {ctx} = fixture()
  const base = 'https://EXAMPLE.local:443/one/two?keep=1#old'
  for (const input of [
    '/hi/汉 字?note=one+two&note=%F0%9F%91%8B&broken=%EF%41%GG',
    '../3/./4/%2e%2E/end?q=1&blank&=2&&', '?', '#here', '?h=#\u2028',
    'http://[0:0:0:0:0:0:0:1]:8080/x', '//example.org:80?set=1', '/x^y?q="a#b',
    'http://127.0.0.1:04822/?name=Jo%C3%AB&v=+&x=%2B'
  ]) {
    const expected = new URL(input,base), actual = new ctx.URL(input,base)
    assert.equal(actual.href, expected.href)
    assert.equal(actual.origin, expected.origin)
    assert.equal(String(actual.searchParams),String(expected.searchParams))
    const params = actual.searchParams
    actual.search = '?x=1&x=2&y=a'
    assert.deepEqual([...params.getAll('x')],['1','2'])
    params.append('note',"!'~")
    params.set('x','+')
    params.delete('y','a')
    params.sort()
    assert.equal(actual.search,'?note=%21%27%7E&x=%2B')
  }
  for (const invalid of ['file:///tmp/x','http://a@host/','http://[::2::1]/','http://127.1','https://x:99999'])
    assert.equal(ctx.URL.canParse(invalid),false)
  assert.throws(()=>fixture({BLESS_ORIGIN:'http://x/path'}),/single HTTP or HTTPS origin/)
})

test('UTF-8 boundaries and one-shot HTTP bodies', async () => {
  const {ctx} = fixture()
  const utf8 = new ctx.TextEncoder()
  assert.deepEqual(utf8.encode('A\ud800😀'),encoder.encode('A\ud800😀'))
  const into = new Uint8Array(4)
  const result = utf8.encodeInto('A😀',into)
  assert.equal(result.read,1)
  assert.equal(result.written,1)
  const text = new ctx.TextDecoder()
  const bytes = utf8.encode('\ufeff🙌')
  const collected = [...bytes].map(b=>text.decode(new Uint8Array([b]),{stream:true})).join('') + text.decode()
  assert.equal(collected,'🙌')
  assert.throws(()=>new ctx.TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array([0xff])),/Invalid UTF-8/)
  const input = encoder.encode('!ok!')
  const body = new ctx.Response(input.subarray(1,3))
  input.fill(0)
  const copy = body.clone()
  assert.equal(await body.text(),'ok')
  assert.equal(body.bodyUsed,true)
  await assert.rejects(body.bytes(),/already used/)
  assert.equal(decoder.decode(await copy.arrayBuffer()),'ok')
  assert.throws(()=>new ctx.Request('http://local/',{body:'abc'}),/Invalid request body/)
  assert.throws(()=>new ctx.Response('invalid',{status:204}),/Invalid response body/)
  assert.throws(()=>new ctx.Headers({'x-value':'a\r\nX-Other: injected'}),/Invalid HTTP header/)
  assert.throws(()=>new ctx.Headers({'bad key':'ok'}),/Invalid HTTP header/)
})

test('host-backed randomness, timer cancellation and packaged text imports', async () => {
  const {ctx,timers} = fixture({BLESS_TEST:'yes'})
  assert.equal(ctx.process.env.BLESS_TEST,'yes')
  assert.equal(ctx.process.pid,88)
  assert.throws(()=>{ ctx.process.env.BLESS_TEST = 'no' },/read-only/)
  assert.match(ctx.crypto.randomUUID(),/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/)
  const bytes = new Uint8Array(16)
  assert.equal(ctx.crypto.getRandomValues(bytes),bytes)
  assert.throws(()=>ctx.crypto.getRandomValues(new Float32Array(1)),/integer typed array/)
  assert.throws(()=>ctx.crypto.getRandomValues(new Uint8Array(65537)),{name:'QuotaExceededError'})
  assert.match(ctx.shims.randomBytes(24).toString('hex'),/^[a-f0-9]{48}$/)
  const abort = new ctx.AbortController()
  const pending = ctx.shims.sleep(500, 'late', {signal:abort.signal})
  abort.abort()
  await assert.rejects(pending,{name:'AbortError'})
  assert.equal(timers.size,0)
  assert.equal(await ctx.shims.sleep(1,'ready'),'ready')
  assert.equal(timers.size,0)
  ctx.__blessFiles = {'./lib/records.json':'["hello"]'}
  assert.equal(await ctx.shims.readFile('./lib/records.json','utf8'),'["hello"]')
  await assert.rejects(ctx.shims.readFile('../private.txt','utf8'),/not packaged/)
  await assert.rejects(ctx.shims.readFile('constructor','utf8'),/not packaged/)
})

test('directory and SQLite adapters validate inputs and avoid logging private paths or SQL', () => {
  const {ctx,native} = fixture()
  const {DatabaseSync,dirname,mkdirSync} = ctx.shims
  assert.equal(dirname('/tmp/a b/data.sqlite'),'/tmp/a b')
  assert.equal(dirname('test.sqlite'),'.')
  const logs = []
  native.log = text => logs.push(text)
  const error = () => { throw new Error('SENSITIVE') }
  native.mkdir = error
  assert.throws(()=>mkdirSync('SECRET',{recursive:true}),/SENSITIVE/)
  native.dbOpen = error
  assert.throws(()=>new DatabaseSync('SECRET'),/SENSITIVE/)
  native.dbOpen = () => 3
  native.dbExec = error
  const db = new DatabaseSync('SECRET')
  assert.throws(()=>db.exec('SQL_TOKEN'),/SENSITIVE/)
  assert.match(logs.join(' '),/SQLite/)
  assert.doesNotMatch(logs.join(' '),/SECRET|SENSITIVE|SQL_TOKEN/)
  native.dbQuery = (id,sql,args,mode) => ({id,sql,args:[...args],mode})
  const query = db.prepare('SELECT ?')
  assert.deepEqual(query.get('value'),{id:3,sql:'SELECT ?',args:['value'],mode:'get'})
  assert.throws(()=>db.prepare('SELECT 1\0'),/SQL string/)
  native.dbClose = () => {}
  db.close()
  assert.throws(()=>query.get(1),/closed/)
})
