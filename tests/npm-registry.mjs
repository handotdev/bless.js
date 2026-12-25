// A cold, isolated npm client sees only these local package files. The
// ordinary installation test and first-build timing use the same registry.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { registerRuntimes } from './npm-runtimes.mjs'
import { json, root } from './support.mjs'

export async function localRegistry(release, home, app) {
  const { version, generator, framework, runtimes } = json(join(release, 'manifest.json'))
  const cache = process.env.npm_config_cache || join(root, '.work/npm')
  const metadata = new Map(), archives = new Map(), fetched = new Set(), downloads = []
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
      console.error('Missing local package', path, '· prime both npm caches as shown in tools/npm/README.md.')
      return res.writeHead(404).end()
    }
    fetched.add(path)
    downloads.push({path,bytes:statSync(file).size})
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
    if (runtimes) registerRuntimes(release, archives)
    const env = {
      PATH: process.env.PATH.split(':').filter(p => !p.includes('node_modules')).join(':'), HOME: home,
      // A regression that ignores the configured registry must not contact npm.
      HTTPS_PROXY: 'http://127.0.0.1:1', HTTP_PROXY: 'http://127.0.0.1:1', NO_PROXY: '127.0.0.1',
      npm_config_registry: origin, npm_config_cache: join(home, 'cache'), npm_config_userconfig: '/dev/null',
      npm_config_globalconfig: join(home, 'global.npmrc'), npm_config_fetch_retries: '0',
      npm_config_audit: 'false', npm_config_fund: 'false', npm_config_update_notifier: 'false'
    }
    return { registry, fetched, env, downloads }
  } catch (error) {
    registry.close()
    registry.closeAllConnections()
    throw error
  }
}
