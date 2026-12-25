// Exercise the real npm entry point before publishing, without a registry
// account or a pre-existing npx cache. Only the two release tarballs are new.
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { createReadStream, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { json, root, serve, text } from './support.mjs'
import { addViews, checkViews, checkAllStatic } from './npm-static.mjs'
import { checkRuntimes, registerRuntimes } from './npm-runtimes.mjs'

const release = join(root, '.work/npm-release')
const { version, generator, framework } = json(join(release, 'manifest.json'))
const cache = process.env.npm_config_cache || join(root, '.work/npm')
const home = realpathSync(mkdtempSync(join(tmpdir(), 'vessel-npm-')))
const app = join(home, 'my-app')
const metadata = new Map(), archives = new Map(), fetched = new Set()

// Mirror the dependency tarballs from the checkout's npm ci by content hash.
// npm still verifies the lockfile and installs everything into a fresh tree.
function mirrorDependencies() {
  for (const { resolved, integrity } of Object.values(json(join(app, 'package-lock.json')).packages)) {
    if (!resolved || !integrity?.startsWith('sha512-')) continue
    const path = new URL(resolved).pathname
    if (archives.has(path)) continue
    const hash = Buffer.from(integrity.slice(7), 'base64').toString('hex')
    archives.set(path, join(cache, '_cacache/content-v2/sha512', hash.slice(0, 2), hash.slice(2, 4), hash.slice(4)))
  }
}

const registry = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0])
  if (req.method !== 'GET') return res.writeHead(405).end()
  if (metadata.has(path)) return res.writeHead(200, { 'content-type': 'application/json' }).end(metadata.get(path))
  if (!archives.has(path) && existsSync(join(app, 'package-lock.json'))) mirrorDependencies()
  const file = archives.get(path)
  if (!file || !existsSync(file)) {
    console.error('Missing local package', path, '· run npm ci in the checkout to prime the cache.')
    return res.writeHead(404).end()
  }
  fetched.add(path)
  createReadStream(file).pipe(res)
})

try {
  registry.listen(0, '127.0.0.1')
  await once(registry, 'listening')
  const origin = 'http://127.0.0.1:' + registry.address().port
  for (const { name, filename, integrity } of [generator, framework]) {
    const file = join(release, filename)
    const pkg = JSON.parse(execFileSync('tar', ['-xOzf', file, 'package/package.json']))
    assert.equal(pkg.name, name)
    assert.equal(pkg.version, version)
    assert.ok(!pkg.private)
    const path = '/' + name + '/-/' + filename
    archives.set(path, file)
    pkg.dist = { integrity, tarball: origin + path }
    metadata.set('/' + name, JSON.stringify({ name, 'dist-tags': { latest: version }, versions: { [version]: pkg } }))
  }
  registerRuntimes(release, archives)
  const env = {
    PATH: process.env.PATH.split(':').filter(p => !p.includes('node_modules')).join(':'), HOME: home,
    // A regression that ignores the configured registry must not contact npm.
    HTTPS_PROXY: 'http://127.0.0.1:1', HTTP_PROXY: 'http://127.0.0.1:1', NO_PROXY: '127.0.0.1',
    npm_config_registry: origin, npm_config_cache: join(home, 'cache'), npm_config_userconfig: '/dev/null',
    npm_config_globalconfig: join(home, 'global.npmrc'), npm_config_fetch_retries: '0',
    npm_config_audit: 'false', npm_config_fund: 'false', npm_config_update_notifier: 'false'
  }
  const run = (cmd, args, cwd, settings = env) => promisify(execFile)(cmd, args, { cwd, env:settings, timeout: 90000 })
  await run('npx', ['--yes', generator.name + '@latest', 'my-app'], home)
  for (const { name, filename } of [generator, framework]) assert(fetched.has('/' + name + '/-/' + filename), name)
  const pkg = json(join(app, 'package.json'))
  assert.equal(pkg.dependencies[framework.name], version)
  assert.equal(json(join(app, 'package-lock.json')).packages['node_modules/' + framework.name].integrity, framework.integrity)
  assert.ok(!existsSync(join(app, 'vendor')))
  const bin = join(app, 'node_modules/.bin/vessel')
  assert.equal(realpathSync(bin), join(app, 'node_modules', framework.name, 'bin/vessel.mjs'))
  // Exercise a real SDK import. The starter itself only imports React.
  const snippet = text(join(app, 'README.md')).split('```tsx\n')[1].split('```')[0]
  assert.ok(snippet.includes('from "' + framework.name + '"'))
  const route = join(app, 'app/hello/[name]')
  mkdirSync(route, { recursive: true })
  writeFileSync(join(route, 'page.tsx'), snippet)
  addViews(app)
  await run('npm', ['run', 'check'], app)
  for (const mode of ['dev', 'start']) {
    if (mode === 'start') await run('npm', ['run', 'build'], app)
    assert.equal(pkg.scripts[mode], 'vessel ' + mode)
    const server = await serve(app, { bin, env, mode })
    try {
      await checkViews(server, mode === 'dev')
      const response = await server.get('/')
      assert.equal(response.status, 200)
      assert.match(await response.text(), /Add a star/)
      if (process.argv.includes('--browser')) {
        const { checkStarter } = await import('./starter-browser.mjs')
        await checkStarter(server.url)
        if (mode === 'dev') {
          const { checkRefresh } = await import('./npm-refresh.mjs')
          await checkRefresh(app, server)
        }
      }
      const hello = await server.get('/hello/Emi')
      assert.equal(hello.status, 200)
      assert.match(await hello.text(), /Hello, (?:<!-- -->)?Emi/)
    } finally { await server.stop() }
  }
  const cache = await checkRuntimes({ app, bin, env, fetched, release })
  await checkAllStatic({ app, bin, env, cache, run })
  console.log('Verified npx, locked install, type check, development and production with ' + framework.name + '@' + version)
} finally {
  registry.close()
  registry.closeAllConnections()
  rmSync(home, { recursive: true, force: true })
}
