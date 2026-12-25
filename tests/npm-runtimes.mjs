import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { nativeInventory } from '../tools/npm/stage-native.mjs'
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
  const pinned = nativeInventory()
  const cache = join(env.HOME, 'runtime cache')
  const lock = join(app, 'package-lock.json'), before = text(lock)
  const local = process.platform + '-' + process.arch
  const foreign = local === 'linux-x64' ? 'linux-arm64' : 'linux-x64'
  const installed = join(app, 'node_modules', framework.name)
  assert(!existsSync(join(installed, 'bin/standalone')))
  assert.deepEqual(json(join(installed, 'bin/runtimes.json')), runtimes)
  assert.deepEqual(Object.keys(runtimes).sort(), Object.keys(pinned.hosts).sort())
  for (const [target, item] of Object.entries(runtimes)) {
    assert.equal(item.version, pinned.version)
    assert.equal(digest(join(installed, 'bin/vessel-' + target)), pinned.listeners[target])
  }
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
  assert.equal(read().blood, pinned.blood)
  const { stdout } = await execute(dest, ['--version'])
  assert.equal(stdout.trim(), 'Vessel standalone ' + pinned.version + ' / Blood ' + pinned.blood + ' / ' + pinned.hosts[local].js)
  const inspection = JSON.parse((await execute(dest, ['--inspect'])).stdout)
  assert.equal(inspection.blood, pinned.blood)
  const { stdout: notices } = await execute(dest, ['--licenses'], { maxBuffer: 8 << 20 })
  assert(notices.includes('Blood ' + pinned.blood + '\n' + text(join(root, 'native/notices/LICENSE'))))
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
  if (local === 'darwin-arm64') {
    // Simulate a worker that dies after creating a file, and a file that
    // changes after the worker has verified it. Neither may replace a build.
    const worker = join(installed,'src/standalone/prepare-mac.mjs')
    const original = text(worker)
    const graph = digest(join(app,'.vessel/build/standalone.json'))
    try {
      const write = 'import {writeFileSync} from "node:fs"\n'
      const stopped = 'import {workerData} from "node:worker_threads"\n' +
        'writeFileSync(workerData.tmp,"stopped")\nprocess.exit(7)\n'
      for (const [code,reason] of [
        [write + stopped, /preparation stopped/],
        [write + original + '\nwriteFileSync(tmp,"changed")\n', /changed during the build/]
      ]) {
        writeFileSync(worker,code)
        await assert.rejects(run([...build,'--offline'],offline),reason)
        assert.equal(digest(dest),good)
        assert.equal(digest(join(app,'.vessel/build/standalone.json')),graph)
        assert.deepEqual(readdirSync(join(app,'dist')),['my-app'])
      }
    } finally { writeFileSync(worker,original) }
  }
  // The file isn't imported. Failing it requires a full, strict project check.
  const invalid = join(app, 'app/unused.ts')
  const ts = join(app, 'node_modules/typescript')
  const checkFailure = async () => {
    writeFileSync(invalid, 'export const value: string = null\n')
    await assert.rejects(run([...build, '--offline'], offline), /unused\.ts.*TS2322/)
    assert.deepEqual(readdirSync(join(app,'dist')),['my-app'])
    assert.equal(digest(dest), good)
    unlinkSync(invalid)
  }
  assert.match(json(join(ts,'package.json')).version, /^7\./)
  await checkFailure()
  // Existing apps can keep their compiler. Borrow the checkout's TypeScript 6
  // in the isolated fixture, and require a byte-identical executable.
  const saved = join(env.HOME, 'new-compiler')
  renameSync(ts, saved)
  symlinkSync(join(root, 'node_modules/typescript'), ts, 'dir')
  try {
    assert.match(json(join(ts,'package.json')).version, /^6\./)
    await checkFailure()
    await run([...build, '--offline'], offline)
    assert.equal(digest(dest), good)
  } finally {
    unlinkSync(ts)
    renameSync(saved, ts)
  }
  // A dependency replacement, even under the exact same name and version,
  // must undergo the full standalone source inspection.
  const renderer = join(app, 'node_modules/react-dom/cjs/react-dom-server.edge.production.js')
  const pristine = readFileSync(renderer)
  try {
    writeFileSync(renderer, pristine.toString() + '\nvoid __dirname;\n')
    await assert.rejects(run([...build, '--offline'], offline), /Unsupported __dirname/)
    assert.equal(digest(dest), good)
  } finally { writeFileSync(renderer, pristine) }
  const descriptor = join(cache, local + '-' + runtimes[local].descriptor, 'host.json')
  const original = readFileSync(descriptor)
  writeFileSync(descriptor, '{}')
  await assert.rejects(run([...build, '--offline'], offline), /descriptor/)
  assert.equal(digest(dest), good)
  writeFileSync(descriptor, original)
  const binary = join(cache, local + '-' + runtimes[local].descriptor, 'vessel')
  const savedHost = join(env.HOME, 'original-host')
  renameSync(binary, savedHost)
  try {
    writeFileSync(binary, 'truncated runtime')
    await assert.rejects(run(['runtime', '--offline'], offline), /checksum/)
    await assert.rejects(run([...build, '--offline'], offline), /checksum/)
    assert.equal(digest(dest), good)
    assert.deepEqual(readdirSync(join(app,'dist')), ['my-app'])
  } finally { renameSync(savedHost, binary) }

  // Corruption must fail before an executable or a cache entry is published.
  const vendor = join(app, 'vendor')
  mkdirSync(vendor)
  const broken = join(vendor, runtimes[foreign].filename)
  writeFileSync(broken, 'incomplete')
  await assert.rejects(run([...build, '--target', foreign], offline), /Could not install/)
  assert.equal(digest(dest), good)
  assert.deepEqual(readdirSync(cache), [local + '-' + runtimes[local].descriptor])
  // A same-size edit must also fail, even with a valid tar header.
  const altered = readFileSync(join(release, runtimes[foreign].filename))
  altered[altered.length - 9] ^= 1
  writeFileSync(broken, altered)
  const oldGraph = digest(join(app,'.vessel/build/standalone.json'))
  await assert.rejects(run([...build, '--target', foreign, '--offline'], offline), /Invalid bundled archive/)
  assert.equal(digest(join(app,'.vessel/build/standalone.json')), oldGraph)
  assert.equal(digest(dest), good)
  assert.deepEqual(readdirSync(cache), [local + '-' + runtimes[local].descriptor])
  unlinkSync(broken)
  // A complete local mirror must reproduce the registry build exactly, even
  // when the normal runtime and npm caches are both unavailable.
  const bundled = join(vendor, runtimes[local].filename)
  copyFileSync(join(release, runtimes[local].filename), bundled, constants.COPYFILE_FICLONE)
  // Keep the last good executable. Require an empty cache so this build
  // must restore the local runtime from the pinned archive.
  rmSync(join(cache, local + '-' + runtimes[local].descriptor), {recursive:true})
  assert.deepEqual(readdirSync(cache), [])
  await run([...build, '--offline'], offline)
  assert.equal(digest(binary), pinned.hosts[local].sha256)
  assert.equal(digest(dest), good)
  if (process.platform === 'darwin') {
    assert(!existsSync(offline.npm_config_cache), 'Local archives should not need npm for extraction')
  }
  unlinkSync(bundled)
  await Promise.all([run(['runtime', '--target', foreign]), run(['runtime', '--target', foreign])])
  assert.deepEqual(downloaded(), [runtimes[local].name, runtimes[foreign].name].sort())
  assert.equal(readdirSync(cache).length, 2)
  await run([...build, '--target', foreign, '--offline'], offline)
  assert.equal(read().hostSha256, pinned.hosts[foreign].sha256)
  assert.equal(read().blood, pinned.blood)
  assert.equal(text(lock), before)
  assert(!existsSync(join(installed, 'bin/standalone')))
  rmSync(join(cache, foreign + '-' + runtimes[foreign].descriptor), {recursive:true})
  console.log('Verified on-demand runtime selection, offline rebuild, concurrent prefetch, corruption and rollback')
  return cache
}
