// Exercise the real binary through a private, disposable renderer. This is a
// protocol regression suite, not a throughput benchmark.
import assert from 'node:assert/strict'
import { execFileSync, fork, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, readdir, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { connect } from 'node:net'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { performance } from 'node:perf_hooks'

if (process.argv[2] === '--renderer') {
  const generation = process.argv[3]
  const send = msg => process.connected && process.send(msg, () => {})
  const server = createServer(async (req, res) => {
    const route = req.headers['x-bless-route']
    res.setHeader('Content-Type', 'text/plain')
    res.setHeader('X-Worker', generation)
    res.setHeader('X-Route', route)
    res.on('close', () => { if (!res.writableFinished) send('abort ' + req.url) })
    if (req.url === '/crash' || req.url === '/stall') { send('open ' + req.url); return }
    if (req.url === '/slow') {
      send('open /slow')
      await wait(450)
      return res.end('finished')
    }
    if (req.url === '/bytes') {
      let size = 0
      for await (const part of req) size += part.length
      return res.end(String(size))
    }
    if (req.url === '/large') {
      const chunk = Buffer.alloc(65_536, 95)
      send('open /large')
      const controller = new AbortController()
      res.once('close', () => controller.abort())
      try {
        for (let i = 0; i < 384; i++) {
          if (!res.write(chunk)) await once(res, 'drain', { signal: controller.signal })
        }
        send('drained /large')
        return res.end()
      } catch (error) { if (error.name !== 'AbortError') throw error }
      return
    }
    return res.end('ok-' + generation)
  })
  server.keepAliveTimeout = 1000
  server.listen('render.sock')
  await once(server, 'listening')
  process.on('disconnect', () => { server.closeAllConnections(); server.close() })
  send('ready')
} else {
  await main()
}

async function resources(pid) {
  if (process.platform === 'darwin') {
    const options = { encoding: 'utf8', timeout: 3000 }
    const kib = Number(execFileSync('ps', ['-o', 'rss=', '-p', String(pid)], options).trim())
    const fd = execFileSync('lsof', ['-nP', '-p', String(pid), '-Ff'], options).split('\n').filter(s => /^f\d+$/.test(s)).length
    return { kib, fd }
  }
  const status = await readFile('/proc/' + pid + '/status', 'utf8')
  return { kib: Number(status.match(/^VmRSS:\s+(\d+)/m)[1]), fd: (await readdir('/proc/' + pid + '/fd')).length }
}

async function main() {
  const binary = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL('./bin/bless-' + process.platform + '-' + process.arch, import.meta.url))
  const dir = await mkdtemp('/tmp/bless-lifecycle-')
  const manifest = dir + '/table'
  const table = 'r0\tpage\t/\nr1\tapi\t/[id]\n__dev\tdev\t/_bless/dev\n'
  const report = { engine: 'blood', time: new Date(), platform: process.platform, arch: process.arch,
    sha256: createHash('sha256').update(await readFile(binary)).digest('hex'), command: 'node native/reliability.mjs' }
  const rawSockets = new Set()
  const seen = new Set()
  const launched = []
  let proc, worker, port
  const waitFor = async label => {
    for (let n = 0; n < 200; n++) {
      if (seen.has(label)) { seen.delete(label); return }
      await wait(15)
    }
    throw new Error('Renderer event did not arrive: ' + label)
  }
  const launch = async generation => {
    await unlink(dir + '/render.sock').catch(err => { if (err.code !== 'ENOENT') throw err })
    worker = fork(fileURLToPath(import.meta.url), ['--renderer', generation], { cwd: dir, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] })
    launched.push(worker)
    worker.on('message', label => seen.add(label))
    await waitFor('ready')
  }
  const start = async listenerPort => {
    proc = spawn(binary, [String(listenerPort), 'render.sock', manifest], {
      cwd: dir, env: { BLESS_PARENT: String(process.pid) }, stdio: ['ignore', 'pipe', 'inherit'],
    })
    launched.push(proc)
    const [line] = await Promise.race([
      once(createInterface({ input: proc.stdout }), 'line'),
      once(proc, 'exit').then(([code]) => { throw Error('Listener startup failed (' + code + ')') }),
    ])
    assert.match(line, /^READY \d+$/)
    port = Number(line.split(' ')[1])
  }
  const request = (path, options = {}) => fetch('http://127.0.0.1:' + port + path, { signal: AbortSignal.timeout(14500), ...options })
  const socket = async () => {
    const s = connect(port, '127.0.0.1')
    rawSockets.add(s)
    s.once('close', () => rawSockets.delete(s))
    s.setTimeout(14_500, () => s.destroy(new Error('Local read timeout')))
    await once(s, 'connect')
    return s
  }
  async function raw(input, continuation = '') {
    const sock = await socket()
    let response = ''
    sock.setEncoding('latin1')
    sock.write(input)
    for await (const part of sock) {
      response += part
      if (continuation && response.includes('100 Continue\r\n\r\n')) {
        sock.write(continuation)
        continuation = ''
      }
    }
    return response
  }
  async function stop(child, signal = 'SIGTERM') {
    if (child.exitCode != null || child.signalCode != null) return
    const exit = once(child, 'exit')
    child.kill(signal)
    const timer = setTimeout(() => child.kill('SIGKILL'), 4000)
    try { return await exit } finally { clearTimeout(timer) }
  }
  try {
    assert.equal((await stat(dir)).mode & 0o077, 0)
    await writeFile(manifest, table)
    await launch('one')
    await start(0)
    const originalPid = proc.pid
    const originalPort = port
    assert.equal(await (await request('/')).text(), 'ok-one')
    report.before = await resources(proc.pid)

    // Terminate the actual renderer in the middle of an open request, then
    // bring a new process up on the same path. The listener never restarts.
    const pending = request('/crash')
    await waitFor('open /crash')
    await stop(worker, 'SIGKILL')
    report.inFlightDeath = (await pending).status
    assert.equal(report.inFlightDeath, 502)
    report.absentWorker = (await request('/')).status
    assert.equal(report.absentWorker, 502)
    await launch('two')
    assert.equal(await (await request('/')).text(), 'ok-two')
    assert.equal(proc.pid, originalPid)
    report.preservedListener = true

    const started = performance.now()
    const incomplete = raw('GET / HTTP/1.1\r\nHost: local\r\n')
    const stalled = request('/stall')
    await waitFor('open /stall')
    const paused = await socket()
    paused.pause()
    paused.write('GET /large HTTP/1.1\r\nHost: local\r\n\r\n')
    await waitFor('open /large')
    await wait(250)
    assert.ok(!seen.has('drained /large'), '24 MiB response must not be fully buffered for a paused client')
    assert.equal(await (await request('/')).text(), 'ok-two')
    report.whilePaused = await resources(proc.pid)
    paused.destroy()
    await waitFor('abort /large')
    report.backpressure = '24 MiB source remained blocked, unrelated GET succeeded, disconnect cancelled source'

    const max = 1_048_576
    const sent = await request('/bytes', { method: 'POST', body: Buffer.alloc(max, 120) })
    assert.equal(await sent.text(), String(max))
    report.acceptedBytes = max
    const tooLarge = await raw('POST /bytes HTTP/1.1\r\nHost: local\r\nContent-Length: 1048577\r\nConnection: close\r\n\r\n')
    assert.match(tooLarge, /^HTTP\/1.1 413/)
    const continued = await raw('POST /bytes HTTP/1.1\r\nHost: local\r\nContent-Length: 3\r\nExpect: 100-continue\r\nConnection: close\r\n\r\n', 'abc')
    assert.match(continued, /^HTTP\/1.1 100 Continue\r\n\r\nHTTP\/1.1 200/)
    assert.ok(continued.endsWith('\r\n\r\n3'))
    const pipeline = await raw('GET / HTTP/1.1\r\nHost: local\r\n\r\nGET /another HTTP/1.1\r\nHost: local\r\nConnection: close\r\n\r\n')
    assert.equal(pipeline.match(/HTTP\/1.1 200/g)?.length, 2)
    assert.ok(pipeline.indexOf('X-Route: r0') < pipeline.indexOf('X-Route: r1'))
    report.framing = ['413', '100 then 200', 'ordered pipeline']
    // Atomic manifest replacement must affect even established browser sockets.
    await writeFile(manifest + '.next', table.replace('r1', 'r8'))
    await rename(manifest + '.next', manifest)
    assert.equal((await request('/other')).headers.get('x-route'), 'r8')

    // The backend intentionally has a shorter keepalive than the listener.
    for (let k = 0; k < 4; k++) {
      await wait(1250)
      for (let i = 0; i < 8; i++) assert.equal(await (await request('/')).text(), 'ok-two')
    }
    report.backendIdleReconnects = 4
    assert.match(await incomplete, /^HTTP\/1.1 408/)
    assert.equal((await stalled).status, 504)
    await waitFor('abort /stall')
    report.timeoutMs = Math.round(performance.now() - started)
    report.timeouts = { partialHeader: 408, stalledRenderer: 504 }
    report.after = await resources(proc.pid)
    const slow = request('/slow')
    await waitFor('open /slow')
    const stopped = stop(proc)
    assert.equal(await (await slow).text(), 'finished')
    assert.deepEqual(await stopped, [0, null])
    await start(originalPort)
    assert.equal(port, originalPort)
    assert.equal(await (await request('/')).text(), 'ok-two')
    assert.deepEqual(await stop(proc), [0, null])
    report.gracefulDrainAndRebind = true
    console.log(JSON.stringify(report, null, 2))
  } finally {
    for (const sock of rawSockets) sock.destroy()
    await Promise.all(launched.map(child => stop(child)))
    await rm(dir, { recursive: true, force: true })
  }
}
