import linux from "../public/benchmarks-linux-17.json" with { type: "json" }
import current from "../public/benchmarks-alpha-17.json" with { type: "json" }
import development from "../public/benchmarks-dev-17.json" with { type: "json" }
import type { Metric } from "./benchmarks.server.ts"

type Sample = { rounds: number[][] }
type Save = { click: number | null, status: string, saves: number[][] }
type DevServer = { name: string, version: string, attempts: Save[] }

function median(ns: number[]) {
  const values = [...ns].sort((a, b) => a - b)
  const mid = Math.floor(values.length / 2)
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
    attempted: saves.length
  }
}
const attempts = Object.entries(development.servers).map(([id, server]) => summarize(id, server))
const devTimes = attempts.flatMap(row =>
  row.edit === null || ["prior", "pages"].includes(row.id) ? [] :
  [{ id: row.id, value: row.edit, version: row.version }]
).sort((a,b) => a.value - b.value)

const serverIds: Record<string, string> = { "router-node": "router" }
const servers: Record<string, { name: string, version: string }> = current.servers
export const latestFrameworks = Object.fromEntries(Object.entries(servers)
  .filter(([id]) => !["previous", "pages"].includes(id))
  .map(([id, server]) => [serverIds[id] ?? id, { name: id === "router-node" ? "React Router" : server.name, version: server.version }]))

function production(id: string, column: number) {
  const source = id === "html" ? linux : current
  const view = source.tests.find(t => t.id === id)
  if (!view) throw Error("Missing alpha.17 measurements for " + id)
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
  { key: "js", label: "Initial JavaScript", detail: "macOS · Gzipped scripts on the first visit", unit: "kB", precision: 1, values: production("browser", 0) },
  { key: "build", label: "Clean build", detail: "macOS · 100 pages · Dependencies installed", unit: "s", precision: 3, values: production("build", 0) },
  { key: "edit", label: "Edit to paint", detail: "macOS · 120 saves with state preserved", unit: "ms", precision: 1, values: devTimes },
]

export const latestSummary = "At 32 clients, Vessel served fresh HTML in " + p50.toFixed(3) +
  " ms at p50. Next.js App Router took " + reference.toFixed(3) + " ms. The homepage compares these two medians over 12 rounds in a Linux ARM64 VM."

function freshChanges() {
  const rows: Record<string, Sample> = linux.tests.find(t => t.id === "html")!.configurations
  function pair(id: string, baseline: string) {
    const values = rows[id].rounds.map(([ms], i) => 100 * (1 - ms / rows[baseline].rounds[i][0]))
    return { median: typical(values), wins: values.filter(x => x > 0).length, low: Math.min(...values), high: Math.max(...values) }
  }
  function change(n: number) {
    if (Math.abs(n) < 0.05) return "within 0.05% of the reference"
    return Math.abs(n).toFixed(1) + (n > 0 ? "% lower" : "% higher")
  }
  const next = pair("vessel", "next")
  const previous = pair("vessel", "previous")
  return [
    "Vessel had a lower p50 than Next.js App Router in " + next.wins + " of 12 rounds. The within-round reduction ranged from " +
      next.low.toFixed(1) + "% to " + next.high.toFixed(1) + "%. These are repeated runs on one machine.",
    "Alpha.17 had a lower p50 than alpha.15 in " + previous.wins + " of 12 rounds. Across paired rounds, the median change was " +
      change(previous.median) + ". Individual results ranged from " + change(previous.low) + " to " + change(previous.high) + ".",
  ]
}

export const linuxSection = {
  id: "linux-17", title: "Fresh requests on Linux", text: [
    latestSummary, ...freshChanges(),
    "The Linux guest ran on the same Apple M4 Pro as the macOS tests. The load generator shared the guest with each server. Each block used 1,024 warmups and 10,000 checked requests. All 4,320,000 measured responses in the nine rows shown passed validation.",
    "The [30-pair cloud study](#cloud) tested alpha.15 on separate servers and clients.",
  ],
  followup: linux.tests.map(t => ({
    id: t.id, name: t.name, columns: t.columns,
    rows: Object.entries(t.configurations).map(([id, cell]) => ({
      id, name: servers[id].name, version: servers[id].version,
      metrics: t.columns.map((_,j) => {
        const vs = cell.rounds.map(r => r[j])
        return [typical(vs), Math.min(...vs), Math.max(...vs)]
      })
    })),
  })),
}

const ms = (n: number | null) => n === null ? "Incomplete" : n.toLocaleString("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 })
export const developmentSection = {
  id: "dev-17", title: "Development startup and edits",
  text: [
    "Each launch starts from a clean project with dependencies installed. Startup includes the first working click in Chrome. Edit time runs from saving a heading to seeing its replacement after two animation frames.",
    "We attempted up to 10 edits per launch. Edit times are the median of 12 launch medians. An edit time requires 12 complete launches, including shutdown, and all 120 edits must preserve the document, counter and search filter. Startup requires all 12 clicks.",
    "Nuxt preserved state on 120 edits. One shutdown check failed, so we left its edit time unranked. The SvelteKit fixture reset state on 110 edits and one initial visit failed. These outcomes describe this test setup.",
  ],
  comparison: {
    label: "Development launch and edit times in milliseconds",
    headings: ["Configuration", "Startup (ms)", "Edit (ms)", "Kept state"],
    short: ["Startup (ms)", "Edit (ms)", "Kept state"],
    brands: attempts.map(row => row.id === "prior" ? "vessel" : row.id),
    rows: attempts.map(row => [row.name + " v" + row.version, ms(row.startup), ms(row.edit), row.kept + " / " + row.attempted]),
  },
  download: { path: "/benchmarks-dev-17.json", label: "Download the development measurements (JSON)" },
}
