import { recent, latestCharts, latestFrameworks, latestHeadline, linuxSection, developmentSection, previousLinux, previousDevelopment } from "./latest.server.ts"
import { stressSection } from "./stress.server.ts"
import { followupSection, previousSection, latestSection, type FollowupViews } from "./followup.server.ts"
import catalog from "../public/benchmarks.json" with { type: "json" }
import { benchmarkPage } from "./contents.ts"
import { describeMetric } from "./benchmark-copy.ts"
import { release } from "./delivery.server.ts"
import { cloud, result } from "./benchmark-notes.server.ts"
import type { SdkChanges } from "./cloud-results.ts"

export type Metric = {
  key: string
  label: string
  detail: string
  unit: string
  precision: number
  values: { id: string, value: number, version?: string }[]
}

export type BenchmarkSection = {
  id: string
  title?: string
  text?: string[]
  charts?: Metric[]
  latest?: Metric[]
  explorer?: boolean
  cloud?: boolean
  sizes?: typeof catalog.sizes
  followup?: FollowupViews
  changes?: SdkChanges[]
  download?: { path: string, label: string }
  comparison?: { label: string, brands?: string[], headings: string[], short?: string[], rows: string[][] }
  study?: "scripts" | "timing" | "package"
  table?: string
  collapsed?: boolean
  after?: string
}

type Group = { id: string, title: string, caption: string, sections: BenchmarkSection[] }

// The summary charts use the React Router adapter when both servers were measured.
// Keep both implementations in the detailed tables and the round explorer.
const { "router-node": adapter, ...rest } = catalog.frameworks
const frameworks = { ...rest, router: { ...adapter, name: "React Router" } }
const { reduction } = catalog.headline

function metric(key: string): Metric {
  const source = catalog.metrics.find(m => m.key === key)!
  const hasAdapter = source.values.some(row => row.id === "router-node")
  const values = source.values
    .filter(row => row.id !== "router" || !hasAdapter)
    .map(row => row.id === "router-node" ? { ...row, id: "router" } : row)
    .sort((a,b) => a.value - b.value)
  const { label, detail, unit, precision } = source
  return describeMetric({ key, label, detail, unit, precision, values })
}

// These two comparisons are already in the downloads. Keep the chart
// values tied to their source rows, including the exact byte divisor.
function buildSize(): Metric {
  const folder = catalog.sizes.find(panel => panel.id === "darwin")!
  const index = folder.columns.indexOf("Build")
  const values = folder.rows.map(row => ({ id: row.id, value: row.values[index] / folder.divisor }))
  return describeMetric({
    key: "build-size", label: "Build", detail: folder.label, unit: folder.unit, precision: 2,
    values: values.sort((a, b) => a.value - b.value),
  })
}

function cloudTime(field: "p50" | "p95"): Metric {
  const group = cloud.registered.cells.find(cell => cell.key === "all")!
  const values = group.servers.map(row => ({
    id: row.id === "router-node" ? "router" : row.id, value: row[field],
  }))
  return describeMetric({
    key: "cloud-" + field, label: field, detail: group.label, unit: "ms", precision: 2,
    values: values.sort((a, b) => a.value - b.value),
  })
}

export function highlights() {
  return {
    frameworks: latestFrameworks,
    headline: latestHeadline,
    metrics: latestCharts,
  }
}

// The web page and the Markdown report share this order, copy and measured data.
// Keep the original fragment ids for links from older guides and release notes.
function details(id: string): BenchmarkSection {
  return { ...result(id), collapsed: true }
}

const groups: Group[] = [
  {
    id: "current", title: "Vessel alpha.18", caption: "Server performance on Linux and macOS",
    sections: [
      { id: "latest-results", latest: recent("latency") },
      { ...linuxSection, collapsed: true },
      { id: "server-resources", latest: recent("cpu", "memory") },
      { ...latestSection, collapsed: true },
      { ...stressSection, collapsed: true },
    ],
  },
  {
    id: "browser", title: "In the browser", caption: "Alpha.18 · A first visit in Chrome on macOS",
    sections: [
      { id: "catalog-browser", latest: recent("js", "click") },
      { id: "page-timing", title: "Opening a page on a running server", collapsed: true,
        latest: recent("paint", "resident"),
        after: "We opened the page in a new browser session each time. [See more macOS tests](#alpha-18)." },
      { id: "delivery", title: "How much JavaScript does a form need?", text: [
        "In a separate test on alpha.15, we built a page with a Save button, then added a React counter.",
      ], charts: release.initial, after: "These charts count the script bytes that Chrome received. [Try the HTML form](/data#forms) or [add one interactive component](/rendering#islands)." },
      details("browser-bytes"),
    ],
  },
  {
    id: "development", title: "Development and builds", caption: "Alpha.18 · The same 100-page app on macOS",
    sections: [
      { id: "builds", latest: recent("build", "size"),
        after: "Each framework bundles different dependencies. [Compare installed sizes on alpha.15](#sizes)." },
      { id: "development-speed", latest: recent("startup", "edit"),
        after: "The edit chart includes only complete runs that kept the counter and search filter intact. [See the checks](#dev-18)." },
      { ...developmentSection, collapsed: true },
    ],
  },
  {
    id: "machines", title: "Cloud performance", caption: "Alpha.15 · AWS and Google Cloud",
    sections: [
      { ...result("cloud-times"), charts: [cloudTime("p50"), cloudTime("p95")],
        after: "Each chart shows the median across machine pairs. Each pair counts equally. [See the calculation](#cloud-method)." },
      details("cloud"), details("cloud-method"),
    ],
  },
  {
    id: "releases", title: "Vessel releases", caption: "Package sizes and changes between versions",
    sections: [
      details("package-versions"), previousLinux, { ...previousSection, collapsed: true }, previousDevelopment,
      { ...followupSection, collapsed: true }, details("release"), details("package"), details("first-build"), details("static-export"),
    ],
  },
  {
    id: "server", title: "Earlier catalog tests", caption: "Alpha.15 · Individual rounds and additional tests",
    sections: [
      { ...details("part-2"), after: "[How we ran Vessel](#server-modes) · [Test setup](#part-6)" },
      { id: "response-time", title: "Page response time, CPU and memory on Linux", collapsed: true,
        charts: ["latency", "cpu", "memory"].map(metric) },
      details("part-1"), { ...details("part-3"), charts: ["median", "rss"].map(metric) }, details("requests"),
      { id: "browser-timings", title: "Page loads and navigation in Chrome", collapsed: true,
        charts: ["js", "click", "html", "nav", "paint", "resident"].map(metric) },
      { id: "build-timing", title: "Development, builds and rebuilds", collapsed: true,
        charts: [metric("build"), buildSize(), metric("startup"), metric("edit"), metric("rebuild")] },
      details("sizes"),
    ],
  },
  {
    id: "methodology", title: "How we tested", caption: "Setup, versions and calculations",
    sections: [
      { id: "method", text: [
        "Each framework served the same catalog page from data in memory. We timed each request until the full response arrived. The median (p50) is the middle time. At p95, 95% of responses arrived in that time or less.",
        "The headline compares Vessel with Next.js App Router using 32 clients on the same Linux machine. We calculated each median per round, then took the median across rounds. The alpha.18 charts show one setup per framework. The tables also show Next.js Pages Router and the earlier Vessel release.",
        "For alpha.18, see the [Linux tests](#linux-18), [macOS tests](#alpha-18) and [development tests](#dev-18). Each includes raw measurements. The [cloud study](#cloud-method) used separate machines and alpha.15.",
      ] },
      details("server-modes"), { ...details("part-6"), title: "Alpha.15 test environment and calculations" },
      { ...details("part-7"), title: "Alpha.15 browser, build and edit tests" },
      { ...details("part-4"), title: "Alpha.15 shop test on macOS" },
      { ...details("part-5"), title: "Alpha.15 shop test on Linux" },
    ],
  },
]

export function benchmarkReport() {
  return {
    ...benchmarkPage, groups, frameworks, reduction, cloud,
    latest: { frameworks: latestFrameworks, headline: latestHeadline },
    trials: { release, studies: catalog.studies, frameworks: catalog.frameworks },
  }
}
