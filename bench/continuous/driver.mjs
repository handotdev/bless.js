// Fresh HTML and API responses over loopback. No user-supplied URLs, redirects, DNS or arbitrary request paths.
// Trace v1: gzip(JSON header + LF + scheduled × 20-byte records in dispatch order).
// Each record is little endian:
//   +0 u32 dispatch offset (whole us since measurement start, rounded down)
//   +4 u32 time to first byte (10 ns ticks, 0 if absent)
//   +8 u32 elapsed through completion or failure (10 ns ticks)
//  +12 u32 body bytes, +16 u16 HTTP status (0 if absent), +18 u8 client (0 based)
//  +19 u8 outcome (0 valid, 1 network, 2 timeout, 3 HTTP, 4 invalid) + 8 if reused.
// UUIDs, content and headers are checked live and not retained. Replay verifies
// structure and recomputes quantiles and failure counts, not the original HTML.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { Agent } from 'node:http'
import { once } from 'node:events'
import { Worker, parentPort, workerData } from 'node:worker_threads'
import { pathToFileURL } from 'node:url'
import { gzipSync, gunzipSync } from 'node:zlib'
import { request, validate } from '../http.mjs'
import { adapters, routes } from './suite.mjs'

const version = 'vessel-monitor-1'
const stride = 20, chunkRows = 16384, maxRows = 8_388_608, maxHeader = 16384
const maxRaw = maxRows * stride + maxHeader
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const valid = 0, network = 1, timeout = 2, http = 3, invalid = 4

function integer(value, min, max, field) {
  assert(Number.isSafeInteger(value) && value >= min && value <= max,
    field + ' must be an integer between ' + min + ' and ' + max)
}

function checkOptions({ server, workload, clients, durationMs, warmupMs, timeoutMs, identity, workers = 1 }) {
  assert(Object.hasOwn(adapters, server), 'Unknown server')
  assert(Object.hasOwn(routes, workload), 'Unknown workload')
  integer(clients, 1, 128, 'clients')
  assert([1,4].includes(workers) && clients % workers === 0, 'Use one or four workers with equally divided clients')
  integer(durationMs, 1, 300000, 'durationMs')
  integer(warmupMs, 0, 300000, 'warmupMs')
  integer(timeoutMs, 1, 30000, 'timeoutMs')
  assert(identity && typeof identity === 'object' && !Array.isArray(identity) &&
    Object.values(identity).every(x => typeof x === 'string') &&
    Buffer.byteLength(JSON.stringify(identity)) < maxHeader / 2, 'Expected a compact string-valued identity object')
}

// Count only successful validated responses in latency statistics. Report all
// failures separately, even when no valid response arrived during the block.
function summarize(h, data, digest) {
  checkOptions(h)
  assert(h.format === version && h.route === routes[h.workload], 'Unknown trace format or workload')
  integer(h.scheduled, 1, maxRows, 'scheduled')
  integer(h.warmupCount, h.warmupMs ? 1 : 0, maxRows, 'warmupCount')
  assert(Number.isFinite(h.elapsed_ms) && h.elapsed_ms >= h.durationMs, 'Short measurement window')
  assert(Number.isFinite(h.driver_cpu_ms) && h.driver_cpu_ms >= 0, 'Missing driver CPU usage')
  assert(Number.isFinite(Date.parse(h.start_utc)), 'Missing block timestamp')
  assert.equal(data.length, h.scheduled * stride, 'Trace record count mismatch')
  assert.equal(sha(data), h.samples_sha256, 'Trace payload checksum mismatch')
  let previous = -1, bytes = 0, reused = 0
  const counts = [0,0,0,0,0]
  for (const values of [h.worker_scheduled, h.worker_cpu_pct_one_core, h.worker_start_lag_ms]) {
    assert(Array.isArray(values) && values.length === h.workers, 'Missing worker telemetry')
    assert(values.every(v => Number.isFinite(v) && v >= 0), 'Invalid worker telemetry')
  }
  const byWorker = Array(h.workers).fill(0)
  const firstDispatch = Array(h.workers).fill(null)
  const ticks = new Uint32Array(h.scheduled)
  const ready = new Float64Array(h.clients)
  for (let offset = 0; offset < data.length; offset += stride) {
    const at = data.readUInt32LE(offset), first = data.readUInt32LE(offset + 4)
    const total = data.readUInt32LE(offset + 8), size = data.readUInt32LE(offset + 12)
    const status = data.readUInt16LE(offset + 16), lane = data[offset + 18], flags = data[offset + 19]
    const result = flags & 7
    assert(lane < h.clients && flags < 16 && result <= invalid, 'Invalid client or flags')
    assert(at >= previous && at < h.durationMs * 1000, 'Invalid dispatch offset')
    assert(first <= total && total > 0 && at + total / 100 <= h.elapsed_ms * 1000 + 1, 'Invalid response timing')
    assert(at + 1 >= ready[lane], 'Overlapping requests on a closed-loop client')
    ready[lane] = at + total / 100
    const worker = Math.floor(lane / (h.clients / h.workers))
    byWorker[worker]++
    firstDispatch[worker] ??= at / 1000
    previous = at
    if (result === valid || result === invalid) {
      assert(status === 200 && first > 0 && total <= h.timeoutMs * 100000, 'Invalid completed response')
    }
    if (result === http) assert(status >= 100 && status !== 200, 'Invalid failed HTTP response')
    if (result === valid) {
      assert(size > 0 && size <= 1_000_000, 'Invalid body length')
      ticks[counts[valid]] = total
    }
    counts[result]++
    bytes += size
    if (flags & 8) reused++
  }
  assert.deepEqual(byWorker, h.worker_scheduled, 'Dispatch counts do not match')
  assert.deepEqual(firstDispatch, h.worker_start_lag_ms, 'Dispatch barrier does not match')
  const good = ticks.subarray(0, counts[valid]).sort()
  const percentile = p => good.length ? good[Math.ceil(p * good.length / 100) - 1] / 100 : null
  return {
    ...h, trace_sha256: digest,
    errors: counts[network] + counts[timeout] + counts[http], invalid: counts[invalid],
    networkErrors: counts[network], timeouts: counts[timeout], httpErrors: counts[http],
    validated: good.length, bytes, reused, valid_per_second: good.length * 1000 / h.elapsed_ms,
    p50_us: percentile(50), p95_us: percentile(95), p99_us: percentile(99),
    driver_cpu_pct_one_core: 100 * h.driver_cpu_ms / h.elapsed_ms
  }
}

export function replay(tracePath) {
  assert(statSync(tracePath).size <= maxRaw + 1_048_576, 'Oversized trace')
  const packed = readFileSync(tracePath)
  const raw = gunzipSync(packed, { maxOutputLength: maxRaw })
  const split = raw.indexOf(10)
  assert(split > 0 && split < maxHeader, 'Invalid trace header')
  const header = JSON.parse(raw.toString('utf8', 0, split))
  return summarize(header, raw.subarray(split + 1), sha(packed))
}

function outcome(response, oracle, timeoutMs) {
  if (response.error === 'deadline exceeded' || response.total >= timeoutMs) return timeout
  if (response.error) return network
  if (response.status !== 200) return http
  try {
    validate(response, oracle)
    return valid
  } catch {
    return invalid
  }
}

export async function measure({
  host, port, server, workload = 'ssr', tracePath, identity = {}, clients = 32, workers = 1,
  warmupMs = 30000, durationMs = 60000, timeoutMs = 10000
}) {
  assert.equal(host, '127.0.0.1', 'Only IPv4 loopback is supported')
  integer(port, 1, 65535, 'port')
  const header = { format: version, workload, route: routes[workload], server, identity, clients, workers, warmupMs, durationMs, timeoutMs }
  checkOptions(header)
  assert(typeof tracePath === 'string' && tracePath.length && !existsSync(tracePath), 'Expected a new trace path')
  const registry = workers === 4 ? new SharedArrayBuffer(16 * 2 ** 24) : null
  const options = { ...header, host, port, registry }
  const pieces = workers === 1 ? [await run(options, 0)] : await parallel(options)
  header.scheduled = pieces.reduce((s,p) => s + p.count, 0)
  header.warmupCount = pieces.reduce((s,p) => s + p.warmup, 0)
  header.start_utc = new Date(performance.timeOrigin + pieces[0].zero).toISOString()
  header.elapsed_ms = Math.max(...pieces.map(p => p.elapsed))
  header.driver_cpu_ms = (Math.max(...pieces.map(p => p.cpuEnd)) - Math.min(...pieces.map(p => p.cpuStart))) / 1000
  header.worker_scheduled = pieces.map(p => p.count)
  header.worker_cpu_pct_one_core = pieces.map(p => p.threadCpu == null ? null : p.threadCpu / (10 * p.elapsed))
  header.worker_start_lag_ms = pieces.map(p => p.lag)
  // Merge raw measurements, never percentiles. Compress only after all lanes drain.
  const data = workers === 1 ? pieces[0].data : merge(pieces, header.scheduled)
  header.samples_sha256 = sha(data)
  const info = Buffer.from(JSON.stringify(header) + '\n')
  assert(info.length <= maxHeader)
  const packed = gzipSync(Buffer.concat([info, data]), { level: 1 })
  const summary = summarize(header, data, sha(packed))
  writeFileSync(tracePath, packed, { flag: 'wx', mode: 0o600 })
  return summary
}


// One table per parallel block, including warmup and preflight. A UUIDv4 has
// a nonzero version nibble in its second word. Zero means vacant, 1 means
// being inserted. Reserve on has() to make the oracle's check + add atomic.
// Linear probing compares all 128 bits, so hash collisions are not duplicates.
function sharedSeen(registry) {
  const words = new Int32Array(registry), mask = words.length - 1
  return {
    has(uuid) {
      const a = parseInt(uuid.slice(0,8),16) | 0
      const b = parseInt(uuid.slice(9,13) + uuid.slice(14,18),16) | 0
      const c = parseInt(uuid.slice(19,23) + uuid.slice(24,28),16) | 0
      const d = parseInt(uuid.slice(28),16) | 0
      let i = ((a ^ d) << 2) & mask
      for (;;) {
        let state = Atomics.compareExchange(words,i+1,0,1)
        if (state === 0) {
          words[i] = a
          words[i+2] = c
          words[i+3] = d
          Atomics.store(words,i+1,b)
          return false
        }
        while (state === 1) state = Atomics.load(words,i+1)
        if (state === b && words[i] === a && words[i+2] === c && words[i+3] === d) return true
        i = (i + 4) & mask
      }
    },
    add() {}
  }
}

function merge(pieces, total) {
  const out = Buffer.allocUnsafe(total * stride)
  const sources = pieces.map(p => Buffer.from(p.data.buffer, p.data.byteOffset, p.data.byteLength))
  const offsets = sources.map(() => 0)
  for (let dest = 0; dest < out.length; dest += stride) {
    let min = Infinity, selected
    for (let j = 0; j < sources.length; j++) {
      if (offsets[j] === sources[j].length) continue
      const at = sources[j].readUInt32LE(offsets[j])
      if (at < min) { min = at; selected = j }
    }
    const pos = offsets[selected]
    sources[selected].copy(out, dest, pos, pos + stride)
    offsets[selected] += stride
  }
  return out
}

async function parallel(options) {
  const threads = []
  try {
    for (let index = 0; index < options.workers; index++) {
      threads.push(new Worker(new URL(import.meta.url), {
        workerData: { role: 'vessel-measure', options, index }, execArgv: []
      }))
    }
    const next = () => Promise.all(threads.map(t => once(t,'message').then(([m]) => m)))
    for (const phase of ['warmup','measurement','drained']) {
      const ready = await next()
      assert(ready.every(m => m === phase), 'Out-of-order measurement barrier')
      const start = performance.now() + 20
      for (const t of threads) t.postMessage(start)
    }
    return await next()
  } finally {
    await Promise.all(threads.map(t => t.terminate()))
  }
}

async function barrier(phase) {
  parentPort.postMessage(phase)
  const [start] = await once(parentPort,'message')
  if (phase !== 'drained') {
    const wait = new Int32Array(new SharedArrayBuffer(4))
    while (performance.now() < start) Atomics.wait(wait,0,0,start - performance.now())
  }
  return start
}

function processCpu() {
  const { user, system } = process.cpuUsage()
  return user + system
}

async function run(options, index) {
  const { server, workload, route, workers, registry, port, timeoutMs, durationMs, warmupMs } = options
  const clients = options.clients / workers
  options.laneOffset = index * clients
  const agent = new Agent({ keepAlive: true, maxSockets: clients, maxFreeSockets: clients })
  const engine = adapters[server].engine ?? 'next'
  const oracle = { workload, engine, slug: 'blue-hour', seen: registry ? sharedSeen(registry) : new Set() }
  const one = () => request(port, route, agent, timeoutMs)
  const chunks = []
  let aborted = false
  // The next request on each client starts only after response validation.
  // Reserve its row at issue time so out-of-order completions retain dispatch order.
  async function window(ms, record, zero) {
    if (ms === 0) return { count: 0 }
    let count = 0
    const end = zero + ms
    await Promise.all(Array.from({ length: clients }, async (_, lane) => {
      while (!aborted) {
        const dispatch = performance.now()
        if (dispatch >= end) return
        if (count >= maxRows / workers / (record ? 1 : 2)) throw new Error('Sample capacity exceeded, aborting block')
        const index = count++
        const response = await one()
        const kind = outcome(response, oracle, timeoutMs)
        if (!record) {
          if (kind !== valid) throw new Error('Warmup failed verification, outcome=' + kind)
          continue
        }
        const chunk = Math.floor(index / chunkRows), offset = index % chunkRows * stride
        const data = chunks[chunk] ??= Buffer.allocUnsafe(chunkRows * stride)
        data.writeUInt32LE(Math.floor((dispatch - zero) * 1000), offset)
        data.writeUInt32LE(Math.round((response.ttfb ?? 0) * 100000), offset + 4)
        data.writeUInt32LE(Math.round(response.total * 100000), offset + 8)
        data.writeUInt32LE(response.bytes, offset + 12)
        data.writeUInt16LE(response.status ?? 0, offset + 16)
        data[offset + 18] = lane + options.laneOffset
        data[offset + 19] = kind + (response.reused ? 8 : 0)
      }
    }))
    return { count, elapsed: performance.now() - zero }
  }
  try {
    // Never send concurrent traffic before this exact application and server mode validate.
    if (index === 0) {
      const probe = await one()
      assert(!probe.error && probe.total < timeoutMs, 'Preflight request failed')
      validate(probe, oracle)
    }
    const warmStart = registry ? await barrier('warmup') : performance.now()
    const warmup = (await window(warmupMs, false, warmStart)).count
    const zero = registry ? await barrier('measurement') : performance.now()
    const cpuStart = processCpu()
    const before = process.threadCpuUsage?.()
    const measured = await window(durationMs, true, zero)
    const after = before && process.threadCpuUsage(before)
    const cpuEnd = processCpu()
    assert(measured.count > 0 && (!warmupMs || warmup), 'Worker missed its timing window')
    if (registry) await barrier('drained')
    const data = Buffer.allocUnsafeSlow(measured.count * stride)
    chunks.forEach((chunk,i) => chunk.copy(data, i * stride * chunkRows))
    return { ...measured, warmup, zero, cpuStart, cpuEnd, lag:data.readUInt32LE(0) / 1000,
      threadCpu: after ? after.user + after.system : null, data }
  } finally {
    aborted = true
    agent.destroy()
    if (!registry) oracle.seen.clear()
  }
}

if (workerData?.role === 'vessel-measure') {
  const piece = await run(workerData.options, workerData.index)
  parentPort.postMessage(piece, [piece.data.buffer])
} else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert(process.argv[2] === 'replay' && process.argv.length === 4, 'Usage: node driver.mjs replay <tracePath>')
  console.log(JSON.stringify(replay(process.argv[3])))
}
