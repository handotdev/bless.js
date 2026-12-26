// Fill a private Unix accept queue on purpose. Only the disposable renderer
// pauses. No machine settings, client retries or external services are needed.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { connect } from 'node:net'
import { createInterface } from 'node:readline'
import { setTimeout as wait } from 'node:timers/promises'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'

if (isMainThread) await verify()
else {
  const { path, gate } = workerData
  const writes = []
  const renderer = createServer(async (req, res) => {
    const parts = []
    for await (const part of req) parts.push(part)
    const data = Buffer.concat(parts).toString()
    if (req.method === 'POST') {
      assert.equal(req.headers['content-length'], String(data.length))
      assert.equal(req.headers['transfer-encoding'], undefined)
      writes.push([req.url, data])
    }
    res.end(req.url === '/writes' ? JSON.stringify(writes) : 'reply ' + req.url)
  })
  renderer.listen({ path, backlog: 3 })
  await once(renderer, 'listening')
  parentPort.postMessage('paused')
  assert.notEqual(Atomics.wait(gate, 0, 0, 10000), 'timed-out')
}

async function verify() {
  const dir = await mkdtemp('/tmp/vessel-pressure-')
  const path = dir + '/private.sock'
  const gate = new Int32Array(new SharedArrayBuffer(4))
  const sockets = new Set()
  const release = () => { Atomics.store(gate, 0, 1); Atomics.notify(gate, 0) }
  const worker = new Worker(new URL(import.meta.url), { workerData: { path, gate } })
  const paused = once(worker, 'message')
  let listener
  async function open(options) {
    const s = connect(options)
    sockets.add(s)
    s.once('close', () => sockets.delete(s))
    s.setTimeout(6000, () => s.destroy(new Error('Socket deadline exceeded')))
    await once(s, 'connect')
    return s
  }
  try {
    assert.deepEqual(await paused, ['paused'])
    // Occupy the kernel queue with idle private sockets, independent of
    // the application and of the platform's exact backlog convention.
    let filled = 0
    while (filled < 32) {
      try {
        await open({ path })
        filled++
      } catch (err) {
        assert(['ECONNREFUSED', 'EAGAIN', 'EINPROGRESS'].includes(err.code), err.message)
        break
      }
    }
    assert(filled > 0 && filled < 32, 'Expected a full private socket')
    await writeFile(dir + '/proof', 'served by Blood')
    await writeFile(dir + '/table', [
      'r0\tapi\t/[id]',
      '__public\tpublic\t/proof.txt\t' + dir + '/proof\ttext/plain\tpublic, max-age=0, must-revalidate',
      '',
    ].join('\n'))
    listener = spawn(process.argv[2], ['0', path, dir + '/table'], {
      stdio: ['ignore', 'pipe', 'inherit'], env: { BLESS_PARENT: String(process.pid) },
    })
    const [line] = await Promise.race([
      once(createInterface({ input: listener.stdout }), 'line'),
      once(listener, 'exit').then(() => { throw Error('Listener never started') }),
    ])
    assert.match(line, /^READY \d+$/)
    const address = { port: Number(line.split(' ')[1]), host: '127.0.0.1' }
    const raw = async request => {
      const s = await open(address)
      s.write(request)
      let result = ''
      for await (const bytes of s) result += bytes.toString('latin1')
      return result
    }
    const get = route => raw('GET ' + route + ' HTTP/1.1\r\nHost: local\r\nConnection: close\r\n\r\n')
    const post = (name, body, chunked = false) => 'POST /' + name + ' HTTP/1.1\r\nHost: local\r\n' +
      (chunked ? 'Transfer-Encoding: chunked\r\n\r\n1\r\n' + body[0] + '\r\n' +
        (body.length - 1).toString(16) + '\r\n' + body.slice(1) + '\r\n0\r\n\r\n' :
        'Content-Length: ' + body.length + '\r\n\r\n' + body)
    const started = performance.now()
    const expired = await raw(post('expired', 'once'))
    const elapsed = performance.now() - started
    assert.match(expired, /^HTTP\/1\.1 502 /)
    assert.match(expired, /Cache-Control: no-store/i)
    assert(elapsed >= 450 && elapsed < 3000, 'Expected bounded wait, got ' + Math.round(elapsed) + ' ms')

    const cancelled = await open(address)
    cancelled.write(post('cancelled', 'never'))
    const expected = Array.from({ length: 48 }, (_, i) =>
      ['/write-' + i, 'item-' + i + '-' + 'x'.repeat(i < 2 ? 180000 : i)])
    const replies = Promise.all(expected.map(([name, body], i) =>
      raw(post(name.slice(1), body, i % 2 === 1) +
        'GET /next HTTP/1.1\r\nHost: local\r\nConnection: close\r\n\r\n')))
    // The listener must continue polling browsers and bypass the renderer.
    await wait(30)
    cancelled.destroy()
    const direct = await get('/proof.txt')
    assert.match(direct, /^HTTP\/1\.1 200 /)
    assert(direct.endsWith('\r\n\r\nserved by Blood'))
    await wait(20)
    release()
    for (const [i, response] of (await replies).entries()) {
      assert.equal(response.match(/HTTP\/1\.1 200 /g)?.length, 2, response.slice(0, 400))
      assert(response.includes('reply ' + expected[i][0] + 'HTTP/1.1 200 '))
      assert(response.endsWith('reply /next'))
    }
    const audit = await get('/writes')
    assert.match(audit, /^HTTP\/1\.1 200 /)
    const byName = (a, b) => a[0].localeCompare(b[0])
    const actual = JSON.parse(audit.split('\r\n\r\n')[1]).sort(byName)
    assert.deepEqual(actual.map(([name]) => name), expected.sort(byName).map(([name]) => name))
    for (const [i, [, value]] of actual.entries()) assert.equal(value, expected[i][1])
    console.log(JSON.stringify({ filled, expiryMs: Math.round(elapsed), writes: actual.length,
      cancelled: true, direct: true, pipelined: true }))
  } finally {
    release()
    for (const s of sockets) s.destroy()
    if (listener && listener.pid && listener.exitCode === null && !listener.signalCode) {
      const done = once(listener, 'exit')
      listener.kill('SIGTERM')
      const kill = setTimeout(() => listener.kill('SIGKILL'), 3000)
      try { await done } finally { clearTimeout(kill) }
    }
    await worker.terminate()
    await rm(dir, { recursive: true, force: true })
  }
}
