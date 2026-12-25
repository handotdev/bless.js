import assert from 'node:assert/strict'
import { cpus, availableParallelism, release, totalmem } from 'node:os'
import { mkdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { join } from 'node:path'
import { request, validate } from '../http.mjs'
import { startServer } from './server.mjs'
import { measure, replay } from './driver.mjs'
import { adapters, fingerprint, hash, plan, save } from './suite.mjs'

const host = '127.0.0.1'
const file = path => {
  try { return readFileSync(path, 'utf8').trim() }
  catch { return null }
}
// On some Linux Arm hosts os.cpus() reports only "unknown". Record exposed
// CPU part codes when available. Never include serial numbers or VM identifiers.
export function cpuModel(model,info='') {
  if (model && !/^(unknown|generic|arm64|aarch64)$/i.test(model.trim())) return model.trim()
  const fields=['CPU implementer','CPU part','CPU variant','CPU revision']
  const codes=fields.map(key=>
    info.match(new RegExp('^'+key+'[ \\t]*:[ \\t]*(0x[0-9a-f]+|[0-9]+)[ \\t]*$','im'))?.[1])
  return codes[0] && codes[1] ? 'Arm '+codes.map(x=>x??'?').join('/') : 'unknown'
}
export function environment() {
  const cpulist = cpus()
  const quota = file('/sys/fs/cgroup/cpu.max')
  return {
    os: process.platform, arch: process.arch, node: process.versions.node, kernel: release(),
    cpu: cpuModel(cpulist[0]?.model,file('/proc/cpuinfo') ?? ''), threads: cpulist.length, cpus: availableParallelism(),
    quota, memory: totalmem(), memoryLimit: file('/sys/fs/cgroup/memory.max'),
    runner: process.env.GITHUB_ACTIONS ? process.env.RUNNER_ENVIRONMENT ?? 'github' : 'local',
    image: process.env.ImageOS ?? null, imageVersion: process.env.ImageVersion ?? null
  }
}

function counters() {
  const values = file('/proc/stat')?.split('\n')[0].trim().split(/\s+/).slice(1,9).map(Number)
  const throttled = file('/sys/fs/cgroup/cpu.stat')?.match(/^throttled_usec (\d+)/m)
  return {
    cpuTicks: values?.reduce((a,b) => a+b,0) ?? null, stealTicks: values?.[7] ?? null,
    throttleUs: throttled ? Number(throttled[1]) : null
  }
}

async function portForRun() {
  const socket = createServer().listen(0,host)
  await once(socket, 'listening')
  const { port } = socket.address()
  await new Promise(resolve => socket.close(resolve))
  return port
}

// Keep the full correctness sweep out of timed processes and verify every named page.
export async function preflight(port, adapter, pages) {
  const engine = adapters[adapter].engine ?? 'next'
  const seen = new Set()
  async function check(path,workload,slug) {
    const response = await request(port, path, false, 10000)
    assert(!response.error, path + ' ' + response.error)
    try { validate(response, { workload, engine, seen, slug }) }
    catch (error) { throw Error(adapter + ' ' + path + ' ' + error.message, { cause:error }) }
  }
  await check('/','ssr','index')
  for (const slug of ['blue-hour','other-record','blue-hour']) await check('/records/' + slug, 'ssr',slug)
  for (let i=1; i<=pages-3; i++) {
    const slug = 'r' + String(i).padStart(4,'0')
    await check('/sets/' + slug,'ssr',slug)
  }
  for (let i=0;i<2;i++) await check('/api/pulse','json')
  await check('/poster.svg','static')
  return { freshResponses: seen.size, staticFiles:1 }
}

export function harnessHash() {
  const files = ['../http.mjs','../fixture.mjs','../../standalone/frameworks/fixture.mjs',
    'suite.mjs','build.mjs','fixture.mjs','measure.mjs','server.mjs','driver.mjs','analysis.mjs']
  return fingerprint(files.map(name => [name,hash(readFileSync(new URL(name,import.meta.url)))]))
}

export function settingsFor(config,profile) {
  const { warmupMs,durationMs } = config.profiles[profile]
  return { ...config.load,warmupMs,durationMs }
}

export const identityFor = (row, index, manifest) => ({
  manifest, index:String(index), id:row.id, round:String(row.round), position:String(row.position)
})

export async function runBlocks({ config, profile, apps, evidence, build, signal, seed }) {
  const rows = plan(config,profile,seed)
  const settings = settingsFor(config,profile)
  const run = { schema:1, profile, seed, config, schedule:rows, host:environment(),
    harness:harnessHash(), buildHash:fingerprint(build), started:new Date().toISOString() }
  const manifest = fingerprint(run)
  const traces = join(evidence,'traces')
  mkdirSync(traces)
  save(join(evidence,'run.json'), run)
  const port = await portForRun()
  const app = (target,logPath) => startServer({
    appsRoot: join(apps, target.role === 'reference' ? 'reference' : 'current'),
    server:target.adapter,host,port,logPath:join(evidence,'logs',logPath+'.log'),signal
  })
  const checks = {}
  for (const target of Object.values(build.builds)) {
    signal.throwIfAborted()
    console.log('Check',target.id)
    const instance = await app(target, 'preflight-' + target.id)
    try {
      checks[target.id] = await preflight(port,target.adapter,config.pages)
      instance.check()
    } finally { await instance.stop() }
  }
  save(join(evidence, 'checks.json'),checks)
  for (const [index,row] of rows.entries()) {
    signal.throwIfAborted()
    const name = String(index).padStart(4,'0')
    const tracePath = join(traces,name+'.gz')
    const instance = await app(row, name)
    try {
      const before = counters()
      const result = await measure({ ...settings,host,port,server:row.adapter,workload:row.workload,
        identity:identityFor(row,index,manifest), tracePath })
      const after = counters()
      signal.throwIfAborted()
      instance.check()
      assert.deepEqual(result,replay(tracePath))
      const record = { result, before, after, readyMs:instance.readyMs }
      save(join(traces,name+'.json'),record)
      console.log(`[${index+1}/${rows.length}] ${row.id} ${row.workload}  p50 ${result.p50_us} us  ${result.validated}/${result.scheduled} valid`)
    } finally { await instance.stop() }
  }
  signal.throwIfAborted()
}
