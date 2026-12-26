import { describeMetric, testLabel } from "./benchmark-copy.ts"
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
  if (!ns.length) throw Error("Empty sample")
  const values = [...ns].sort((a, b) => a - b)
  const mid = Math.floor(values.length / 2)
  return (values[mid] + values[values.length - mid - 1]) / 2
}
function typical(ns: number[], rounds: number) {
  if (ns.length !== rounds) throw Error("Incomplete set of measurements")
  return median(ns)
}
function summarize(id: string, server: DevServer, rounds: number, edits: number) {
  const { attempts } = server
  const clicks = attempts.flatMap(r => r.click == null ? [] : [r.click])
  const saves = attempts.flatMap(r => r.saves)
  const valid = attempts.filter(r => r.status === "passed" && r.saves.length === edits && r.saves.every(s => s[1] === 1))
  return {
    id, version: server.version, name: server.name,
    startup: clicks.length === rounds ? median(clicks) : null,
    edit: valid.length === rounds ? median(valid.map(r => median(r.saves.map(s => s[0])))) : null,
    kept: saves.filter(s => s[1] === 1).length,
    attempted: saves.length,
    failures: attempts.flatMap(r => r.status === "passed" ? [] : [r.status]),
  }
}

const attempts = Object.entries(development.servers).map(([id, server]) => summarize(id, server, development.rounds, development.savesPerLaunch))
function devTimes(metric: "edit" | "startup") {
  return attempts.flatMap(row => {
    const value = row[metric]
    return value === null || ["prior", "pages"].includes(row.id) ? [] :
      [{ id: row.id, value, version: row.version }]
  }).sort((a, b) => a.value - b.value)
}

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
      value: typical(series.rounds.map(row => row[column]), source.rounds)
    }))
    .sort((a, b) => a.value - b.value)
}

const times = production("html", 0)
const p50 = times.find(row => row.id === "vessel")!.value
const reference = times.find(row => row.id === "next")!.value
const reduction = 100 * (1 - p50 / reference)
export const latestHeadline = { median: p50, reduction }
function chart(key: string, unit: string, precision: number, values: Metric["values"]): Metric {
  return describeMetric({ key, label: key, detail: "", unit, precision, values })
}

const charts = {
  latency: chart("latency", "ms", 2, times),
  cpu: chart("cpu", "µs", 1, production("html", 4)),
  memory: chart("memory", "MiB", 1, production("html", 5)),
  js: chart("js", "kB", 1, production("browser", 0)),
  click: chart("click", "ms", 1, production("browser", 2)),
  paint: chart("paint", "ms", 1, production("warm", 1)),
  resident: chart("resident", "ms", 1, production("warm", 0)),
  build: chart("build", "s", 3, production("build", 0)),
  size: chart("build-size", "MB", 2, production("build", 1)),
  startup: chart("startup", "ms", 1, devTimes("startup")),
  edit: chart("edit", "ms", 1, devTimes("edit")),
}
export function recent(...keys: (keyof typeof charts)[]) {
  return keys.map(key => charts[key])
}
export const latestCharts = recent("latency", "memory", "js", "build", "edit")

function linuxResults(data: Linux, edition: string, archived = false) {
  const roster: Roster = data.servers
  const rows: Record<string, Sample> = data.tests.find(t => t.id === "html")!.configurations
  const response = (id: string) => typical(rows[id].rounds.map(r => r[0]), data.rounds).toFixed(3)
  function pair(baseline: string) {
    const values = rows.vessel.rounds.map(([ms], i) => 100 * (1 - ms / rows[baseline].rounds[i][0]))
    return { median: typical(values, data.rounds), wins: values.filter(x => x > 0).length, low: Math.min(...values), high: Math.max(...values) }
  }
  function change(n: number) {
    if (Math.abs(n) < 0.05) return "within 0.05% of the reference"
    return Math.abs(n).toFixed(1) + (n > 0 ? "% lower" : "% higher")
  }
  function omitOne(omit: number, id: string) {
    const values = rows[id].rounds.flatMap(([ms], i) => i === omit ? [] : [ms])
    return typical(values, data.rounds - 1)
  }
  const sensitivity = rows.vessel.rounds.map((_, i) => 100 * (1 - omitOne(i, "vessel") / omitOne(i, "next")))
  const next = pair("next")
  const previous = pair("previous")
  const medianChange = 100 * (1 - typical(rows.vessel.rounds.map(r => r[0]), data.rounds) / typical(rows.previous.rounds.map(r => r[0]), data.rounds))
  const total = data.requests.toLocaleString("en-US")
  return {
    id: "linux-" + edition, title: archived ? "Alpha." + edition + " on Linux" : "Compare server tests on Linux",
    collapsed: archived,
    text: [
      "With 32 clients, Vessel’s median response time was " + response("vessel") + " ms. Next.js App Router took " +
        response("next") + " ms. We took the median time in each round, then the median across " + data.rounds + " rounds on Linux." +
        (archived ? "" : " The homepage compares these values before rounding. When we left out one matched round at a time, the reduction ranged from " +
          Math.min(...sensitivity).toFixed(2) + "% to " + Math.max(...sensitivity).toFixed(2) + "%."),
      "Vessel had a lower median response time than Next.js App Router in " + next.wins + " of " + data.rounds + " rounds. The within-round reduction ranged from " +
        next.low.toFixed(1) + "% to " + next.high.toFixed(1) + "%. These are repeated runs on one machine.",
      "Alpha." + edition + " had a lower median response time than alpha.15 in " + previous.wins + " of " + data.rounds + " rounds. Across paired rounds, the median change was " +
        change(previous.median) + ". Individual results ranged from " + change(previous.low) + " to " + change(previous.high) + ".",
      ...(previous.median * medianChange < 0 ? [
        "The two overall medians put alpha." + edition + " " + change(medianChange) +
          " than alpha.15. The paired result goes the other way because it compares the releases in each round first. These rounds show no consistent advantage for either release.",
      ] : []),
      "The server and the program sending requests shared a Linux virtual machine on an Apple M4 Pro (ARM64). Each round started with " + data.warmup.toLocaleString("en-US") + " warmup requests per server, followed by " + data.perBlock.toLocaleString("en-US") + " measured requests. All " + total + " measured responses across these Linux tests passed validation.",
      ...(archived ? [] : ["The virtual machine disconnected during the first attempt. We excluded all 399 completed blocks and reran the full 576-block schedule from the beginning. The download identifies both runs."]),
      "The [cloud study](#cloud) tested alpha.15 on separate servers and clients.",
    ],
    followup: data.tests.map(t => ({
      id: t.id, name: testLabel(t.id, t.name), rounds: data.rounds, columns: t.columns,
      rows: Object.entries(t.configurations).map(([id, cell]) => ({
        id, name: roster[id].name, version: roster[id].version,
        metrics: t.columns.map((_, j) => {
          const vs = cell.rounds.map(r => r[j])
          return [typical(vs, data.rounds), Math.min(...vs), Math.max(...vs)]
        })
      })),
    })),
  }
}

function developmentResults(rows: ReturnType<typeof summarize>[], edition: string, archived = false) {
  const { rounds, savesPerLaunch } = archived ? dev17 : development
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
      "We made up to " + savesPerLaunch + " edits per launch. We calculated the median edit time for each launch, then took the median across " + rounds + " launches. Ranking requires a clean shutdown every time and all " + (rounds * savesPerLaunch) + " edits to keep the page, counter and search filter intact. Startup requires all " + rounds + " clicks.",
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
  Object.entries(dev17.servers).map(([id, server]) => summarize(id, server, dev17.rounds, dev17.savesPerLaunch)), "17", true
)
