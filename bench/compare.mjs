// Read-only arithmetic for BENCHMARKS.md. This never runs a server or edits a report.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve, join } from "node:path"
import { fileURLToPath } from "node:url"
import { audit } from "./audit.mjs"
import { summarize } from "./report.mjs"

function load(path) {
  const dir = resolve(path)
  const data = JSON.parse(readFileSync(join(dir, "run.json"), "utf8"))
  assert.equal(data.status, "checked", "Use a checked benchmark directory")
  assert.deepEqual(audit(data, dir), data.audit)
  assert.equal(data.audit.errors, 0, "Do not compare a run with errors")
  const summary = summarize(data)
  assert.deepEqual(summary, JSON.parse(readFileSync(join(dir, "summary.json"), "utf8")))
  return { ...data, summary }
}

export function compatible(first, second) {
  for (const key of ["cpu", "cores", "arch", "os", "release", "node", "power", "memory"]) {
    assert.equal(first.host[key], second.host[key], "Host changed: " + key)
  }
  for (const key of ["pages", "samples", "trials", "timeout", "warmup", "concurrency", "workloads", "engines"]) {
    assert.deepEqual(first.config[key], second.config[key], "Collection settings changed: " + key)
  }
  assert.deepEqual(first.fixtures, second.fixtures, "Fixture changed")
  for (const key of ["react", "react-dom", "typescript", "next", "bundledReact"]) {
    assert.equal(first.host.versions[key], second.host.versions[key], "Dependency changed: " + key)
  }
  const files = new Set([...Object.keys(first.host.hashes), ...Object.keys(second.host.hashes)])
  const changed = [...files].filter(file => first.host.hashes[file] !== second.host.hashes[file])
  for (const file of changed) {
    if (/^bench\/(http\.mjs|system\.mjs|run\.mjs|options\.mjs|fixture\.mjs|meter\.c|next\/|bless\/|shared\/)/.test(file)) {
      throw new Error("Measurement code or control changed: " + file)
    }
  }
  return changed.sort()
}

export function delta(first, second) {
  if (!Number.isFinite(first) || !Number.isFinite(second) || !first) return "—"
  const difference = (second / first - 1) * 100
  return (difference > 0 ? "+" : "") + difference.toFixed(2) + "%"
}
const show = n => Number.isFinite(n) ? n.toFixed(3) : "—"
const overlaps = (a, b) => a.max >= b.min && b.max >= a.min
const find = (list, engine, workload, c) => list.find(row =>
  row.engine === engine && row.workload === workload && row.concurrency === c)

function lines(first, second, reference, candidate) {
  const result = []
  for (const row of first.summary.http.filter(r => r.engine === reference)) {
    const other = find(second.summary.http, candidate, row.workload, row.concurrency)
    if (!other) continue
    const a = row.ttfb.p95, b = other.ttfb.p95
    const left = row.complete.p95, right = other.complete.p95
    let wins = 0
    for (let i = 0; i < row.trials; ++i) {
      const before = find(first.http.filter(r => r.index === i), reference, row.workload, row.concurrency)
      const after = find(second.http.filter(r => r.index === i), candidate, row.workload, row.concurrency)
      if (after.ttfb.p95 < before.ttfb.p95) wins++
    }
    result.push([row.workload, row.concurrency, show(a.median), show(b.median), delta(a.median, b.median),
      delta(left.median, right.median), delta(row.throughput.median, other.throughput.median),
      wins + "/" + row.trials, overlaps(a, b) ? "yes" : "no"])
  }
  return result
}

function table(title, rows) {
  if (!rows.length) return
  console.log("\n## " + title + "\n")
  console.log("| Work | Clients | Base p95 ms | Candidate p95 ms | TTFB Δ | End p95 Δ | OK/s Δ | Lower p95 trials | Ranges overlap |")
  console.log("| --- | --- | --- | --- | --- | --- | --- | --- | --- |")
  for (const row of rows) console.log("| " + row.join(" | ") + " |")
}

function run([base, changed]) {
  if (!base) throw new Error("Supply one run directory or two directories in baseline, candidate order.")
  const first = load(base)
  const second = changed ? load(changed) : first
  const files = changed ? compatible(first, second) : []
  console.log("# " + (changed ? first.label + " → " + second.label : first.label))
  console.log("\nRelative change uses the median of within-trial statistics. Negative latency and positive throughput favor the candidate. Trial counts and observed ranges are descriptive.")
  if ([first, second].some(d => d.config.trials < 5 || d.config.samples < 1000)) {
    console.log("\n**Exploratory.** Fewer than five trials or fewer than 1,000 requests per block.")
  }
  if (changed) {
    console.log("\nChanged files in the recorded source inventory include " + (files.join(", ") || "none") + ".")
    for (const name of first.config.engines) table(name + " · candidate vs baseline", lines(first, second, name, name))
  } else {
    for (const [reference, candidate] of [["node", "blood"], ["next", "blood"], ["next", "node"]]) {
      table(candidate + " vs " + reference, lines(first, first, reference, candidate))
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) run(process.argv.slice(2))
