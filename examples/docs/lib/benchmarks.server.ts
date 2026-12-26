import catalog from "../public/benchmarks.json" with { type: "json" }
import { benchmarkPage } from "./contents.ts"
import { release } from "./delivery.server.ts"
import { archiveChange, archives, cloud, result } from "./benchmark-notes.server.ts"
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
  explorer?: boolean
  cloud?: boolean
  sizes?: typeof catalog.sizes
  changes?: SdkChanges[]
  comparison?: { label: string, headings: string[], short?: string[], rows: string[][] }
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
const { median, reduction } = catalog.headline

function metric(key: string): Metric {
  const source = catalog.metrics.find(m => m.key === key)!
  const hasAdapter = source.values.some(row => row.id === "router-node")
  const values = source.values
    .filter(row => row.id !== "router" || !hasAdapter)
    .map(row => row.id === "router-node" ? { ...row, id: "router" } : row)
    .sort((a,b) => a.value - b.value)
  const { label, detail, unit, precision } = source
  return { key, label, detail, unit, precision, values }
}

export function highlights() {
  const { pages, node, ...primary } = frameworks
  const { passed, pairs, margin, flaggedPairs, cleanPasses, threshold } = cloud.registered
  const charts = [
    metric("latency"),
    { ...metric("memory"), label: "Server memory", detail: "Linux ARM64 · Resident memory (RSS)" },
    { ...metric("js"), detail: "Gzipped scripts on the first visit" },
    { ...metric("build"), detail: "100 pages · Dependencies installed" },
    { ...metric("edit"), detail: "120 saves with state preserved per qualifying framework" },
  ]
  return {
    frameworks: primary,
    archive: { version: archives[0].version, bytes: archives[0].sdk, change: archiveChange },
    replication: { passed, pairs, margin, flagged: flaggedPairs, cleanPasses, threshold, clients: cloud.clients },
    headline: { median, reduction },
    metrics: charts.map(chart => ({ ...chart, values: chart.values.filter(row => row.id !== "pages" && row.id !== "node") })),
  }
}

// The web page and the Markdown report share this order, copy and measured data.
// Keep the original fragment ids for links from older guides and release notes.
function details(id: string): BenchmarkSection {
  return { ...result(id), collapsed: true }
}

const groups: Group[] = [
  {
    id: "server", title: "Server", caption: "Alpha.15 · 100-page catalog · Apple M4 Pro · 12 rounds",
    sections: [
      { id: "response-time", charts: [metric("latency")] },
      { ...result("part-2"), title: "Compare workloads", after: "[What do the Vessel rows mean?](#server-modes)" },
      { id: "server-resources", charts: ["cpu", "memory", "median", "rss"].map(metric) },
      result("requests"),
    ],
  },
  {
    id: "machines", title: "Cloud servers", caption: "Alpha.15 · 30 pairs · 32 clients",
    sections: [result("cloud"), details("cloud-method")],
  },
  {
    id: "browser", title: "Browser", caption: "Fresh visits in Chrome · Lower is better",
    sections: [
      { id: "catalog-browser", charts: ["js", "click", "html", "nav", "paint", "resident"].map(metric) },
      { id: "delivery", title: "How much JavaScript does a form need?", text: [
        "Both apps save a record with a native form. Adding a React counter changes what each app sends to the browser.",
      ], charts: release.initial, after: "The form tests measure external script transfers. The catalog test compresses each script with gzip. [Try an HTML-only form](/data#forms) or [hydrate a single control](/rendering#islands)." },
      details("browser-bytes"),
    ],
  },
  {
    id: "development", title: "Development", caption: "100 pages · Dependencies installed · Lower is better",
    sections: [
      { id: "builds", charts: ["edit", "startup", "build", "rebuild"].map(metric),
        after: "The edit chart includes only complete sequences with state preserved. [Read the test conditions](#part-7)." },
      result("sizes"), result("package-versions"), details("package"), details("first-build"), details("static-export"),
    ],
  },
  {
    id: "releases", title: "Release comparisons", caption: "Matched rounds · Same workload and server mode",
    sections: [result("release")],
  },
  {
    id: "methodology", title: "Method and detailed results", caption: "Individual rounds are available in the downloads",
    sections: [
      result("server-modes"), details("part-6"), details("part-7"),
      details("part-1"), details("part-3"), details("part-4"), details("part-5"),
    ],
  },
]

export function benchmarkReport() {
  return {
    ...benchmarkPage, groups, frameworks, reduction, cloud,
    trials: { release, studies: catalog.studies, frameworks: catalog.frameworks },
  }
}
