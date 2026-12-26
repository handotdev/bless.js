import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { createServer, request as rawRequest } from 'node:http'
import { createInterface } from 'node:readline'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'

const bin = process.argv[2] || fileURLToPath(new URL('./bin/bless-' + process.platform + '-' + process.arch, import.meta.url))
const dir = await mkdtemp('/tmp/bless-wire-')
const socket = dir + '/r.sock'
const manifest = dir + '/routes.tsv'
const table = 'r0\tpage\t/\nr1\tpage\t/records/new\nr2\tpage\t/records/[slug]\nr3\tapi\t/api/records\n__dev\tdev\t/_bless/dev\n'
const metrics = { calls: 0, connections: 0, delays: [], cancelled: 0 }
const fixed = Buffer.alloc(320 * 1024 + 1)
for (let i = 0; i < fixed.length - 4; i += 4) fixed.writeUInt32LE(i, i)
const renderer = createServer(async (req, res) => {
  metrics.calls++
  const route = req.headers['x-bless-route']
  const transportUs = Number(process.hrtime.bigint() / 1000n) - Number(req.headers['x-bless-sent-us'])
  metrics.delays.push(transportUs)
  res.setHeader('X-Bless-Engine', 'blood')
  res.setHeader('Set-Cookie', ['a=b; HttpOnly', 'c=d; Path=/'])
  res.setHeader('X-ID', route)
  if (req.url === '/?stream') {
    res.write('first')
    await wait(100)
    res.end('last')
    return
  }
  if (req.url === '/?abort') {
    res.on('close', () => metrics.cancelled++)
    return
  }
  if (req.url === '/?empty') { res.writeHead(204).end(); return }
  if (req.url === '/?huge') { res.end(Buffer.alloc(2 * 1024 * 1024, 65)); return }
  if (req.url.startsWith('/?fixed=')) {
    const size = Number(req.url.slice(8))
    res.setHeader('Content-Length', String(size))
    res.end(fixed.subarray(0,size))
    return
  }
  const body = []
  for await (const chunk of req) body.push(chunk)
  res.end(JSON.stringify({ route, path: req.url, body: Buffer.concat(body).toString(), cookie: req.headers.cookie }))
})
renderer.on('connection', () => metrics.connections++)
let child
let exit
try {
  renderer.listen(socket)
  await once(renderer, 'listening')
  await writeFile(manifest, table)
  child = spawn(resolve(bin), ['0', 'r.sock', manifest], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, BLESS_PARENT: String(process.pid) } })
  exit = once(child, 'exit')
  const [line] = await Promise.race([
    once(createInterface({ input: child.stdout }), 'line'),
    exit.then(([status]) => { throw Error('Native listener failed (' + status + ')') }),
  ])
  assert.match(line, /^READY \d+$/)
  const origin = 'http://127.0.0.1:' + line.split(' ')[1]
  function request(path, options = {}) {
    return fetch(origin + path, { signal: AbortSignal.timeout(3000), ...options })
  }
  const root = await request('/', { headers: { 'x-bless-route': 'forged' } })
  assert.equal(root.status, 200)
  assert.deepEqual(root.headers.getSetCookie(), ['a=b; HttpOnly', 'c=d; Path=/'])
  assert.deepEqual(await root.json(), { route: 'r0', path: '/', body: '' })
  const literal = await request('/records/new/?foo=yes')
  assert.equal(literal.headers.get('x-id'), 'r1')
  assert.equal((await literal.json()).path, '/records/new/?foo=yes')
  const dynamic = await request('/records/blue-hour', { headers: { cookie: 'picks=blue' } })
  assert.deepEqual(await dynamic.json(), { route: 'r2', path: '/records/blue-hour', body: '', cookie: 'picks=blue' })
  assert.equal((await request('/records/%2f')).status, 400)
  assert.equal((await request('/records//')).status, 400)
  assert.equal((await request('/missing')).status, 404)
  const [trace] = await once(rawRequest(origin, { method: 'TRACE' }).end(), 'response')
  trace.resume()
  assert.equal(trace.statusCode, 405)
  assert.equal(trace.headers.allow, 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS')
  assert.equal(metrics.calls, 3)
  assert.equal((await request('/', { method: 'HEAD' })).status, 200)
  assert.equal((await request('/?empty')).status, 204)
  const stream = (await request('/?stream')).body.getReader()
  assert.equal(Buffer.from((await stream.read()).value).toString(), 'first')
  assert.equal(Buffer.from((await stream.read()).value).toString(), 'last')
  assert.equal((await stream.read()).done, true)
  const post = await request('/api/records', { method: 'POST', body: 'saved' })
  assert.equal((await post.json()).body, 'saved')
  const streamed = await request('/api/records', { method: 'POST', body: (async function* () { yield 'piece'; yield ' by piece' })(), duplex: 'half' })
  assert.equal((await streamed.json()).body, 'piece by piece')
  assert.equal((await (await request('/?huge')).arrayBuffer()).byteLength, 2 * 1024 * 1024)
  for (const size of [32767,32768,32769,65536,131071,131072,131073,fixed.length]) {
    const response = await request('/?fixed=' + size)
    assert.equal(response.status, 200)
    assert(Buffer.from(await response.arrayBuffer()).equals(fixed.subarray(0,size)))
  }
  await writeFile(manifest + '.next', table + 'r4\tpage\t/new\n')
  await rename(manifest + '.next', manifest)
  assert.equal((await (await request('/new')).json()).route, 'r4')
  const abort = new AbortController()
  const pending = request('/?abort', { signal: abort.signal })
  await wait(50)
  abort.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  await wait(80)
  assert.equal(metrics.cancelled, 1)
  await Promise.all(Array.from({ length: 32 }, async (_, index) => {
    for (let repeat = 0; repeat < 8; repeat++) {
      const cookie = 'session=' + index
      const res = await request('/records/blue-hour', { headers: { cookie } })
      assert.equal((await res.json()).cookie, cookie)
    }
  }))
  metrics.delays.sort((a, b) => a - b)
  assert.ok(metrics.delays.every(us => us >= 0 && us < 10_000_000), "Node and Blood ingress clocks must share an epoch")
  console.log(JSON.stringify({ engine: 'blood', ...metrics, delays: undefined, medianIngressUs: metrics.delays[Math.floor(metrics.delays.length / 2)] }))
} finally {
  if (child && child.exitCode == null && child.signalCode == null) {
    child.kill()
    const timer = setTimeout(() => child.kill('SIGKILL'), 4000)
    const [code, signal] = await exit
    clearTimeout(timer)
    assert.deepEqual([code, signal], [0, null])
  }
  if (renderer.listening) {
    renderer.closeAllConnections()
    renderer.close()
    await once(renderer, 'close')
  }
  await rm(dir, { force: true, recursive: true })
}
