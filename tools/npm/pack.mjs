// Package the verified SDK for npm without changing archived runtime inputs.
// All registry packages are built offline. This script never publishes.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { recompress } from './compression/sdk.mjs'
import { precheck } from './precheck.mjs'
import { stageNative } from './stage-native.mjs'
import { packRuntimes } from './runtime-pack.mjs'
import { stageCli, stageInstaller } from './stage-cli.mjs'
import { afterglow } from '../../standalone/vessel/create.mjs'
import { artifacts, digest, files, json, print, root, text } from '../../standalone/vessel/shared.mjs'

const sdkName = 'vessel-react'
const cliName = 'create-vessel-app'
const output = join(root, '.work/npm-release')
const current = join(root, 'standalone/production/packages')
const source = existsSync(current) ? current : join(artifacts, 'packages')
const release = json(join(source, 'manifest.json'))
const version = process.env.VESSEL_NPM_VERSION ?? '0.2.0-alpha.7'
assert.match(version, /^0\.2\.0-alpha\.[1-9]\d*$/, 'Expected VESSEL_NPM_VERSION=0.2.0-alpha.N')
const save = (file, value) => writeFileSync(file, print(value))
mkdirSync(output, { recursive: true })
const stage = mkdtempSync(join(output, 'stage-'))

function unpack(file, item, folder) {
  assert.equal(digest(file), item.sha256, 'Incorrect archive for ' + item.name)
  const dest = join(stage, folder)
  mkdirSync(dest)
  execFileSync('tar', ['-xzf', file, '-C', dest])
  const dir = join(dest, 'package')
  assert.deepEqual(files(dir), Object.keys(item.members).sort())
  for (const [relative, expected] of Object.entries(item.members))
    assert.equal(digest(join(dir, relative)), expected, relative)
  return dir
}

function archive(dir, expected = version) {
  // Local packing keys npm cache entries by the disposable staging path.
  // Keep those duplicate tarballs out of the user's dependency cache.
  const [info] = JSON.parse(execFileSync('npm', [
    'pack', '--offline', '--ignore-scripts', '--cache', join(stage, 'npm-cache'), '--json', '--pack-destination', stage
  ], { cwd: dir, encoding: 'utf8' }))
  const { name, filename, integrity, size } = info
  assert.equal(info.version, expected)
  assert.deepEqual(info.files.map(entry => entry.path).sort(), files(dir))
  assert(!info.files.some(({ path }) => /(^|\/)(\.env|\.npmrc|node_modules|\.git|\.work)(\/|$)/.test(path)))
  return { name, version: expected, filename, integrity, size }
}

function store(item, dest = output) {
  const { name, version, filename, size } = item
  mkdirSync(dest, { recursive: true })
  renameSync(join(stage, filename), join(dest, filename))
  console.log(name + '@' + version + ' · ' + size.toLocaleString('en-US') + ' bytes')
  return item
}

const pack = (dir, expected, dest) => store(archive(dir, expected), dest)

// Recompress once at release time. The SDK, starter and compact preview
// still contain npm's exact tar bytes. Keep the large runtime archives
// on their original compression path so their pinned digests stay valid.
async function packCompressed(dir, dest = output) {
  const item = archive(dir)
  const path = join(stage, item.filename)
  const gzip = await recompress(readFileSync(path))
  writeFileSync(path, gzip)
  item.integrity = 'sha512-' + createHash('sha512').update(gzip).digest('base64')
  item.size = gzip.length
  return store(item, dest)
}

// Change module specifiers and framework labels only in the distribution.
// Leave native hosts, checksums, URLs, and the original SDK untouched.
function renameImports(file) {
  const original = text(file)
  const updated = original.replaceAll(/(['"])vesseljs(?=['"\/])/g, '$1' + sdkName)
  if (original !== updated) writeFileSync(file, updated)
}

try {
  const cli = unpack(join(source, release.generator.name), release.generator, 'installer')
  const embedded = join(cli, 'runtime/vesseljs.tgz')
  const sdk = unpack(embedded, release.framework, 'framework')
  const pkg = json(join(sdk, 'package.json'))
  assert.equal(pkg.name, 'vesseljs')
  assert.equal(pkg.version, release.version)
  delete pkg.private
  pkg.name = sdkName
  pkg.version = version
  pkg.license = 'MIT'
  save(join(sdk, 'package.json'), pkg)
  for (const file of files(join(sdk, 'src'))) renameImports(join(sdk, 'src', file))
  copyFileSync(join(import.meta.dirname, 'framework.md'), join(sdk, 'README.md'))
  // Reconstruct and verify the current native files in the disposable SDK.
  const native = stageNative(sdk)
  cpSync(join(import.meta.dirname, 'sdk'), sdk, { recursive: true })
  stageCli(sdk, { live:true })
  await precheck(sdk)
  // Use the staged SDK's repository for the installer. The pinned runtime
  // archives must keep their original metadata to reproduce their checksums.
  const { repository } = json(join(sdk, 'package.json'))
  const runtimes = packRuntimes(sdk, stage, pkg, native, pack)
  // Native runtime archives retain their own versioned license notices.
  copyFileSync(join(root, 'LICENSE'), join(sdk, 'LICENSE'))
  const framework = await packCompressed(sdk)
  assert(framework.size < 1_000_000, 'The core SDK must stay below 1 MB')

  const template = join(cli, 'template')
  afterglow(template)
  const lockfile = join(cli, 'runtime/starter-lock.json')
  const lock = json(lockfile)
  const dependencies = lock.packages[''].dependencies
  const appFile = join(template, 'package.json')
  const app = json(appFile)
  assert.deepEqual(app.dependencies, dependencies)
  const pin = lock.packages['node_modules/vesseljs']
  assert.equal(pin.integrity, release.framework.integrity)
  assert.equal(pin.version, release.version)
  pin.version = version
  pin.license = pkg.license
  assert.deepEqual(pin.dependencies, pkg.dependencies)
  delete dependencies.vesseljs
  delete lock.packages['node_modules/vesseljs']
  app.dependencies = dependencies
  dependencies[sdkName] = version
  lock.packages['node_modules/' + sdkName] = pin
  pin.resolved = `https://registry.npmjs.org/${sdkName}/-/${framework.filename}`
  pin.integrity = framework.integrity
  // The starter gets a pinned native TypeScript CLI. Existing apps keep
  // their own TypeScript version, with no compiler dependency on the SDK.
  const compiler = json(join(import.meta.dirname, 'typescript/package-lock.json')).packages
  const ts = compiler['node_modules/typescript']
  assert.equal(ts.version, compiler[''].devDependencies.typescript)
  assert.equal(app.devDependencies.typescript, lock.packages[''].devDependencies.typescript)
  for (const [path, item] of Object.entries(compiler)) {
    if (!path) continue
    assert(path === 'node_modules/typescript' || path.startsWith('node_modules/@typescript/typescript-'))
    assert(item.dev && item.version === ts.version && item.integrity.startsWith('sha512-'))
    lock.packages[path] = item
  }
  app.devDependencies.typescript = lock.packages[''].devDependencies.typescript = ts.version
  save(appFile, app)
  save(lockfile, lock)
  renameImports(join(template, 'tsconfig.json'))
  writeFileSync(join(template, 'README.md'), text(join(import.meta.dirname,'app.md')) + '\n' +
    text(join(import.meta.dirname,'app-runtime.md')))
  copyFileSync(join(import.meta.dirname, 'app-agents.md'), join(template, 'AGENTS.md'))

  // Registry installs use an ordinary dependency and integrity-pinned lock.
  rmSync(embedded)
  rmSync(join(cli, 'bin/create-vessel.mjs'))
  const entry = join(cli, 'bin', cliName + '.mjs')
  stageInstaller(entry)
  const tool = {
    name: cliName, version, type: 'module', description: 'Create a Vessel app with React and TypeScript.',
    homepage: pkg.homepage, repository, license: pkg.license,
    bin: { [cliName]: 'bin/' + cliName + '.mjs' },
    engines: { ...pkg.engines, npm: '>=10' }, files: ['bin', 'template', 'runtime']
  }
  save(join(cli, 'package.json'), tool)
  copyFileSync(join(import.meta.dirname, 'generator.md'), join(cli, 'README.md'))
  copyFileSync(join(root, 'LICENSE'), join(cli, 'LICENSE'))
  const generator = await packCompressed(cli)
  assert(generator.size < 1024 * 1024, 'The public installer should never bundle the SDK')
  save(join(output, 'manifest.json'), { version, framework, generator, runtimes })

  if (process.argv.includes('--preview')) {
    // A private single-file preview also works before the first npm publish.
    const vendor = join(template, 'vendor')
    mkdirSync(vendor)
    copyFileSync(join(output, framework.filename), join(vendor, sdkName + '.tgz'))
    dependencies[sdkName] = pin.resolved = 'file:vendor/' + sdkName + '.tgz'
    save(appFile, app)
    save(lockfile, lock)
    save(join(cli, 'package.json'), { ...tool, private: true })
    const preview = join(output,'preview')
    const readme = join(template,'README.md')
    const body = text(readme)
    writeFileSync(readme, body + '\nKeep `vendor/vessel-react.tgz` with this preview app. Before the runtime archives are public, copy the selected runtime tarball to `vendor/` before running `vessel runtime --offline`.\n')
    const compact = await packCompressed(cli, join(preview,'compact'))
    assert(compact.size < 1_000_000, 'The compact installer and SDK together should stay below 1 MB')
    for (const { filename } of Object.values(runtimes))
      copyFileSync(join(output, filename), join(vendor, filename))
    writeFileSync(readme, body + '\nKeep `vendor/` with this preview app, including the offline runtime archives.\n')
    const bundled = pack(cli, version, preview)
    save(join(preview,'manifest.json'),{version, compact, bundled})
  }
} finally {
  rmSync(stage, { recursive: true, force: true })
}
