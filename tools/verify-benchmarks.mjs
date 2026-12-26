// Check the public conclusions from just the downloadable anonymous measurements.
// Each application and driver pair contributes one observation to the summary.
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
  const slots = id === "defaultPair" ? 2 : 6
  // Verify positions against the original order, including gaps for unpublished configurations.
  const order = data.blocks[id].map(row => row.slice(0, 4))
  assert.equal(createHash("sha256").update(JSON.stringify(order) + "\n").digest("hex"), data.scheduleHashes[id])
  assert.equal(summary.pairs, 30)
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
  assert.equal(records.reduce((n, r) => n + r.warmupCount, 0), summary.warmups)
  const warnings = records.filter(r => r.flags.length)
  assert.equal(new Set(warnings.map(r => r.pair)).size, summary.flaggedPairs)
  assert.equal(summary.flaggedBlocks, warnings.length)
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
      assert.equal(new Set(run.map(r => r.position)).size, arms.length)
      for (const r of run) assert.ok(range(slots).includes(r.position))
    }
    for (const arm of arms) {
      const server = all.filter(r => r.server === arm).sort((a, b) => a.round - b.round)
      for (const place of range(slots)) {
        assert.equal(server.filter(r => r.position === place).length, rounds / slots)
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
    const count = id === "expanded" ? 0 : 1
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
  assert.deepEqual(data.scheduleHashes, {
    registered: "bc4eab874417d0e521fb6f5ac2c6cd7a8b33b8df2f35a4840a44e44fc909463e",
    expanded: "4b91f856c0c98c70c862da453b42106de53f7f0fccdf73d5e37c5374947e64b2",
    defaultPair: "331a71f62dec71250981aca0313d9bbadf91b7dbc6d6336fc825e8ad6a751a89"
  })
  assert.deepEqual(Object.keys(data.blocks), ["registered", "expanded", "defaultPair"])
  assert.ok(!("decision" in registered) && !("passed" in registered))
  for (const [id, info] of Object.entries(data.serverVersions)) {
    if (id !== "prior") assert.deepEqual(info, report.frameworks[id])
  }
  assert.deepEqual(data.pairs.map(x => x.pair), range(30))
  for (const [cell, size] of Object.entries({ "A-arm64": 9, "A-x64": 8, "B-arm64": 7, "B-x64": 6 })) {
    assert.equal(data.pairs.filter(p => p.cell === cell).length, size)
    assert.equal(data.cells[cell].pairs, size)
  }
  const peers = ["next", "pages", "start", "router-node"]
  const arms = ["vessel", ...peers]
  const primary = checkRows(data, "registered", arms, 12, 30, 60)
  checkRows(data, "expanded", ["astro","svelte","nuxt"], 6, 5, 10)
  checkRows(data, "defaultPair", ["vessel","prior"], 4, 5, 10)
  for (const p of data.pairs) {
    const values = id => primary.get(p.pair + "/" + id)
    const current = values("vessel")
    assert.equal(p.flagged, arms.some(id => values(id).some(r => r.flags.length)))
    assert.deepEqual(Object.keys(p.pairedPct), peers)
    for (const peer of peers) {
      const times = values(peer)
      close(p.pairedPct[peer], median(current.map((r, i) => 100 * (1 - r.p50_us / times[i].p50_us))))
    }
  }
  return {
    pairs: registered.pairs, flaggedPairs: registered.flaggedPairs, flaggedBlocks: registered.flaggedBlocks,
    requests: registered.requests, pairedChanges: registered.cells[0].changes,
    blocks: Object.fromEntries(Object.entries(data.blocks).map(([k, v]) => [k, v.length]))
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
    assert.equal(sample.wire.length, 24)
    assert.equal(sample.http.length, 32)
    const ids = ["next", "blood"]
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
  assert.equal(frameworks.vessel.name, "Vessel")
  assert.deepEqual(Object.keys(frameworks).sort(), ["astro","next","nuxt","pages","router","router-node","start","svelte","vessel"])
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
  const systems = ["linux-blood", "mac-blood"]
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
  for (const setup of release.starter) {
    assert.equal(setup.install_bytes.length, 12)
    assert.ok(setup.install_bytes.every(n => Number.isSafeInteger(n) && n > 0))
  }
  const details = report.sizes.find(v => v.id === "blue-hour").rows
  for (const size of details) close(size.values[0], median(observations.js[size.id]) * 1000)
  return {
    release: version, studies: names.size, landingCharts: metrics.length,
    linuxMedianMs: Object.fromEntries(Object.entries(server).map(([k, r]) => [k, median(r.median)])),
    p50ReductionVsNextAppPct: percent("median"), roundsFaster: headline.wins,
    installArchiveBytes: median(starter.install_bytes)
  }
}

// Read only the anonymous local release observations. Do not use these
// observations as extra samples for the registered server comparison.
export function verifyFollowup(data, report, edition = "16") {
  const editions = {
    "16": ["2026-12-25T19:44:18.215Z", 912554, 80085],
    "17": ["2026-12-25T23:35:22.090Z", 882674, 80089],
    "18": ["2026-12-26T02:06:50.551Z", 837453, 80292]
  }
  assert.ok(Object.hasOwn(editions, edition))
  const [published, sdk, generator] = editions[edition]
  assert.equal(data.protocol, "local-alpha" + edition + "-1")
  assert.equal(data.node, "26.15.1")
  assert.equal(data.rounds, 12)
  assert.equal(data.clients, 32)
  assert.equal(data.label, "Apple M4 Pro · macOS ARM64")
  assert.ok(Date.parse(data.first) > Date.parse(published))
  assert.ok(Date.parse(data.lastStart) > Date.parse(data.first))
  const prior = "0.2.0-alpha.15", current = "0.2.0-alpha." + edition
  assert.equal(report.frameworks.vessel.version, prior)
  assert.deepEqual(data.packages.map(p => [p.framework.version,p.framework.size,p.generator.version,p.generator.size]), [
    [prior, 912391, prior, 80085], [current, sdk, current, generator]
  ])
  const pins = {
    "0.2.0-alpha.15": {
      "framework": "sha512-BYi1uYaOXlSz8GZgSmk13f5JkG5owG6t28v32o4p8tc8LVYmB0YPtvD1AIThLyxUZF4lE0O+ziY8RZYRxpShFw==",
      "generator": "sha512-fRMPKC+8BgtjE4LE12xS5sntplIkQ2b6OYdIXljGTlPSl458CUgSmR3Aj9UvZV3NDPIcSf4Ubve0bAotwi+aWw=="
    },
    "0.2.0-alpha.16": {
      "framework": "sha512-jId+NdtPKSXFzjgwsya3ZG6MWRbMm1sucUaEg5Ph3SIvtN127QIvrbBf0M6sfbAnd3kE/Y1OFRat3MvXCN5nlQ==",
      "generator": "sha512-uEx3SbOpQFHVskCOBfR4CyJqAzD+R5nqc8GZzr0ajGGzIZ1rCvlwszQLpd6G9TjuPcEk20fcTybvL6QOl/yOrQ=="
    },
    "0.2.0-alpha.17": {
      "framework": "sha512-DNeqig8IvwK7QrgOWjWafiL9d+G4G2arB5WI/WKshSZ9RKhTHkmqkkNEKrn2M4zHMBXoIfdIM2mwbVwgc9BODg==",
      "generator": "sha512-mBED1n2Sr5taycIC3aarkERraNQdcm3EiI76Ti4H84iJXA1FqcgxcOBNCKb4XI7nsN9BHBJOuJzCxsSomz2J+w=="
    },
    "0.2.0-alpha.18": {
      "framework": "sha512-yjtOs5KG0RaJD9UC8sRAQzlJKI2c2bruL+HicjRXe/eTNlvS2r/r0dukMENFihtfTBUiJ0Om/jX3JLVQtRs4mg==",
      "generator": "sha512-QQsSZy5HlkcN4QbGQVVZSPairgtFkbdjo9faqM8H0TA5HfL4caS5PDsMZV1X9wnnj2tyymef+kvlK6W/QG55UQ=="
    }
  }
  for (const entry of data.packages) {
    for (const key of ["framework","generator"]) assert.equal(entry[key].integrity, pins[entry[key].version][key])
  }
  assert.equal(data.runtimes, undefined)
  const other = ["next","pages","start","router-node","astro","nuxt","svelte"]
  const ids = ["vessel","previous",...other]
  const modes = ["current-blood","prior-blood"]
  assert.deepEqual(Object.keys(data.servers).sort(), [...ids].sort())
  for (const id of ids) {
    const app = data.servers[id]
    assert.match(app.lock,/^[a-f0-9]{64}$/)
    if (other.includes(id)) {
      assert.equal(app.version, report.frameworks[id].version)
    } else {
      assert.equal(app.version, id === "previous" ? prior : current)
      assert.equal(app.name, "Vessel")
    }
  }
  assert.notEqual(data.servers.previous.lock, data.servers.vessel.lock)
  const seen = new Set()
  function panel({ id,name,configurations }, keys, columns) {
    assert.ok(!seen.has(id))
    seen.add(id)
    assert.deepEqual(Object.keys(configurations).sort(), [...keys].sort())
    const slots = keys === modes ? 4 : 12
    const grid = Array.from({length:12},()=>Array(slots).fill(null))
    for (const key of keys) {
      const item = configurations[key]
      assert.equal(item.rounds.length, 12)
      assert.equal(item.position.length, 12)
      for (const [i,r] of item.rounds.entries()) {
        assert.equal(r.length, columns)
        for (const v of r) assert.ok(Number.isFinite(v) && v>0)
        if (columns===6 || keys===modes) assert.ok(r[0]<=r[1] && r[1]<=r[2])
        const pos=item.position[i]
        assert.ok(Number.isInteger(pos) && pos>=1 && pos<=slots)
        assert.equal(grid[i][pos-1],null)
        grid[i][pos-1]=key
      }
    }
    const counts=new Map()
    for (let i=0; i<slots; i++) {
      for (const a of keys) assert.equal(grid.filter(row=>row[i]===a).length,12/slots)
      if(i===0)continue
      for(const row of grid) {
        if (!row[i-1] || !row[i]) continue
        const pair=row[i-1]+"/"+row[i]
        counts.set(pair,(counts.get(pair)||0)+1)
      }
    }
    assert.equal(counts.size,keys.length*(keys.length-1))
    for (const count of counts.values()) assert.equal(count,12/slots)
    return {id,name,columns,rows:keys.map(key=>({
      id:key, metrics:Array.from({length:columns},(_,i)=>{
        const x=configurations[key].rounds.map(t=>t[i])
        return [median(x),Math.min(...x),Math.max(...x)]
      })
    }))}
  }
  const http=["p50 ms","p95 ms","p99 ms","Valid req/s","CPU µs/req","RSS MiB"]
  const expected={html:http,api:http,shop:http,browser:["Page JS kB","HTML kB","Cold click ms"],warm:["First click ms","FCP ms"],build:["Seconds","Output MB"],edit:["Seconds"],
    "single-html":http,"single-api":http,"single-shop":http,"single-static":http,static:http,wave:http,
    launch:["TCP ready ms","RSS MiB"],index:["Page JS kB","HTML kB","Cold click ms"],repeat:["Seconds"]}
  assert.deepEqual(data.tests.map(t=>t.id),Object.keys(expected))
  const panels=data.tests.map(t=>{
    assert.deepEqual(t.columns,expected[t.id])
    return panel(t,ids,t.columns.length)
  })
  assert.deepEqual(data.listColumns,["p50 ms","p95 ms","p99 ms","CPU µs/req"])
  assert.equal(data.lists.length,12)
  let issued=0
  for(const item of data.lists) {
    assert.equal(item.id,[item.response,item.records,item.encoding].join("-"))
    assert.ok(["html","nav"].includes(item.response))
    assert.ok(["identity","gzip"].includes(item.encoding))
    assert.ok([8,128,1024].includes(item.records))
    assert.equal(item.count,({8:2048,128:1024,1024:512})[item.records])
    issued+=item.count*modes.length*12
    panels.push(panel(item,modes,data.listColumns.length))
  }
  assert.equal(data.requests.lists,issued)
  assert.equal(data.requests.catalog,10000*12*ids.length*7)
  assert.equal(data.requests.shop,10240*12*ids.length*2)
  const paths = {
    first:[32,1024,8192], literal:[32,1024,8192], action:[16,512,4096], nav8:[32,512,4096],
    nav64:[32,512,2048], raw64:[32,512,2048], html64:[16,128,1024], html256:[16,64,512],
    gzip256:[16,64,512], asset:[16,64,512], repeat:[16,64,512], stream:[8,16,128]
  }
  assert.deepEqual(data.pathColumns,http)
  assert.deepEqual(data.paths.map(t=>t.id),Object.keys(paths).map(k=>"path-"+k))
  let routeRequests = 0
  for (const item of data.paths) {
    const key = item.id.slice(5)
    assert.deepEqual([item.clients,item.warmup,item.count],paths[key])
    panels.push(panel(item,modes,http.length))
    for (const arm of modes) {
      const allowed = key==="action" ? [303] : key==="repeat" ? [200,304] : [200]
      assert.ok(allowed.includes(item.configurations[arm].status))
    }
    routeRequests += item.count * modes.length * 12
  }
  assert.equal(data.requests.paths,routeRequests)
  function effect(id,who,control) {
    const values=data.tests.find(t=>t.id===id).configurations
    const changes=values[who].rounds.map((row,i)=>100*(1-row[0]/values[control].rounds[i][0]))
    return {medianPct:median(changes),wins:changes.filter(v=>v>0).length}
  }
  const effects=Object.fromEntries(["html","shop"].map(id=>[id,{
    vessel:effect(id,"vessel","previous")
  }]))
  return {panels,effects}
}

// Independent check of every development attempt and every number displayed
// on the home page. No React, Node packages or product source tree required.
export function verifyLatest(data, dev, linux) {
  const edition = data.servers.vessel.version.split(".").at(-1)
  assert.ok(edition === "17" || edition === "18")
  assert.equal(linux.protocol, "linux-catalog-" + edition + "-1")
  assert.equal(linux.label, "Linux ARM64 VM")
  assert.equal(linux.node, data.node)
  assert.deepEqual(linux.servers, data.servers)
  assert.ok(Date.parse(linux.first) > Date.parse(edition === "18" ? "2026-12-26T02:06:50.551Z" : "2026-12-25T23:35:22.090Z"))
  assert.ok(Date.parse(linux.last) > Date.parse(linux.first))
  assert.deepEqual([linux.warmup,linux.perBlock,linux.rounds,linux.errors],[1024,10000,12,0])
  assert.equal(linux.requests,10000*12*9*4)
  assert.deepEqual(linux.tests.map(t=>[t.id,t.clients]), [["html",32],["single-html",1],["api",32],["static",32]])
  // Keep the original slots, so omitted neighbors do not turn into new pairs.
  function verifyOrder(grid, ids) {
    const pairs = new Set()
    for (const row of grid) {
      assert.deepEqual(row.filter(Boolean).toSorted(), ids.toSorted())
      for (let i = 1; i < row.length; i++) {
        if (row[i-1] && row[i]) pairs.add(row[i-1] + "|" + row[i])
      }
    }
    assert.equal(pairs.size, ids.length * (ids.length - 1))
  }
  const linuxPanels = linux.tests.map(test => {
    assert.deepEqual(test.columns, ["p50 ms","p95 ms","p99 ms","Valid req/s","CPU µs/req","RSS MiB"])
    assert.deepEqual(Object.keys(test.configurations).sort(),Object.keys(linux.servers).sort())
    const order=range(12).map(()=>Array(12))
    const rows=Object.entries(test.configurations).map(([id,s])=>{
      assert.deepEqual(s.position.toSorted((a,b)=>a-b),range(12))
      assert.deepEqual(s.position,linux.tests[0].configurations[id].position)
      assert.equal(s.rounds.length,12)
      for(const [i,values] of s.rounds.entries()){
        assert.equal(order[i][s.position[i]-1],undefined)
        order[i][s.position[i]-1]=id
        assert.equal(values.length,6)
        assert.ok(values.every(v=>Number.isFinite(v)&&v>0))
        assert.ok(values[0]<=values[1] && values[1]<=values[2])
      }
      const metrics=test.columns.map((_,column)=>{
        const ns=s.rounds.map(r=>r[column])
        return [median(ns),Math.min(...ns),Math.max(...ns)]
      })
      return {id,metrics}
    })
    verifyOrder(order, Object.keys(linux.servers))
    return {id:test.id,columns:test.columns.length,rows}
  })
  assert.equal(data.protocol, "local-alpha" + edition + "-1")
  assert.equal(dev.protocol, "dev-ready-" + edition + "-1")
  assert.equal(dev.chrome, data.chrome)
  assert.equal(dev.label, data.label)
  assert.equal(dev.node, data.node)
  assert.equal(dev.pages, 100)
  assert.equal(dev.rounds, 12)
  assert.equal(dev.savesPerLaunch, 10)
  assert.ok(Date.parse(dev.first) > Date.parse(data.lastStart))
  assert.ok(Date.parse(dev.last) > Date.parse(dev.first))
  const prior = "0.2.0-alpha.15", current = "0.2.0-alpha." + edition
  const ids = ["vessel","prior","next","pages","router","start","astro","svelte","nuxt"]
  assert.deepEqual(Object.keys(dev.servers).sort(), [...ids].sort())
  const sequences = range(12).map(()=>Array(12))
  const valid = n => Number.isFinite(n) && n > 0
  const chart = []
  const launches = {}
  let saved = 0, retained = 0
  for (const id of ids) {
    const row = dev.servers[id]
    const ref = data.servers[id === "router" ? "router-node" : id]
    const version = id === "vessel" ? current : id === "prior" ? prior : ref.version
    const label = ({vessel:"Vessel",prior:"Vessel",router:"React Router"})[id] ?? ref.name
    assert.deepEqual([row.name,row.version], [label,version])
    assert.equal(row.attempts.length,12)
    assert.deepEqual(row.attempts.map(r=>r.position).sort((a,b)=>a-b),range(12))
    const clicks = [], edits = []
    let kept = 0, total = 0
    for (const [round,x] of row.attempts.entries()) {
      assert.equal(sequences[round][x.position-1], undefined)
      sequences[round][x.position-1] = id
      assert.ok(x.click === null || valid(x.click))
      assert.equal(x.click === null,x.status === "initial visit incomplete")
      if (x.click !== null) clicks.push(x.click)
      assert.ok(x.saves.length<=10)
      if (x.click === null) assert.equal(x.saves.length,0)
      for(const entry of x.saves) {
        assert.equal(entry.length,2)
        assert.ok(valid(entry[0]) && [0,1].includes(entry[1]))
        kept+=entry[1]
        total++
      }
      assert.ok(["passed","state reset","document changed","initial visit incomplete","no verified state-preserving edit","hydrate check failed","launch check failed","search check failed","shutdown check failed"].includes(x.status))
      if(x.status === "passed") {
        assert.equal(x.saves.length,10)
        assert.ok(x.saves.every(s=>s[1]===1))
        edits.push(median(x.saves.map(s=>s[0])))
      }
      if(x.status === "state reset") assert.ok(x.saves.some(s=>s[1]===0))
    }
    const startup = clicks.length === 12 ? median(clicks) : null
    const edit = edits.length === 12 ? median(edits) : null
    launches[id] = {label,version,startup,edit,kept,total}
    saved+=total
    retained+=kept
    if(edit !== null && !["prior","pages"].includes(id)) {
      chart.push({id,version,value:edit})
    }
  }
  verifyOrder(sequences, ids)
  const brand = k => k === "router-node" ? "router" : k
  const frameworks = {}
  const metrics = []
  let headline
  for (const [key,unit,precision,suite,index] of [
    ["latency","ms",2,"html",0],["memory","MiB",1,"html",5],["js","kB",1,"browser",0],
    ["build","s",3,"build",0],["edit","ms",1,null,0]
  ]) {
    const values=[]
    if (suite === null) {
      values.push(...chart)
    } else {
      const cells=(suite==="html"?linux:data).tests.find(t=>t.id===suite).configurations
      for (const [arm,sample] of Object.entries(cells)) {
        if (["previous","pages"].includes(arm)) continue
        const id=brand(arm), {name,version}=data.servers[arm]
        frameworks[id]={name:arm==="router-node"?"React Router":name,version}
        assert.equal(sample.rounds.length,12)
        const ns=sample.rounds.map(r=>r[index])
        assert.ok(ns.every(valid))
        values.push({id,version,value:median(ns)})
      }
      assert.equal(values.length,7)
    }
    values.sort((a,b)=>a.value-b.value)
    if (key==="latency") {
      const p=values.find(r=>r.id==="vessel").value
      const q=values.find(r=>r.id==="next").value
      headline={median:p,reduction:100*(1-p/q)}
    }
    metrics.push({key,unit,precision,values})
  }
  assert.equal(frameworks.vessel.version,current)
  const linuxP50 = linux.tests.find(test=>test.id==="html").configurations
  const difference = (a,b) => {
    const deltas = linuxP50[a].rounds.map(([x],i)=>100*(1-x/linuxP50[b].rounds[i][0]))
    return {median:median(deltas),wins:deltas.filter(x=>x>0).length,min:Math.min(...deltas),max:Math.max(...deltas)}
  }
  const sensitivity = range(12).map(round => {
    const without = id => median(linuxP50[id].rounds.filter((_, i) => i + 1 !== round).map(([value]) => value))
    return 100 * (1 - without("vessel") / without("next"))
  })
  const linuxChanges = {
    next: difference("vessel", "next"),
    vessel: difference("vessel", "previous"),
    leaveOneOut: [Math.min(...sensitivity), Math.max(...sensitivity)]
  }
  return {headline,frameworks,metrics,launches,saved,retained,linuxPanels,linuxChanges}
}

// The pressure follow-up uses fresh sockets at every client count. Warmup
// failures matter even if the following timed interval has no errors.
export function verifyStress(data, mac) {
  assert.equal(data.protocol, "stress-18-1")
  assert.equal(data.scheduleSha256, "5fd7cdef86813a5e32c3c910fd16b4b6d2ddacafae6d579da6a9b3de312e11ac")
  assert.equal(data.ledgerSha256, "579e15c8cf5ca6f64204c6ad9f526a0b2551dbd399cfc36337fafe67f89e84fe")
  assert.ok(Date.parse(mac.lastStart) < Date.parse(data.first) && Date.parse(data.first) < Date.parse(data.end))
  assert.deepEqual([data.environment, data.node, data.driver], ["Apple M4 Pro, macOS ARM64, loopback", "26.15.1", "22.18.0"])
  assert.deepEqual(data.levels, [32, 64, 128, 256])
  assert.deepEqual([data.rounds, data.warmup, data.timed, data.recovery, data.recoveryClients], [20, 2048, 20480, 2048, 32])
  const ids = [...Object.keys(mac.servers), "v17"].sort()
  assert.equal(ids.length, 10)
  assert.deepEqual(Object.keys(data.servers).sort(), ids)
  const positions = range(20).map(() => new Array(10))
  const patterns = range(20).map(() => new Array(4))
  const statusCount = (failures, total) => {
    assert.ok(failures && typeof failures === "object" && !Array.isArray(failures))
    let failed = 0
    for (const [status, count] of Object.entries(failures)) {
      assert.match(status, /^(0|[45]\d\d)$/)
      assert.ok(Number.isInteger(count) && count > 0)
      failed += count
    }
    assert.ok(failed <= total)
    return failed
  }
  const summary = {}
  for (const id of ids) {
    const { name, version, blocks, lockSha256 } = data.servers[id]
    const source = id === "v17" ? { name: "Vessel", version: "0.2.0-alpha.17" } : mac.servers[id]
    assert.deepEqual([name, version], [source.name, source.version])
    assert.match(lockSha256, /^[a-f0-9]{64}$/)
    assert.deepEqual(Object.keys(blocks), data.levels.map(String))
    summary[id] = data.levels.map(level => {
      const rows = blocks[level]
      assert.equal(rows.length, 20)
      let warm = 0, timed = 0, recovery = 0, affected = 0, warm502 = 0
      for (const [i, row] of rows.entries()) {
        const { round, position, slot, p50Ms, p95Ms, p99Ms } = row
        assert.equal(round, i + 1)
        assert.ok(range(10).includes(position) && range(4).includes(slot))
        if (level === 32) {
          assert.equal(positions[i][position - 1], undefined)
          positions[i][position - 1] = id
        }
        assert.equal(positions[i][position - 1], id)
        if (id === ids[0]) {
          assert.equal(patterns[i][slot - 1], undefined)
          patterns[i][slot - 1] = level
        }
        assert.equal(patterns[i][slot - 1], level)
        const w = statusCount(row.warmupFailures, data.warmup)
        const t = statusCount(row.timedFailures, data.timed)
        assert.ok(Number.isInteger(row.warmupReusedFailures) && row.warmupReusedFailures >= 0 && row.warmupReusedFailures <= w)
        assert.ok([row.durationMs, p50Ms, p95Ms, p99Ms].every(Number.isFinite))
        assert.ok(t < data.timed && row.durationMs > 0 && row.durationMs >= p99Ms && p99Ms >= p95Ms && p95Ms >= p50Ms && p50Ms > 0)
        assert.equal(row.quarterFailures.length, 4)
        assert.ok(row.quarterFailures.every(n => Number.isInteger(n) && n >= 0 && n <= data.timed / 4))
        assert.equal(row.quarterFailures.reduce((a, b) => a + b), t)
        if (level === 256) recovery += statusCount(row.recoveryFailures, data.recovery)
        else assert.equal(row.recoveryFailures, undefined)
        warm += w
        warm502 += row.warmupFailures["502"] ?? 0
        affected += Number(w > 0)
        timed += t
      }
      for (const slot of range(4)) assert.equal(rows.filter(r => r.slot === slot).length, 5)
      return { level, warm, timed, recovery, affected, warm502, p95: median(rows.map(r => r.p95Ms)) }
    })
  }
  // Compare the reconstructed order with the launch and workload arrays in the frozen plan.
  const recorded = rows => createHash("sha256").update(JSON.stringify(rows) + "\n").digest("hex")
  assert.equal(recorded([positions, patterns]), "38cbb0135277350c1e750c44d973301e69fb1caa81594fe3b5c163a5c9495e8e")
  // Each complete rotation balances launch order and every immediate predecessor.
  for (const schedule of [positions, patterns]) {
    const n = schedule[0].length
    for (let i = 0; i < schedule.length; i += n) {
      const square = schedule.slice(i, i + n)
      const pairs = new Set()
      for (const j of range(n)) {
        assert.equal(new Set(square.map(row => row[j - 1])).size, n)
        if (j < n) for (const row of square) pairs.add(row[j - 1] + "/" + row[j])
      }
      assert.equal(pairs.size, n * (n - 1))
    }
  }
  for (const id of ids) {
    if (!["vessel", "previous", "v17"].includes(id)) {
      assert.ok(summary[id].every(r => r.warm + r.timed + r.recovery === 0))
    }
  }
  assert.ok(data.servers.vessel.blocks["256"].every(r => r.warmupReusedFailures === 0))
  assert.equal(recorded(data.servers), "f4c4379af6dea23af5717586c547850989828d7747ebc324760a2c3e77a7df11")

  // Separate paired test on the same build, using one driver and a fresh process per launch.
  const test = data.openingPattern
  assert.equal(test.scheduleSha256, "d3420182f0b17fb799f20879c543089ef2e5ac3ead595be47a29ecc3b91e4aba")
  assert.equal(test.ledgerSha256, "66ae328806408356f54653ce90e8d8adde25c51234c7fdab07bd941b1c4bccc1")
  assert.ok(Date.parse(data.end) < Date.parse(test.first) && Date.parse(test.first) < Date.parse(test.end))
  assert.deepEqual([test.rounds, test.clients, test.waves, test.launches.length], [16, 256, 8, 32])
  const opening = { together: 0, staged: 0, later: 0 }
  const valid = n => Number.isInteger(n) && n >= 0 && n <= test.clients
  for (const [index, run] of test.launches.entries()) {
    const { round, position, groupSize, first502, later502, laterReused } = run
    assert.equal(round, Math.floor(index / 2) + 1)
    assert.equal(position, index % 2 + 1)
    assert.equal(groupSize, [256, 32, 32, 256, 32, 256, 256, 32][index % 8])
    assert.ok(valid(first502) && later502.length === 7 && laterReused.length === 7)
    opening[groupSize === 256 ? "together" : "staged"] += first502
    for (const [i, errors] of later502.entries()) {
      assert.ok(valid(errors) && valid(laterReused[i]) && errors + laterReused[i] <= test.clients)
      opening.later += errors
    }
  }
  assert.equal(recorded(test.launches), "c1996692a68dfc31ae28aed9ac32fac1239cf74ff6bb67c0c9b51edddfbffa62")
  return { ...summary, opening }
}

export function readSession(read, edition) {
  const dataset = kind => read("benchmarks-" + kind + "-" + edition + ".json")
  const session = { mac: dataset("alpha"), dev: dataset("dev"), linux: dataset("linux") }
  if (edition === "18") session.stress = dataset("stress")
  return session
}

export function verifyPublic(report, delivery, blocks, followup, earlier, latest) {
  const mac = [followup, earlier.mac, latest.mac]
  const sessions = [...mac, earlier.dev, earlier.linux, latest.dev, latest.linux]
  const ledgers = new Set()
  for (const sample of sessions) {
    const { planned, planSHA256, ledgerSHA256 } = sample.source
    assert.ok(Date.parse(planned) < Date.parse(sample.first))
    assert.match(planSHA256, /^[0-9a-f]{64}$/)
    const hashes = Object.values(ledgerSHA256)
    assert.equal(hashes.length, mac.includes(sample) ? 7 : 1)
    for (const digest of hashes) {
      assert.match(digest, /^[0-9a-f]{64}$/)
      assert.ok(!ledgers.has(digest), "Each measurement log can belong to only one study")
      ledgers.add(digest)
    }
  }
  assert.ok(!ledgers.has(latest.stress.ledgerSha256), "The connection tests use a separate measurement log")
  ledgers.add(latest.stress.ledgerSha256)
  const interruption = latest.linux.source.excludedAttempt
  assert.match(interruption.ledgerSHA256, /^[0-9a-f]{64}$/)
  assert.ok(!ledgers.has(interruption.ledgerSHA256))
  assert.deepEqual([interruption.blocks, interruption.required, interruption.responses], [399, 576, 3990000])
  const chronology = [latest.linux.source.planned, interruption.start, interruption.last, latest.linux.first].map(Date.parse)
  assert.ok(chronology.every((x, i) => Number.isFinite(x) && (i === 0 || x > chronology[i - 1])))
  assert.equal(delivery.date, report.date)
  for (const evidence of [report, delivery, blocks, latest.stress, ...sessions]) {
    assert.doesNotMatch(JSON.stringify(evidence), /\bvite\b|standalone|Vessel default|Vessel on Node/i)
  }
  for (const { mac: data } of [earlier, latest]) {
    assert.deepEqual(data.packages[0], followup.packages[0])
    for (const id of Object.keys(followup.servers)) {
      if (id !== "vessel") assert.deepEqual(data.servers[id], followup.servers[id])
    }
  }
  return {
    catalog: verifyLocal(report),
    personalized: verifyDelivery(delivery, report.frameworks.vessel.version),
    cloud: verifyCloud(blocks, report),
    followup: verifyFollowup(followup, report),
    previous: verifyFollowup(earlier.mac, report, "17"),
    previousSummary: verifyLatest(earlier.mac, earlier.dev, earlier.linux),
    latest: verifyFollowup(latest.mac, report, "18"),
    stress: verifyStress(latest.stress, latest.mac),
    current: verifyLatest(latest.mac, latest.dev, latest.linux)
  }
}

// Put all eleven downloads in one directory. No network or npm install needed.
if (import.meta.main) {
  const directory = process.argv[2] ?? "examples/docs/public"
  const read = file => JSON.parse(readFileSync(join(directory, file), "utf8"))
  const summary = verifyPublic(read("benchmarks.json"), read("delivery.json"), read("benchmark-cloud.json"),
    read("benchmarks-alpha-16.json"), readSession(read, "17"), readSession(read, "18"))
  const summaryOf = ({ panels, effects }) => ({ panelCount: panels.length, effects })
  const numbers = ({ headline, linuxChanges, retained, saved }) => ({ ...headline, linuxChanges, retained, saved })
  console.log(JSON.stringify({
    ...summary,
    current: numbers(summary.current),
    previousSummary: numbers(summary.previousSummary),
    followup: summaryOf(summary.followup),
    previous: summaryOf(summary.previous),
    latest: summaryOf(summary.latest)
  }, null, 2))
}
