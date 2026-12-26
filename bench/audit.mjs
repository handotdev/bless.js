import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { gunzipSync } from "node:zlib"
import { stats, round, timingStats } from "./http.mjs"
import { processCost, summarize, markdown } from "./report.mjs"

// Archived runs and older Node versions have a separate JS supervisor.
// On newer versions the native listener also owns the renderer lifecycle.
export function bloodProcesses(roles) {
  assert.deepEqual(Object.keys(roles).sort(),['listener','renderer','supervisor'])
  assert.ok(Object.values(roles).every(pid => Number.isInteger(pid) && pid > 0))
  assert.notEqual(roles.renderer,roles.supervisor)
  assert.notEqual(roles.renderer,roles.listener)
  return roles.listener === roles.supervisor ? 2 : 3
}

export function checkSamples(row, output, seen) {
  assert.match(row.file, /^samples\/[\w-]+\.json\.gz$/)
  const buffer = readFileSync(join(output, row.file))
  assert.equal(createHash("sha256").update(buffer).digest("hex"), row.sha256, row.file)
  const samples = JSON.parse(gunzipSync(buffer))
  assert.equal(samples.length, row.count)
  const ok = []
  let lastStart = -1
  for (const [i, sample] of samples.entries()) {
    assert.equal(sample.length, row.columns.length)
    const [index, start, ttfb, headers, complete, status, bytes, reused, serial, error] = sample
    assert.equal(index, row.warmup + i)
    assert.ok(start >= lastStart && start >= 0 && start + complete <= row.ms + 0.001)
    lastStart = start
    if (error) continue
    assert.ok(ttfb > 0 && ttfb <= headers && headers <= complete)
    assert.equal(status, 200)
    assert.ok(bytes > 0 && [0, 1].includes(reused))
    if (["static", "wave"].includes(row.workload)) assert.equal(serial, null)
    else if (row.workload === "hit") assert.ok(serial && serial === row.cached)
    else {
      assert.ok(serial && !seen.has(serial), "Duplicate fresh UUID in " + row.file)
      seen.add(serial)
    }
    ok.push(sample)
  }
  if (row.engine !== "next") assert.equal(row.exampleHeaders["x-bless-engine"], row.engine)
  assert.equal(row.failed, row.count - ok.length)
  assert.equal(row.errorRate, row.failed / row.count)
  assert.equal(row.okPerSecond, round(1000 * ok.length / row.ms))
  assert.equal(row.reused, ok.filter(r => r[7]).length)
  for (const [name, i] of [["ttfb", 2], ["headers", 3], ["complete", 4], ["bytes", 6]]) {
    assert.deepEqual(stats(ok.map(s => s[i])), row[name], row.file + " " + name)
  }
  assert.deepEqual(processCost(row), row.cost)
  if (row.phases) assert.deepEqual(timingStats(samples), row.phases)
  assert.ok(row.cost.rssMiB > 0)
  assert.ok(row.cost.stable && row.cost.cpuMs >= 0, "Process tree changed during a block")
  if (row.engine === "blood") assert.ok(row.cost.processes >= 2, "Missing native listener or renderer")
}

export function audit(data, output) {
  const { only, engines, pages, trials, concurrency, workloads, samples, edits } = data.config
  const results = { errors: 0, requests: 0, freshUUIDs: 0, blocks: 0, workingPages: 0, browserLoads: 0, edits: 0 }
  const one = (rows, predicate, name) => {
    const subset = rows.filter(predicate)
    assert.equal(subset.length, 1, "Missing or duplicate " + name)
    return subset[0]
  }
  const production = only.some(s => s !== "dev")
  for (const target of new Set(engines.map(e => e === "next" ? e : "bless"))) {
    assert.equal(data.fixtures[target].pages, pages)
    if (only.includes("build")) {
      const proof = one(data.typeProof, row => row.engine === target, "type check " + target)
      assert.ok(proof.code !== 0 && /null.*not assignable.*string/i.test(proof.log))
      for (let i = 0; i < trials; i++) {
        for (const cold of [true, false]) {
          const row = one(data.builds, row => row.engine === target && row.index === i && row.cold === cold, "build")
          assert.ok(row.code === 0 && row.ms > 0)
        }
      }
    }
  }
  const seen = new Set()
  const appearance = new Map()
  for (const engine of engines) {
    if (production) {
      const check = one(data.checks, r => r.engine === engine, "page preflight")
      assert.ok(check.verified && check.pages === pages && check.requests === pages + 7)
      results.workingPages += pages
    }
    for (let i = 0; i < trials; i++) {
      const sameTrial = row => row.engine === engine && row.index === i
      if (only.includes("dev")) {
        const dev = one(data.dev, sameTrial, "development launch")
        assert.ok(dev.interactiveMs > dev.readyMs && dev.verifiedMs > dev.readyMs)
        assert.ok(dev.editsMs.length === edits && dev.editsMs.every(ms => ms > 0))
        results.edits += edits
      }
      if (only.includes("browser") || (i === 0 && only.includes("http"))) {
        for (const slug of ["blue-hour", "index"]) {
          const browser = one(data.browser, row => sameTrial(row) && row.slug === slug, "browser load")
          assert.ok(browser.initial.jsGzip > 0 && browser.navMs > 0)
          if (appearance.has(slug)) assert.deepEqual(browser.textAndStyle, appearance.get(slug))
          else appearance.set(slug, browser.textAndStyle)
          for (const capture of [browser.initial, browser.navigation]) {
            const sum = capture.resources.filter(r => r.script).reduce((n, r) => n + r.gzip, 0)
            assert.equal(sum, capture.jsGzip)
            assert.ok(capture.resources.every(r => r.encoding === "identity"))
          }
          results.browserLoads++
        }
      }
      if (only.includes("http")) {
        for (const c of concurrency) for (const w of workloads) {
          const row = one(data.http, r => sameTrial(r) && r.concurrency === c && r.workload === w, "HTTP block")
          assert.equal(row.count, samples)
          if (data.format >= 2) {
            const {roles} = one(data.servers,sameTrial,"server process tree")
            if (engine==='blood') {
              assert.ok(row.cost.processes >= bloodProcesses(roles))
            } else assert.ok(roles.main)
            for(const id of Object.values(roles)) for(const block of [row.before,row.after])
              assert.ok(block.processes.some(p=>p[0]===id),"Missing a required server process in "+row.file)
          }
          checkSamples(row, output, seen)
          results.errors += row.failed
          results.requests += row.count
          results.blocks++
        }
      }
    }
  }
  results.freshUUIDs = seen.size
  assert.equal(results.blocks, data.http.length)
  return results
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const output = resolve(process.argv[2] || dirname(fileURLToPath(import.meta.url)))
  const read = file => readFileSync(join(output, file), "utf8")
  const data = JSON.parse(read("run.json"))
  const result = audit(data, output)
  assert.deepEqual(result, data.audit)
  assert.deepEqual(summarize(data), JSON.parse(read("summary.json")))
  assert.equal(markdown(data), read("SUMMARY.md"))
  console.log("Recomputed raw samples, summaries and report", result)
}
