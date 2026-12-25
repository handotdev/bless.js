import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { measure, replay } from './driver.mjs'

function html(uuid = randomUUID()) {
  const names = ['Blue Hour','Silver Line','Red Planet','Water Music','Paper Planes','First Light',
    'Soft Focus','Night Drive','Near Field','Main Street','Midnight Sun','After Rain']
  const first = Array.from('blue-hour').reduce((sum, c) => sum + c.charCodeAt(0), 0) % names.length
  const tracks = names.slice(first).concat(names.slice(0, first)).map(n => '<li>' + n + '</li>').join('')
  return '<html><header>Frequency FM</header><main data-record="blue-hour" data-serial="' + uuid +
    '"><h1>Listening room</h1><button>Picks 0</button><input aria-label="Search"><b>blue-hour</b>' +
    '<a href="/">Home</a><ol>' + tracks + '</ol><footer>' + uuid + '</footer></main></html>'
}

async function fixture(t, respond, route = '/records/blue-hour') {
  let received = 0
  const root = mkdtempSync(join(tmpdir(), 'vessel-driver-'))
  const server = createServer((req, res) => {
    assert.equal(req.url, route)
    assert.equal(req.method, 'GET')
    assert.equal(req.headers['accept-encoding'], 'identity')
    res.setHeader('content-type', 'text/html')
    res.setHeader('x-bless-engine', 'standalone')
    res.setHeader('x-bless-cache', 'fresh')
    respond(res, received++)
  })
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    rmSync(root, { recursive: true, force: true })
  })
  const host = '127.0.0.1'
  server.listen(0, host)
  await once(server, 'listening')
  return {
    options: { host, port: server.address().port, server: 'standalone', clients: 4,
      warmupMs: 30, durationMs: 80, timeoutMs: 1000, tracePath: join(root, 'test.trace.gz'),
      identity: { mode: 'smoke', unit: 'H01', manifest_id: 'synthetic' } },
    received: () => received
  }
}

test('replay reproduces the full summary, dispatch count and nearest ranks', async t => {
  const { options, received } = await fixture(t, res => res.end(html()))
  const summary = await measure(options)
  assert.equal(summary.scheduled + summary.warmupCount + 1, received())
  assert.equal(summary.validated, summary.scheduled)
  assert.equal(summary.invalid + summary.errors, 0)
  assert(summary.driver_cpu_ms > 0 && summary.elapsed_ms >= options.durationMs)
  assert(summary.reused > 0 && summary.warmupCount > 0)
  assert.deepEqual(summary.identity, options.identity)
  assert.deepEqual(replay(options.tracePath), summary)
  assert.deepEqual(JSON.parse(execFileSync(process.execPath, [join(import.meta.dirname, 'driver.mjs'),
    'replay', options.tracePath], { encoding: 'utf8' })), summary)
  const raw = gunzipSync(readFileSync(options.tracePath)), rows = raw.subarray(raw.indexOf(10) + 1)
  assert.equal(rows.length, summary.scheduled * 20)
  const us = []
  for (let pos = 0; pos < rows.length; pos += 20) {
    assert(rows.readUInt32LE(pos) < options.durationMs * 1000)
    us.push(rows.readUInt32LE(pos + 8) / 100)
  }
  us.sort((a,b) => a-b)
  for (const p of [50,95,99]) assert.equal(summary['p'+p+'_us'], us[Math.ceil(p*us.length/100)-1])
  await assert.rejects(measure(options), /new trace path/)
  raw[raw.length-6] ^= 1
  writeFileSync(options.tracePath, gzipSync(raw))
  assert.throws(() => replay(options.tracePath), /checksum/)
})

test('reject unknown workloads and non-loopback destinations before traffic', async t => {
  const { options, received } = await fixture(t, res => res.end(html()))
  for (const host of ['10.0.0.2','example.invalid','127.1','127.0.0.1:9000','192.0.2.1','172.32.0.1','0.0.0.0','::1']) {
    await assert.rejects(measure({ ...options, host }), /loopback/)
  }
  for (const bad of [{server:'unknown'}, {workload:'never'}, {clients:-1}, {durationMs:0}, {timeoutMs:0}, {warmupMs:NaN}]) {
    await assert.rejects(measure({ ...options, ...bad }))
  }
  assert.equal(received(),0)
})

test('stop on the initial probe if the application or engine is wrong', async t => {
  const { options, received } = await fixture(t, res => res.end(html()))
  await assert.rejects(measure({ ...options, server:'default' }), /engine/)
  assert.equal(received(),1)
  assert.equal(existsSync(options.tracePath),false)
})

test('freshness checks span the probe and measurement', async t => {
  const cached = html()
  const { options } = await fixture(t, res => res.end(cached))
  const report = await measure({ ...options, warmupMs:0 })
  assert(report.scheduled > 0)
  assert.equal(report.invalid,report.scheduled)
  assert.equal(report.errors,0)
  assert.equal(report.p50_us,null)
  assert.deepEqual(replay(options.tracePath), report)
})

test('never start timing after a failed warmup', async t => {
  const { options } = await fixture(t, (res,i) => res.end(i ? 'wrong content' : html()))
  await assert.rejects(measure(options), /Warmup/)
  assert.equal(existsSync(options.tracePath),false)
})

test('HTTP failures, transport errors and invalid output count separately', async t => {
  const { options } = await fixture(t, (res,i) => {
    if (i === 1) return res.writeHead(500).end('failed')
    if (i === 2) return res.destroy()
    if (i === 3) return res.end('wrong content')
    res.end(html())
  })
  const report = await measure({ ...options, warmupMs:0, durationMs:120 })
  assert.equal(report.httpErrors,1)
  assert.equal(report.networkErrors,1)
  assert.equal(report.errors,2)
  assert.equal(report.invalid,1)
  assert.equal(report.validated,report.scheduled-3)
  assert(report.p50_us > 0)
  assert.deepEqual(replay(options.tracePath), report)
})

test('stop issuing at cutoff and drain the final outstanding timeout', async t => {
  const { options, received } = await fixture(t, (res,i) => { if (!i) res.end(html()) })
  const report = await measure({ ...options, clients:1, warmupMs:0, durationMs:30, timeoutMs:120 })
  assert.equal(received(),2)
  assert.equal(report.scheduled,1)
  assert.equal(report.timeouts,1)
  assert.equal(report.p99_us,null)
  assert(report.elapsed_ms >= 100)
  assert.deepEqual(replay(options.tracePath), report)
})

test('four workers use one measured window and one merged latency distribution', async t => {
  const { options, received } = await fixture(t, res => res.end(html()))
  const report = await measure({ ...options, workers:4, clients:32, warmupMs:120, durationMs:250 })
  assert.equal(report.workers,4)
  assert.equal(received(),report.scheduled + report.warmupCount + 1)
  assert.equal(report.errors + report.invalid,0)
  assert.equal(report.worker_scheduled.reduce((a,b)=>a+b,0),report.scheduled)
  assert(report.worker_scheduled.every(n=>n>0))
  if (process.threadCpuUsage) assert(report.worker_cpu_pct_one_core.every(x=>x>0))
  assert(report.worker_start_lag_ms.every(x=>x>=0 && x<report.durationMs))
  assert.deepEqual(replay(options.tracePath),report)
  const raw = gunzipSync(readFileSync(options.tracePath)), rows = raw.subarray(raw.indexOf(10)+1)
  const lanes = new Set(), us=[]
  for (let pos=0;pos<rows.length;pos+=20) {
    lanes.add(rows[pos+18])
    us.push(rows.readUInt32LE(pos+8)/100)
  }
  assert.equal(lanes.size,32)
  us.sort((a,b)=>a-b)
  for (const p of [50,95,99]) assert.equal(report['p'+p+'_us'],us[Math.ceil(p*us.length/100)-1])
})

test('freshness includes UUIDs from other worker threads', async t => {
  const cached = html()
  const { options } = await fixture(t, res => res.end(cached))
  const report = await measure({ ...options, workers:4, warmupMs:0, durationMs:130 })
  assert.equal(report.invalid,report.scheduled)
  assert.equal(report.validated,0)
  assert.deepEqual(replay(options.tracePath),report)
})

test('JSON API checks the payload and fresh serials on every request', async t => {
  const { options } = await fixture(t, (res, i) => {
    res.setHeader('content-type','application/json')
    res.end(JSON.stringify({station:'Listening room',tracks:i === 1 ? 11 : 12,serial:randomUUID()}))
  }, '/api/pulse')
  const result = await measure({...options, warmupMs:0, workload:'json', durationMs:250})
  assert.equal(result.invalid, 1)
  assert.equal(result.validated, result.scheduled - 1)
  assert.deepEqual(replay(options.tracePath),result)
})
