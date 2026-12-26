// Check the public conclusions from just the downloadable anonymous measurements.
// Each application and driver pair contributes one observation to the decision.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { createHash } from "node:crypto"

function median(ns) {
  const sorted = ns.toSorted((a, b) => a - b)
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
}
function close(a, b, tol = 1e-6) {
  assert.ok(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol, "Expected " + a + " near " + b)
}
function chance(n, k, p) {
  if (k < 0) return 0
  let total = 0
  let choose = 1
  for (let j = 0; j <= k; ++j) {
    total += choose * p ** j * (1 - p) ** (n - j)
    choose *= (n - j) / (j + 1)
  }
  return total
}
function range(n) {
  return Array.from({ length: n }, (_, index) => index + 1)
}
// The trace stores one hundred ticks per microsecond. Compare the unrounded
// middle ratios exactly so a tie at 0% or 10% never becomes a pass.
function clears(samples, margin) {
  function ticks(us) {
    const value = Math.round(100 * us)
    assert.ok(Number.isSafeInteger(value) && value > 0 && value / 100 === us)
    return BigInt(value)
  }
  const fractions = samples.map(([now, other]) => {
    const den = ticks(other)
    return [(100n - BigInt(margin)) * den - 100n * ticks(now), den]
  })
  fractions.sort(([a,b], [c,d]) => Number(a*d - b*c))
  const [a,b] = fractions[Math.floor((samples.length - 1) / 2)]
  const [c,d] = fractions[Math.floor(samples.length / 2)]
  return a*d + b*c > 0n
}
function checkRows(data, id, arms, rounds, warmup, seconds) {
  const summary = data.summary[id]
  assert.deepEqual([summary.rounds, summary.warmupSeconds, summary.seconds], [rounds, warmup, seconds])
  const records = data.blocks[id].map(row => {
    assert.equal(row.length, data.columns.length)
    const r = Object.fromEntries(data.columns.map((key, i) => [key, row[i]]))
    assert.equal(r.scheduled, r.validated)
    assert.equal(r.invalid + r.errors, 0)
    assert.ok(r.scheduled > 0 && r.warmupCount > 0 && r.valid_per_second > 0)
    assert.ok(r.p50_us > 0 && r.p50_us <= r.p95_us && r.p95_us <= r.p99_us)
    assert.ok(r.pair >= 1 && r.pair <= 30 && arms.includes(r.server))
    for (const [field, value] of Object.entries(r)) {
      if (field !== "server" && field !== "flags") assert.ok(value == null || Number.isFinite(value), field)
    }
    assert.ok(r.first_window_us > 0 && r.last_window_us > 0)
    for (const key of ["scheduled", "validated", "reused", "oom_kills", "app_network_faults", "driver_network_faults"]) {
      assert.ok(Number.isSafeInteger(r[key]) && r[key] >= 0, key)
    }
    assert.ok(r.reused <= r.scheduled)
    for (const key of ["worker_cpu_pct", "peak_lag_ms", "app_steal_pct", "driver_steal_pct", "throttle_us"]) {
      assert.ok(Number.isFinite(r[key]) && r[key] >= 0, key)
    }
    const drift = 100 * (r.last_window_us / r.first_window_us - 1)
    close(drift, r.drift_pct, 1e-8)
    const flags = []
    if (r.worker_cpu_pct >= 70) flags.push("driver-cpu")
    if (r.peak_lag_ms >= 10) flags.push("start-lag")
    if (r.reused < r.scheduled * .99) flags.push("socket-reuse")
    if (Math.abs(drift) > 20) flags.push("within-block-drift")
    if (r.invalid || r.errors) flags.push("request-failure")
    if (r.oom_kills || r.throttle_us > 0) flags.push("container-pressure")
    for (const role of ["app", "driver"]) {
      if (r[role + "_steal_pct"] > 5) flags.push(role + "-steal")
      if (r[role + "_network_faults"] > 0) flags.push(role + "-network")
    }
    assert.deepEqual(r.flags, flags)
    return r
  })
  assert.equal(records.length, summary.pairs * arms.length * rounds)
  assert.equal(records.reduce((n, r) => n + r.scheduled, 0), summary.requests)
  assert.equal(summary.errors, 0)
  const warnings = records.filter(r => r.flags.length)
  assert.equal(new Set(warnings.map(r => r.pair)).size, summary.flaggedPairs)
  const counts = {}
  for (const { flags } of warnings) for (const flag of flags) counts[flag] = (counts[flag] || 0) + 1
  assert.deepEqual(counts, summary.flags)
  const seen = new Set(records.map(r => r.pair))
  assert.equal(seen.size, summary.pairs)
  const byPair = new Map()
  for (const pair of seen) {
    const all = records.filter(r => r.pair === pair)
    assert.equal(all.length, arms.length * rounds)
    for (const round of range(rounds)) {
      const run = all.filter(r => r.round === round)
      assert.deepEqual(run.map(r => r.server).sort(), arms.toSorted())
      assert.deepEqual(run.map(r => r.position).sort(), range(arms.length))
    }
    for (const arm of arms) {
      const server = all.filter(r => r.server === arm).sort((a, b) => a.round - b.round)
      for (const place of range(arms.length)) {
        assert.equal(server.filter(r => r.position === place).length, rounds / arms.length)
      }
      byPair.set(pair + "/" + arm, server)
    }
  }
  const groups = {
    all: "All pairs", arm64: "All ARM64", x64: "All x64", A: "All AWS", B: "All Google Cloud",
    "A-arm64": "AWS · ARM64", "A-x64": "AWS · x64", "B-arm64": "Google Cloud · ARM64", "B-x64": "Google Cloud · x64"
  }
  const select = key => data.pairs.filter(p => seen.has(p.pair) &&
    (key === "all" || p.cell === key || p.cell.split("-").includes(key)))
  assert.deepEqual(summary.cells.map(cell => cell.key), Object.keys(groups).filter(key => select(key).length))
  for (const cell of summary.cells) {
    const pairs = select(cell.key)
    assert.equal(cell.label, groups[cell.key])
    assert.equal(cell.pairs, pairs.length)
    const flagged = warnings.filter(r => pairs.some(p => r.pair === p.pair))
    assert.equal(cell.flaggedBlocks, flagged.length)
    assert.equal(cell.flaggedPairs, new Set(flagged.map(r => r.pair)).size)
    assert.deepEqual(cell.servers.map(s => s.id), arms)
    for (const row of cell.servers) {
      const samples = pairs.map(p => byPair.get(p.pair + "/" + row.id))
      const center = key => median(samples.map(rs => median(rs.map(r => r[key]))))
      for (const key of ["p50", "p95", "p99", "ttfb"]) close(row[key], center(key + "_us") / 1000)
      close(row.rate, center("valid_per_second"), 0.001)
    }
    const count = id === "registered" ? 2 : 1
    const comparisons = arms.slice(0, count).flatMap(current =>
      arms.slice(count).map(other => ({ current, other })))
    assert.equal(cell.changes.length, comparisons.length)
    for (const [i, { current, other }] of comparisons.entries()) {
      const change = cell.changes[i]
      assert.deepEqual([change.current, change.other], [current, other])
      const pairsOfTimes = pairs.map(p => {
        const a = byPair.get(p.pair + "/" + current)
        const b = byPair.get(p.pair + "/" + other)
        return a.map((r, j) => [r.p50_us, b[j].p50_us])
      })
      const effects = pairsOfTimes.map(pair => median(pair.map(([a, b]) => (b - a) * 100 / b))).sort((a, b) => a - b)
      const savings = pairsOfTimes.map(pair => median(pair.map(([a, b]) => (b - a) / 1000)))
      close(change.pct, median(effects))
      close(change.ms, median(savings))
      assert.equal(change.improved, pairsOfTimes.filter(pair => clears(pair, 0)).length)
      const trim = effects.length === 30 ? 7 : 0
      close(change.lower, effects[trim])
      close(change.upper, effects[effects.length - 1 - trim])
    }
  }
  return byPair
}
// Check every observed arm, machine class, round and position against the
// original order files. No identifiers for the underlying instances are needed.
function verifySchedule(data, panel, rows, names) {
  const { scheduleSHA256 } = data.plan
  if (data.summary[panel].pairs !== 30) {
    assert.notEqual(panel, "registered")
    return
  }
  const schedule = {}
  const csv = ["unit,cell,day,round,position,server,machine_id,driver_id,manifest_id,trace_id,scheduled,errors,invalid,p50_us"]
  for (const { pair, cell } of data.pairs) {
    const unit = "H" + String(pair).padStart(2, "0")
    schedule[unit] = []
    for (const round of range(data.summary[panel].rounds)) {
      const order = Object.keys(names).map(server => rows.get(pair + "/" + server)[round - 1]).sort((a,b) => a.position - b.position)
      schedule[unit].push(order.map(r => names[r.server]))
      if (panel === "registered") for (const row of order) {
        csv.push([unit,cell,Math.ceil(round / 6),round,row.position,names[row.server]].join(",") + ",".repeat(8))
      }
    }
  }
  const bytes = panel === "registered" ? csv.join("\r\n") + "\r\n" : JSON.stringify(schedule, null, 2) + "\n"
  assert.equal(createHash("sha256").update(bytes).digest("hex"), scheduleSHA256[panel], panel + " schedule differs")
}
export function verifyCloud(data, report) {
  const { registered } = data.summary
  assert.deepEqual(data.summary, report.cloud)
  assert.equal(data.summary.version, report.frameworks.vessel.version)
  assert.equal(data.summary.clients, 32)
  assert.deepEqual(data.columns, [
    "pair","server","round","position","warmupCount","scheduled","validated","invalid","errors","ttfb_us","p50_us",
    "p95_us","p99_us","valid_per_second","bytes","reused","worker_cpu_pct","peak_lag_ms","drift_pct","app_steal_pct",
    "driver_steal_pct","throttle_us","oom_kills","first_window_us","last_window_us","app_network_faults","driver_network_faults","flags"
  ])
  assert.equal(data.registrationSHA256, "53292da5bf780cb329a5bcfb8026e95ae43e1690b6498b024e8dd6acb2d65a0f")
  assert.equal(data.plan.lockedUTC, "2026-12-25T10:05:44.558Z")
  assert.equal(data.plan.allocationSeed, 4719437)
  assert.deepEqual(data.plan.settings, { clients: 32, workers: 4, warmupMs: 30000, durationMs: 60000, timeoutMs: 10000 })
  assert.equal(data.plan.protocolSHA256, "986402299d9c422e96d7be07daafe84b801784dd343df3168b03963d0c85941e")
  assert.equal(data.plan.protocolAndScheduleDigest, "c764af10d4f3cf582e0016b40fa93dbad129584045af6c6d04f1a13149426e09")
  assert.equal(data.plan.harnessSHA256, "e503460a01a178ee84d8f983792b9ac7a98656092aab5c2358c98982d9615f92")
  assert.equal(data.plan.fixturesSHA256, "5065ce68a4c1da83e299aefe99d47c9e0557e34a1ada20bf0e745ab8e9ff4e74")
  assert.deepEqual(data.plan.scheduleSHA256, {
    registered: "2987b69bbc1c986c290088c52ce396ce520d946cebb09f347a5afd4c69bdc9f8",
    expanded: "46e89342e61bfa5b983ea50128736abbc0bca96df1cb58be9318b8585a06f69a",
    defaultPair: "f832b57effd51b5f3408e9afaf1032e3efd1c610cf3c9156a33cd340a2756172"
  })
  assert.deepEqual([registered.pairs, registered.margin, registered.threshold], [30, 10, 21])
  assert.deepEqual(data.pairs.map(x => x.pair), range(30))
  for (const [cell, size] of Object.entries({ "A-arm64": 9, "A-x64": 8, "B-arm64": 7, "B-x64": 6 })) {
    assert.equal(data.pairs.filter(p => p.cell === cell).length, size)
    assert.equal(data.cells[cell].pairs, size)
  }
  const peers = ["next", "pages", "start", "router-node"]
  const arms = ["vessel", "default", ...peers]
  const primary = checkRows(data, "registered", arms, 12, 30, 60)
  assert.equal(primary.size, 30 * arms.length)
  const expanded = checkRows(data, "expanded", ["vessel","prior","astro","svelte","nuxt","vite"], 6, 5, 10)
  const release = checkRows(data, "defaultPair", ["default","prior"], 4, 5, 10)
  verifySchedule(data, "registered", primary, {
    vessel: "standalone", default: "default", next: "next-app", pages: "next-pages", start: "start", "router-node": "router-node"
  })
  verifySchedule(data, "expanded", expanded, {
    vessel: "standalone", prior: "prior", astro: "astro", svelte: "svelte", nuxt: "nuxt", vite: "vite"
  })
  verifySchedule(data, "defaultPair", release, { default: "vessel", prior: "prior" })
  let wins = 0
  let clean = 0
  let warnings = 0
  const postHoc = {
    omittedRounds: 0, omitPasses: 0, endpointPasses: 0,
    flagsByCell: Object.fromEntries(Object.keys(data.cells).map(id => [id, 0])),
    flagsByServer: Object.fromEntries(arms.map(id => [id, 0])),
  }
  for (const p of data.pairs) {
    const values = id => primary.get(p.pair + "/" + id)
    const current = values("vessel")
    // Each six-round boot balances every server across all six positions.
    for (const id of arms) {
      for (const offset of [0, 6]) {
        assert.deepEqual(values(id).slice(offset, offset + 6).map(x => x.position).sort(), range(6))
      }
    }
    const decisions = peers.map(id => {
      const diffs = values(id).map((other, i) => 100 * (1 - current[i].p50_us / other.p50_us))
      const outcome = median(diffs)
      close(p.pairedPct[id], outcome)
      return clears(values(id).map((other, i) => [current[i].p50_us, other.p50_us]), 10)
    })
    // Exploratory checks preserve matching. Neither changes the registered decision.
    const affected = arms.flatMap(values).filter(r => r.flags.length > 0)
    const omitted = new Set(affected.map(r => r.round))
    assert.ok(omitted.size < current.length)
    postHoc.omittedRounds += omitted.size
    postHoc.flagsByCell[p.cell] += affected.length
    for (const r of affected) postHoc.flagsByServer[r.server]++
    const omit = peers.map(id => clears(values(id).flatMap((other, i) =>
      omitted.has(other.round) ? [] : [[current[i].p50_us, other.p50_us]]
    ), 10))
    const endpoints = peers.map(id => clears(values(id).map((other, i) => [
      Math.max(current[i].first_window_us, current[i].last_window_us),
      Math.min(other.first_window_us, other.last_window_us),
    ]), 10))
    if (omit.every(Boolean)) postHoc.omitPasses++
    if (endpoints.every(Boolean)) postHoc.endpointPasses++
    const flags = affected.length
    warnings += flags
    assert.equal(p.flagged, flags > 0)
    assert.equal(p.passed, decisions.every(Boolean))
    if (p.passed) wins++
    if (p.passed && !flags) clean++
  }
  assert.deepEqual(registered.postHoc, postHoc)
  assert.equal(registered.flaggedBlocks, warnings)
  assert.equal(registered.passed, wins)
  assert.equal(registered.cleanPasses, clean)
  assert.equal(registered.decision, wins >= 21 ? "met" : "not met")
  const p = Math.min(1, 2 * chance(30, Math.min(wins, 30 - wins), 0.5))
  close(p, registered.exactP, 1e-12)
  const [lo, hi] = registered.interval
  if (wins > 0) close(chance(30, wins - 1, lo), 0.975)
  else assert.equal(lo, 0)
  if (wins < 30) close(chance(30, wins, hi), 0.025)
  else assert.equal(hi, 1)
  return {
    passed: wins, total: data.pairs.length, threshold: registered.threshold, decision: registered.decision,
    flaggedPairs: registered.flaggedPairs, treatingWarningsAsFailures: clean, postHoc,
    exactTwoSidedP: p, interval95: [lo, hi],
    blocks: Object.fromEntries(["registered", "expanded", "defaultPair"].map(k => [k, data.blocks[k].length]))
  }
}


// Recompute the browser headline from the individual HTTP script lengths.
export function verifyDelivery(delivery, version) {
  const packages = delivery.packages
  const current = packages.at(-1)
  assert.equal(current.version, version)
  assert.equal(delivery.runs.length, 2)
  const scripts = {}, reads = []
  for (const sample of delivery.runs) {
    assert.equal(sample.sdk.version, version)
    assert.equal(sample.sdk.integrity, current.integrity)
    assert.equal(sample.wire.length, 48)
    assert.equal(sample.http.length, 64)
    const ids = ["next", "node", "blood", "standalone"]
    for (const variant of ["form", "control"]) {
      for (const id of ids) {
        for (const enabled of [true, false]) {
          const cases = sample.wire.filter(x =>
            x.variant === variant && x.engine === id && x.javaScriptEnabled === enabled)
          assert.deepEqual(cases.map(x => x.i).sort(), [0, 1, 2])
          for (const r of cases) {
            assert.deepEqual(r.visits, ["GET 200", "POST 303", "GET 200", "POST 303", "GET 200"])
            assert.ok(r.htmlBytes > 0 && (enabled ? r.encodedHTML > 0 : r.encodedHTML === null))
            if (!enabled) {
              assert.equal(r.jsBytes, null)
              continue
            }
            const value = r.js.reduce((n, script) => n + script.bytes, 0)
            assert.equal(value, r.jsBytes)
            const key = (id === "next" ? "next" : "vessel") + "/" + variant
            scripts[key] ??= value
            assert.equal(value, scripts[key], "Inconsistent JavaScript delivery")
          }
        }
      }
    }
    const rates = {}
    for (const id of ids) {
      for (const clients of [1, 16]) {
        const blocks = sample.http.filter(r => r.engine === id && r.clients === clients)
        assert.deepEqual(blocks.map(r => r.i).sort(), range(8).map(i => i - 1))
        for (const row of blocks) {
          assert.equal(row.n, 1536)
          assert.ok(0 < row.p50 && row.p50 <= row.p95 && row.p95 <= row.p99)
          close(row.n * 1000 / row.ms, row.perSecond, 1e-5)
        }
        rates[id + "/" + clients] = Math.round(median(blocks.map(r => r.perSecond)))
      }
    }
    reads.push(rates)
  }
  return { npmBytes: current.compressed, scriptBytes: scripts, readsPerSecond: reads }
}

export function verifyLocal(report) {
  const { frameworks, studies, metrics, observations, headline } = report
  const version = frameworks.vessel.version
  const names = new Set()
  for (const group of studies) {
    const slug = group.key + "/" + group.clients
    assert.ok(!names.has(slug))
    names.add(slug)
    assert.equal(group.vesselVersion, version)
    assert.ok([12, 16].includes(group.rounds))
    assert.ok(group.series.length >= 2)
    assert.equal(new Set(group.series.map(s => s.id)).size, group.series.length)
    for (const row of group.series) {
      assert.ok(frameworks[row.id])
      for (const key of ["rate", "median", "first", "end", "tail", "cpu", "rss"]) {
        assert.equal(row[key].length, group.rounds)
        assert.ok(row[key].every(n => Number.isFinite(n) && n >= 0), "Invalid " + key)
      }
      assert.ok(row.median.every((n, i) => n > 0 && n <= row.end[i] && row.end[i] <= row.tail[i]))
    }
  }
  assert.equal(names.size, 21)
  const study = id => studies.find(s => s.key === id && s.clients === 32).series
  const slots = {
    latency: ["linux", "median"], cpu: ["linux", "cpu"], memory: ["linux", "rss"],
    median: ["ssr", "median"], rss: ["ssr", "rss"]
  }
  assert.equal(new Set(metrics.map(m => m.key)).size, 15)
  for (const metric of metrics) {
    const source = slots[metric.key]
    const series = source
      ? Object.fromEntries(study(source[0]).map(row => [row.id, row[source[1]]]))
      : observations[metric.key]
    assert.deepEqual(metric.values.map(x => x.id), Object.keys(series))
    for (const row of metric.values) {
      const values = series[row.id]
      assert.equal(values.length, 12)
      assert.ok(values.every(n => Number.isFinite(n) && n > 0))
      close(row.value, median(values), 0.0000051)
    }
  }
  const server = Object.fromEntries(study("linux").map(row => [row.id, row]))
  const percent = column => 100 * (1 - median(server.vessel[column]) / median(server.next[column]))
  close(headline.median, median(server.vessel.median))
  close(headline.reduction, percent("median"), 0.0000051)
  close(headline.cpuReduction, percent("cpu"), 0.0000051)
  close(headline.memoryReduction, percent("rss"), 0.0000051)
  assert.equal(headline.wins, server.vessel.median.filter((n, i) => n < server.next.median[i]).length)
  const release = report.releaseChecks
  const systems = ["linux-blood", "linux-node", "mac-blood", "mac-node"]
  assert.deepEqual(release.paths.map(g => g.id), ["", "-gzip", "-cache", "-load"].flatMap(t => systems.map(s => s + t)))
  for (const batch of release.paths) {
    const cache = batch.id.endsWith("-cache")
    assert.equal(batch.rows.length, cache ? 4 : 12)
    if (batch.id.endsWith("-load")) {
      assert.deepEqual(batch.rows.map(r => r.id),
        ["catalog", "opaque"].flatMap(style => [4,16,24,32,48,64].map(c => style + "-c" + c)))
      for (const r of batch.rows) assert.deepEqual([r.clients, r.warmup, r.count], [Number(r.id.split("-c")[1]), 384, 3072])
    }
    if (cache) assert.deepEqual(batch.rows.map(r => r.id), ['keys32', 'keys224', 'keys512', 'skew512'])
    for (const r of batch.rows) {
      assert.equal(r.current.version, version)
      assert.equal(r.prior.version, release.starter.at(-2).version)
      for (const arm of [r.prior, r.current]) {
        if (cache) {
          assert.deepEqual([r.clients, r.warmup, r.count], [32, 512, 2560])
          assert.equal(arm.hits.length, 12)
          assert.ok(arm.hits.every(n => Number.isInteger(n) && n >= 0 && n <= r.count))
        }
        assert.equal(arm.p50.length, 12)
        assert.ok(arm.p50.every((v, i) => v > 0 && v <= arm.p95[i] && arm.p95[i] <= arm.p99[i] && arm.cpu[i] > 0))
      }
      const effects = r.current.p50.map((v, i) => 100 * (1 - v / r.prior.p50[i]))
      assert.equal(r.wins, effects.filter(n => n > 0).length)
      close(r.paired, median(effects))
    }
  }
  assert.deepEqual(release.exports.map(r => r.id), ['previous', 'default', 'parallel8', 'parallel16'])
  for (const [i, row] of release.exports.entries()) {
    assert.equal(row.version, i ? version : release.starter.at(-2).version)
    assert.equal(row.pages, 257)
    assert.equal(row.concurrency, [1, 1, 8, 16][i])
    for (const times of [row.immediate, row.delayed]) {
      assert.equal(times.length, 12)
      assert.ok(times.every(t => Number.isFinite(t) && t > 0))
    }
    assert.ok(row.bytes > 0)
    if (i > 1) assert.equal(row.bytes, release.exports[1].bytes)
  }
  const checks = release.compatibility
  assert.equal(checks.length, 41)
  for (const { version } of release.starter) {
    const trials = checks.filter(t => t.version === version)
    assert.equal(new Set(trials.map(t => t.integrity)).size, 1)
    assert.match(trials[0].integrity, /^sha512-/)
    for (const node of ['v22.18.0', 'v22.24.0', 'v24.5.0', 'v24.24.0', 'v26.15.1']) {
      const pair = trials.filter(t => t.node === node && t.mode === 'create --no-install')
      assert.deepEqual(pair.map(t => t.directory).sort(), ['absent', 'empty'])
      const failed = node === 'v24.24.0' || node === 'v26.15.1'
      for (const t of pair) {
        assert.equal(t.exit, Number(failed))
        assert.equal(t.result, failed ? 'EEXIST' : 'ok')
      }
    }
  }
  const npx = checks.filter(t => t.mode === 'npx with npm 11.21.3')
  assert.equal(npx.length, 1)
  assert.equal(npx[0].version, version)
  assert.equal(npx[0].node, 'v26.15.1')
  assert.equal(npx[0].result, 'EEXIST')
  assert.equal(npx[0].exit, 1)
  const starter = release.starter.at(-1)
  assert.equal(starter.version, version)
  assert.equal(starter.total_bytes.length, 12)
  assert.deepEqual(starter.total_bytes, starter.install_bytes.map((n, i) => n + starter.runtime_bytes[i]))
  const details = report.sizes.find(v => v.id === "blue-hour").rows
  for (const size of details) close(size.values[0], median(observations.js[size.id]) * 1000)
  return {
    release: version, studies: names.size, landingCharts: metrics.length,
    linuxMedianMs: Object.fromEntries(Object.entries(server).map(([k, r]) => [k, median(r.median)])),
    p50ReductionVsNextAppPct: percent("median"), roundsFaster: headline.wins,
    firstBuildArchiveBytes: median(starter.total_bytes)
  }
}

export function verifyPublic(report, delivery, blocks) {
  assert.equal(delivery.date, report.date)
  return {
    catalog: verifyLocal(report),
    personalized: verifyDelivery(delivery, report.frameworks.vessel.version),
    cloud: verifyCloud(blocks, report)
  }
}

// Standalone. Put all three downloads in one directory. No network or npm install needed.
if (import.meta.main) {
  const directory = process.argv[2] ?? "examples/docs/public"
  const read = file => JSON.parse(readFileSync(join(directory, file), "utf8"))
  const summary = verifyPublic(read("benchmarks.json"), read("delivery.json"), read("benchmark-cloud.json"))
  console.log(JSON.stringify(summary, null, 2))
}
