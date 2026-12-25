// Package the verified SDK for npm without changing archived runtime inputs.
// Both registry packages are built offline. This script never publishes.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { stageCli, stageInstaller } from './stage-cli.mjs'
import { afterglow } from '../../standalone/vessel/create.mjs'
import { artifacts, digest, files, json, print, replace, root, text } from '../../standalone/vessel/shared.mjs'

const sdkName = 'vessel-react'
const cliName = 'create-vessel-app'
const output = join(root, '.work/npm-release')
const current = join(root, 'standalone/production/packages')
const source = existsSync(current) ? current : join(artifacts, 'packages')
const release = json(join(source, 'manifest.json'))
const version = process.env.VESSEL_NPM_VERSION ?? '0.2.0-alpha.5'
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

function pack(dir, dest = output) {
  copyFileSync(join(root, 'LICENSE'), join(dir, 'LICENSE'))
  const [info] = JSON.parse(execFileSync('npm', [
    'pack', '--offline', '--ignore-scripts', '--json', '--pack-destination', stage
  ], { cwd: dir, encoding: 'utf8' }))
  const { name, filename, integrity, size } = info
  assert.equal(info.version, version)
  assert.deepEqual(info.files.map(entry => entry.path).sort(), files(dir))
  assert(!info.files.some(({ path }) => /(^|\/)(\.env|\.npmrc|node_modules|\.git|\.work)(\/|$)/.test(path)))
  mkdirSync(dest, { recursive: true })
  renameSync(join(stage, filename), join(dest, filename))
  console.log(name + '@' + version + ' · ' + size.toLocaleString('en-US') + ' bytes')
  return { name, filename, integrity, size }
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
  stageCli(sdk)
  // CLI releases reuse the verified native hosts. Check their original version
  // without changing the descriptors or the npm version in build reports.
  const standalone = join(sdk, 'src/standalone/package.mjs')
  writeFileSync(standalone, replace(text(standalone), 'descriptor.version !== version',
    'descriptor.version !== ' + JSON.stringify(release.version)))
  const framework = pack(sdk)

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
  save(appFile, app)
  save(lockfile, lock)
  renameImports(join(template, 'tsconfig.json'))
  copyFileSync(join(import.meta.dirname, 'app.md'), join(template, 'README.md'))
  copyFileSync(join(import.meta.dirname, 'app-agents.md'), join(template, 'AGENTS.md'))

  // Registry installs use an ordinary dependency and integrity-pinned lock.
  rmSync(embedded)
  rmSync(join(cli, 'bin/create-vessel.mjs'))
  const entry = join(cli, 'bin', cliName + '.mjs')
  stageInstaller(entry)
  const tool = {
    name: cliName, version, type: 'module', description: 'Create a Vessel app with React and TypeScript.',
    homepage: pkg.homepage, repository: pkg.repository, license: pkg.license,
    bin: { [cliName]: 'bin/' + cliName + '.mjs' },
    engines: { ...pkg.engines, npm: '>=10' }, files: ['bin', 'template', 'runtime']
  }
  save(join(cli, 'package.json'), tool)
  copyFileSync(join(import.meta.dirname, 'generator.md'), join(cli, 'README.md'))
  const generator = pack(cli)
  assert(generator.size < 1024 * 1024, 'The public installer should never bundle the SDK')
  save(join(output, 'manifest.json'), { version, framework, generator })

  if (process.argv.includes('--preview')) {
    // A private single-file preview also works before the first npm publish.
    const vendor = join(template, 'vendor')
    mkdirSync(vendor)
    copyFileSync(join(output, framework.filename), join(vendor, sdkName + '.tgz'))
    dependencies[sdkName] = pin.resolved = 'file:vendor/' + sdkName + '.tgz'
    save(appFile, app)
    save(lockfile, lock)
    save(join(cli, 'package.json'), { ...tool, private: true })
    writeFileSync(join(template, 'README.md'), '\nKeep `vendor/vessel-react.tgz` with this preview app.\n', { flag: 'a' })
    pack(cli, join(output, 'preview'))
  }
} finally {
  rmSync(stage, { recursive: true, force: true })
}
