// Compare two Blood listener binaries on one private copy of the existing
// production benchmark app. Keep one Node renderer and alternate first place.
// This probes the listener only. Use npm run bench for framework claims.
import { execFileSync, spawn, fork } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync, cpSync, mkdtempSync, rmSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs'
import { arch, platform, cpus, totalmem, release } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { trial, round } from '../bench/http.mjs'
import { readBuild, writeNativeRoutes } from '../packages/blessjs/src/manifest.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const [label, baseline, candidate] = process.argv.slice(2)
if (!candidate || !/^[a-z0-9-]+$/.test(label)) {
  throw Error('Usage: node native/profile.mjs LABEL BASELINE_BINARY CANDIDATE_BINARY')
}
if (platform() !== 'darwin') throw Error('This profiling harness uses the macOS process meter.')
const cache = join(root, '.work', 'blood')
mkdirSync(cache, { recursive: true })
const folder = mkdtempSync(join(cache, 'profile-'))
const meter = join(folder, 'meter')
const dir = join(folder, 'build')
const table = join(folder, 'routes.tsv')
const files = { baseline: resolve(baseline), candidate: resolve(candidate) }
const out = join(cache, label)
const children = []
const count = 1024, warmup = 192, rounds = 6
const cases = ['ssr', 'static', 'wave']
const loads = [1, 32]
const trials = []
const checksum = file => createHash('sha256').update(readFileSync(file)).digest('hex')
const command = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim()
const snap = pid => command(meter, [String(pid)]).split(' ').map(Number)
const median = arr => {
  const nums = [...arr].sort((a, b) => a - b)
  return round((nums[Math.floor(nums.length / 2)] + nums[Math.ceil(nums.length / 2) - 1]) / 2)
}

async function ready(child, message) {
  const done = once(child, 'exit')
  children.push({ child, done })
  const timer = setTimeout(() => child.kill(), 5000)
  try {
    return await Promise.race([message, done.then(([code]) => { throw Error('Startup failed (' + code + ')') })])
  } finally { clearTimeout(timer) }
}
async function launch(bin) {
  const child = spawn(bin, ['0', 'render.sock', table], {
    cwd: folder, stdio: ['ignore', 'pipe', 'inherit'], env: { BLESS_PARENT: String(process.pid) },
  })
  const [line] = await ready(child, once(createInterface({ input: child.stdout }), 'line'))
  if (!/^READY \d+$/.test(line)) throw Error('No native readiness confirmation')
  return { pid: child.pid, port: Number(line.split(' ')[1]) }
}
try {
  cpSync(join(root, 'bench/bless/.bless/build'), dir, {
    recursive: true, filter: p => !p.endsWith('requests.json') && !p.endsWith('.tmp'),
  })
  const manifest = readBuild(dir)
  if (manifest.dev) throw Error('Production build required')
  writeNativeRoutes(table, dir, manifest)
  command('clang', ['-Wall', '-O2', '-o', meter, join(root, 'bench/meter.c')])
  const runtime = join(root, 'packages/blessjs/src')
  const renderer = fork(join(runtime, 'renderer.mjs'), [dir, 'render.sock'], {
    cwd: folder, stdio: ['ignore', 'ignore', 'inherit', 'ipc'], env: { NODE_ENV: 'production', HOME: folder },
  })
  await ready(renderer, once(renderer, 'message'))
  const servers = { baseline: await launch(files.baseline), candidate: await launch(files.candidate) }
  const seen = new Set()
  async function measure(variant, workload, concurrency, number) {
    const { pid, port } = servers[variant]
    const result = await trial({
      engine: 'blood', port, workload, concurrency, count, warmup, seen, timeout: 10000,
      snapshot: () => ({ listener: snap(pid), renderer: snap(renderer.pid) }),
    })
    trials.push({ number, variant, ...result })
  }
  const sources = ['bench/http.mjs', 'bench/fixture.mjs', 'bench/meter.c', 'native/profile.mjs', 'package-lock.json',
    ...readdirSync(runtime).filter(file => file.endsWith('.mjs')).map(file => 'packages/blessjs/src/' + file)]
  const report = {
    time: new Date(), label, host: { platform: platform(), release: release(), arch: arch(), cpu: cpus()[0].model,
      cpus: cpus().length, memory: totalmem(), power: command('pmset', ['-g', 'batt']).split('\n')[0], node: process.version },
    fixture: { id: manifest.id, routes: manifest.routes.length, sha256: checksum(join(dir, 'manifest.json')) },
    command: ['node', 'native/profile.mjs', label, ...Object.values(files).map(file => relative(root, file))],
    notes: 'Isolated transport experiment, not an overall comparison. Both Blood builds share one warm Node renderer. Sends identity HTTP/1.1 on loopback. Each pair alternates order. Each timed block has a separate warmup. Nearest-rank per-trial percentiles then median across trials. Snapshots are [pid, cpuMs, RSS bytes, fd count].',
    sourceHashes: Object.fromEntries(sources.map(file => [file, checksum(join(root, file))])),
    binaries: { baseline: checksum(files.baseline), candidate: checksum(files.candidate) },
    rounds, count, warmup, cases, loads, aggregates: [],
  }
  for (let n = 0; n < rounds; n++) {
    for (const concurrency of n % 2 ? [...loads].reverse() : loads) {
      for (let k = 0; k < cases.length; k++) {
        const workload = cases[(k + n) % cases.length]
        const variants = (n + cases.indexOf(workload) + concurrency) % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate']
        for (const v of variants) await measure(v, workload, concurrency, n)
      }
    }
  }
  for (const workload of cases) for (const concurrency of loads) {
    const row = { workload, concurrency }
    for (const variant of Object.keys(files)) {
      const values = trials.filter(t => t.variant === variant && t.workload === workload && t.concurrency === concurrency)
      const p95 = values.map(t => t.ttfb.p95)
      row[variant] = {
        n: count * rounds, errors: values.reduce((sum, t) => sum + t.failed, 0),
        p50Ms: median(values.map(t => t.ttfb.p50)), p95Ms: median(p95), p99Ms: median(values.map(t => t.ttfb.p99)),
        p95Range: [Math.min(...p95), Math.max(...p95)], complete95Ms: median(values.map(t => t.complete.p95)),
        okPerSecond: median(values.map(t => t.okPerSecond)),
        listenerCpuUs: median(values.map(t => 1000 * (t.after.listener[1] - t.before.listener[1]) / count)),
        workerCpuUs: median(values.map(t => 1000 * (t.after.renderer[1] - t.before.renderer[1]) / count)),
      }
    }
    row.p95Pct = round(100 * (row.candidate.p95Ms / row.baseline.p95Ms - 1))
    row.cpuPct = round(100 * (row.candidate.listenerCpuUs / row.baseline.listenerCpuUs - 1))
    report.aggregates.push(row)
  }
  writeFileSync(out + '.json', JSON.stringify(report, null, 2) + '\n')
  writeFileSync(out + '.trials.json.gz', gzipSync(JSON.stringify(trials), { level: 6 }))
  console.table(report.aggregates.map(r => ({ workload: r.workload, c: r.concurrency, before: r.baseline.p95Ms, after: r.candidate.p95Ms,
      deltaPct: r.p95Pct, cpuPct: r.cpuPct, err: r.baseline.errors + r.candidate.errors })))
  if (trials.some(t => t.failed)) throw Error('Some trials failed. See raw evidence.')
} finally {
  for (const { child, done } of children.reverse()) {
    if (child.exitCode != null || child.signalCode != null) continue
    child.kill()
    const timer = setTimeout(() => child.kill('SIGKILL'), 4000)
    await done
    clearTimeout(timer)
  }
  rmSync(folder, { recursive: true, force: true })
}
