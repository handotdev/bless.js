// Measure the once-per-platform compiler setup and first build separately.
// Run native/setup.sh to populate the pinned archive, then node native/time-build.mjs.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, cp, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { arch, cpus, platform, release, totalmem } from 'node:os'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { bloodVersion } from './toolchain.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const cache = join(here, '..', '.work', 'blood')
const key = platform() + '-' + arch()
const tool = ({ 'darwin-arm64': 'macos-arm64', 'linux-arm64': 'linux-arm64', 'linux-x64': 'linux-x86_64' })[key]
if (!tool) throw Error('No native build recipe for ' + key)
const file = 'blood-' + bloodVersion + '-' + tool + '.tar.gz'
const task = await mkdtemp(join(cache, 'cold-'))
const cwd = join(task, 'native')
const temp = join(task, '.work', 'blood')
const env = { PATH: process.env.PATH, HOME: join(temp, 'home'), LANG: 'C', TZ: 'UTC' }
if (key === 'linux-arm64') env.BLOOD_CPU = 'generic'
if (process.env.BLOOD_CC) env.BLOOD_CC = process.env.BLOOD_CC
function timed(program, args) {
  const start = performance.now()
  const result = execFileSync(program, args, { cwd, env, encoding: 'utf8' })
  return { command: [program, ...args].join(' '), elapsedMs: Math.round((performance.now() - start) * 10) / 10, stdout: result.trim() }
}
try {
  await mkdir(cwd)
  await mkdir(temp, { recursive: true })
  await copyFile(join(cache, file), join(temp, file))
  const checks = ['check.mjs', 'static-check.mjs', 'backlog-check.mjs']
  for (const path of ['src', 'blood.sh', 'setup.sh', 'blood.version', 'package.blood', ...checks]) {
    await cp(join(here, path), join(cwd, path), { recursive: true })
  }
  const hashes = {}
  for (const source of ['package.blood', ...(await readdir(join(cwd, 'src'))).sort().map(f => 'src/' + f)]) {
    hashes[source] = createHash('sha256').update(await readFile(join(cwd, source))).digest('hex')
  }
  const setup = timed('./setup.sh', [])
  const args = ['build', 'bless.main', '-o', 'bin/bless-' + key]
  const clean = timed('./blood.sh', args)
  const warm = timed('./blood.sh', args)
  const binary = await readFile(join(cwd, 'bin', 'bless-' + key))
  const tests = checks.map(script => JSON.parse(timed(process.execPath, [script, 'bin/bless-' + key]).stdout))
  console.log(JSON.stringify({
    time: new Date(), host: { key, release: release(), cpu: cpus()[0].model, cores: cpus().length, ram: totalmem(), node: process.version },
    compiler: timed(env.BLOOD_CC || 'clang', ['--version']).stdout.split('\n')[0],
    engine: 'blood', command: 'node native/time-build.mjs',
    setupIncludes: 'Cached release SHA-256 verification, unpack and compiler version. Excludes network and app dependencies.',
    cleanIncludes: 'Fresh standalone package and compiler home, precompiled Blood standard library, cold local store, no app dependencies.',
    setup, clean, warm, hashes, bytes: binary.length, sha256: createHash('sha256').update(binary).digest('hex'), tests,
  }, null, 2))
} finally {
  await rm(task, { recursive: true, force: true })
}
