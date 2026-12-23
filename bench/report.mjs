import { round } from "./http.mjs"

export function spread(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  const n = sorted.length
  if (!n) return null
  return {
    n, min: sorted[0], max: sorted[n - 1],
    median: round((sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2)
  }
}

function grouped(rows, keys, project) {
  const groups = new Map()
  for (const row of rows) {
    const id = JSON.stringify(keys.map(key => row[key]))
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id).push(row)
  }
  return [...groups.keys()].sort().map(id => {
    const values = groups.get(id)
    return {
      ...Object.fromEntries(keys.map(key => [key, values[0][key]])),
      trials: values.length, ...project(values)
    }
  })
}

export function processCost(row) {
  const stable = row.before.processes.map(p => p[0]).sort().join(",") ===
    row.after.processes.map(p => p[0]).sort().join(",")
  const cpuMs = row.after.cpuMs - row.before.cpuMs
  return {
    stable, cpuMs: stable ? round(cpuMs) : null,
    cpuPercent: stable ? round(100 * cpuMs / row.ms) : null,
    rssMiB: Math.max(row.before.rssMiB, row.after.rssMiB), processes: row.after.processes.length
  }
}

export function summarize(data) {
  const http = grouped(data.http, ["workload", "concurrency", "engine"], rows => {
    const latency = field => Object.fromEntries(["p50", "p95", "p99"].map(q => [q, spread(rows.map(r => r[field]?.[q]))]))
    const count = rows.reduce((n, r) => n + r.count, 0)
    const errors = rows.reduce((n, r) => n + r.failed, 0)
    const costs = rows.map(processCost)
    const phases = [...new Set(rows.flatMap(row => Object.keys(row.phases || {})))]
    return {
      count, errors, errorRate: errors / count, unstableTrees: costs.filter(c => !c.stable).length,
      weakP95: rows.some(r => !r.ttfb || r.ttfb.weakP95), weakP99: rows.some(r => !r.ttfb || r.ttfb.weakP99),
      ttfb: latency("ttfb"), complete: latency("complete"), throughput: spread(rows.map(r => r.okPerSecond)),
      processes: spread(costs.map(r => r.processes)), cpuPercent: spread(costs.map(r => r.cpuPercent)),
      rssMiB: spread(costs.map(r => r.rssMiB)), bytes: spread(rows.map(r => r.bytes?.p50)),
      ...(phases.length ? { phases: Object.fromEntries(phases.map(phase =>
        [phase, Object.fromEntries(["p50", "p95", "p99"].map(q => [q, spread(rows.map(r => r.phases?.[phase]?.[q]))]))]
      )) } : {})
    }
  })
  const build = grouped(data.builds.filter(r => !r.setup), ["engine", "cold"], rows => ({ ms: spread(rows.map(r => r.ms)) }))
  const dev = grouped(data.dev, ["engine"], rows => ({
    verified: spread(rows.map(r => r.verifiedMs)), interactive: spread(rows.map(r => r.interactiveMs)),
    edit: spread(rows.flatMap(r => r.editsMs))
  }))
  const browser = grouped(data.browser, ["slug", "engine"], rows => ({
    js: spread(rows.map(r => r.initial.jsGzip)), inline: spread(rows.map(r => r.inline.gzip)),
    ...(data.format >= 2 ? {
      total: spread(rows.map(r=>r.initial.resources.reduce((n,f)=>n+f.gzip,0))),
      index: spread(rows.map(r=>r.initial.resources.filter(f=>f.path.startsWith('/_bless/routes-')).reduce((n,f)=>n+f.gzip,0))),
      navTotal: spread(rows.map(r=>r.navigation.resources.reduce((n,f)=>n+f.gzip,0)))
    } : {}),
    ...(rows.some(row => Number.isFinite(row.exclusive)) ? { exclusive: spread(rows.map(r => r.exclusive)) } : {}),
    navigation: spread(rows.map(r => r.navMs)), extraJS: spread(rows.map(r => r.navigation.jsGzip)),
    navigationData: spread(rows.map(r => r.navigation.resources.filter(f => !f.script).reduce((n, f) => n + f.gzip, 0))),
    interactive: spread(rows.map(r => r.interactiveMs))
  }))
  return { http, build, dev, browser }
}

const value = (n, digits = 2) => Number.isFinite(n) ? n.toFixed(digits) : "—"
const med = (row, digits) => value(row?.median, digits)
const range = (row, digits = 2) => row ?
  med(row, digits) + " [" + value(row.min, digits) + ", " + value(row.max, digits) + "]" : "—"
const table = (headers, rows) => [
  "| " + headers.join(" | ") + " |",
  "| " + headers.map(() => "---").join(" | ") + " |",
  ...rows.map(row => "| " + row.join(" | ") + " |")
].join("\n")

export function markdown(data, summary = summarize(data)) {
  const { host, config } = data
  const out = [
    "# Bless benchmark · " + data.label,
    "**" + data.status + "** · " + data.started + " · " + config.pages + " page modules and one API route",
    `${host.cpu} · ${host.cores} logical cores · ${host.memory / 1073741824} GiB · ${host.macOS ? "macOS " + host.macOS : host.os} ${host.arch} · ${host.power}`,
    `Node ${host.node} · React ${host.versions.react} · TypeScript ${host.versions.typescript}` +
      (host.versions.next ? " · Next " + host.versions.next + " (bundled React " + host.versions.bundledReact + ")" : "") +
      (data.chrome ? " · Chrome " + data.chrome : ""),
    "[Raw run](run.json) · [Machine-readable medians and ranges](summary.json) · [Method](../../../bench/README.md)",
    "Reproduce from the project root with `" + data.command + "`.",
    "Values are medians with [minimum, maximum] across trials unless noted. See run.json for source hashes, checked fixture fingerprints, command arguments and per-trial sample paths."
  ]
  if (data.failure) out.push("**Incomplete run.** " + data.failure.message.split("\n")[0].slice(0, 200))
  if (!data.comparison) out.push("**Exploratory.** This run does not cover every full-comparison gate.")
  if (summary.dev.length) out.push(
    "## Development",
    "Milliseconds from process launch to a checked HTML response and to a working button on that same request. The edit column pools state-preserving saves through the next paint opportunity.",
    table(["Engine", "Starts", "HTML", "Interactive", "Edits", "Edit ms"],
      summary.dev.map(r => [r.engine, r.trials, range(r.verified), range(r.interactive), r.edit?.n ?? 0, range(r.edit)]))
  )
  if (summary.build.length) out.push(
    "## Build",
    "Wall-clock seconds including strict type checks. Both Bless engines use this same output.",
    table(["Framework", "Build", "Trials", "Seconds"], summary.build.map(r =>
      [r.engine, r.cold ? "clean" : "warm", r.trials, range({ min: r.ms.min / 1000, median: r.ms.median / 1000, max: r.ms.max / 1000 }, 3)]))
  )
  if (summary.browser.length) out.push(
    "## Production browser",
    "Each direct load starts in a fresh browser context. External scripts are gzip bytes per file summed at level 6. Inline executable scripts are compressed together and shown separately. Navigation is a client link click through a verified button interaction.",
    table(["Engine", "Initial page", "Trials", "JS B", "Inline B", "Extra JS B", "Nav data B", "Nav ms", "Initial interactive ms"],
      summary.browser.map(r => [r.engine, r.slug, r.trials, med(r.js, 0), med(r.inline, 0), med(r.extraJS, 0),
        med(r.navigationData, 0), range(r.navigation), range(r.interactive)]))
  )
  if (summary.browser.some(r => r.exclusive)) out.push(
    "Initial external JavaScript requested only by that page, compared with the other direct load in the same production build. Shared scripts are excluded.",
    table(["Engine", "Initial page", "Page-specific gzip B"], summary.browser.map(r => [r.engine, r.slug, med(r.exclusive, 0)]))
  )
  if (data.format >= 2 && summary.browser.length) out.push(
    "Captured browser resources in gzip bytes. Initial includes the document (with inline data), scripts, styles, and fetch/XHR responses. The route index is a subset. Navigation includes data and extra code. These are per-resource recompressions, excluding headers.",
    table(["Engine", "Initial page", "All initial gzip B", "Route index B", "All navigation gzip B"],summary.browser.map(r=>[r.engine,r.slug,med(r.total,0),med(r.index,0),med(r.navTotal,0)]))
  )
  if (summary.http.length) {
    out.push("## Production HTTP",
      "Milliseconds, HTTP/1.1 keep-alive with identity encoding. Each latency statistic is the median of within-trial nearest-rank percentiles. CPU includes the server process tree and can exceed 100% on multiple cores. RSS is the higher of the summed before/after snapshots for each trial. It can double-count shared pages and miss transient peaks.",
      "An asterisk marks fewer than ten expected upper-tail observations in at least one trial. Failed requests remain in the denominator and are excluded from successful latency samples.")
    for (const c of config.concurrency) {
      const rows = summary.http.filter(r => r.concurrency === c)
      if (!rows.length) continue
      const tail = (v, weak) => med(v, 3) + (weak ? "*" : "")
      out.push("### Concurrency " + c,
        table(["Work", "Engine", "n", "Errors", "First p50", "First p95 [range]", "First p99", "End p50", "End p95", "End p99", "OK/s", "CPU %", "RSS MiB"],
          rows.map(r => [r.workload, r.engine, r.count, r.errors, med(r.ttfb.p50, 3),
            range(r.ttfb.p95, 3) + (r.weakP95 ? "*" : ""), tail(r.ttfb.p99, r.weakP99),
            med(r.complete.p50, 3), tail(r.complete.p95, r.weakP95), tail(r.complete.p99, r.weakP99),
            med(r.throughput, 0), med(r.cpuPercent, 1), med(r.rssMiB, 1)])))
    }
  }
  const phases = summary.http.filter(r => r.phases && r.workload === "ssr")
  if (phases.length) out.push(
    "## Dynamic response timing",
    "Median of trial p50 values in milliseconds from Server-Timing. Ingress is one-way time to the renderer. Module loading overlaps request construction. Handler includes loading and rendering, and can include routing on Node. Do not sum the columns. A dash means unavailable.",
    table(["Engine", "Concurrency", "Routing", "Ingress", "Modules", "Load", "Render", "Handler"],
      phases.map(r => [r.engine, r.concurrency, ...["routing", "ingress", "modules", "load", "render", "handler"]
        .map(k => med(r.phases[k]?.p50, 3))]))
  )
  return out.join("\n\n") + "\n"
}
