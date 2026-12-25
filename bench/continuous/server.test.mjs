// Local synthetic fixtures only. These tests do not measure framework performance.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { startServer } from './server.mjs'

const host = '127.0.0.1'
const entries = {
  standalone: 'standalone/dist/listening-room',
  default: 'vessel/node_modules/vessel-react/bin/vessel.mjs',
  'next-app': 'next/node_modules/next/dist/bin/next',
  'next-pages': 'pages/node_modules/next/dist/bin/next',
  'router-node': 'router/router-node.mjs',
  start: 'start/.output/server/index.mjs'
}
const stub = `
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { basename } from 'node:path'
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
const mode = readFileSync(new URL('mode', import.meta.url), 'utf8')
const app = basename(process.cwd())
const {HOST, PORT, NITRO_HOST, NITRO_PORT, NODE_ENV} = process.env
const args = process.argv.slice(2)
const next = app === 'next' || app === 'pages'
const host = app === 'router' ? HOST : app === 'start' ? NITRO_HOST : args.at(-3)
const port = Number(app === 'router' ? PORT : app === 'start' ? NITRO_PORT : args.at(-1))
if (host !== '127.0.0.1' || NODE_ENV !== 'production') process.exit(14)
if (app !== 'router' && app !== 'start' &&
    (args.at(-4) !== (next ? '--hostname' : '--host') || args.at(-2) !== '--port' ||
    (app !== 'standalone' && args[0] !== 'start'))) process.exit(15)
const extra = mode === 'subprocess' ? spawn(process.execPath, ['-e','setInterval(()=>{}, 500)']) : null
console.log(JSON.stringify({ app, pid: process.pid, other: extra?.pid }))
createServer((req, res) => {
  if (req.url !== '/records/blue-hour') return res.writeHead(404).end()
  const serial = randomUUID()
  const titles = ['Water Music','Paper Planes','First Light','Soft Focus','Night Drive','Near Field',
    'Main Street','Midnight Sun','After Rain','Blue Hour','Silver Line','Red Planet']
  res.setHeader('content-type','text/html')
  if (app === 'standalone' || app === 'vessel') {
    res.setHeader('x-bless-engine',mode === 'wrong' ? 'node' : app === 'standalone' ? 'standalone' : 'blood')
    res.setHeader('x-bless-cache','fresh')
  }
  res.end('<html><header>Frequency FM</header><main data-record="blue-hour" data-serial="' + serial +
    '"><h1>Listening room</h1><button>Picks 0</button><input aria-label="Search"><b>blue-hour</b>' +
    '<a href="/">Home</a><ol>' + titles.map(t=>'<li>'+t+'</li>').join('') +
    '</ol><footer>' + serial + '</footer></main></html>')
}).listen(port, host)
`

function fixture(t, mode = 'valid') {
  const root = mkdtempSync(join(tmpdir(), 'vessel-test-server-'))
  t.after(() => rmSync(root, { recursive: true }))
  writeFileSync(join(root, 'mode'), mode)
  const stubPath = join(root, 'stub.mjs')
  writeFileSync(stubPath, stub)
  for (const path of Object.values(entries)) {
    const file = join(root, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, '#!' + process.execPath + '\nimport(' + JSON.stringify(pathToFileURL(stubPath).href) + ')\n',
      { mode: 0o700 })
  }
  return root
}

async function freePort() {
  const socket = createServer().listen(0, host)
  await once(socket, 'listening')
  const { port } = socket.address()
  await new Promise(done => socket.close(done))
  return port
}

test('reject unscoped addresses, unsupported bindings and invalid targets before spawning', async () => {
  const base = { host, port: 3000, server: 'default', appsRoot: '.', logPath: '-' }
  for (const ip of ['0.0.0.0', '::', '127.1', 'localhost', '192.169.0.2', '172.32.0.1', '8.8.8.8']) {
    await assert.rejects(startServer({ ...base, host: ip }), /loopback/)
  }
  await assert.rejects(startServer({ ...base, server: '../bad' }), /Unknown benchmark server/)
  await assert.rejects(startServer({ ...base, port: 0 }), /Invalid server port/)
})

test('each command starts the right app and validates fresh HTML before readiness', async t => {
  const appsRoot = fixture(t)
  const port = await freePort()
  for (const [server, entry] of Object.entries(entries)) {
    const logPath = join(appsRoot, server + '.log')
    const spec = { appsRoot, server, host, port, logPath }
    const app = await startServer(spec)
    try {
      assert.ok(app.readyMs > 0)
      assert.deepEqual(JSON.parse(readFileSync(logPath, 'utf8')), { pid: app.pid, app: entry.split('/')[0] })
      app.check()
      await assert.rejects(startServer({ ...spec, logPath: '-' }), /EADDRINUSE/)
      app.check()
    } finally {
      await Promise.all([app.stop(), app.stop()])
    }
    assert.throws(app.check)
    await assert.rejects(startServer(spec), /EEXIST/)
  }
})

test('a mismatched engine fails and the failed process is cleaned up', async t => {
  const appsRoot = fixture(t, 'wrong')
  const logPath = join(appsRoot, 'wrong.log')
  const port = await freePort()
  await assert.rejects(startServer({ appsRoot, server: 'default', host, port, logPath }), /x-bless-engine/)
  const { pid } = JSON.parse(readFileSync(logPath, 'utf8'))
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' })
})

test('detect unexpected exit and stop any remaining children in that process group', async t => {
  const appsRoot = fixture(t, 'subprocess')
  const logPath = join(appsRoot, 'crash.log')
  const app = await startServer({ appsRoot, server: 'start', host, port: await freePort(), logPath })
  const { other } = JSON.parse(readFileSync(logPath, 'utf8'))
  try {
    process.kill(app.pid, 'SIGTERM')
    await app.exited
    assert.throws(app.check, /unexpectedly/)
  } finally {
    await app.stop()
  }
  assert.throws(() => process.kill(other, 0), { code: 'ESRCH' })
})
