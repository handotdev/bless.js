import catalog from "../public/benchmarks.json" with { type: "json" }
import { benchmarkPage } from "./contents.ts"
import { release } from "./delivery.server.ts"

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
  const { pages, ...primary } = frameworks
  const charts = [
    metric("latency"),
    { ...metric("memory"), label: "Server memory", detail: "Linux ARM64 · Resident memory (RSS)" },
    { ...metric("js"), detail: "Gzipped scripts on the first visit" },
    { ...metric("build"), detail: "100 pages · Dependencies installed" },
    { ...metric("edit"), detail: "120 saves per framework with state preserved" },
  ]
  return {
    frameworks: primary,
    headline: { median, reduction },
    metrics: charts.map(chart => ({ ...chart, values: chart.values.filter(row => row.id !== "pages") })),
  }
}

// The web page and the Markdown report share this order, copy and measured data.
// Keep the original fragment ids for links from older guides and release notes.
const groups: Group[] = [
  {
    id: "server", title: "Server", caption: "100-page catalog · Apple M4 Pro · 12 rounds",
    sections: [
      { id: "response-time", charts: [metric("latency")] },
      { id: "part-2", title: "Compare workloads", explorer: true },
      { id: "server-resources", charts: ["cpu", "memory", "median", "rss"].map(metric) },
      { id: "requests", title: "Throughput on a record page", study: "timing", text: [
        "Each request reads a cookie and queries SQLite. Readers alternate between anonymous visits and visits with a saved record. Compare servers within each run. Background work varied between runs.",
      ] },
    ]
  },
  {
    id: "browser", title: "Browser", caption: "Fresh visits in Chrome · Lower is better",
    sections: [
      { id: "catalog-browser", charts: ["js", "click", "html", "nav"].map(metric) },
      { id: "delivery", title: "How much JavaScript does a form need?", text: [
        "Both apps save a record with a native form. Adding a React counter changes what each app sends to the browser.",
      ], charts: release.initial, after: "The form tests measure external script transfers. The catalog test above compresses each script with gzip. [Try an HTML-only form](/data#forms) or [hydrate a single control](/rendering#islands)." },
      { id: "browser-bytes", title: "External scripts, inline code and HTML", study: "scripts", collapsed: true, text: [
        "Vessel `0.2.0-alpha.13` sent no scripts on the form page. With a counter it sent 70,447 external script bytes, 48.6% less than Next.js App Router `16.5.3`. All three Vessel servers delivered the same script sizes.",
      ] },
    ]
  },
  {
    id: "development", title: "Development", caption: "100 pages · Dependencies installed · Lower is better",
    sections: [
      { id: "builds", charts: ["edit", "startup", "build", "rebuild"].map(metric) },
      { id: "package", title: "SDK download size", study: "package", collapsed: true, text: [
        "Starting with `0.2.0-alpha.13`, the SDK downloads a separate runtime for standalone builds. That reduced the compressed `vessel-react` package size by 98.4%. These sizes exclude dependencies, the generator and the optional runtime.",
      ], after: "[Upgrade an app](/start#upgrade) · [Choose a deployment](/deployment)" },
    ]
  },
  {
    id: "methodology", title: "Methodology", caption: "December 2026 · Local measurements",
    sections: [
      { id: "part-6", title: "Server and hardware", collapsed: true, text: [
        "The fastest server varies with the workload. On macOS at 32 clients, TanStack Start handled more JSON requests per second and React Router served more large SVGs. The separate Next.js Pages Router run used the same Vessel executable.",
        "The main studies used a local Vessel 0.2.0-alpha.1 build, Next.js 16.5.3, TanStack Start 1.170.3 with Nitro and React Router 8.5.5. The charts use one React Router series. The detailed results also show React Router Serve where both servers ran the same application build. Projects pinned React 19.3.1. Next.js App Router bundled its own React canary.",
        "Vessel ran Blood with one embedded V8 worker. Other production servers ran on Node.js 26.15.1. The Node.js 22.18.0 client ran on the same 14-core M4 Pro with macOS 26.6.2. Linux tests ran in an ARM64 virtual machine. The driver reused HTTP connections on loopback, without TLS or a CDN.",
        "Within each round, p50 and p95 measure how long it took 50% and 95% of requests to reach the last byte. Summary tables show the median across rounds. We calculated the Linux reductions from the unrounded medians using Next.js App Router as the baseline.",
        "CPU time and resident memory (RSS) cover the server process tree. Summing RSS can count shared memory twice. The load generator shares the CPU with the servers and can limit throughput."
      ] },
      { id: "part-7", title: "Browser and build tests", collapsed: true, text: [
        "For the browser timings, Chrome 159 opened the same record and clicked a counter across 12 fresh process launches per configuration. First HTML and first interaction include process startup. Navigation measures the next client-side page change.",
        "For the catalog’s initial JavaScript chart, we tested Vessel 0.2.0-alpha.6 in 12 fresh Chrome sessions per build after warming the server. We compressed each external script separately at gzip level 6 and added the sizes. The totals include React and app code but exclude inline scripts and HTTP headers.",
        "Build times cover eight runs with dependencies installed. The Vessel production build emitted a standalone executable. Development used Blood with Node.js. For each framework we measured 12 dev launches and 120 edits. Each edit had to preserve the counter, the search and the current document through two animation frames."
      ] },
      { id: "form-tests", title: "Record page and form tests", collapsed: true, text: [
        "Both apps submit the same native form to `POST /pick`. The test saves and removes a record, checks the count after each redirect and clicks the counter when scripting is enabled. We made 96 visits in fresh Chrome 159 contexts across two runs. Each page and server had six visits with JavaScript enabled and six with it disabled. All forms worked in both cases.",
        "We timed complete, uncompressed form pages over reused local connections on December 25, 2026 (UTC). We excluded writes, TLS and CDN caching. Each cell is the median of eight rounds with 192 warmups and 1,536 timed reads per server and client count.",
        "The tests ran on macOS ARM64 with Node.js 22.18.0. Both apps installed React 19.3.1. Next.js also bundles a React canary. Standalone Vessel used Blood and one V8 worker. The default server used Blood for HTTP and Node.js to render React.",
        "With 16 clients, standalone Vessel served 27,820 pages per second in the first run and 21,164 in the repeat. At one client the default server and Node alone changed places. These results cannot isolate the effect of Blood."
      ] },
      { id: "part-1", title: "Fresh React HTML on Linux", table: "linux", collapsed: true, text: [
        "In the earlier 100-page catalog test with 32 concurrent clients, standalone Vessel `0.2.0-alpha.1` had 95.5% lower median response time (p50) than Next.js App Router. The median time to receive the full response was 0.69 ms for Vessel and 15.27 ms for Next.js. Vessel had a lower p50 in all 12 rounds.",
        "Vessel also used 94.6% less CPU time per request and 88.6% less resident memory across the server processes. At p95, response times were 1.19 ms for Vessel and 24.21 ms for Next.js.",
        "On December 24, 2026, we tested a 100-page React catalog in a Linux ARM64 virtual machine on an Apple M4 Pro. Each request rendered fresh HTML with a unique ID. Each client checked the response before sending another request."
      ] },
      { id: "part-3", title: "Fresh React HTML on macOS", table: "ssr", collapsed: true, text: [
        "On macOS, median response time was 0.86 ms for Vessel and 14.21 ms for Next.js App Router. Vessel served 33,388 requests per second and Next.js served 2,214. Each row summarizes the same 12 rounds on macOS."
      ] },
      { id: "part-4", title: "Signed-in record shop", table: "shop", collapsed: true, text: [
        "Each shopper searched the catalog, opened record pages, saved a record and removed it. Every ten requests included six fresh pages, two JSON reads and two SQLite writes. Each client had its own session. The test checked its final saved list against the database.",
        "Both Next.js routers ran in this study. The Pages Router used `getServerSideProps` for HTML. Both used an App Router handler for JSON."
      ] },
      { id: "part-5", title: "Preview on a shared Mac", table: "preview-overlap", collapsed: true, text: [
        "We repeated the shop test with the 0.2.0-alpha.2 standalone preview. A separate Linux x64 test ran on the same Mac. Compare servers within this table. The different background load makes it unsuitable for measuring the change between releases."
      ] },
    ]
  }
]

export function benchmarkReport() {
  return {
    ...benchmarkPage, groups, frameworks, reduction,
    trials: {
      release, studies: catalog.studies,
      frameworks: { ...catalog.frameworks, "router-node": frameworks.router },
    },
  }
}
