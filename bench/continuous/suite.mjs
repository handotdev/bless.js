// The live monitor has its own settings. It never reinterprets archived studies.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

export const root = resolve(import.meta.dirname, '../..')
export const read = file => JSON.parse(readFileSync(file, 'utf8'))
export const save = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })
export const hash = data => createHash('sha256').update(data).digest('hex')
export const fingerprint = data => hash(JSON.stringify(data))
export const settings = read(join(import.meta.dirname, 'suite.json'))
export const routes = { ssr: '/records/blue-hour', json: '/api/pulse' }

// Keep the adapter registry in one place. No shell fragments come from workflow inputs.
export const adapters = {
  standalone: { label: 'Vessel standalone', family: 'vessel', entry: 'vessel-react', engine: 'standalone', app: 'standalone' },
  default: { label: 'Vessel default', family: 'vessel', entry: 'vessel-react', engine: 'blood', app: 'vessel' },
  'next-app': { label: 'Next.js App', family: 'next', entry: 'next', app: 'next' },
  'next-pages': { label: 'Next.js Pages', family: 'next', entry: 'next', app: 'pages' },
  'router-node': { label: 'React Router Node', family: 'router', entry: 'react-router', app: 'router' },
  start: { label: 'TanStack Start', family: 'start', entry: '@tanstack/react-start', app: 'start' }
}

function count(n, min, max) {
  assert(Number.isSafeInteger(n) && n >= min && n <= max, `Expected an integer from ${min} to ${max}`)
}

function list(values, choices) {
  assert(Array.isArray(values) && values.length && new Set(values).size === values.length, 'Empty or duplicate selection')
  for (const value of values) assert(Object.hasOwn(choices, value), 'Unknown selection ' + value)
}

export function validate(config) {
  assert.equal(config.schema, 1)
  assert.match(config.node, /^\d+\.\d+\.\d+$/)
  count(config.pages, 3, 10000)
  list(config.targets, adapters)
  assert(config.targets.some(t => adapters[t].family === 'vessel'), 'Include at least one Vessel target')
  for (const family of new Set(config.targets.map(t => adapters[t].family))) {
    const name = config.locks[family]
    assert.match(name, /^(bench|standalone)\/[a-z0-9_/-]+\.json$/)
  }
  const { clients, workers, timeoutMs } = config.load
  count(clients, 1, 128)
  assert([1,4].includes(workers) && clients % workers === 0, 'Divide clients evenly between one or four workers')
  count(timeoutMs, 100, 30000)
  for (const required of ['smoke','check','monitor']) assert(Object.hasOwn(config.profiles,required))
  for (const id of Object.keys(config.profiles)) {
    assert(['smoke','check','monitor','control'].includes(id),'Unknown measurement profile')
    const { rounds, workloads, warmupMs, durationMs } = config.profiles[id]
    list(workloads, routes)
    count(rounds, 1, 32)
    count(warmupMs, 100, 60000)
    count(durationMs, 100, 120000)
    if (id !== 'smoke') assert.equal(rounds % 2, 0, 'Use even rounds for counterbalancing')
  }
  const policy = config.policy
  for (const field of ['slowdownPct','slowdownUs','maxWorkerCpuPct','maxStartLagMs','minimumResponses','minimumRounds']) {
    count(policy[field], 1, 1000000)
  }
  for (const item of ['maxStealPct','maxDriverSharePct']) {
    if (item in policy) count(policy[item],1,100)
  }
  if ('tailSlowdownPct' in policy || 'tailSlowdownUs' in policy) {
    count(policy.tailSlowdownPct,1,1000)
    count(policy.tailSlowdownUs,1,1000000)
  }
  assert(policy.maxWorkerCpuPct <= 100 && policy.minimumRounds >= 2)
  assert(Number.isFinite(policy.roundAgreement) && policy.roundAgreement > .5 && policy.roundAgreement <= 1)
  assert(Number.isFinite(policy.maxRelativeMad) && policy.maxRelativeMad > 0 && policy.maxRelativeMad < 1)
  return config
}

export function targets(config) {
  return config.targets.flatMap(adapter => {
    const vessel = adapters[adapter].family === 'vessel'
    const target = { adapter, id: adapter, role: vessel ? 'candidate' : 'peer' }
    return vessel ? [target, { adapter, id: 'reference-' + adapter, role: 'reference' }] : [target]
  })
}

// Seeded, mirrored pairs of rounds. Each target runs as often early as late.
// Within each pair invert the entire order, including the order of the two SDKs.
export function plan(config, profile, seed) {
  validate(config)
  assert(Object.hasOwn(config.profiles, profile), 'Unknown profile')
  const { rounds, workloads } = config.profiles[profile]
  const rows = []
  for (let r = 0; r < rounds; r++) {
    const key = seed + '/' + Math.floor(r / 2)
    const rank = id => hash(key + '/' + id)
    const order = items => [...items].sort((a,b) => rank(a) < rank(b) ? -1 : 1)
    const groups = order(config.targets).flatMap(adapter => {
      const pair = targets(config).filter(t => t.adapter === adapter)
      return parseInt(rank('order/' + adapter)[0], 16) % 2 ? pair.reverse() : pair
    })
    const lanes = order(workloads)
    if (r % 2) { groups.reverse(); lanes.reverse() }
    for (const workload of lanes) {
      groups.forEach((target, i) => rows.push({ round: r + 1, workload, position: i + 1, ...target }))
    }
  }
  return rows
}
