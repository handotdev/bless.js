// Recompute each native summary from the archived samples, without depending
// on a running compiler, benchmark fixture or native executable.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'

const directory = fileURLToPath(new URL('../../evidence/first/native/experiments/', import.meta.url))
const round = n => Number(n.toFixed(5))
const median = nums => {
  const ordered = [...nums].sort((a, b) => a - b)
  const i = Math.floor(ordered.length / 2)
  return round(ordered.length % 2 ? ordered[i] : (ordered[i - 1] + ordered[i]) / 2)
}
const quantile = (nums, q) => nums.sort((a, b) => a - b)[Math.ceil(nums.length * q) - 1]
let total = 0
const labels = readdirSync(directory).filter(name => name.endsWith('.json'))
assert.ok(labels.length > 0)
for (const file of labels) {
  const report = JSON.parse(readFileSync(join(directory, file)))
  const trials = JSON.parse(gunzipSync(readFileSync(join(directory, file.replace(/\.json$/, '.trials.json.gz')))))
  assert.equal(trials.length, 2 * report.rounds * report.cases.length * report.loads.length)
  const seen = new Set()
  for (const t of trials) {
    assert.equal(t.engine, 'blood')
    assert.equal(t.exampleHeaders['x-bless-engine'], 'blood')
    assert.equal(t.failed, 0)
    assert.equal(t.samples.length, report.count)
    assert.equal(t.warmup, report.warmup)
    for (const row of t.samples) {
      assert.equal(row[5], 200)
      assert.equal(row[9], null)
      assert.ok(row[2] > 0 && row[2] <= row[3] && row[3] <= row[4])
      if (t.workload === 'ssr') {
        assert.equal(t.exampleHeaders['x-bless-cache'], 'fresh')
        assert.match(row[8], /^[0-9a-f-]{36}$/)
        assert.ok(!seen.has(row[8]))
        seen.add(row[8])
      } else assert.equal(row[6], t.workload === 'static' ? 283 : 10121)
      total++
    }
    for (const [key, col] of [['ttfb', 2], ['complete', 4]]) {
      for (const q of [50, 95, 99]) {
        assert.equal(t[key]['p' + q], quantile(t.samples.map(row => row[col]), q / 100))
      }
    }
    assert.equal(t.okPerSecond, round(1000 * t.samples.length / t.ms))
  }
  for (const row of report.aggregates) {
    const pair = trials.filter(t => t.workload === row.workload && t.concurrency === row.concurrency)
    for (const variant of ['baseline', 'candidate']) {
      const values = pair.filter(t => t.variant === variant)
      assert.equal(values.length, report.rounds)
      assert.equal(pair.filter((t, i) => i % 2 === 0 && t.variant === variant).length, report.rounds / 2)
      for (let i = 0; i < values.length; i++) assert.equal(values[i].number, i)
      const summary = row[variant]
      assert.equal(summary.errors, 0)
      assert.equal(summary.n, report.count * report.rounds)
      for (const key of ['p50', 'p95', 'p99']) assert.equal(summary[key + 'Ms'], median(values.map(t => t.ttfb[key])))
      const tails = values.map(t => t.ttfb.p95)
      assert.deepEqual(summary.p95Range, [Math.min(...tails), Math.max(...tails)])
      assert.equal(summary.complete95Ms, median(values.map(t => t.complete.p95)))
      assert.equal(summary.okPerSecond, median(values.map(t => t.okPerSecond)))
      for (const [label, proc] of [['listenerCpuUs', 'listener'], ['workerCpuUs', 'renderer']]) {
        assert.equal(summary[label], median(values.map(t => (t.after[proc][1] - t.before[proc][1]) * 1000 / t.count)))
      }
    }
    assert.equal(row.p95Pct, round(100 * (row.candidate.p95Ms / row.baseline.p95Ms - 1)))
    assert.equal(row.cpuPct, round(100 * (row.candidate.listenerCpuUs / row.baseline.listenerCpuUs - 1)))
  }
}
console.log('Native evidence verified across ' + labels.length + ' runs and ' + total + ' measured responses.')
