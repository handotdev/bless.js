// Monitoring is descriptive. A request, a round and a VM allocation are distinct units.
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { adapters, fingerprint, plan, read, targets } from './suite.mjs'
import { replay } from './driver.mjs'
import { identityFor, settingsFor } from './measure.mjs'

const sum = values => values.reduce((a,b) => a+b, 0)
export function median(values) {
  if (!values.length || !values.every(Number.isFinite)) return null
  const ordered = [...values].sort((a,b) => a-b)
  const i = Math.floor(ordered.length/2)
  return values.length % 2 ? ordered[i] : (ordered[i-1]+ordered[i])/2
}

export function verify(evidence) {
  const run = read(join(evidence,'run.json'))
  const build = read(join(evidence,'build.json'))
  const checks = read(join(evidence,'checks.json'))
  const traces = join(evidence,'traces')
  const manifest = fingerprint(run)
  const { config, profile, seed } = run
  assert.equal(run.schema,1)
  assert.equal(run.host.node,config.node)
  assert.equal(run.buildHash,fingerprint(build),'Build receipt changed')
  assert.match(build.sha, /^[0-9a-f]{40}$/)
  if (profile === 'control') {
    assert.equal(build.reference?.sha,build.sha,'Control revisions differ')
    assert.equal(build.reference.integrity,build.integrity,'Control packages differ')
  }
  const expected = plan(config,profile,seed)
  assert.deepEqual(run.schedule,expected,'Schedule changed')
  assert.deepEqual(Object.keys(build.builds),targets(config).map(t=>t.id))
  for (const target of targets(config)) {
    const item = build.builds[target.id]
    for (const field of ['id','adapter','role']) assert.equal(item[field], target[field])
    assert.deepEqual(checks[target.id],{ freshResponses:config.pages+3, staticFiles:1 })
    if (target.role === 'candidate') assert.equal(item.integrity,build.integrity)
    if (target.role === 'reference') {
      if (build.reference) assert.equal(item.integrity,build.reference.integrity)
      assert.equal(item.sourceHash, build.builds[target.adapter].sourceHash)
      assert.equal(item.lockHash, build.builds[target.adapter].lockHash)
    }
  }
  const settings = settingsFor(config,profile)
  const names = readdirSync(traces).filter(f=>!f.startsWith('.'))
  assert.equal(names.length,2*expected.length,'Missing or unpaired trace')
  let end = Date.parse(run.started)
  const blocks = expected.map((row,i) => {
    const stem = join(traces, String(i).padStart(4,'0'))
    const record = read(stem+'.json')
    const data = replay(stem+'.gz')
    assert.deepEqual(record.result,data, 'Trace summary changed at '+i)
    assert.deepEqual(data.identity,identityFor(row,i,manifest))
    for (const [key,value] of Object.entries(settings)) assert.equal(data[key],value,'Unexpected '+key)
    assert.equal(data.server,row.adapter)
    assert.equal(data.workload,row.workload)
    assert.equal(data.scheduled, data.errors+data.invalid+data.validated)
    const start = Date.parse(data.start_utc)
    assert(start + 1 >= end, 'Overlapping or out-of-order measurements')
    end = start + data.elapsed_ms
    return { ...row, ...record }
  })
  return { run, build, blocks, manifest }
}

// Do not mix CPU models, test settings, harnesses, fixture sources or dependency sets.
// Only the candidate package and revision are allowed to change within a series.
export function seriesFor(run,build) {
  const { imageVersion, memory, ...hardware } = run.host
  // Small differences in reserved RAM on otherwise equivalent VMs are normal.
  hardware.memoryGiB = Math.round(memory / 2**30)
  if (hardware.cpu === 'unknown') hardware.unknownAllocation = run.started
  const { profiles,...config } = run.config
  const inputs = Object.values(build.builds).map(b=>[b.id,b.sourceHash,b.lockHash,
    b.role === 'candidate' ? 'checkout' : b.integrity])
  return fingerprint({ hardware,config,profile:run.profile,settings:profiles[run.profile],
    harness:run.harness,npm:build.npm,inputs })
}

export function summarizeTarget(group, policy, host={}) {
  const entries = group.map(b=>b.result)
  const first = group[0]
  const errors = sum(entries.map(e=>e.errors))
  const invalid = sum(entries.map(e=>e.invalid))
  const peakCpu = Math.max(...entries.flatMap(e=>e.worker_cpu_pct_one_core))
  const peakLag = Math.max(...entries.flatMap(e=>e.worker_start_lag_ms))
  const times = entries.map(e=>e.p50_us)
  const center = median(times)
  const mad = center && median(times.map(t => Math.abs(t-center)))
  const [limit, period] = (host.quota ?? '').split(' ').map(Number)
  const cpus = limit>0 && period>0 ? Math.min(host.cpus,limit/period) : host.cpus
  const peakDriverShare = cpus ? Math.max(...entries.map(e=>e.driver_cpu_pct_one_core))/cpus : null
  const steal = group.flatMap(({ before, after }) => {
    if (!before || !after || before.stealTicks==null || after.stealTicks==null || after.cpuTicks<=before.cpuTicks) return []
    return [100*(after.stealTicks-before.stealTicks)/(after.cpuTicks-before.cpuTicks)]
  })
  const peakSteal = steal.length ? Math.max(...steal) : null
  const flags = []
  if (errors || invalid) flags.push('response failures')
  if (entries.some(e=>e.validated<policy.minimumResponses)) flags.push('few samples')
  if (peakCpu>policy.maxWorkerCpuPct) flags.push('driver CPU')
  if (peakDriverShare>policy.maxDriverSharePct) flags.push('driver share')
  if (peakSteal>policy.maxStealPct) flags.push('CPU steal')
  if (peakLag>policy.maxStartLagMs) flags.push('driver lag')
  if (center && times.length >= policy.minimumRounds && mad/center > policy.maxRelativeMad) flags.push('variable latency')
  const valid = !errors && !invalid
  const metric = name => valid ? median(entries.map(e=>e[name])) : null
  const count = sum(entries.map(e=>e.scheduled))
  return {
    id:first.id, workload:first.workload, role:first.role, adapter:first.adapter,
    count, errors, invalid, flags, peakCpu, peakLag, peakDriverShare, peakSteal,
    p50:metric('p50_us'), p95:metric('p95_us'),
    p99:entries.every(e=>e.validated>=1000) ? metric('p99_us') : null,
    rate:metric('valid_per_second'), readyMs:median(group.map(b=>b.readyMs)),
    mad, p50ByRound:valid ? times : [], p95ByRound:valid ? entries.map(e=>e.p95_us) : [],
    bytes:valid ? sum(entries.map(e=>e.bytes))/count : null
  }
}

export function compare(candidate, other, policy) {
  assert.equal(candidate.workload,other.workload)
  const note = { candidate:candidate.id, against:other.id, workload:candidate.workload }
  if (candidate.p50 == null || other.p50 == null) return { ...note,status:'invalid',delta:null }
  assert.equal(candidate.p50ByRound.length,other.p50ByRound.length)
  const differences = candidate.p50ByRound.map((v,i)=>v-other.p50ByRound[i])
  const ratios = differences.map((d,i)=>100*d/other.p50ByRound[i])
  const votes = ratios.filter((pct,i) => pct>=policy.slowdownPct && differences[i]>=policy.slowdownUs).length
  const delta = median(ratios)
  const absoluteUs = median(differences)
  const enough = ratios.length >= policy.minimumRounds
  const noisy = candidate.flags.length || other.flags.length
  const reasons = []
  if (delta>=policy.slowdownPct && absoluteUs>=policy.slowdownUs &&
      votes/ratios.length>=policy.roundAgreement) reasons.push('p50')
  let tailDelta = null
  if (candidate.p95ByRound?.length && other.p95ByRound?.length) {
    const difference = candidate.p95ByRound.map((v,i)=>v-other.p95ByRound[i])
    const tail = difference.map((d,i)=>100*d/other.p95ByRound[i])
    const count = tail.filter((v,i)=>v>=policy.tailSlowdownPct && difference[i]>=policy.tailSlowdownUs).length
    tailDelta = median(tail)
    if (tailDelta>=policy.tailSlowdownPct && median(difference)>=policy.tailSlowdownUs &&
        count/tail.length>=policy.roundAgreement) reasons.push('p95')
  }
  const alert = other.role === 'reference' && reasons.length>0
  const status = !enough ? 'exploratory' : noisy ? 'noisy' : alert ? 'investigate' : 'measured'
  return { ...note, delta, absoluteUs, tailDelta, votes, rounds:ratios.length, status,
    reasons:status==='investigate' ? reasons : [] }
}

export function analyze({run,build,blocks,manifest}) {
  const { config, profile } = run
  const { workloads, rounds } = config.profiles[profile]
  const results = []
  const comparisons = []
  for (const workload of workloads) {
    const groups = targets(config).map(t=>{
      const group = blocks.filter(b=>b.workload===workload && b.id===t.id)
      assert.deepEqual(group.map(b=>b.round),Array.from({length:rounds},(_,i)=>i+1))
      return summarizeTarget(group,config.policy,run.host)
    })
    results.push(...groups)
    for (const candidate of groups.filter(g=>g.role==='candidate')) {
      for (const other of groups.filter(g=>g.role==='peer' || g.id==='reference-'+candidate.id)) {
        comparisons.push(compare(candidate,other,config.policy))
      }
    }
  }
  const labels = {}
  for (const b of Object.values(build.builds)) {
    const suffix = b.role === 'candidate' ? 'commit ' + build.sha.slice(0,8)
      : b.role === 'reference' && build.reference?.sha ? 'base ' + build.reference.sha.slice(0,8) : b.version
    labels[b.id] = adapters[b.adapter].label + ' ' + suffix
  }
  const failures = sum(results.map(r=>r.errors+r.invalid))
  const alerts = comparisons.filter(c=>c.status==='investigate')
  const status = failures ? 'invalid' : alerts.length ? 'investigate' :
    comparisons.some(c=>c.status==='noisy') ? 'noisy' : rounds<config.policy.minimumRounds ? 'exploratory' : 'measured'
  return {
    schema:1, series:seriesFor(run,build), manifest, profile, sha:build.sha, reference:build.reference, started:run.started, host:run.host,
    rounds, settings:settingsFor(config,profile), pages:config.pages, policy:config.policy,
    requests:sum(results.map(r=>r.count)), failures, status, labels, results, comparisons
  }
}
