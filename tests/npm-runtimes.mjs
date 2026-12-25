import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { checkViews } from './npm-static.mjs'
import { launch } from '../standalone/tests/service.mjs'
import { digest, json, root, text } from './support.mjs'

const execute = promisify(execFile)
const path = item => '/' + item.name + '/-/' + item.filename

// The public registry is replaced by the same loopback registry used for
// installation. Its only runtime endpoints are the pinned tarballs.
export function registerRuntimes(release, archives) {
  const { framework, runtimes } = json(join(release, 'manifest.json'))
  assert(framework.size < 1_000_000, 'The default package should not include a standalone host')
  for (const item of Object.values(runtimes)) archives.set(path(item), join(release, item.filename))
}

export async function checkRuntimes({ app, bin, env, fetched, release }) {
  const { framework, runtimes } = json(join(release, 'manifest.json'))
  const pinned = json(join(root, 'standalone/production/packages/manifest.json'))
  const cache = join(env.HOME, 'runtime cache')
  const lock = join(app, 'package-lock.json'), before = text(lock)
  const local = process.platform + '-' + process.arch
  const foreign = local === 'linux-x64' ? 'linux-arm64' : 'linux-x64'
  const installed = join(app, 'node_modules', framework.name)
  assert(!existsSync(join(installed, 'bin/standalone')))
  assert.deepEqual(json(join(installed, 'bin/runtimes.json')), runtimes)
  const downloaded = () => Object.values(runtimes).filter(x => fetched.has(path(x))).map(x => x.name).sort()
  assert.deepEqual(downloaded(), [], 'Development or a normal build fetched a standalone runtime')
  const run = (args, extra = {}) => execute(process.execPath, [bin, ...args], {
    cwd: app, env: { ...env, VESSEL_RUNTIME_CACHE: cache, ...extra }, timeout: 90000
  })
  const build = ['build', '--standalone']
  const read = () => json(join(app, '.vessel/build/standalone.json'))
  const dest = join(app, 'dist/my-app')

  await assert.rejects(run(['runtime', '--target', '../bad']), /Use --target/)
  await assert.rejects(run(['runtime', '--offline']), /Could not install/)
  assert.deepEqual(downloaded(), [])
  assert.deepEqual(readdirSync(cache), [])

  await run(build)
  assert.deepEqual(downloaded(), [runtimes[local].name])
  assert.equal(read().hostSha256, pinned.hosts[local].sha256)
  assert.equal(read().version, framework.version)
  const good = digest(dest)
  const server = await launch(dest, { cwd: env.HOME })
  try {
    await checkViews(server)
    const page = await server.get('/hello/Emi')
    assert.equal(page.status, 200)
    assert.match(await page.text(), /Hello, (?:<!-- -->)?Emi/)
    if (process.argv.includes('--browser')) {
      const { checkStarter } = await import('./starter-browser.mjs')
      await checkStarter(server.url)
    }
  } finally { await server.stop() }

  // An offline build with an empty npm cache must need only the prepared
  // target. The installed SDK is never mutated, including on cache misses.
  const offline = { npm_config_cache: join(env.HOME, 'empty'), npm_config_offline: 'true' }
  await run([...build, '--offline'], offline)
  assert.equal(digest(dest), good)
  assert(!existsSync(offline.npm_config_cache))
  const descriptor = join(cache, local + '-' + runtimes[local].descriptor, 'host.json')
  const original = readFileSync(descriptor)
  writeFileSync(descriptor, '{}')
  await assert.rejects(run([...build, '--offline'], offline), /descriptor/)
  assert.equal(digest(dest), good)
  writeFileSync(descriptor, original)

  // Corruption must fail before an executable or a cache entry is published.
  const vendor = join(app, 'vendor')
  mkdirSync(vendor)
  const broken = join(vendor, runtimes[foreign].filename)
  writeFileSync(broken, 'incomplete')
  await assert.rejects(run([...build, '--target', foreign], offline), /Could not install/)
  assert.equal(digest(dest), good)
  assert.deepEqual(readdirSync(cache), [local + '-' + runtimes[local].descriptor])
  renameSync(broken, join(env.HOME, 'corrupt-archive'))
  await Promise.all([run(['runtime', '--target', foreign]), run(['runtime', '--target', foreign])])
  assert.deepEqual(downloaded(), [runtimes[local].name, runtimes[foreign].name].sort())
  assert.equal(readdirSync(cache).length, 2)
  await run([...build, '--target', foreign, '--offline'], offline)
  assert.equal(read().hostSha256, pinned.hosts[foreign].sha256)
  assert.equal(text(lock), before)
  assert(!existsSync(join(installed, 'bin/standalone')))
  console.log('Verified on-demand runtime selection, offline rebuild, concurrent prefetch, corruption and rollback')
  return cache
}
