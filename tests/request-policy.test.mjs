import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
import { Agent, get, request } from 'node:http'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { requestBudget, startRuntime } from '../packages/blessjs/src/runtime.mjs'
import { requestOrigin, transportOnly, validAuthority } from '../packages/blessjs/src/origin.mjs'
import { readBuild } from '../packages/blessjs/src/manifest.mjs'
import { serverLimits } from '../packages/blessjs/src/server-limits.mjs'
import { needsDocument } from '../packages/blessjs/src/document.mjs'
import { accessLog, accessLogEnabled } from '../packages/blessjs/src/trace.mjs'

test('JSON access logs are opt-in and drop records while the collector is blocked', () => {
  assert(!accessLogEnabled({}))
  assert(!accessLogEnabled({VESSEL_ACCESS_LOG:'off'}))
  assert(accessLogEnabled({VESSEL_ACCESS_LOG:'json'}))
  assert.throws(()=>accessLogEnabled({VESSEL_ACCESS_LOG:'private'}),error=>!error.message.includes('private'))
  const rows = []
  const sink = {writableNeedDrain:true,write:line=>rows.push(JSON.parse(line))}
  const begin = accessLog('node',sink)
  const run = () => {
    const res = Object.assign(new EventEmitter(),{setHeader(){},headersSent:false})
    begin({url:'/private',method:'GET'},res)
    res.emit('close')
    res.emit('close')
  }
  run()
  run()
  assert.equal(rows.length,0)
  sink.writableNeedDrain=false
  run()
  run()
  assert.equal(rows.length,2)
  assert.equal(rows[0].dropped,2)
  assert.equal(rows[0].status,null)
  assert.equal(rows[0].outcome,'disconnected')
  assert.equal(rows[1].dropped,undefined)
  assert.doesNotMatch(JSON.stringify(rows),/private/)
})

test('server limits validate at startup and never silently switch adapters', () => {
  const defaults = { bodyBytes:1048576, requestMs:9000, streamIdleMs:9000 }
  const small = { VESSEL_MAX_BODY_BYTES:'17', VESSEL_REQUEST_TIMEOUT_MS:'250', VESSEL_STREAM_IDLE_TIMEOUT_MS:'500' }
  const large = { VESSEL_MAX_BODY_BYTES:'67108864', VESSEL_REQUEST_TIMEOUT_MS:'120000', VESSEL_STREAM_IDLE_TIMEOUT_MS:'3600000' }
  for (const engine of ['blood', 'node']) {
    assert.deepEqual(serverLimits(engine, {}), defaults)
    assert.deepEqual(serverLimits(engine, small), { bodyBytes:17, requestMs:250, streamIdleMs:500 })
    for (const [name, value] of Object.entries(large)) {
      for (const invalid of ['0', '-1', '', '50ms', '1.2', '1e3', ' 5', 'Infinity', '99999999999999999'])
        assert.throws(() => serverLimits(engine, { [name]:invalid }), new RegExp(name))
      if (engine === 'blood') assert.throws(() => serverLimits(engine, { [name]:value }), /--engine node/)
    }
  }
  assert.deepEqual(serverLimits('node', large), { bodyBytes:67108864, requestMs:120000, streamIdleMs:3600000 })
  assert.throws(() => serverLimits('node', { VESSEL_MAX_BODY_BYTES:'67108865' }), /67108864/)
  assert.throws(() => serverLimits('node', { VESSEL_REQUEST_TIMEOUT_MS:'3600001' }), /3600000/)
})

test('only Blood owns idle time on its private socket and active requests keep their deadline', async () => {
  for (const engine of ['node', 'blood']) {
    const directory = mkdtempSync(join(tmpdir(), 'vessel-idle-'))
    const manifest = { id:'test', routes:[], assets:[] }
    const runtime = startRuntime({ directory, manifest, engine })
    const { server } = runtime
    const agent = new Agent({ keepAlive:true, maxSockets:1 })
    try {
      const socketPath = join(directory, 'http.sock')
      if (engine === 'blood') server.listen(socketPath)
      else server.listen(0, '127.0.0.1')
      await once(server, 'listening')
      const address = engine === 'blood' ? { socketPath } : { host:'127.0.0.1', port:server.address().port }
      for (const reused of [false, true]) {
        const policy = new Promise(resolve => server.once('request', (req, res) => {
          const active = req.socket.timeout
          res.once('close', () => resolve({ active, idle:req.socket.timeout }))
        }))
        const request = get({ ...address, agent, path:'/missing' })
        const [response] = await once(request, 'response')
        response.resume()
        await once(response, 'end')
        assert.equal(request.reusedSocket, reused)
        assert.equal(response.statusCode, 404)
        assert.equal(response.headers['keep-alive'], 'timeout=5')
        const { active, idle } = await policy
        assert.equal(active, 10000)
        if (engine === 'blood') assert.equal(idle, 0)
        else assert.ok(idle >= 5000 && idle < active)
      }
    } finally {
      agent.destroy()
      await runtime.close()
      rmSync(directory, { recursive:true, force:true })
    }
  }
})

test('trusted deployments canonicalize the public origin and host together', () => {
  assert.equal(requestOrigin(undefined), undefined)
  assert.deepEqual(requestOrigin('https://Records.example:443/'), {
    origin:'https://records.example', host:'records.example'
  })
  assert.deepEqual(requestOrigin('https://[::1]:8443/'), {origin:'https://[::1]:8443', host:'[::1]:8443'})
  assert.throws(() => requestOrigin('records.example'), /public protocol and host/)
  assert.throws(() => requestOrigin('https://records.example:65536'), /hostname and port/)
  assert.throws(() => requestOrigin('https://user:private@records.example/path'), error => {
    assert.match(error.message, /Omit credentials, paths/)
    assert.doesNotMatch(error.message, /user:private/)
    return true
  })
})

test('lower app limits drain the forwarded body and preserve the paired Blood socket', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'vessel-limits-'))
  const socketPath = join(directory, 'http.sock')
  const manifest = { id:'test', routes:[], assets:[] }
  const previous = process.env.VESSEL_MAX_BODY_BYTES
  const agent = new Agent({ keepAlive:true, maxSockets:1 })
  let runtime
  try {
    process.env.VESSEL_MAX_BODY_BYTES = '131072'
    runtime = startRuntime({ directory, manifest, engine:'blood' })
    const { server } = runtime
    // A queued request can receive the same socket before the HTTP agent
    // marks it as reused. Count connections at the renderer itself.
    let connections = 0
    server.on('connection', () => { connections++ })
    server.listen(socketPath)
    await once(server, 'listening')
    for (const size of [131073, 1048576, 0]) {
      const done = new Promise(resolve => server.once('request', (req, res) => {
        res.once('close', () => resolve({ consumed:req.readableEnded, idle:req.socket.timeout }))
      }))
      const call = request({socketPath, agent, path:'/missing', method:size ? 'POST' : 'GET',
        headers:{'Content-Length':size}, signal:AbortSignal.timeout(5000)})
      call.end(Buffer.alloc(size))
      const [reply] = await once(call, 'response')
      reply.resume()
      await once(reply, 'end')
      assert.equal(reply.statusCode, size ? 413 : 404)
      assert.equal(connections, 1)
      const { consumed, idle } = await done
      if (size) assert.ok(consumed)
      assert.equal(idle, 0)
    }
  } finally {
    if (previous === undefined) delete process.env.VESSEL_MAX_BODY_BYTES
    else process.env.VESSEL_MAX_BODY_BYTES = previous
    agent.destroy()
    await runtime?.close()
    rmSync(directory, {recursive:true,force:true})
  }
})

test('navigation keeps one module graph per document in production', () => {
  const release = {id:'current'}
  assert.equal(needsDocument(release,'current','empty'),false)
  assert.equal(needsDocument(release,'previous','empty'),true)
  assert.equal(needsDocument(release,'previous',undefined),true)
  assert.equal(needsDocument(release,undefined,'empty'),true)
  assert.equal(needsDocument(release,undefined,undefined),false)
  assert.equal(needsDocument({...release,dev:true},'previous','empty'),false)
})

test('the direct and embedded renderers agree on hostnames and proxy metadata', () => {
  for (const name of ['localhost:3000', 'shop.example', 'shop.example.', '[::1]:443', '127.0.0.1'])
    assert.ok(validAuthority(name), name)
  for (const name of ['', 'records.example:65536', 'one two', 'sample..example', 'x'.repeat(64)])
    assert.equal(validAuthority(name), false)
  for (const name of ['x-bless-route', 'forwarded', 'x-forwarded-host', 'x-forwarded-proto',
    'proxy-authorization', 'x-real-ip', 'x-vessel-request-id', 'x-vessel-build'])
    assert.ok(transportOnly(name), name)
  for (const name of ['cookie', 'authorization', 'accept', 'origin']) assert.ok(!transportOnly(name))
})

test('direct Node delivers a complete 413 while a multipart client is still writing', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'vessel-reject-'))
  const manifest = { id:'test', routes:[], assets:[] }
  const runtime = startRuntime({ directory, manifest, engine:'node' })
  try {
    runtime.server.listen(0, '127.0.0.1')
    await once(runtime.server, 'listening')
    const url = 'http://127.0.0.1:' + runtime.server.address().port
    const file = new File([new Uint8Array(1024*1024)],'photo.bin')
    async function upload() {
      const body = new FormData()
      body.append('photo',file)
      const response = await fetch(url, {method:'POST',body,signal:AbortSignal.timeout(5000)})
      assert.equal(response.status,413)
      assert.match(await response.text(), /<\/html>/)
    }
    for (let i=0; i<3; i++) await Promise.all([upload(),upload(),upload(),upload()])
  } finally {
    await runtime.close()
    rmSync(directory, {recursive:true,force:true})
  }
})

test('a repeated authority still requires a single valid Host on each message', () => {
  for (const engine of ['blood', 'node']) {
    const admit = requestBudget(engine)
    const read = (host, other = [], httpVersion = '1.1', legacy) => admit({
      httpVersion, method:'GET', url:'/', headers:{host, 'x-bless-legacy':legacy},
      rawHeaders:[...(host === undefined ? [] : ['Host',host]), ...other]
    })
    for (const host of ['shop.example:443', '[::1]:3000', 'shop.example:8443']) {
      assert.equal(read(host), 0)
      assert.equal(read(host, ['Name','Host','X-Host','host']), 0)
      for (const extra of [host, '', 'other.example']) {
        const many = Array.from({length:2100}, () => ['A','a']).flat()
        assert.equal(read(host, [...many,'hOsT',extra]), 400)
      }
      assert.equal(read(host), 0)
      assert.equal(read('shop.example:65536'), 400)
      assert.equal(read('shop.example:65536'), 400)
      assert.equal(read(''), 400)
      assert.equal(read(undefined), 400)
      assert.equal(read(undefined, [], '1.0'), 0)
      assert.equal(read(undefined, [], '1.1', '1'), engine === 'blood' ? 0 : 400)
    }
  }
})

test('upload reservations are bounded per server and released on close', () => {
  const admit = requestBudget('node', 1024 * 1024)
  const incoming = (headers = {}, method = 'POST') => ({
    method, url: '/upload', headers:{host:'localhost', ...headers}, rawHeaders:['Host','localhost']
  })
  const upload = new EventEmitter()
  const one = incoming({ 'content-length': '1' })
  assert.equal(admit(incoming({ 'transfer-encoding':'chunked' }), upload), 0)
  assert.equal(admit(one, new EventEmitter()), 503)
  assert.equal(admit(incoming({}, 'GET'), new EventEmitter()), 0)
  upload.emit('close')
  upload.emit('close')
  assert.equal(admit(one, new EventEmitter()), 0)
  assert.equal(admit(incoming({ 'content-length': '1048576' }), new EventEmitter()), 503)
  assert.equal(admit(incoming({ 'content-length': '1048577' }), new EventEmitter()), 413)
  assert.equal(admit(incoming({ 'content-length': '1' }, 'HEAD'), new EventEmitter()), 400)
  assert.equal(admit({ ...one, url: '/'+ 'a'.repeat(8192) }, new EventEmitter()), 414)
})

test('production builds keep server modules and assets in their own directories', t => {
  const dir = mkdtempSync(join(tmpdir(),'vessel-manifest-'))
  t.after(() => rmSync(dir, {recursive:true, force:true}))
  function read(asset, server = 'server/home.mjs') {
    writeFileSync(join(dir,'manifest.json'), JSON.stringify({
      version:1, routes:[{server:[server]}], assets:[asset]
    }))
    return readBuild(dir)
  }
  const asset = {kind:'public', file:'public/cover.svg'}
  assert.equal(read(asset).version, 1)
  assert.throws(() => read({...asset, file:'server/home.mjs'}), /Invalid public/)
  assert.throws(() => read({...asset, compressed:'client/style.css'}), /Invalid compressed/)
  assert.throws(() => read(asset, 'client/home.mjs'), /Invalid server/)
})
