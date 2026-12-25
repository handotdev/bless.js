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
for (const key of ['VESSEL_REQUEST_TIMEOUT_MS', 'VESSEL_STREAM_IDLE_TIMEOUT_MS', 'VESSEL_MAX_BODY_BYTES']) delete env[key]
const short = { ...env, VESSEL_REQUEST_TIMEOUT_MS:'650', VESSEL_STREAM_IDLE_TIMEOUT_MS:'350', VESSEL_MAX_BODY_BYTES:'128' }
const large = { ...env, VESSEL_REQUEST_TIMEOUT_MS:'15000', VESSEL_STREAM_IDLE_TIMEOUT_MS:'12000', VESSEL_MAX_BODY_BYTES:'2097152' }

const source = `
  let cancelled = 0, aborted = 0
  const pause = (ms:number) => new Promise(resolve => setTimeout(resolve, ms))
  export async function GET(request: Request) {
    const mode = new URL(request.url).searchParams.get('mode')
    if (!mode) return Response.json({cancelled,aborted})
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

async function checkSmall(server, id, build) {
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
  const bin = testSDK(app)
  command(app, ['build','--standalone','--offline'], env, bin)
  const build = join(app,'.vessel/build')
  const {id} = json(join(build,'manifest.json'))
  assert.throws(() => command(app, ['start'], large, bin), /--engine node/)
  assert.throws(() => command(app, ['dev','--engine','node'], {...env,VESSEL_REQUEST_TIMEOUT_MS:'off'}, bin), /VESSEL_REQUEST_TIMEOUT_MS/)
  for (const engine of ['blood','node']) {
    await withServer(serve(app,{engine,bin,env:short}), server => checkSmall(server,id,build))
    console.log(engine, 'verified exact and chunked limits, first-byte deadline, idle cancellation, trace and recovery')
  }
  const all = await Promise.allSettled([
    withServer(serve(app,{engine:'blood',bin,env}), server => checkActive(server,'long')),
    withServer(serve(app,{engine:'node',bin,env}), server => checkActive(server,'long')),
    withServer(launch(join(app,'dist/limits'),{cwd:dir}), server => checkActive(server,'long')),
    withServer(serve(app,{engine:'node',bin,env:large}), async server => {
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
