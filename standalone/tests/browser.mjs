// Dynamic React and API checks for the exact standalone application.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { eventually } from '../../tests/support.mjs'
import { assertResponse, data, hash, navAccept, publicOnly, runCase, snapshot, visit, watchPage } from './helpers.mjs'

const source = join(import.meta.dirname, 'fixture')
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-)4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i
const bigPath = '/large files/音.bin'
function bigAsset() {
  const bytes = Buffer.alloc(2 * 1024 * 1024 + 101)
  for (let i=0;i<bytes.length;i++) bytes[i] = (i * 73) ^ (i >>> 11) ^ (i >>> 15)
  return bytes
}

function setup(app,pkg,args) {
  if (args.hello) {
    for (const path of ['app/api','app/failure','app/probe','lib']) rmSync(join(app,path),{recursive:true})
    return
  }
  // Both are exact, transitive dependencies of the locked Bless distribution.
  Object.assign(pkg.dependencies, {jsesc:'3.1.0',ms:'2.1.3'})
  mkdirSync(join(app,'public/large files'))
  writeFileSync(join(app,'public',bigPath),bigAsset())
}

// Every ticket starts outside the server under test. Holding the reply until
// the test receives the first bytes distinguishes streaming from buffering.
async function oracle() {
  const calls = new Map(), pending = new Map(), aborted = new Set()
  const host = createServer((req,res)=>{
    const url = new URL(req.url,'http://localhost')
    const name = url.searchParams.get('id')
    const ticket = randomUUID()
    const log = calls.get(name) ?? []
    calls.set(name,[...log,ticket])
    const reply = ()=>{
      const payload = JSON.stringify({ticket})
      res.writeHead(200, {'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)})
      res.end(payload)
    }
    if (url.pathname !== '/hold') return reply()
    pending.set(name,reply)
    res.on('close',()=>{
      if (!res.writableEnded) aborted.add(name)
      pending.delete(name)
    })
  })
  host.listen(Number(process.env.BLESS_ORACLE_PORT ?? 0),'127.0.0.1')
  await once(host,'listening')
  return {port:String(host.address().port), calls, pending, aborted, close:async()=>{
    const closed = once(host,'close')
    host.close()
    host.closeAllConnections()
    await closed
  }}
}

async function hello({browser,mark,report}, server) {
  const name = 'Zoë-東京-' + randomUUID()
  const note = '海 🎧 <night> & "</script>" + ' + randomUUID()
  const path = '/hello/' + encodeURIComponent(name) + '?' + new URLSearchParams({note})
  const noJS = await browser.newPage({javaScriptEnabled:false})
  const first = await visit(noJS,server,path,false)
  if (report.build) assert.equal(first.build,report.build)
  report.build = first.build
  assert.equal(first.route.pattern,'/hello/[name]')
  assert.deepEqual(first.data, {name,note,id:first.data.id})
  assert.match(first.data.id,uuid)
  assert.equal(await noJS.locator('main h1').textContent(),'Hello, '+name)
  assert.equal(await noJS.locator('main p').textContent(),note)
  assert.equal(await noJS.locator('main output').textContent(),first.data.id)
  await visit(noJS,server,'/',false)
  await noJS.getByRole('textbox').fill('New presses & tea')
  await noJS.getByRole('button',{name:'Send greeting'}).click()
  await noJS.waitForURL('**/hello/House?*')
  assert.equal(await noJS.locator('main p').textContent(),'New presses & tea')
  await noJS.close()
  mark('Fresh Unicode path and escaped note in server HTML, form works without JavaScript')

  const page = await browser.newPage()
  const watched = watchPage(page,server)
  const second = await visit(page,server,path)
  const button = page.locator('main button')
  assert.match(second.data.id,uuid)
  assert.notEqual(first.data.id,second.data.id)
  assert.equal(await page.locator('main output').textContent(),second.data.id)
  assert.equal(await page.locator('main p').textContent(),note)
  await button.click()
  assert.equal(await button.textContent(),'Stars 1')
  assert.equal(await page.locator('main output').textContent(),second.data.id)
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--fixture').trim()),'warm')
  assert.deepEqual(watched.nav, [], 'Hydration refetched page data')
  assert.equal(watched.docs.length,1)
  await watched.check()
  await page.close()
  mark('React hydrated the original snapshot and updated a hook without a second data request',
    {differentDocumentIds:first.data.id!==second.data.id,clientScripts:watched.scripts.length})

  const fromGet = await data(server,path)
  assert.equal(fromGet.decision,'fresh')
  assert.equal(fromGet.data.name,name)
  assert.equal(fromGet.data.note,note)
  assert.match(fromGet.data.id, uuid)
  assert.equal(new Set([first.data.id,second.data.id,fromGet.data.id]).size,3)
  const head = await server.get(path,{method:'HEAD'})
  assertResponse(head,200,'text/html')
  assert.equal((await head.arrayBuffer()).byteLength,0)
  const meta = await server.get(second.route.modules.at(-1),{headers:{'accept-encoding':'identity'}})
  assertResponse(meta,200,'text/javascript')
  assert.match(meta.headers.get('cache-control'),/immutable/)
  publicOnly(await meta.text(), 'page chunk')
  mark('Fresh navigation JSON, HEAD and immutable browser chunks')
}

async function packages({browser,mark},server,service) {
  const name = 'press-'+randomUUID()
  const note = 'Café ⛵'
  const path = '/probe/'+name+'?'+new URLSearchParams({note})
  const page = await browser.newPage()
  const watched = watchPage(page,server)
  const response = await page.goto(server.url+path)
  assert.equal(response.status(),200)
  const state = snapshot(await response.text())
  assert.deepEqual(service.calls.get(name), [state.data.ticket])
  assert.match(state.data.ticket,uuid)
  assert.equal(response.headers()['x-pressing'],state.data.ticket)
  assert.equal(state.data.formatted,'"Caf\\u00E9 \\u26F5"')
  await page.waitForSelector('html[data-bless-ready=true]')
  assert.equal(await page.locator('section[aria-label="Pressing desk"] output').textContent(),state.data.ticket)
  assert.equal(await page.locator('main pre').textContent(),state.data.formatted)
  assert.equal(await page.locator('main').evaluate(el=>getComputedStyle(el).getPropertyValue('--pressing').trim()),'limited')
  const scripts = watched.scripts.length
  await page.getByRole('button',{name:'Seconds 0'}).click()
  await page.getByRole('button',{name:'Seconds 90'}).waitFor()
  assert.ok(watched.scripts.length>scripts,'No lazy client chunk loaded')
  assert.deepEqual(service.calls.get(name),[state.data.ticket],'Loader refetched data while hydrating')
  assert.deepEqual(watched.nav,[])
  mark('Instrumented loader ran once through async HTTP, server jsesc and lazy client ms produced checked results',
    {loaderCalls:service.calls.get(name).length,lazyScripts:watched.scripts.length-scripts})

  await page.getByRole('button',{name:'Layout 0'}).click()
  const hello = page.getByRole('link',{name:'Hello',exact:true})
  await hello.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('heading',{name:'Hello, Encore'}).waitFor()
  assert.equal(await page.evaluate(()=>document.activeElement?.tagName),'H1')
  await page.goBack()
  await page.getByRole('heading',{name}).waitFor()
  assert.equal(service.calls.get(name).length,2)
  assert.equal(await page.locator('main output').textContent(),service.calls.get(name)[1])
  await page.goForward()
  await page.getByRole('heading',{name:'Hello, Encore'}).waitFor()
  await page.goBack()
  await page.getByRole('heading',{name}).waitFor()
  assert.equal(service.calls.get(name).length,3)
  await page.getByRole('button',{name:'Desk 0'}).click()
  await page.getByRole('link',{name:'Summary'}).click()
  await page.getByRole('heading',{name:'Pressing summary'}).waitFor()
  await page.getByRole('button',{name:'Desk 1'}).waitFor()
  assert(!service.calls.has('summary'),'Parameterized route won over a literal sibling')
  await page.getByRole('link',{name:'Redirect'}).click()
  await page.getByRole('heading',{name:'Hello, Redirected'}).waitFor()
  assert.equal(new URL(page.url()).pathname,'/hello/Redirected')
  await page.getByRole('button',{name:'Layout 1'}).waitFor()
  assert.equal(watched.docs.length,1)
  assert(watched.nav.includes('/hello/Encore') && watched.nav.includes('/probe/'+name))
  await watched.check()
  await page.close()
  mark('Static route precedence, nested layouts, keyboard navigation, focus, Back, Forward and redirect preserved the document and layout state')

  const keys = Array.from({length:12},()=>randomUUID())
  await Promise.all(keys.map(async (key,i)=>{
    const color = 'color-'+i
    const visitor = 'session='+key
    const result = await data(server,'/probe/'+key+'?note='+i,{'x-color':color,cookie:visitor})
    assert.equal(result.data.name,key)
    assert.equal(result.data.visitor,visitor)
    assert.equal(result.data.color,color)
    assert.equal(result.data.note,String(i))
    assert.deepEqual(service.calls.get(key),[result.data.ticket])
    assert.equal(result.headers.get('x-pressing'),result.data.ticket)
  }))
  mark('Concurrent loader requests kept cookies, headers, params and external tickets separate',{requests:keys.length})
}

async function routes({mark},server) {
  const asset = bigAsset()
  const path = encodeURI(bigPath)
  const large = await server.get(path)
  assertResponse(large,200,'application/octet-stream')
  assert.match(large.headers.get('cache-control'),/must-revalidate/)
  const bytes = Buffer.from(await large.arrayBuffer())
  assert.equal(bytes.length,asset.length)
  assert.equal(hash(bytes),hash(asset))
  const head = await server.get(path,{method:'HEAD'})
  assertResponse(head,200,'application/octet-stream')
  assert.equal(Number(head.headers.get('content-length')),asset.length)
  assert.equal((await head.arrayBuffer()).byteLength,0)
  for (const missing of ['/absent.png','/lib/oracle.server.ts','/app/hello/x/page.tsx','/_bless/dev']) {
    const result = await server.get(missing)
    assertResponse(result,404)
    publicOnly(await result.text(),'missing file')
  }
  mark('Byte-exact GET and HEAD for a large Unicode asset and no exposure of private files',
    {bytes:bytes.length,sha256:hash(bytes)})

  const reply = await server.get('/api/message/caf%C3%A9?tag=one&tag=a+b&tag=%2B')
  assertResponse(reply,200,'application/json')
  assert.deepEqual(await reply.json(),{slot:'café',keys:['one','a b','+']})
  const text = 'Đisk 🎵 ' + randomUUID() + '\n'.repeat(70 * 1024)
  const post = await server.get('/api/message/draft',{method:'POST',body:text})
  assertResponse(post,201,'application/json')
  assert.deepEqual(post.headers.getSetCookie(),['first=one; HttpOnly; Path=/','second=two; HttpOnly; Path=/'])
  assert.equal(post.headers.get('x-saved'),'yes')
  const body = await post.json()
  assert.equal(body.slot,'draft')
  assert.equal(hash(body.text),hash(text))
  const method = await server.get('/api/message/none',{method:'PATCH'})
  assertResponse(method,405)
  assert.deepEqual(method.headers.get('allow')?.split(/,\s*/).sort(),['GET','HEAD','OPTIONS','POST'])
  await method.text()
  mark('Timers, repeated query values, decoded API params, 70 KiB POST, two cookies and method handling')

  const redirect = await server.get('/failure/redirect')
  assertResponse(redirect,303)
  assert.equal(redirect.headers.get('location'),'/hello/Redirected?note=Arrived')
  await redirect.text()
  for (const [url,code] of [['/failure/missing',404],['/failure/loader',500],['/failure/invalid',500],
    ['/failure/render',500],['/api/message/rejected',500]]) {
    for (const accept of ['text/html',navAccept]) {
      if (accept===navAccept && url==='/failure/render') continue // JSON navigation does not render a component.
      const result = await server.get(url,{headers:{accept}})
      assertResponse(result,code)
      const raw = await result.text()
      publicOnly(raw,'error response')
      assert.doesNotMatch(raw,/Deliberate component failure|\.tsx|file:\/\/|Error:/)
      if (accept===navAccept) assert.equal(JSON.parse(raw).error.status,code)
    }
  }
  assert.equal((await data(server,'/hello/Working')).data.name,'Working')
  mark('Redirect, 404, rejected loader and handler, non-JSON data, render error and subsequent recovery')
}

async function asyncChecks({mark},server,service) {
  const stream = randomUUID()
  const streamed = await server.get('/api/stream?id='+stream,{signal:AbortSignal.timeout(5000)})
  assertResponse(streamed,200,'text/plain')
  const reader = streamed.body.getReader()
  let start = ''
  while (start.length < 'early\n'.length) {
    const next = await reader.read()
    assert(!next.done,'Stream closed before its first chunk')
    start += Buffer.from(next.value).toString()
  }
  assert.equal(start,'early\n')
  await eventually(()=>service.pending.has(stream))
  // Other work must complete while this response is waiting for an external result.
  const asset = await server.get('/mark.svg')
  assertResponse(asset,200,'image/svg+xml')
  assert.match(await asset.text(),/<svg/)
  assert.equal((await data(server,'/hello/Independent')).data.name,'Independent')
  service.pending.get(stream)()
  let text = ''
  for (;;) {
    const {done,value} = await reader.read()
    if (done) break
    text += Buffer.from(value).toString()
  }
  assert.deepEqual(service.calls.get(stream),[text])
  mark('First streamed bytes and independent asset and React responses arrived before upstream release')

  const key = randomUUID()
  const controller = new AbortController()
  const response = server.get('/api/message/'+key+'?hold=1',{signal:controller.signal})
    .then(()=>null,error=>error.name)
  await eventually(()=>service.pending.has(key))
  controller.abort()
  assert.equal(await response,'AbortError')
  await eventually(()=>service.aborted.has(key))
  assert.equal((await data(server,'/hello/Recovered')).data.name,'Recovered')
  mark('Client disconnect cancelled native fetch and subsequent requests succeeded')
}

await runCase({name:'greetings',source,setup}, async task=>{
  const service = task.args.hello ? null : await oracle()
  try {
    const server = await task.start(service ? {BLESS_TEST_PORT:service.port} : {})
    await hello(task,server)
    if (service) {
      await packages(task,server,service)
      await routes(task,server)
      await asyncChecks(task,server,service)
    }
  } finally { await service?.close() }
})
