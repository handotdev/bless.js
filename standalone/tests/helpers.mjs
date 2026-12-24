// Black-box driver. The process running this file is never embedded in the app.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { cli as localCli, digest, eventually, root, serve, watchErrors } from '../../tests/support.mjs'

export const navAccept = 'application/vnd.bless+json'
export const hash = bytes => createHash('sha256').update(bytes).digest('hex')
export const marker = 'BLESS_STANDALONE_PRIVATE_d679a121'
const shopMarker = 'BLESS_SHOP_SERVER_ONLY_7f4219'
const buildCanary = 'BLESS_BAD_BUILD_SNAPSHOT_9a3d8b3d'

function fixtureDigest(dir) {
  const files = []
  function visit(path) {
    for (const entry of readdirSync(join(dir,path),{withFileTypes:true})) {
      const file = path+entry.name
      if (entry.isDirectory()) visit(file+'/')
      else files.push([file,digest(join(dir,file))])
    }
  }
  visit('')
  return hash(JSON.stringify(files.sort(([a],[b]) => a<b?-1:a>b?1:0)))
}

export function publicOnly(value, scope) {
  for (const needle of [marker, shopMarker, buildCanary, 'node:sqlite', 'oracle.server', 'catalog.server']) {
    assert(!value.includes(needle), `Private marker reached ${scope}`)
  }
}

export function snapshot(text) {
  publicOnly(text, 'document')
  const data = text.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)
  assert(data, 'Document omitted the hydration snapshot')
  return JSON.parse(data[1])
}

export function assertResponse(response, code, mime) {
  assert.equal(response.status, code, `${response.url} returned ${response.status}, expected ${code}`)
  if (mime) assert.equal(response.headers.get('content-type')?.split(';')[0], mime, response.url)
}

export async function data(server, path, headers = {}) {
  const response = await server.get(path, {headers: {accept:navAccept, ...headers}})
  assertResponse(response, 200, 'application/json')
  const text = await response.text()
  publicOnly(text, 'navigation data')
  const result = JSON.parse(text)
  assert(result.build && result.route.modules?.length && result.index, 'Incomplete navigation snapshot')
  return { ...result, headers:response.headers, decision:response.headers.get('x-bless-cache') }
}

// Scan what the browser actually downloaded. Check all build assets separately
// when available, since a lazy import might never be clicked in a given test.
export function watchPage(page, server) {
  page.setDefaultTimeout(7000)
  const docs = [], nav = [], scripts = [], scans = []
  const errors = watchErrors(page)
  page.on('response', response => {
    const request = response.request()
    if (new URL(response.url()).origin !== server.url) {
      errors.push('Unexpected nonlocal browser response')
      return
    }
    const path = new URL(response.url()).pathname
    if (request.resourceType() === 'document') docs.push(path)
    if (request.headers().accept === navAccept) nav.push(path)
    if (request.resourceType() === 'script') scripts.push(path)
    // A superseded navigation may be cancelled before its body arrives.
    if (response.ok() && ['script', 'stylesheet'].includes(request.resourceType())) {
      scans.push(response.body().then(raw => publicOnly(raw, path)).catch(e=>errors.push(e.message)))
    }
  })
  return {
    docs, nav, scripts,
    async check() {
      await Promise.all(scans)
      assert.deepEqual(errors, [], 'Browser reported a hydration, rendering or asset error')
    }
  }
}

export async function visit(page, server, path = '/', js = true) {
  const response = await page.goto(server.url + path)
  assert.equal(response.status(), 200, path)
  assert.equal(response.headers()['x-bless-engine'], server.engine)
  const state = snapshot(await response.text())
  if (js) await page.waitForSelector('html[data-bless-ready=true]')
  return state
}

function options() {
  const strings = ['engine', 'binary', 'cli', 'workspace', 'out', 'prepare', 'origin']
  const { values: args } = parseArgs({options:{
    ...Object.fromEntries(strings.map(key=>[key,{type:'string'}])),
    hello:{type:'boolean'}, keep:{type:'boolean'}
  }})
  args.engine ??= 'standalone'
  assert(['standalone', 'node', 'blood'].includes(args.engine), 'Unknown --engine')
  assert(!args.binary || args.engine === 'standalone', '--binary requires standalone')
  assert(!(args.binary && args.origin), 'Choose either --binary or --origin')
  if (args.origin) {
    const url = new URL(args.origin)
    assert(url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.port && url.href === url.origin + '/',
      '--origin requires an HTTP loopback URL with a port')
    args.origin = url.origin
  }
  return args
}

function prepare(source, app, name, setup) {
  mkdirSync(app)
  for (const input of ['app','lib','public','tsconfig.json']) {
    const file = join(source, input)
    if (existsSync(file)) cpSync(file, join(app, input), { recursive:true })
  }
  const pkg = JSON.parse(readFileSync(join(root, 'packages/create-bless/template/package.json')))
  pkg.name = name
  setup?.(app, pkg)
  writeFileSync(join(app, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
}

function launchBinary(exe, cwd, env) {
  const child = spawn(exe, ['--host','127.0.0.1','--port','0'], {
    cwd,
    env:{ LANG:'en_US.UTF-8', HOME:cwd, TMPDIR:cwd, PATH:'', BLESS_WORKERS:process.env.BLESS_TEST_WORKERS ?? '1', ...env },
    stdio:['ignore','pipe','pipe']
  })
  let out = '', err = ''
  const closed = once(child, 'close')
  child.stdout.on('data', b=>{ out=(out+b).slice(-12000) })
  child.stderr.on('data', b=>{ err=(err+b).slice(-12000) })
  const logs = () => out + err
  async function stop() {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM')
    const kill = setTimeout(()=>child.kill('SIGKILL'), 6500).unref()
    try {
      const [code, signal] = await closed
      assert.equal(signal, null, 'Signal exit ' + logs())
      assert.equal(code, 0, 'Server failed to stop ' + logs())
    } finally { clearTimeout(kill) }
  }
  const readiness = new Promise(resolveReady => {
    function ready() {
      const match = out.match(/^READY ([0-9]+)\b[^\n]*\n/m)
      if (match) {
        child.stdout.off('data', ready)
        resolveReady(`http://127.0.0.1:${match[1]}`)
      }
    }
    child.stdout.on('data', ready)
  })
  return (async () => {
    let startup
    try {
      const url = await Promise.race([
        readiness, closed.then(()=>{throw Error('Standalone exited before READY. ' + logs())}),
        new Promise((_, reject)=>{ startup=setTimeout(()=>reject(Error('Standalone startup timed out. ' + logs())),15000) })
      ])
      return {url,pid:child.pid,stop,logs}
    } catch (error) {
      if (child.pid) await stop().catch(()=>{})
      throw error
    } finally { clearTimeout(startup) }
  })()
}

function build(app, script, standalone) {
  const result = spawnSync(process.execPath, [script,'build',...(standalone?['--standalone']:[])], {
    cwd:app, encoding:'utf8', timeout:180000,
    env:{...process.env,BLESS_TEST:buildCanary,BLESS_TEST_PORT:buildCanary,BLESS_SHOP_DB:buildCanary}
  })
  if (result.error) throw result.error
  assert.equal(result.status, 0, 'Build failed\n' + result.stdout + '\n' + result.stderr)
  const manifest = JSON.parse(readFileSync(join(app, '.bless/build/manifest.json')))
  for (const asset of manifest.assets) {
    publicOnly(readFileSync(join(app,'.bless/build',asset.file)), asset.path)
  }
  return manifest
}

export async function runCase({name,source,setup}, test) {
  const args = options()
  assert(!args.hello || name === 'greetings', '--hello is only for the hello fixture')
  assert(!args.origin || name === 'record-shop' || args.hello || process.env.BLESS_ORACLE_PORT, 'The full greetings fixture needs its driver-side oracle')
  const configure = (dir,pkg) => setup?.(dir,pkg,args)
  if (args.prepare) {
    prepare(source, resolve(args.prepare), name, configure)
    console.log('Prepared '+args.prepare)
    return
  }
  const engine = args.engine
  const workspace = resolve(args.workspace ?? process.env.BLESS_TEST_TREE ?? root)
  const installedCli = join(workspace,'node_modules/blessjs/bin/bless.mjs')
  const cli = resolve(args.cli ?? process.env.BLESS_TEST_CLI ?? (args.workspace ? installedCli : localCli))
  const work = join(workspace,'.work')
  mkdirSync(work,{recursive:true})
  const area = mkdtempSync(join(work, name+'-'))
  const app = join(area, name)
  const cwd = join(area, 'new cwd')
  const target = join(area, 'moved Léa')
  const report = { name, engine, helloOnly:!!args.hello, started:new Date(),
    ...(process.env.BLESS_TEST_WORKERS ? {workers:Number(process.env.BLESS_TEST_WORKERS)} : {}),
    platform:process.platform, arch:process.arch, driverNode:process.version,
    source:args.origin?'external loopback':args.binary?'prebuilt file':'local build',
    driverSha256:digest(resolve(process.argv[1])), helpersSha256:digest(import.meta.filename),
    supportSha256:digest(join(root,'tests/support.mjs')),
    checks:[], passed:false }
  const mark = (description, details={}) => {
    console.log('  ✓ '+engine+'  '+description)
    report.checks.push({description,...details})
  }
  let browser, exe, server
  async function stop() {
    if (!server) return
    const active = server
    server = undefined
    await active.stop()
    publicOnly(active.logs(), 'server logs')
    if (exe) {
      assert.deepEqual(readdirSync(cwd), [], 'Runtime wrote into an empty working directory')
      assert.equal(digest(exe), report.binarySha256, 'Executable changed while running')
    }
  }
  async function start(env = {}) {
    await stop()
    server = args.origin ? {url:args.origin,stop:async()=>{},logs:()=>''} :
      exe ? await launchBinary(exe,cwd,env) : await serve(app,{engine,env:{...process.env,...env},bin:cli})
    const current = server
    current.engine = engine
    current.get = async (path,init={}) => {
      const response = await fetch(current.url+path,{signal:AbortSignal.timeout(12000), redirect:'manual', ...init})
      assert.equal(response.headers.get('x-bless-engine'), engine, `Unexpected engine at ${path}`)
      return response
    }
    return current
  }
  try {
    if (!args.binary && !args.origin) {
      prepare(source,app,name,configure)
      report.fixtureSha256 = fixtureDigest(app)
      const manifest = build(app,cli,engine === 'standalone')
      report.build = manifest.id
      report.assets = manifest.assets.length
      report.cliSha256 = digest(cli)
      mark('Built production app and scanned all public assets')
    }
    if (engine === 'standalone' && !args.origin) {
      mkdirSync(cwd)
      mkdirSync(target)
      const built = resolve(args.binary ?? join(app,'dist',name))
      exe = join(target,'my renamed app')
      copyFileSync(built,exe)
      chmodSync(exe,0o555)
      chmodSync(target,0o555)
      report.binarySha256 = digest(built)
      assert.equal(digest(exe), report.binarySha256)
      assert(!readFileSync(exe).includes(buildCanary), 'Build environment leaked into the executable')
      // Removing the disposable app rules out lazy access to its build outputs.
      if (!args.binary) rmSync(app,{recursive:true})
      mark('Renamed the only executable and moved it to a read-only directory')
    }
    browser = await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
    report.chrome = browser.version()
    await test({args, area, browser, report, mark, start, stop})
    await stop()
    report.passed = true
  } catch (error) {
    report.failure = error.message.slice(0,1000).replaceAll(area,'<scratch>').replaceAll(root,'<root>/')
      .replace(/[0-9a-f]{48}\b/gi,'<private>').replace(/\x1b\[[0-9;]+m/g,'')
    if (server) console.error(server.logs().slice(-1200))
    throw error
  } finally {
    try {
      if (args.out) {
        mkdirSync(dirname(resolve(args.out)),{recursive:true})
        writeFileSync(args.out, JSON.stringify({...report,finished:new Date()},null,2)+'\n')
      }
      if (args.keep) console.log('Preserving '+area)
      await browser?.close()
      await stop()
    } finally {
      if (exe) chmodSync(target,0o755)
      if (!args.keep) rmSync(area,{recursive:true,force:true})
    }
  }
}
