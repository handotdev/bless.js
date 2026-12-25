// Post-publish check. Use the public entry point without the publisher's
// credentials, npm cache, global config or checkout-local executables.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { launch } from '../../standalone/tests/service.mjs'
import { eventually, execute, json, root, serve } from '../../tests/support.mjs'

const { version, framework, generator } = json(join(root, '.work/npm-release/manifest.json'))
const registry = 'https://registry.npmjs.org/'

// Registry edges can briefly return the previous latest release.
async function checkLatest({ name, integrity }) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(registry + name + '/latest', { signal: AbortSignal.timeout(10000) })
      assert.ok(response.ok, name + ' returned HTTP ' + response.status)
      const pkg = await response.json()
      assert.equal(pkg.version, version, name + '@latest')
      assert.equal(pkg.dist.integrity, integrity, name + ' integrity')
      return
    } catch (error) {
      if (attempt === 60) throw error
      await wait(5000)
    }
  }
}

await Promise.all([checkLatest(framework), checkLatest(generator)])
const home = realpathSync(mkdtempSync(join(tmpdir(), 'vessel-public-')))
const app = join(home, 'my-app')
const env = {
  HOME: home, CI: 'true', PATH: process.env.PATH.split(':').filter(p => !p.includes('node_modules')).join(':'),
  npm_config_registry: registry, npm_config_cache: join(home, 'cache'), npm_config_userconfig: '/dev/null',
  npm_config_globalconfig: join(home, 'global.npmrc'), npm_config_audit: 'false', npm_config_fund: 'false'
}

try {
  execute('npx', ['--yes', generator.name + '@latest', 'my-app'], home, env)
  for (const file of ['Dockerfile.vercel', '.dockerignore', '.vercelignore']) {
    assert.ok(existsSync(join(app, file)), 'Missing Vercel starter file: ' + file)
  }
  assert.ok(!existsSync(join(app, 'vercel.json')), 'Unexpected static hosting override')
  const key = 'node_modules/' + framework.name
  const pin = json(join(app, 'package-lock.json')).packages[key]
  assert.equal(pin.version, version)
  assert.equal(pin.integrity, framework.integrity)
  assert.equal(json(join(app, key, 'package.json')).version, version)
  const bin = join(app, 'node_modules/.bin/vessel')
  assert.equal(execute(bin, ['--version'], app, env), version)
  execute('npm', ['run', 'check'], app, env)
  execute('npm', ['run', 'build'], app, env)

  const server = await serve(app, { bin, mode: 'dev', env })
  try {
    const page = await server.get('/')
    assert.equal(page.status, 200)
    assert.match(await page.text(), /<html\b/)
    writeFileSync(join(app, 'app/page.tsx'), 'export default function Page() { return <main>Vessel refreshed</main> }\n')
    await eventually(async () => {
      const response = await server.get('/')
      return response.ok && (await response.text()).includes('<main>Vessel refreshed</main>')
    }, 15000)
  } finally { await server.stop() }
  execute(bin, ['runtime'], app, env)
  execute(bin, ['build', '--standalone', '--offline'], app, { ...env, npm_config_offline:'true' })
  const executable = await launch(join(app,'dist/my-app'), {cwd:home})
  try {
    const response = await executable.get('/')
    assert.equal(response.status,200)
    const html = await response.text()
    assert.match(html,/<main>Vessel refreshed<\/main>/)
    assert.doesNotMatch(html,/<script|modulepreload/)
  } finally { await executable.stop() }
  console.log('Verified public npm install, CLI, type check, build and live refresh for Vessel ' + version)
} finally {
  rmSync(home, { recursive: true, force: true })
}
