// Frozen first experiment. Both listeners call the same renderer in this process.
// Deliberately no pooling, compression or caching on either side.
import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { spawn, execFileSync } from 'node:child_process'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { splitPage } from '../packages/blessjs/src/split.mjs'
import { serialize, escapeJSON } from '../packages/blessjs/src/serialize.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const cwd = resolve(root, 'tests/fixture')
process.chdir(cwd)
const out = resolve(root, '.work/first')
mkdirSync(out, { recursive: true })
const fixture = readFileSync('app/page.tsx', 'utf8')
const marker = 'BLESS_PRIVATE_6c9a42_fixture'
const server = join(out, 'server.mjs')
const compile = (contents, options) => build({
  stdin: { contents, resolveDir: cwd, loader: 'tsx' },
  bundle: true, jsx: 'automatic', format: 'esm', ...options
})
await compile('export {default,load} from "./app/page";export {count} from "./lib/catalog.server"', {
  outfile: server, platform: 'node', packages: 'external'
})
assert.ok(readFileSync(server, 'utf8').includes(marker))
const page = await import(pathToFileURL(server))
const browserBuild = await compile(`
  import {hydrateRoot} from 'react-dom/client'
  import Page from './app/page'
  hydrateRoot(document.querySelector('#root'), <Page data={JSON.parse(document.querySelector('#data').textContent)} />)
`, {
  minify: true, write: false, metafile: true, plugins: [{
    name: 'split',
    setup(build) {
      build.onLoad({ filter: /\/page\.tsx$/ }, () => ({ contents: splitPage(fixture).code, loader: 'tsx' }))
    }
  }]
})
const js = browserBuild.outputFiles[0].text
assert.ok(!js.includes(marker))
assert.ok(!JSON.stringify(browserBuild.metafile.inputs).includes('catalog.server'))
writeFileSync(join(out, 'probe.js'), js)

function renderer(engine) {
  return createServer(async (req, res) => {
    const id = engine === 'blood' ? req.headers['x-bless-route'] : req.url === '/' ? 'index' :
      /^\/records\/[^/]+$/.test(req.url) ? 'detail' : req.url === '/_bless/probe.js' ? 'script' : 'missing'
    const respond = (body, type = 'text/html', status = 200) => {
      res.writeHead(status, { 'content-type': type + '; charset=utf-8', 'x-bless-route': id,
        'x-bless-engine': engine, 'content-length': Buffer.byteLength(body), connection: 'close' })
      res.end(body)
    }
    if (id === 'script') return respond(js, 'text/javascript')
    if (id === 'index') {
      const data = await page.load()
      return respond(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Records</title><body><div id="root">${renderToString(createElement(page.default, { data }))}</div><script id="data" type="application/json">${escapeJSON(serialize(data))}</script><script type="module" src="/_bless/probe.js"></script></body></html>`)
    }
    if (id === 'detail') {
      const stamp = randomUUID()
      const data = await page.load()
      const record = data.records.find(r => req.url === '/records/' + r.slug)
      if (record) return respond('<!doctype html>' + renderToString(createElement('main', null,
        createElement('h1', null, record.title), createElement('code', null, stamp))))
    }
    respond('Not found', 'text/plain', 404)
  })
}

const dir = mkdtempSync(join(out, 'uds-'))
const socket = join(dir, 'http')
const uds = renderer('blood'), direct = renderer('node')
let child, browser
try {
  uds.listen(socket)
  direct.listen(0, '127.0.0.1')
  await Promise.all([once(uds, 'listening'), once(direct, 'listening')])
  child = spawn(join(root, 'native/bin/probe'), ['0', socket], { stdio: ['ignore', 'pipe', 'inherit'] })
  const [msg] = await Promise.race([once(child.stdout, 'data'), once(child, 'exit').then(code => { throw Error(`Blood probe exited ${code}`) })])
  const port = Number(String(msg).match(/READY (\d+)/)[1])
  const blood = `http://127.0.0.1:${port}`
  const node = `http://127.0.0.1:${direct.address().port}`
  const listener = execFileSync('lsof', ['-nP', '-a', '-p', String(child.pid), '-iTCP:' + port, '-sTCP:LISTEN'], { encoding: 'utf8' })
  assert.match(listener, /LISTEN/)
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const tab = await browser.newPage()
  const errors = []
  tab.on('pageerror', error => errors.push(error.message))
  tab.on('console', message => { if (message.type() === 'warning' || (message.type() === 'error' && !message.text().includes('404'))) errors.push(message.text()) })
  const response = await tab.goto(blood)
  assert.equal(response.status(), 200)
  const source = await response.text()
  assert.ok(source.includes('Blue Hour') && !source.includes(marker) && !source.includes('<script>window.blessLeak=1'))
  await tab.getByRole('textbox').fill('blue')
  await tab.waitForFunction(() => document.querySelectorAll('li').length === 1)
  assert.equal(await tab.locator('li').innerText(), 'Blue Hour')
  assert.equal(await tab.evaluate(() => window.blessLeak), undefined)
  assert.equal(page.count(), 1)
  assert.deepEqual(errors, [])
  const noJs = await browser.newPage({ javaScriptEnabled: false })
  await noJs.goto(blood)
  assert.equal(await noJs.locator('li').count(), 3)
  assert.equal(page.count(), 2)
  const chrome = browser.version()
  await browser.close()
  browser = null
  const seen = new Set()
  const samples = { blood: [], node: [] }
  for (let i = 0; i < 60; i++) for (const engine of i % 2 === 0 ? ['blood','node'] : ['node','blood']) {
    const start = performance.now()
    const res = await fetch((engine === 'blood' ? blood : node) + '/records/blue-hour')
    const html = await res.text()
    const elapsed = performance.now() - start
    assert.equal(res.headers.get('x-bless-route'), 'detail')
    assert.equal(res.headers.get('x-bless-engine'), engine)
    const token = html.match(/<h1>Blue Hour<\/h1><code>([a-f0-9-]{36})<\/code><\/main>$/)?.[1]
    assert.ok(token && !seen.has(token))
    seen.add(token)
    if (i >= 10) samples[engine].push(elapsed)
  }
  assert.equal(page.count(), 122)
  const summary = {}
  for (const [engine, values] of Object.entries(samples)) {
    const sorted = values.toSorted((a,b) => a-b)
    summary[engine] = { p50: sorted[24], p95: sorted[47] }
  }
  const report = { time: new Date(), node: process.version, chrome, rendererPID: process.pid, listener: listener.trim(),
    checks: { singleInitialLoad: true, jsOff: true, hydrationFilter: true, serverMarkerAbsent: true, errors, unique: seen.size },
    unit: 'ms, complete response, 10 warmups then 50 alternating per adapter, no keepalive, not a release benchmark',
    summary, samples }
  const path = resolve(root, process.argv[2] ?? '.work/first/observed.json')
  writeFileSync(path, JSON.stringify(report, null, 2) + '\n')
  console.log('Verified split, native listener, SSR, single load, hydration, checked fresh responses', summary, path)
} finally {
  await browser?.close()
  if (child?.exitCode === null) { child.kill('SIGTERM'); await once(child, 'exit') }
  uds.close()
  direct.close()
  rmSync(dir, { recursive: true, force: true })
}
