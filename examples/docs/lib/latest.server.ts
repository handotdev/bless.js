import linux from "../public/benchmarks-linux-18.json" with { type: "json" }
import current from "../public/benchmarks-alpha-18.json" with { type: "json" }
import development from "../public/benchmarks-dev-18.json" with { type: "json" }
import linux17 from "../public/benchmarks-linux-17.json" with { type: "json" }
import dev17 from "../public/benchmarks-dev-17.json" with { type: "json" }
import type { Metric } from "./benchmarks.server.ts"

type Sample = { rounds: number[][] }
type Save = { click: number | null, status: string, saves: number[][] }
type DevServer = { name: string, version: string, attempts: Save[] }
type Linux = typeof linux | typeof linux17
type Roster = Record<string, { name: string, version: string }>

function median(ns: number[]) {
  if (!ns.length || ns.length % 2) throw Error("Expected 10 edits or 12 rounds")
  const values = [...ns].sort((a, b) => a - b)
  const mid = values.length / 2
  return (values[mid - 1] + values[mid]) / 2
}
function typical(ns: number[]) {
  if (ns.length !== 12) throw Error("Expected twelve complete rounds")
  return median(ns)
}
function summarize(id: string, server: DevServer) {
  const { attempts } = server
  const clicks = attempts.flatMap(r => r.click == null ? [] : [r.click])
  const saves = attempts.flatMap(r => r.saves)
  const valid = attempts.filter(r => r.status === "passed" && r.saves.length === 10 && r.saves.every(s => s[1] === 1))
  return {
    id, version: server.version, name: server.name,
    startup: clicks.length === 12 ? typical(clicks) : null,
    edit: valid.length === 12 ? typical(valid.map(r => median(r.saves.map(s => s[0])))) : null,
    kept: saves.filter(s => s[1] === 1).length,
    attempted: saves.length,
    failures: attempts.flatMap(r => r.status === "passed" ? [] : [r.status]),
  }
}

const attempts = Object.entries(development.servers).map(([id, server]) => summarize(id, server))
const devTimes = attempts.flatMap(row =>
  row.edit === null || ["prior", "pages"].includes(row.id) ? [] :
  [{ id: row.id, value: row.edit, version: row.version }]
).sort((a, b) => a.value - b.value)

const serverIds: Record<string, string> = { "router-node": "router" }
const servers: Roster = current.servers
export const latestFrameworks = Object.fromEntries(Object.entries(servers)
  .filter(([id]) => !["previous", "pages"].includes(id))
  .map(([id, server]) => [serverIds[id] ?? id, { name: id === "router-node" ? "React Router" : server.name, version: server.version }]))

function production(id: string, column: number) {
  const source = id === "html" ? linux : current
  const view = source.tests.find(t => t.id === id)
  if (!view) throw Error("Missing measurements for " + id)
  const cells: Record<string, Sample> = view.configurations
  return Object.entries(cells)
    .filter(([key]) => !["previous", "pages"].includes(key))
    .map(([key, series]) => ({
      id: serverIds[key] ?? key, version: servers[key].version,
      value: typical(series.rounds.map(row => row[column]))
    }))
    .sort((a, b) => a.value - b.value)
}

const times = production("html", 0)
const p50 = times.find(row => row.id === "vessel")!.value
const reference = times.find(row => row.id === "next")!.value
const reduction = 100 * (1 - p50 / reference)
export const latestHeadline = { median: p50, reduction }
export const latestCharts: Metric[] = [
  { key: "latency", label: "Response time · p50", detail: "Linux ARM64 VM · 32 concurrent clients", unit: "ms", precision: 2, values: times },
  { key: "memory", label: "Server memory", detail: "Linux ARM64 VM · Resident memory (RSS)", unit: "MiB", precision: 1, values: production("html", 5) },
  { key: "js", label: "Initial JavaScript", detail: "macOS · Gzipped external scripts on first visit", unit: "kB", precision: 1, values: production("browser", 0) },
  { key: "build", label: "Clean build", detail: "macOS · 100 pages · Dependencies installed", unit: "s", precision: 3, values: production("build", 0) },
  { key: "edit", label: "Edit to paint", detail: "macOS · 120 saves with state preserved", unit: "ms", precision: 1, values: devTimes },
]

function linuxResults(data: Linux, edition: string, archived = false) {
  const roster: Roster = data.servers
  const rows: Record<string, Sample> = data.tests.find(t => t.id === "html")!.configurations
  const response = (id: string) => typical(rows[id].rounds.map(r => r[0])).toFixed(3)
  function pair(baseline: string) {
    const values = rows.vessel.rounds.map(([ms], i) => 100 * (1 - ms / rows[baseline].rounds[i][0]))
    return { median: typical(values), wins: values.filter(x => x > 0).length, low: Math.min(...values), high: Math.max(...values) }
  }
  function change(n: number) {
    if (Math.abs(n) < 0.05) return "within 0.05% of the reference"
    return Math.abs(n).toFixed(1) + (n > 0 ? "% lower" : "% higher")
  }
  function omitOne(omit: number, id: string) {
    const values = rows[id].rounds.flatMap(([ms], i) => i === omit ? [] : [ms])
    if (values.length !== 11) throw Error("Expected eleven retained rounds")
    return values.sort((a, b) => a - b)[5]
  }
  const sensitivity = rows.vessel.rounds.map((_, i) => 100 * (1 - omitOne(i, "vessel") / omitOne(i, "next")))
  const next = pair("next")
  const previous = pair("previous")
  const medianChange = 100 * (1 - typical(rows.vessel.rounds.map(r => r[0])) / typical(rows.previous.rounds.map(r => r[0])))
  const total = data.requests.toLocaleString("en-US")
  return {
    id: "linux-" + edition, title: archived ? "Alpha." + edition + " on Linux" : "Fresh requests on Linux",
    collapsed: archived,
    text: [
      "At 32 clients, Vessel served fresh HTML in " + response("vessel") + " ms at p50. Next.js App Router took " +
        response("next") + " ms. Each figure is the median of 12 rounds in a Linux ARM64 VM." +
        (archived ? "" : " The homepage compares these two medians. When we left out one matched round at a time, the reduction ranged from " +
          Math.min(...sensitivity).toFixed(2) + "% to " + Math.max(...sensitivity).toFixed(2) + "%."),
      "Vessel had a lower p50 than Next.js App Router in " + next.wins + " of 12 rounds. The within-round reduction ranged from " +
        next.low.toFixed(1) + "% to " + next.high.toFixed(1) + "%. These are repeated runs on one machine.",
      "Alpha." + edition + " had a lower p50 than alpha.15 in " + previous.wins + " of 12 rounds. Across paired rounds, the median change was " +
        change(previous.median) + ". Individual results ranged from " + change(previous.low) + " to " + change(previous.high) + ".",
      ...(previous.median * medianChange < 0 ? [
        "The two overall medians put alpha." + edition + " " + change(medianChange) +
          " than alpha.15. The paired result goes the other way because it compares the releases in each round first. These rounds show no consistent advantage for either release.",
      ] : []),
      "The Linux guest ran on the same Apple M4 Pro as the macOS tests. The load generator shared the guest with each server. Each block used 1,024 warmups and 10,000 checked requests. All " + total + " measured responses in the nine rows shown passed validation.",
      ...(archived ? [] : ["The Linux guest disconnected during the first attempt. We excluded all 399 completed blocks and reran the full 576-block schedule from the beginning. The download identifies both runs."]),
      "The [30-pair cloud study](#cloud) tested alpha.15 on separate servers and clients.",
    ],
    followup: data.tests.map(t => ({
      id: t.id, name: t.name, columns: t.columns,
      rows: Object.entries(t.configurations).map(([id, cell]) => ({
        id, name: roster[id].name, version: roster[id].version,
        metrics: t.columns.map((_, j) => {
          const vs = cell.rounds.map(r => r[j])
          return [typical(vs), Math.min(...vs), Math.max(...vs)]
        })
      })),
    })),
  }
}

function developmentResults(rows: ReturnType<typeof summarize>[], edition: string, archived = false) {
  const ms = (n: number | null) => n === null ? "Incomplete" : n.toLocaleString("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 })
  const notes = rows.filter(row => row.edit === null).map(row => {
    const issues = [...new Set(row.failures)].map(reason => {
      const count = row.failures.filter(status => status === reason).length
      return reason + " in " + count + (count === 1 ? " launch" : " launches")
    })
    const cleanup = row.id === "nuxt" && row.failures.includes("shutdown check failed")
      ? " The test runner hit an operating system permission error during cleanup after recording the edits."
      : ""
    return row.name + " kept state on " + row.kept + " of " + row.attempted +
      " edits. We left its edit time unranked (" + issues.join(", ") + ")." + cleanup
  })
  return {
    id: "dev-" + edition,
    title: archived ? "Alpha." + edition + " development startup and edits" : "Development startup and edits",
    collapsed: archived,
    text: [
      "Each launch starts from a clean project with dependencies installed. Startup includes the first working click in Chrome. Edit time runs from saving a heading to seeing its replacement after two animation frames.",
      "We attempted up to 10 edits per launch. Edit times are the median of 12 launch medians. An edit time requires 12 complete launches, including shutdown, and all 120 edits must preserve the document, counter and search filter. Startup requires all 12 clicks.",
      ...notes,
    ],
    comparison: {
      label: "Development launch and edit times in milliseconds for alpha." + edition,
      headings: ["Configuration", "Startup (ms)", "Edit (ms)", "Kept state"],
      short: ["Startup (ms)", "Edit (ms)", "Kept state"],
      brands: rows.map(row => row.id === "prior" ? "vessel" : row.id),
      rows: rows.map(row => [row.name + " v" + row.version, ms(row.startup), ms(row.edit), row.kept + " / " + row.attempted]),
    },
    download: { path: "/benchmarks-dev-" + edition + ".json", label: "Download the alpha." + edition + " development measurements (JSON)" },
  }
}

export const linuxSection = linuxResults(linux, "18")
export const developmentSection = developmentResults(attempts, "18")
export const previousLinux = linuxResults(linux17, "17", true)
export const previousDevelopment = developmentResults(
  Object.entries(dev17.servers).map(([id, server]) => summarize(id, server)), "17", true
)
