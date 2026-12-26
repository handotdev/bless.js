// Exercise actual packaged listeners, including the pinned standalone host.
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { join } from 'node:path'
import { command, eventually, json, root, serve } from './support.mjs'
import { testSDK } from './test-sdk.mjs'
import { launch } from '../standalone/tests/service.mjs'
import { inspectTrace } from '../packages/blessjs/src/trace.mjs'

const dir = mkdtempSync(join(root, '.work/server-limits-'))
const app = join(dir, 'limits')
const env = { ...process.env, VESSEL_RUNTIME_CACHE:join(dir, 'cache') }
for (const key of ['VESSEL_REQUEST_TIMEOUT_MS', 'VESSEL_STREAM_IDLE_TIMEOUT_MS', 'VESSEL_MAX_BODY_BYTES','VESSEL_ACCESS_LOG']) delete env[key]
const short = { ...env, VESSEL_REQUEST_TIMEOUT_MS:'650', VESSEL_STREAM_IDLE_TIMEOUT_MS:'350', VESSEL_MAX_BODY_BYTES:'128', VESSEL_ACCESS_LOG:'json' }
const large = { ...env, VESSEL_REQUEST_TIMEOUT_MS:'15000', VESSEL_STREAM_IDLE_TIMEOUT_MS:'12000', VESSEL_MAX_BODY_BYTES:'2097152' }

const source = `
  let cancelled = 0, aborted = 0
  const pause = (ms:number) => new Promise(resolve => setTimeout(resolve, ms))
  export async function GET(request: Request, {requestId}: {requestId?: string}) {
    const mode = new URL(request.url).searchParams.get('mode')
    if (!mode) return Response.json({cancelled,aborted})
    if (mode === 'id') return Response.json({requestId,fromClient:request.headers.get('x-vessel-request-id')},
      {headers:{'X-Vessel-Request-Id':'PRIVATE_OVERRIDE'}})
    request.signal.addEventListener('abort', () => aborted++)
    if (mode === 'wait') {
      await pause(10500)
      return new Response('late')
    }
    const encoder = new TextEncoder()
    let count = 0, alive = true
    return new Response(new ReadableStream({
      async pull(c) {
        if (count++) await pause(mode === 'long' ? 1050 : 110)
        if (!alive) return
        if (mode === 'fail' && count === 2) throw new Error('PRIVATE_ERROR')
        if (mode === 'empty' || (mode === 'idle' && count > 1)) c.enqueue(new Uint8Array(0))
        else {
          c.enqueue(encoder.encode(count === 1 ? 'start' : '.'))
          if (count === 11) c.close()
        }
      },
      cancel() { alive = false; cancelled++ }
    }))
  }
  export async function POST(request:Request) {
    return new Response(String((await request.arrayBuffer()).byteLength))
  }
`

function post(server, bytes, chunked) {
  return new Promise((resolve, reject) => {
    const headers = chunked ? {} : { 'content-length':String(bytes) }
    const req = request(server.url + '/feed', { method:'POST', headers, signal:AbortSignal.timeout(5000) }, res => {
      let text = ''
      res.on('data', part => { text += part })
      res.on('error', reject)
      res.on('end', () => resolve([res.statusCode, text]))
    })
    req.on('error', reject)
    if (chunked) req.write('x')
    req.end(Buffer.alloc(bytes - Number(chunked)))
  })
}

async function checkActive(server, mode) {
  const begin = performance.now()
  const res = await server.get('/feed?mode=' + mode, {signal:AbortSignal.timeout(18000)})
  assert.equal(res.status, 200)
  const reader = res.body.getReader()
  const head = await reader.read()
  assert.equal(Buffer.from(head.value).toString(), 'start')
  assert.ok(performance.now() - begin < (mode === 'long' ? 5000 : 650))
  let text = ''
  while (true) {
    const {value,done} = await reader.read()
    if (done) break
    text += Buffer.from(value).toString()
  }
  assert.equal(text, '..........')
  assert.ok(performance.now() - begin >= (mode === 'long' ? 10000 : 1000))
}

async function checkSmall(server, id, build, engine) {
  const state = async () => (await server.get('/feed')).json()
  for (const chunked of [true,false]) {
    assert.deepEqual(await post(server, 128, chunked), [200,'128'])
    assert.equal((await post(server, 129, chunked))[0], 413)
  }
  await checkActive(server,'short')
  const empty = await server.get('/feed?mode=empty')
  assert.equal(empty.status, 504)
  await empty.text()
  await eventually(async () => (await state()).cancelled === 1)
  assert.equal((await state()).aborted, 1)
  const idle = await server.get('/feed?mode=idle')
  assert.equal(idle.status, 200)
  const reader = idle.body.getReader()
  assert.equal(Buffer.from((await reader.read()).value).toString(), 'start')
  await assert.rejects(reader.read(), /terminated|aborted|network/i)
  await eventually(async () => (await state()).cancelled === 2)
  assert.equal((await state()).aborted, 2)
  await eventually(() => inspectTrace(build, id, '/feed?mode=idle')?.interrupted)
  const log = response => eventually(() => {
    const requestId = response.headers.get('x-vessel-request-id')
    assert.match(requestId,/^[a-f0-9-]{36}$/)
    const matching = server.logs().split('\n').filter(line=>line.startsWith('{"event":"vessel.request"') && line.includes(requestId))
    if (!matching.length) return
    assert.equal(matching.length,1)
    const row = JSON.parse(matching[0])
    assert.equal(row.engine,engine)
    assert.equal(row.requestId,requestId)
    assert.equal(row.status,response.status)
    assert(row.durationMs>=0)
    return row
  })
  assert.equal((await log(empty)).outcome,'timeout')
  assert.equal((await log(idle)).outcome,'timeout')
  const interrupted = await server.get('/feed?mode=fail')
  assert.equal(interrupted.status,200)
  await assert.rejects(interrupted.text())
  assert.equal((await log(interrupted)).outcome,'interrupted')
  const headers = {'X-Vessel-Request-Id':'PRIVATE_ID',authorization:'Bearer PRIVATE_TOKEN',cookie:'key=PRIVATE_COOKIE'}
  // No request access until the loader has resumed after its deadline.
  // The signal must already be aborted, even for a warm parameter route.
  const data = {accept:'application/vnd.vessel+json'}
  const count = async () => (await (await server.get('/context/count',{headers:data})).json()).data.aborted
  assert.equal(await count(),0)
  const expired = await server.get('/context/expired')
  assert.equal(expired.status,504)
  await expired.text()
  assert.equal((await log(expired)).outcome,'timeout')
  await eventually(async () => (await count()) === 1)
  for (const method of ['GET','HEAD','GET']) {
    const user = 'PRIVATE_'+method
    const current = await server.get('/context/read?source=PRIVATE_QUERY',{
      method,headers:{...data,...headers,cookie:user}
    })
    assert.equal(current.status,200)
    const row = await log(current)
    assert.equal(row.route,'/context/[id]')
    assert.equal(current.headers.get('x-observed'),row.requestId+' '+method+' '+user)
    if (method==='HEAD') assert.equal(await current.text(),'')
    else assert.equal((await current.json()).data.aborted,1)
  }
  const api = await server.get('/feed?mode=id&key=PRIVATE_QUERY',{headers})
  const record = await log(api)
  assert.equal(record.outcome,'complete')
  assert.equal(record.kind,'api')
  assert.deepEqual(await api.json(),{requestId:record.requestId,fromClient:null})
  const target = '/read/PRIVATE_ROUTE'
  const first = await server.get(target)
  const second = await server.get(target)
  assert.equal((await log(first)).cache,'miss')
  assert.equal((await log(second)).cache,'hit')
  assert.notEqual(first.headers.get('x-vessel-request-id'),second.headers.get('x-vessel-request-id'))
  assert.equal(first.headers.get('x-load'),null)
  const personal = await server.get(target,{headers})
  assert.equal((await log(personal)).route,'/read/[item]')
  assert.equal(personal.headers.get('x-load'),personal.headers.get('x-vessel-request-id'))
  const saved = await server.get(target,{method:'POST',headers:{origin:server.url},body:new URLSearchParams({key:'PRIVATE_BODY'}),redirect:'manual'})
  assert.equal(saved.status,303)
  assert.equal(saved.headers.get('x-save'),(await log(saved)).requestId)
  assert.doesNotMatch(server.logs(),/PRIVATE_/)
}

async function withServer(start, check) {
  const server = await start
  try { await check(server) }
  catch (error) { console.error(server.logs()); throw error }
  finally { await server.stop() }
}

try {
  mkdirSync(join(app, 'app/feed'), {recursive:true})
  copyFileSync(join(root, 'tests/fixture/tsconfig.json'), join(app,'tsconfig.json'))
  writeFileSync(join(app,'app/page.tsx'), 'export default function Home(){return <main>Limits</main>}')
  writeFileSync(join(app,'app/feed/route.ts'), source)
  mkdirSync(join(app,'app/context/[id]'),{recursive:true})
  writeFileSync(join(app,'app/context/[id]/page.tsx'),`
    import type { LoadContext } from "vessel-react"
    let aborted = 0
    export async function load(ctx:LoadContext<'id'>) {
      if (ctx.params.id === 'expired') {
        await new Promise(resolve => setTimeout(resolve,950))
        if (ctx.request.signal.aborted) aborted++
      } else if (ctx.params.id === 'read') {
        await Promise.resolve()
        const { request, headers, requestId } = {...ctx}
        if (!(request instanceof Request) || request !== ctx.request || request.signal.aborted ||
            request.headers.has('x-vessel-request-id') || new URL(request.url).search !== '?source=PRIVATE_QUERY')
          throw Error('wrong request')
        headers.set('X-Observed',requestId+' '+request.method+' '+request.headers.get('cookie'))
      }
      return {aborted}
    }
    export default function Page(){return <main>Context</main>}
  `)
  mkdirSync(join(app,'app/read/[item]'),{recursive:true})
  writeFileSync(join(app,'app/read/[item]/page.tsx'),`
    import type { LoadContext, ActionContext } from "vessel-react"
    export const cache = {seconds:30}
    export function load({requestId,headers}:LoadContext) {
      if (requestId) headers.set('X-Load',requestId)
      return {data:'PRIVATE_LOADER'}
    }
    export function action({requestId,headers}:ActionContext) {
      if (requestId) headers.set('X-Save',requestId)
    }
    export default function Page(){return <main>Hello</main>}
  `)
  const bin = testSDK(app)
  command(app, ['build','--standalone','--offline'], env, bin)
  const build = join(app,'.vessel/build')
  const {id} = json(join(build,'manifest.json'))
  assert.throws(() => command(app, ['start'], large, bin), /--engine node/)
  assert.throws(() => command(app, ['dev','--engine','node'], {...env,VESSEL_REQUEST_TIMEOUT_MS:'off'}, bin), /VESSEL_REQUEST_TIMEOUT_MS/)
  for (const engine of ['blood','node']) {
    await withServer(serve(app,{engine,bin,env:short}), server => checkSmall(server,id,build,engine))
    console.log(engine, 'verified body limits, first-byte and idle cancellation, private access logs, stream errors, tracing and recovery')
  }
  const all = await Promise.allSettled([
    withServer(serve(app,{engine:'blood',bin,env}), server => checkActive(server,'long')),
    withServer(serve(app,{engine:'node',bin,env}), server => checkActive(server,'long')),
    withServer(launch(join(app,'dist/limits'),{cwd:dir}), server => checkActive(server,'long')),
    withServer(serve(app,{engine:'node',bin,env:large}), async server => {
      assert.equal((await server.get('/feed')).headers.get('x-vessel-request-id'),null)
      assert.deepEqual(await post(server, 2097152, true), [200,'2097152'])
      assert.equal((await post(server, 2097153, true))[0], 413)
      assert.equal(await (await server.get('/feed?mode=wait', {signal:AbortSignal.timeout(18000)})).text(), 'late')
    })
  ])
  for (const result of all) if (result.status === 'rejected') throw result.reason
  console.log('All three listeners streamed past 10s. Direct Node accepted 2 MiB and a 10.5s handler.')
} finally {
  rmSync(dir, {recursive:true, force:true})
}
