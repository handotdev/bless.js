// Exercise the real npm entry point before publishing, without a registry
// account or a pre-existing npx cache. Use local archives for the SDK,
// generator and optional standalone build targets.
import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { createReadStream, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { addViews, checkViews, checkAllStatic } from './npm-static.mjs'
import { nativeInventory } from '../tools/npm/stage-native.mjs'
import { checkRuntimes } from './npm-runtimes.mjs'
import { localRegistry } from './npm-registry.mjs'
import { addProfile, addDatabaseCheck, checkNavigations, checkProfile, checkDatabase, deployment } from './packed-privacy.mjs'
import { launch } from '../standalone/tests/service.mjs'
import { files } from '../standalone/vessel/shared.mjs'
import { digest, eventually, json, root, serve, text } from './support.mjs'

const release = join(root, '.work/npm-release')
const { version, generator, framework } = json(join(release, 'manifest.json'))
const home = realpathSync(mkdtempSync(join(tmpdir(), 'vessel-npm-')))
const app = join(home, 'my-app')
const dist = join(app, 'dist')
let registry

// Check every published file, including any stale chunks or private server files.
function checkExport(greeting, pages = []) {
  const build = join(app, '.vessel/build')
  const manifest = json(join(build, 'manifest.json'))
  const types = new Map([['/index.html', 'text/html']])
  for (const page of pages) types.set(page + '/index.html', 'text/html')
  for (const asset of manifest.assets) {
    assert.match(asset.file, /^(client|public)\//)
    assert.equal(digest(join(dist, asset.path)), digest(join(build, asset.file)), asset.path)
    types.set(asset.path, asset.type)
  }
  assert.deepEqual(files(dist), [...types.keys()].map(path => path.slice(1)).sort())
  const html = text(join(dist, 'index.html'))
  assert.ok(html.includes('<title>' + greeting + ', world. · Vessel</title>'))
  assert.ok(html.includes(manifest.boot))
  return types
}

// Serve only the export. No Vessel process or fallback to the source tree.
async function checkStaticSite(types, checkStarter) {
  const server = createServer((req, res) => {
    const path = req.url === '/' ? '/index.html' : req.url
    if (!types.has(path)) return res.writeHead(404).end()
    res.setHeader('Content-Type', types.get(path))
    createReadStream(join(dist, path)).pipe(res)
  })
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    await checkStarter('http://127.0.0.1:' + server.address().port)
  } finally { await server[Symbol.asyncDispose]() }
}

try {
  for (const { filename } of [generator, framework]) {
    const file = join(release, filename)
    const pkg = JSON.parse(execFileSync('tar', ['-xOzf', file, 'package/package.json']))
    assert.equal(pkg.license, 'MIT')
    assert.equal(execFileSync('tar', ['-xOzf', file, 'package/LICENSE'], { encoding: 'utf8' }), text(join(root, 'LICENSE')))
  }
  const mirror = await localRegistry(release, home, app)
  registry = mirror.registry
  const { env, fetched } = mirror
  const run = (cmd, args, cwd, settings = env) => promisify(execFile)(cmd, args, { cwd, env:settings, timeout: 90000 })
  await run('npx', ['--yes', generator.name + '@latest', 'my-app'], home)
  for (const { name, filename } of [generator, framework]) assert(fetched.has('/' + name + '/-/' + filename), name)
  const pkg = json(join(app, 'package.json'))
  assert.equal(pkg.scripts.export, 'vessel export')
  assert.equal(pkg.dependencies[framework.name], version)
  const pin = json(join(app, 'package-lock.json')).packages['node_modules/' + framework.name]
  assert.equal(pin.integrity, framework.integrity)
  assert.equal(pin.license, 'MIT')
  assert.ok(!existsSync(join(app, 'vendor')))
  assert.equal(text(join(app, 'AGENTS.md')), text(join(root, 'tools/npm/app-agents.md')))
  const bin = join(app, 'node_modules/.bin/vessel')
  assert.equal(realpathSync(bin), join(app, 'node_modules', framework.name, 'bin/vessel.mjs'))
  // Static export remains available but must not override Vercel's Container preset.
  assert.ok(!existsSync(join(app, 'vercel.json')))
  for (const file of ['Dockerfile.vercel', '.dockerignore', '.vercelignore']) {
    assert.equal(digest(join(app, file)), digest(join(root, 'tools/npm/template', file)), file)
  }
  const dockerfile = text(join(app, 'Dockerfile.vercel'))
  const buildImage = text(join(root, 'Dockerfile')).match(/^FROM (node:\S+@sha256:[a-f0-9]{64}) AS base$/m)[1]
  assert.ok(dockerfile.includes('FROM ' + buildImage + ' AS base'))
  assert.match(dockerfile, /^RUN npm ci .*--ignore-scripts(?: |$)/m)
  assert.match(dockerfile, /^USER 65532:65532$/m)
  assert.match(dockerfile, /^RUN npm run build && npm prune --omit=dev .*--ignore-scripts/m)
  assert.doesNotMatch(dockerfile, /--standalone/)
  assert.match(dockerfile, /COPY --from=build \/app\/node_modules\//)
  assert.match(dockerfile, /--chown=65532:65532 \/app\/\.vessel\/build\//)
  assert.ok(dockerfile.includes('ENTRYPOINT ["node", "node_modules/.bin/vessel", "start", "--host", "0.0.0.0"]'))
  for (const path of ['.vessel/', '.vercel/', 'dist/']) assert.ok(text(join(app, '.gitignore')).split('\n').includes(path))
  const checkStarter = process.argv.includes('--browser') && (await import('./starter-browser.mjs')).checkStarter
  async function checkGreeting(server) {
    const hello = await server.get('/hello/Emi')
    assert.equal(hello.status, 200)
    assert.match(await hello.text(), /Hello, (?:<!-- -->)?Emi/)
  }
  const page = join(app, 'app/page.tsx')
  const original = text(page)
  const exportSite = () => run('npm', ['run', 'export'], app)
  await exportSite()
  checkExport('Hello')
  const nested = join(app, 'app/docs/about')
  mkdirSync(nested, { recursive: true })
  writeFileSync(join(nested, 'page.tsx'), 'export default function About() { return <h1>About Vessel</h1> }')
  writeFileSync(page, original.replace('"Hello"', '"Welcome"'))
  await exportSite()
  const types = checkExport('Welcome', ['/docs/about'])
  assert.match(text(join(dist, 'docs/about/index.html')), /<h1>About Vessel<\/h1>/)
  assert.doesNotMatch(text(join(dist, 'docs/about/index.html')), /<script|modulepreload/)
  if (checkStarter) await checkStaticSite(types, checkStarter)
  writeFileSync(page, original)
  const before = digest(join(dist, 'index.html'))
  const rejected = async reason => {
    await assert.rejects(exportSite(), error => {
      assert.ok(error.code > 0)
      assert.match(error.stderr, reason)
      return true
    })
    assert.equal(digest(join(dist, 'index.html')), before)
  }
  const binary = join(dist, 'standalone')
  writeFileSync(binary, 'keep me')
  await rejected(/dist\/standalone/)
  assert.equal(text(binary), 'keep me')
  rmSync(binary)
  writeFileSync(join(nested, 'page.tsx'), 'export function load() { return {} }\nexport default function About() { return null }')
  await rejected(/server loader/)
  rmSync(join(nested, 'page.tsx'))
  writeFileSync(join(nested, 'route.ts'), 'export function GET() { return new Response("OK") }')
  await rejected(/API handler/)
  rmSync(join(nested, 'route.ts'))
  await exportSite()
  checkExport('Hello')

  // Exercise a real SDK import. The starter itself only imports React.
  const snippet = text(join(app, 'README.md')).split('```tsx\n')[1].split('```')[0]
  assert.ok(text(join(root, 'examples/docs/public/start.md')).includes(snippet))
  assert.ok(snippet.includes('from "' + framework.name + '"'))
  const route = join(app, 'app/hello/[name]')
  mkdirSync(route, { recursive: true })
  writeFileSync(join(route, 'page.tsx'), snippet)
  await assert.rejects(exportSite(), error => /hello\/\[name\].*dynamic route.*npm start/i.test(error.stderr))
  writeFileSync(join(route, 'page.tsx'), snippet + '\nexport const generateStaticParams = () => [{ name: "Emi" }]\n')
  const guide = join(app, 'app/docs/[...parts]')
  mkdirSync(guide, { recursive: true })
  writeFileSync(join(guide, 'page.tsx'), `
    import type { LoadContext, PageProps } from "${framework.name}"
    export function generateStaticParams() { return [{ parts: ["one", "two"] }] }
    export function load({ params }: LoadContext<never, "parts">) { return params.parts.join("/") }
    export default function Page({data}: PageProps<typeof load>) { return <h1>{data}</h1> }
  `)
  writeFileSync(join(app, 'app/404.tsx'), 'export default () => <h1>Custom missing page</h1>')
  writeFileSync(join(app, 'vessel.config.json'), JSON.stringify({redirects:[{source:'/old',destination:'/hello/Emi'}]}))
  assert.match((await run('npm', ['run', 'export', '--', '--concurrency', '4'], app)).stderr, /redirects/)
  assert.match(text(join(dist, 'hello/Emi/index.html')), /Hello, (?:<!-- -->)?Emi/)
  assert.match(text(join(dist, 'docs/one/two/index.html')), /<h1>one\/two<\/h1>/)
  assert.match(text(join(dist, '404.html')), /Custom missing page/)
  assert.doesNotMatch(text(join(dist, '404.html')), /<script|modulepreload/)
  const client = json(join(app, '.vessel/build/manifest.json')).boot
  assert.match(text(join(dist, client)), /X-Bless-Redirect/i)
  const packed = await serve(app, { bin, mode: 'start', engine: 'blood', env })
  try {
    const headers = { Accept: 'application/vnd.vessel+json' }
    const moved = await packed.get('/old?q=1', { headers, redirect: 'manual' })
    assert.equal(moved.headers.get('x-bless-redirect'), '1')
    assert.deepEqual(await moved.json(), {redirect:'/hello/Emi?q=1'})
    const guideData = await packed.get('/docs/a/b/c', { headers })
    assert.equal((await guideData.json()).data, 'a/b/c')
    const missing = await packed.get('/nothing/here')
    assert.equal(missing.status, 404)
    assert.match(await missing.text(), /Custom missing page/)
  } finally { await packed.stop() }
  rmSync(guide, { recursive: true })
  rmSync(join(app, 'app/404.tsx'))
  rmSync(join(app, 'vessel.config.json'))
  writeFileSync(join(route, 'page.tsx'), snippet)
  addViews(app)
  await run('npm', ['run', 'check'], app)
  // Simulate an interactive terminal while capturing the real CLI's output.
  // Intercept desktop commands so this test never opens a browser window.
  const tty = join(home, 'terminal.mjs')
  writeFileSync(tty, "Object.defineProperty(process.stdout, 'isTTY', { value: true })\n")
  const visits = join(home, 'visits')
  writeFileSync(visits, '')
  for (const name of ['open', 'xdg-open']) {
    writeFileSync(join(home, name), '#!/bin/sh\necho "$@" >> "$HOME/visits"\nexit "${OPEN_EXIT:-0}"\n', { mode: 0o755 })
  }
  const terminal = { ...env, PATH: home + ':' + env.PATH, DISPLAY: ':0', NODE_OPTIONS: '--import=' + pathToFileURL(tty) }
  const busyPort = (port, retry) => error => {
    assert.equal(error.code, 1)
    const lines = error.stderr.trim().split('\n')
    assert.equal(lines.length, 2, error.stderr)
    assert.ok(lines[0].includes(`Port ${port} is busy.`), error.stderr)
    assert.equal(lines[1].trim(), retry)
    return true
  }
  // The registry already owns this port. A failed startup must not open it.
  for (const [engine, retry] of [['blood', 'npm run dev -- --port 0'], ['node', 'npm run dev -- --port 0 --engine node']]) {
    await assert.rejects(promisify(execFile)(bin, ['dev', '--engine', engine, '--port', String(registry.address().port)],
      { cwd: app, env: terminal, timeout: 15000 }), busyPort(registry.address().port, retry))
  }
  for (const PORT of ['', '3.5', 'invalid', '65536']) {
    await assert.rejects(promisify(execFile)(bin, ['dev'],
      { cwd: app, env: { ...terminal, PORT }, timeout: 15000 }), /Use a port from 0 to 65535/)
  }
  // Interactive output and flags differ from the plain benchmark protocol
  // used by tests/support.mjs. Exercise both against the installed package.
  async function session({ mode = 'dev', engine = 'blood', env = terminal, args = ['--port', '0'] } = {}) {
    const child = spawn(bin, [mode, '--engine', engine, ...args],
      { cwd: app, env: mode === 'start' ? { ...env, ...deployment } : env })
    let log = ''
    const record = data => { log += data }
    child.stdout.on('data', record)
    child.stderr.on('data', record)
    const closed = once(child, 'close')
    const timer = setTimeout(() => child.kill('SIGKILL'), 60000).unref()
    const stop = async () => {
      child.kill()
      const [code] = await closed
      clearTimeout(timer)
      assert.equal(code, 0, log)
    }
    try {
      const url = await eventually(() => log.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0], 15000)
      if (env === terminal) assert.match(log, engine === 'blood' ? /Blood/ : /Node\.js/)
      return { url, logs: () => log, stop, get: (path, init = {}) => fetch(url + path, { signal: AbortSignal.timeout(10000), ...init }) }
    } catch (error) {
      await stop()
      throw error
    }
  }
  const invoke = (...args) => promisify(execFile)(bin, args, { cwd: app, env: terminal, timeout: 90000 })
  // Trace writes are batched. Wait for the request, even on fast CLI launches.
  const observed = status => eventually(async () => {
    const report = JSON.parse((await invoke('explain', '/hello/Emi', '--json')).stdout)
    return report.observed?.status === status && report
  })
  assert.equal((await invoke('--version')).stdout, version + '\n')
  const help = (await invoke('--help')).stdout
  assert.match(help, /Vessel/)
  assert.match(help, /Both run app code in Node\.js\./)
  assert.match((await invoke('build', '--help')).stdout, /limited Node APIs/)
  for (const [flag, value] of [['--engine', 'node'], ['--host', '127.0.0.1'], ['--port', '0']])
    await assert.rejects(invoke('build', flag, value), /Both HTTP listeners use the same build.*vessel start/)
  assert.match((await invoke('export', '--help')).stdout, /--concurrency/)
  await assert.rejects(invoke('export', '--concurrency', '0'), error => /whole number from 1 to 16/.test(error.stderr))
  await assert.rejects(invoke('dev', '--concurrency', '2'), error => /with vessel export/.test(error.stderr))
  assert.match(help, /--debug/)
  await assert.rejects(invoke('start', '--debug'), /--debug only with vessel dev/)
  assert.match(help, /--no-open/)
  assert.match(help, /--port.*PORT/)
  assert.match(help, /3000.*3001.*3002/)
  assert.match(help, /\x1b\[/)
  let expected = ''
  // Hold two ports from 3000 upwards, allowing for other local servers.
  // Release the next one so the CLI must choose it on both engines.
  const held = []
  try {
    for (let port = 3000; held.length < 3; port++) {
      const listener = createServer().listen(port, '127.0.0.1')
      try {
        await once(listener, 'listening')
        held.push(listener)
      } catch (error) {
        if (error.code !== 'EADDRINUSE') throw error
      }
    }
    const next = held.pop()
    const PORT = String(next.address().port)
    const url = 'http://127.0.0.1:' + PORT
    await next[Symbol.asyncDispose]()
    // An explicit 3000 is fixed even though it matches the default.
    await assert.rejects(promisify(execFile)(bin, ['start'],
      { cwd: app, env: { ...terminal, PORT: '3000' }, timeout: 15000 }), busyPort(3000, 'npm start -- --port 0'))
    for (const [mode, engine] of [['dev', 'blood'], ['start', 'node']]) {
      const server = await session({ mode, engine, args: [] })
      try {
        assert.equal(server.url, url)
        assert.doesNotMatch(server.logs(), /Address already in use|EADDRINUSE/)
        assert.equal((await server.get('/')).status, 200)
        if (mode === 'dev') {
          expected += url + '\n'
          await eventually(() => text(visits) === expected)
        }
      } finally { await server.stop() }
    }
    // Make a lower port available and check that PORT still wins.
    await held.pop()[Symbol.asyncDispose]()
    const fixed = await session({ mode: 'start', env: { ...terminal, PORT }, args: [] })
    try { assert.equal(fixed.url, url) } finally { await fixed.stop() }
  } finally { await Promise.all(held.map(server => server[Symbol.asyncDispose]())) }
  // Cross the preload limit. Blood serves the pinned representation itself
  // and the direct Node adapter must agree on compression and revalidation.
  const catalog = join(app,'public/catalog.txt')
  const catalogBytes = 2 * 1024 * 1024 + 1
  // Both regular listeners resolve server packages through Node. Standalone
  // also accepts npm packages, provided it can link their dependencies.
  const context = join(app, 'node_modules/@fixture/context')
  const module = join(context, 'index.js')
  const api = join(app, 'app/context')
  mkdirSync(context, { recursive: true })
  mkdirSync(api)
  writeFileSync(join(context, 'package.json'), JSON.stringify({
    name: '@fixture/context', version: '1.0.0', type: 'module', main: './index.js', types: './index.d.ts'
  }))
  writeFileSync(join(context, 'index.d.ts'), 'export function label(value: string): Promise<string>')
  writeFileSync(module, `
    import { AsyncLocalStorage } from 'node:async_hooks'
    const local = new AsyncLocalStorage()
    export function label(value) {
      return local.run(value, async () => { await Promise.resolve(); return local.getStore() })
    }
  `)
  const contextAPI = `
    import { label } from '@fixture/context'
    export async function GET() { return new Response(await label("vessel-package")) }
  `
  writeFileSync(join(api, 'route.ts'), contextAPI)
  for (const [mode, engine] of [['dev', 'blood'], ['dev', 'node'], ['start', 'blood'], ['start', 'node']]) {
    // Both production engines must serve the same build.
    if (mode === 'start' && engine === 'blood') {
      addProfile(app, framework.name)
      writeFileSync(catalog,Buffer.alloc(catalogBytes,97))
      const build = await invoke('build')
      assert.match(build.stdout, /Built 8 routes/)
      assert.match(build.stdout, /JS \(gzip\)/)
      assert.match(build.stdout, /\/hello\/\[name\]/)
      assert.doesNotMatch(build.stdout, /NaN/)
    }
    assert.equal(pkg.scripts[mode], 'vessel ' + mode)
    const server = await session({ mode, engine })
    try {
      if (mode === 'dev') {
        expected += server.url + '\n'
        await eventually(() => text(visits) === expected)
      }
      const response = await server.get('/')
      assert.equal(response.status, 200)
      assert.match(await response.text(), /Add a star/)
      await checkViews(server, mode === 'dev')
      if (checkStarter) await checkStarter(server.url)
      if (checkStarter && mode === 'dev' && engine === 'blood') {
        const { checkRefresh } = await import('./npm-refresh.mjs')
        await checkRefresh(app, server)
      }
      await checkGreeting(server)
      assert.equal(await (await server.get('/context')).text(), 'vessel-package')
      if (mode === 'start') {
        const file = await server.get('/catalog.txt',{headers:{'accept-encoding':'gzip'}})
        const tag = file.headers.get('etag')
        assert.match(tag,/^W\/"/)
        assert.equal(file.headers.get('content-encoding'),'gzip')
        assert.equal((await file.arrayBuffer()).byteLength,catalogBytes)
        for (const method of ['GET','HEAD']) {
          const unchanged = await server.get('/catalog.txt',{method,headers:{'if-none-match':tag}})
          assert.equal(unchanged.status,304)
          assert.equal(unchanged.headers.get('etag'),tag)
          assert.equal(unchanged.headers.get('vary'),'Accept-Encoding')
          assert.equal(unchanged.headers.get('cache-control'),file.headers.get('cache-control'))
          assert.equal((await unchanged.arrayBuffer()).byteLength,0)
        }
        await checkProfile(server.url)
        const path = await checkNavigations(server.url)
        const trace = await eventually(async () => {
          const { observed } = JSON.parse((await invoke('explain', path, '--json')).stdout)
          return observed?.engine === engine && observed.reply?.reusedGzip && observed
        })
        assert.equal(trace.kind, 'data')
        assert.ok(trace.timings.encode >= 0)
        assert.match((await invoke('explain', path)).stdout, /Gzip.*after handler.*reused public bytes/)
      }
      // Traces are flushed asynchronously. Both production engines reuse the
      // same build, so a trace from the previous engine cannot satisfy this check.
      const report = await eventually(async () => {
        const result = JSON.parse((await invoke('explain', '/hello/Emi', '--json')).stdout)
        return result.observed?.engine === engine && result
      })
      assert.equal(report.build.route, '/hello/[name]')
      assert.equal(report.observed.status, 200)
      assert.match((await invoke('explain', '/hello/Emi')).stdout, /LAST REQUEST/)
      if (mode === 'dev') {
        assert.match(server.logs(), /Ready/)
        assert.match(server.logs(), /Ctrl\+C to stop/)
        writeFileSync(join(route, 'page.tsx'), 'const broken = ;')
        await eventually(() => server.logs().includes('app/hello/[name]/page.tsx:1:16'))
        const issue = await (await server.get('/hello/Emi')).text()
        assert.match(issue, /Build failed in app\/hello\/\[name\]\/page\.tsx:1:16/)
        assert.match(issue, /"issues":\[\{"kind":"build","code":"SYNTAX_ERROR"/)
        assert.match(issue, /<script type="module" src="\/_bless\/app-[\w-]+\.js"/)
        assert.doesNotMatch(issue, /const broken/)
        const label = 'Updated ' + engine
        writeFileSync(join(route, 'page.tsx'), snippet.replace('Hello,', label + ','))
        await eventually(async () => (await (await server.get('/hello/Emi')).text()).includes(label))
        await eventually(() => server.logs().includes('Rebuilt'))
        writeFileSync(join(route, 'page.tsx'), snippet)
      }
    } finally { await server.stop() }
    assert.equal(text(visits), expected)
  }
  const pinned = { ...terminal, PORT: String(registry.address().port) }
  for (const options of [{ args: ['--no-open', '-p', '0'], env: pinned }, { env: { ...terminal, NODE_OPTIONS: '' } }, { env: { ...terminal, CI: '1' } },
    { env: { ...terminal, SSH_CONNECTION: 'remote' } }, { env: { ...terminal, BROWSER: 'none' } }]) {
    const server = await session(options)
    await server.stop()
  }
  const plain = await serve(app, { bin, mode: 'dev', env })
  try {
    assert.match(plain.logs(), /✦ Vessel · dev · blood/)
    assert.doesNotMatch(plain.logs(), /\x1b/)
  } finally { await plain.stop() }
  // Keep exception messages out of HTTP and explain, even when opted in locally.
  writeFileSync(join(route, 'page.tsx'), snippet.replace('return { name: params.name }',
    'throw new Error("private marker\\nsecond line")'))
  try {
    for (const debug of [false, true]) {
      const server = await session({ args: ['--no-open', '--port', '0', ...(debug ? ['--debug'] : [])] })
      try {
        const response = await server.get('/hello/Emi')
        assert.equal(response.status, 500)
        assert.doesNotMatch(await response.text(), /private marker|second line|--debug/)
        await eventually(() => server.logs().includes('app/hello/[name]/page.tsx:4:'))
        assert.equal(server.logs().includes('private marker'), debug)
        assert.doesNotMatch(server.logs(), /second line|file:\/\//)
        assert.doesNotMatch(JSON.stringify(await observed(500)), /private marker|second line/)
      } finally { await server.stop() }
    }
  } finally { writeFileSync(join(route, 'page.tsx'), snippet) }
  const failed = await session({ env: { ...terminal, OPEN_EXIT: '1' } })
  try {
    await eventually(() => failed.logs().includes('Could not open your browser'))
    assert.equal((await failed.get('/')).status, 200)
    assert.equal(text(visits), expected + failed.url + '\n')
  } finally { await failed.stop() }
  // These belong to this disposable test home. Start the standalone
  // phase without the starter export or the npm download cache.
  rmSync(catalog)
  rmSync(dist, { recursive: true })
  rmSync(join(home, 'cache'), { recursive: true, force: true })
  // The runtime installation checks build the starter for every target.
  // Unused packages can stay installed. Only reachable imports must link.
  rmSync(join(api, 'route.ts'))
  const runtimeCache = await checkRuntimes({ app, bin, env, fetched, release })
  terminal.VESSEL_RUNTIME_CACHE = runtimeCache
  await invoke('runtime','--offline')
  writeFileSync(join(api, 'route.ts'), contextAPI)
  await assert.rejects(invoke('build', '--standalone', '--offline'), error => {
    assert.match(error.stderr, /@fixture\/context\/index\.js/)
    assert.match(error.stderr, /Unsupported Node import "node:async_hooks"/)
    assert.match(error.stderr, /vessel build and vessel start\. Both HTTP listeners run app code in Node\.js\./)
    assert.doesNotMatch(error.stderr, /--engine node/)
    return true
  })
  writeFileSync(module, 'export async function label(value) { return value }')
  addDatabaseCheck(app)
  await invoke('build', '--standalone', '--offline')
  const report = json(join(app, '.vessel/build/standalone.json'))
  assert.equal(report.version, version)
  assert.equal(report.target, process.platform + '-' + process.arch)
  assert.equal(report.output, 'dist/' + pkg.name)
  const executable = join(app, report.output)
  assert.ok(existsSync(executable))
  assert.equal(digest(executable), report.sha256)
  const standalone = await launch(executable, { cwd: home, env: deployment })
  try {
    assert.equal(await (await standalone.get('/context')).text(), 'vessel-package')
    console.log('Verified Node-only packages on both listeners, standalone guidance and a linked portable npm package')
    await checkGreeting(standalone)
    await checkViews(standalone)
    await checkProfile(standalone.url)
    const host = nativeInventory().hosts[report.target]
    assert.equal(report.hostSha256, host.sha256)
    await checkDatabase(standalone, host)
    if (checkStarter) await checkStarter(standalone.url)
  } finally { await standalone.stop() }
  await checkAllStatic({ app, bin, env, cache:runtimeCache, run })
  console.log('Verified npx, locked install, static export, standalone, type check, browser launch, refresh and production with ' + framework.name + '@' + version)
} finally {
  registry?.close()
  registry?.closeAllConnections()
  rmSync(home, { recursive: true, force: true })
}
