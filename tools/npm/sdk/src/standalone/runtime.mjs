// Build-time only. Nothing in the HTTP server or a generated executable
// resolves an npm package, invokes npm or looks up a user cache.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { promisify } from 'node:util'

const runtimes = JSON.parse(readFileSync(new URL('../../bin/runtimes.json', import.meta.url)))
const sha256 = data => createHash('sha256').update(data).digest('hex')
const exec = promisify(execFile)
const local = process.platform + '-' + process.arch

function read(file) {
  if (!lstatSync(file).isFile()) throw Error('Expected a regular file at ' + file)
  return readFileSync(file)
}

function check(dir, target, pin, verifyBinary) {
  try {
    if (!lstatSync(dir).isDirectory()) throw Error('Expected a runtime directory.')
    const bytes = read(join(dir, 'host.json'))
    if (sha256(bytes) !== pin.descriptor) throw Error('Wrong runtime descriptor.')
    const descriptor = JSON.parse(bytes)
    const licenses = read(join(dir, 'licenses.txt'))
    const template = join(dir, 'vessel')
    if (descriptor.target !== target || descriptor.framework !== 'Vessel' || descriptor.version !== pin.version ||
        sha256(licenses) !== descriptor.licenseSha256 || !lstatSync(template).isFile() ||
        (verifyBinary && sha256(read(template)) !== descriptor.sha256))
      throw Error('Runtime checksum mismatch.')
    return { template, descriptor, licenses: licenses.toString() }
  } catch (error) {
    throw Error('Invalid Vessel runtime at ' + dir + '. ' + error.message +
      ' Remove this cache entry and retry vessel runtime --target ' + target + '.')
  }
}

// A private, locked npm install respects registry mirrors, proxy settings
// and the npm offline cache. It never edits the app or executes scripts.
async function install(stage, root, pin, offline) {
  const { name, version, filename, integrity } = pin
  const archive = join(root, 'vendor', filename)
  const vendored = existsSync(archive)
  if (vendored) {
    const info = lstatSync(archive)
    const bytes = info.isFile() && info.size === pin.size && read(archive)
    if (!bytes || 'sha512-' + createHash('sha512').update(bytes).digest('base64') !== integrity)
      throw Error('Could not install ' + name + '. Invalid bundled archive ' + archive + '.')
    // Extract only authenticated bytes. Keep npm as the portable fallback
    // on minimal systems without tar. No PATH or tar option overrides.
    const tar = ['/usr/bin/tar','/bin/tar'].find(file => existsSync(file))
    if (tar) {
      const file = join(stage, 'runtime.tgz')
      writeFileSync(file, bytes, { flag:'wx', mode:0o600 })
      try {
        await exec(tar, ['-xzf', file, 'package/runtime/vessel', 'package/runtime/host.json', 'package/runtime/licenses.txt'],
          { cwd:stage, env:{ PATH:'/usr/bin:/bin' }, timeout:120000 })
        return join(stage, 'package/runtime')
      } catch (error) {
        if (!['ENOENT','EACCES','EPERM'].includes(error.code))
          throw Error('Could not install ' + name + '. Failed to unpack the checked archive ' + archive + '.')
      }
    }
  }
  const resolved = vendored ? 'file:' + archive : 'https://registry.npmjs.org/' + name + '/-/' + filename
  const dependencies = { [name]: vendored ? resolved : version }
  const project = { name: 'vessel-runtime-install', version: '0.0.0', private: true, dependencies }
  writeFileSync(join(stage, 'package.json'), JSON.stringify(project))
  writeFileSync(join(stage, 'package-lock.json'), JSON.stringify({
    lockfileVersion: 3, packages: { '': project, ['node_modules/' + name]: { version, resolved, integrity } }
  }))
  const cli = process.env.npm_execpath
  const args = ['ci', '--prefix', stage, '--ignore-scripts', '--no-audit', '--no-fund', '--workspaces=false',
    '--no-update-notifier', '--fetch-retries=1', offline || vendored ? '--offline' : '--prefer-offline']
  try {
    const options = { cwd: stage, timeout: 180000 }
    if (cli && basename(cli) === 'npm-cli.js') await exec(process.execPath, [cli, ...args], options)
    else await exec('npm', args, options)
  } catch (error) {
    const code = /npm (?:error|ERR!) code (\w+)/.exec(error.stderr ?? '')?.[1] ?? error.code
    const hint = vendored ? 'Check the bundled archive ' + archive + '.' :
      'Check npm access or prefetch this target before going offline.'
    throw Error('Could not install ' + name + '@' + version + ' (' + code + '). ' + hint)
  }
  return join(stage, 'node_modules', name, 'runtime')
}

export async function runtime(root, target = local, { offline = false, prepareCopy } = {}) {
  if (!Object.hasOwn(runtimes, target)) throw Error('Use --target ' + Object.keys(runtimes).join(', ') + '.')
  const pin = runtimes[target]
  const base = resolve(process.env.VESSEL_RUNTIME_CACHE ||
    join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'vessel', 'runtimes'))
  const dir = join(base, target + '-' + pin.descriptor)
  if (!lstatSync(dir, { throwIfNoEntry: false })) {
    mkdirSync(base, { recursive: true, mode: 0o700 })
    const stage = mkdtempSync(join(base, '.prepare-'))
    try {
      console.error('Vessel · Preparing ' + target + ' runtime (' + (pin.size / 1e6).toFixed(1) + ' MB)')
      const src = await install(stage, root, pin, offline)
      check(src, target, pin, true)
      try {
        renameSync(src, dir)
      } catch (error) {
        // Another build can win the same atomic publication. Always check
        // the winner before returning, even after a successful download.
        if (!['ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error
      }
    } finally {
      rmSync(stage, { recursive: true, force: true })
    }
  }
  // A build verifies its private copy before patching. On a cache hit start
  // that work synchronously, before any application compilation. A prefetch
  // has no private copy, so check the binary in place instead.
  const host = check(dir, target, pin, !prepareCopy)
  if (!prepareCopy) return host
  return { ...host, ...await prepareCopy(host) }
}
