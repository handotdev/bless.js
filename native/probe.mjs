import assert from 'node:assert/strict'
import { bloodVersion } from './toolchain.mjs'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rmdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { createElement, version } from 'react'
import { renderToString } from 'react-dom/server'

const results = { engine: 'blood', compiler: bloodVersion, node: process.version, react: version, ranAt: new Date() }
const routes = ['/', '/records/blue-hour', '/missing']
const dir = await mkdtemp('/tmp/bless-native-')
const socket = dir + '/r.sock'
let count = 0
const renderer = createServer((req, res) => {
  const id = req.headers['x-bless-route']
  const markup = renderToString(createElement('h1', null, id === 'index' ? 'Records' : 'Blue Hour'))
  res.setHeader('Content-Type', 'text/html')
  res.setHeader('X-Renderer', process.pid)
  res.setHeader('X-Selected', id)
  res.setHeader('X-Call', ++count)
  res.end(markup)
})
async function probe(...args) {
  const proc = spawn(fileURLToPath(new URL('./bin/probe', import.meta.url)), ['0', ...args], { stdio: ['ignore', 'pipe', 'inherit'] })
  const exit = once(proc, 'exit')
  try {
    const [line] = await Promise.race([
      once(createInterface({ input: proc.stdout }), 'line'),
      exit.then(([status]) => { throw Error('Probe exited before readiness (' + status + ')') }),
    ])
    assert.match(line, /^READY \d+$/)
    const port = Number(line.split(' ')[1])
    let listener
    if (process.platform === 'darwin') {
      const rows = execFileSync('lsof', ['-nP', '-a', '-p', String(proc.pid), '-iTCP:' + port, '-sTCP:LISTEN', '-Fpcn'], { encoding: 'utf8' })
      assert.ok(rows.includes('p' + proc.pid) && rows.includes('127.0.0.1:' + port))
      listener = rows.trim().split('\n')
    }
    const responses = []
    for (const path of routes) {
      const res = await fetch('http://127.0.0.1:' + port + path, { signal: AbortSignal.timeout(3000) })
      const body = await res.text()
      const route = res.headers.get(args.length ? 'x-selected' : 'x-bless-route')
      const record = { path, status: res.status, body, route }
      assert.equal(res.status, path === '/missing' ? 404 : 200)
      assert.equal(route, path === '/' ? 'index' : path === '/missing' ? null : 'detail')
      if (args.length && res.ok) {
        assert.equal(body, path === '/' ? '<h1>Records</h1>' : '<h1>Blue Hour</h1>')
        record.renderer = Number(res.headers.get('x-renderer'))
        record.call = Number(res.headers.get('x-call'))
        assert.equal(record.renderer, process.pid)
        assert.equal(record.call, responses.length + 1)
      } else if (res.ok) {
        assert.equal(body, 'Blood: ' + route + '\n')
      }
      responses.push(record)
    }
    return { pid: proc.pid, listener, port, responses }
  } finally {
    proc.kill()
    await exit
  }
}
try {
  results.literalAndDynamic = await probe()
  renderer.listen(socket)
  await once(renderer, 'listening')
  results.toWarmReact = await probe(socket)
  assert.equal(count, 2)
  console.log(JSON.stringify(results, null, 2))
} finally {
  if (renderer.listening) {
    renderer.close()
    await once(renderer, 'close')
  }
  await rmdir(dir)
}
