import alpha16 from "../public/benchmarks-alpha-16.json" with { type: "json" }
import alpha17 from "../public/benchmarks-alpha-17.json" with { type: "json" }
import benchmarks from "../public/benchmarks.json" with { type: "json" }
import { release } from "./delivery.server.ts"
import type { CloudResults, ReleaseMetric, SdkChanges } from "./cloud-results.ts"

// Generate the copy and the charts from the same download. Keep full precision
// until the final display step. These medians describe blocks on one computer.
const { headline, frameworks, studies } = benchmarks
const version = frameworks.vessel.version
const label = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 })
const code = (s: string) => "`" + s + "`"
const rate = (run: number) => label(release.reads[run][0].rows[0].rate)
const [before, after] = release.packages.slice(-2)
const sizeDelta = after.compressed - before.compressed
const reduction = 100 * (1 - after.compressed / release.packages[0].compressed)
// Compressed npm archives, checked byte for byte against the registry integrity values.
// Keep newer downloads separate from the dated measurements in delivery.json.
const measured = [alpha17.packages[1], alpha16.packages[1], alpha17.packages[0]].map(({ framework, generator }) => ({
  version: framework.version,
  sdk: framework.size,
  generator: generator.size,
}))
const archives = [
  { version: "0.2.0-alpha.18", sdk: 837453, generator: 80292 },
  ...measured,
]
const latest = archives[0]
const archiveChange = (100 * (1 - latest.sdk / after.compressed)).toFixed(1)
const { paths, starter } = benchmarks.releaseChecks
function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const i = Math.floor(sorted.length / 2)
  return (sorted[i] + sorted[sorted.length - 1 - i]) / 2
}
const setup = starter[starter.length - 1]
type FourCells = [string, string, string, string]
const exportTiming = benchmarks.releaseChecks.exports
const duration = (ms: number[]) => label(median(ms)) + " ms"
const exportRows = exportTiming.map((r): FourCells => [
  "α" + r.version.split(".").at(-1), label(r.concurrency), duration(r.immediate), duration(r.delayed)
])
const sdkChanges: SdkChanges[] = paths.map(test => ({
  id: test.id,
  label: test.label,
  rows: test.rows.map(row => {
    function stat(metric: ReleaseMetric) {
      const before = row.prior[metric]
      const after = row.current[metric]
      const savings = after.map((n, i) => 100 * (1 - n / before[i]))
      return {
        before: median(before), after: median(after),
        paired: median(savings), wins: savings.filter(n => n > 0).length
      }
    }
    return {
      id: row.id, label: row.label, clients: row.clients,
      values: { p50: stat("p50"), p95: stat("p95"), p99: stat("p99"), cpu: stat("cpu") }
    }
  }),
}))
function change(env: string, id: string, metric: ReleaseMetric = "p50") {
  const value = sdkChanges.find(p => p.id === env)!.rows.find(r => r.id === id)!.values[metric].paired
  return Math.abs(value) < 0.05 ? "about the same" : Math.abs(value).toFixed(1) + (value > 0 ? "% less" : "% more")
}

function value(study: string, id: string, metric: "median" | "rate" | "end" = "median") {
  const table = studies.find(s => s.key === study && s.clients === 32)!
  const row = table.series.find(s => s.id === id)!
  const sorted = [...row[metric]].sort((a, b) => a - b)
  const center = Math.floor(sorted.length / 2)
  const n = (sorted[center] + sorted[sorted.length - 1 - center]) / 2
  return metric === "rate" ? label(n) : n.toFixed(3) + " ms"
}

const excluded = Object.entries(benchmarks.development)
  .filter(([, result]) => result.valid_series !== 12)
  .map(([id, result]) => {
    const name = frameworks[id as keyof typeof frameworks].name
    return `${name} retained state on ${result.retained} of ${result.edits} observed edits and completed ${result.valid_series} of 12 sequences.`
  }).join(" ")

// The cloud table and its downloadable data use the same summary.
export const cloud: CloudResults = benchmarks.cloud

function cloudSections(study: CloudResults) {
  const r = study.registered
  const group = r.cells.find(c => c.key === "all")!
  const app = group.changes.find(c => c.other === "next")!
  const router = group.changes.find(c => c.other === "router-node")!
  return [{
    id: "cloud", title: "Fresh HTML on AWS and Google Cloud", cloud: true, text: [
      `For alpha.15, we tested Vessel against four configurations of three React frameworks across ${r.pairs} server and load generator pairs. We used both routers in Next.js, TanStack Start and React Router with its Node adapter.`,
      `Vessel’s median paired reduction in response time was ${app.pct.toFixed(1)}% against Next.js App Router and ${router.pct.toFixed(1)}% against React Router. Each request rendered a fresh record from memory for one of ${study.clients} concurrent clients.`,
      `These figures describe one workload. We selected this comparison after collecting the results. The original study’s pass criterion covered a different server configuration. It does not apply to these comparisons.`,
    ],
  }, {
    id: "cloud-method", title: "How we measured across machines", text: [
      `We used 17 AWS and 13 Google Cloud pairs. Each pair had a four-vCPU application server and a separate load generator in the same zone. Hosts may share physical infrastructure. Each pair completed 12 matched rounds across two boots on one day, with 30 seconds of warmup followed by 60 seconds of measurement per server.`,
      `The React comparison includes ${label(r.requests)} checked responses with ${r.errors} errors across the five configurations shown. We kept all ${r.flaggedBlocks} timing warnings across ${r.flaggedPairs} pairs. These blocks differed by more than 20% in p50 between their first and last ten seconds.`,
      "For each round we divide Vessel’s p50 by the other server’s p50, subtract that ratio from one and express it as a percentage. We take the median across rounds for each pair, then across pairs. A ratio of the displayed time medians can give a different answer.",
      "The bounds use the eighth and twenty-third ordered changes among 30 pairs. For smaller groups, we show the observed range. Groups overlap. Each pair counts once within a group, regardless of request volume.",
      "The additional frameworks ran in a separate six-round comparison without a matched Vessel result in this report. The release comparison measured alpha.15 against alpha.14 across four rounds. Each of these shorter tests used a five-second warmup and ten measured seconds per server. We keep their results separate.",
    ],
  }]
}

const sections = [
  {
    id: "server-modes", title: "How we ran Vessel", text: [
      "We built the app with `npm run build` and started it with `npm start`. Vessel uses Blood for HTTP. A separate Node.js process runs loaders and renders React. The charts include both processes.",
    ],
    after: "[See deployment options](/deployment#builds)"
  },
  {
    id: "browser-bytes", title: "External scripts, inline code and HTML", study: "scripts" as const, text: [
      `Vessel ${code(version)} sent zero bytes of JavaScript for a record page with a native Save form. Adding a React counter brought the external scripts to 70,447 bytes, 48.6% less than Next.js App Router ${code(frameworks.next.version)} on the same page. The script sizes matched in both runs.`,
      "Both apps read a cookie, query SQLite and handle a native POST to the same endpoint. Each visit saved and removed a record, checked both redirects and clicked the counter when scripting was enabled. Server Actions are outside this comparison."
    ],
    after: "We made 48 visits in fresh Chrome 159 contexts across two runs. Each page and server had six visits with scripting enabled and six with it disabled. All forms worked in both cases. [Try an HTML-only form](/data#forms) or [hydrate a single control](/rendering#islands)."
  },
  {
    id: "requests", title: "Reading the saved record", study: "timing" as const, text: [
      `At 16 clients, Vessel served ${rate(0)} pages per second in the first run and ${rate(1)} in the repeat. Background work varied on the shared Apple M4 Pro. Compare complete servers within each run. These measurements cannot isolate the effect of Blood.`,
      "Readers alternated between anonymous and saved visits. We timed complete, uncompressed pages over reused local connections. We excluded writes, TLS and CDN caching. Each cell is the median of eight rounds with 192 warmups and 1,536 timed reads per server and client count."
    ],
    after: "Both runs used macOS ARM64 and Node.js 22.18.0. Both apps installed React 19.3.1. Next.js App Router bundles its own React canary."
  },
  {
    id: "package-versions", title: `npm downloads through ${latest.version.split("-")[1]}`, text: [
      `The ${code("vessel-react")} archive for ${latest.version} is ${label(after.compressed - latest.sdk)} bytes smaller than alpha.15 (${archiveChange}%). These are the compressed files on npm, before installing dependencies.`,
      "The generator creates the app. These downloads exclude dependencies. Browser JavaScript is measured separately.",
    ],
    comparison: {
      label: "Compressed npm archives in bytes",
      headings: ["Release", "SDK (bytes)", "Generator (bytes)"],
      short: ["SDK", "Generator"],
      rows: archives.map(({ version, sdk, generator }) => [version, label(sdk), label(generator)]),
    },
  },
  {
    id: "package", title: "SDK downloads through alpha.15", study: "package" as const, text: [
      `The ${code("vessel-react")} archive grew by ${label(sizeDelta)} bytes from alpha.14 to alpha.15. It is ${reduction.toFixed(1)}% smaller than alpha.12. From alpha.13, the SDK no longer includes platform runtimes.`,
      "The table compares compressed SDK downloads. Installing an application also downloads its dependencies.",
    ],
    after: "[Upgrade an app](/start#upgrade) · [Choose a deployment](/deployment)"
  },
  {
    id: "sizes", title: "Project and page sizes", sizes: benchmarks.sizes, text: [
      "The 100-page catalog has a search field, a counter and client navigation. Choose a browser view to compare what a visitor needs. Choose a project view to see what the developer downloads, installs and builds.",
      "Output can include copies of dependencies and browser assets. Adding these columns would count some files twice."
    ]
  },
  {
    id: "first-build", title: "Installing the starter", text: [
      `Creating the alpha.15 starter downloaded ${label(median(setup.install_bytes))} bytes of npm archives, including dependencies. We tested 12 projects per release on Apple silicon with Node.js 22.18.0 and npm 10.9.3, using a local mirror and an empty npm cache.`,
      "On the same Mac, the alpha.15 generator failed with `EEXIST` while copying the template on Node.js 24.24.0 and 26.15.1. The copy succeeded on 22.18.0, 22.24.0 and 24.5.0. This check covers new and empty folders. The [downloadable observations](#part-6) include the Node.js checks, transfers and timings for all four releases."
    ]
  },
  {
    id: "release", title: "What changed since alpha.14", changes: sdkChanges, text: [
      `Alpha.15 can reuse compressed responses. With 32 clients requesting a cached 64 KiB catalog over gzip, the default server took ${change("linux-blood-gzip", "catalog-warm")} time at p50 in Linux and ${change("mac-blood-gzip", "catalog-warm")} time on macOS.`,
      `The gain depended on reuse. Cycling through 32 records took ${change("linux-blood-cache", "keys32")} time in Linux. Cycling through 512 took ${change("linux-blood-cache", "keys512")} time. Fresh, uncompressed 256 KiB HTML took ${change("linux-blood", "html256")} time.`,
      `With 64 clients requesting fresh HTML containing a 256 KiB base64 field, the default server on Linux took ${change("linux-blood-load", "opaque-c64")} time at p50 and ${change("linux-blood-load", "opaque-c64", "p95")} at p95. The p95 time was higher in all 12 rounds. The same macOS test took ${change("mac-blood-load", "opaque-c64", "p95")} time at p95.`,
      `At 32 clients the p95 result varied. It took ${change("linux-blood-gzip", "opaque-high", "p95")} time in the first gzip test and ${change("linux-blood-load", "opaque-c32", "p95")} in the longer follow-up. Choose Concurrency for the longer tests.`,
      "Each row covers 12 matched rounds. Savings use the median percentage change calculated within rounds. Positive savings mean less time or CPU per request."
    ]
  },
  {
    id: "static-export", title: "Exporting 257 static pages", text: [
      `A static export renders one page at a time by default. With a simulated 4 ms delay in each record loader, alpha.15 took ${duration(exportTiming[1].delayed)} at the default setting and ${duration(exportTiming[3].delayed)} with ${code("vessel export --concurrency 16")}. When loaders returned immediately, parallelism made little difference.`,
      "We timed the full command on macOS across 12 rounds per setting. Every export produced one index and 256 record pages with the same visible content. The wait models independent data requests. A real service may limit how many requests it can handle at once."
    ],
    comparison: {
      label: "Median static export times by release and concurrency",
      headings: ["Release", "At once", "Immediate", "4 ms wait"] as FourCells,
      rows: exportRows
    },
    after: "[Deploy a static site](/deployment#export)"
  },
  ...cloudSections(cloud),
  {
    id: "part-1", title: "Fresh HTML on Linux with alpha.15", table: "linux", text: [
      `At 32 clients, Vessel ${code(version)} had ${headline.reduction.toFixed(1)}% lower median response time than Next.js App Router. A full response took ${value("linux", "vessel")} for Vessel and ${value("linux", "next")} for Next.js at p50. Vessel had the lower p50 in ${headline.wins} of 12 rounds.`,
      `Vessel used ${headline.cpuReduction.toFixed(1)}% less CPU time per request and ${headline.memoryReduction.toFixed(1)}% less resident memory across the server processes. At p95, responses took ${value("linux", "vessel", "end")} for Vessel and ${value("linux", "next", "end")} for Next.js.`,
      "These are local results for a 100-page catalog in a Linux ARM64 virtual machine on an Apple M4 Pro. Each request rendered fresh HTML using in-memory data and a new identifier. A different workload, deployment or client count can change the order."
    ]
  },
  {
    id: "part-2", title: "Explore the trials", explorer: true, text: [
      "Choose a workload, a measurement and a comparison server. Select a round to inspect the underlying results. Each bar starts at the median across rounds. The dots show individual rounds.",
      "The percentage beside the chart compares the two displayed values. Paired change compares the two servers within each round first, then takes the median. The Pages Router view isolates two rows from the macOS catalog."
    ]
  },
  {
    id: "part-3", title: "Fresh HTML on macOS", table: "ssr", text: [
      `At 32 clients, Vessel served ${value("ssr", "vessel", "rate")} requests per second with a median response time of ${value("ssr", "vessel")}. Next.js App Router served ${value("ssr", "next", "rate")} requests per second at ${value("ssr", "next")}.`
    ]
  },
  {
    id: "part-4", title: "Signed-in shop on macOS", table: "shop", text: [
      "Shoppers searched the catalog, opened records, saved a record and removed it. Every ten requests included six fresh pages, two JSON reads and two SQLite writes. Each shopper had a separate session. The test checked the final list for every shopper against the database.",
      "The Pages Router used getServerSideProps for HTML. Both Next.js builds used an App Router handler for JSON. An additional 12-round comparison added Astro, SvelteKit and Nuxt. Choose Extended shop in the trial explorer to see it separately."
    ]
  },
  {
    id: "part-5", title: "Signed-in shop on Linux", table: "linux-shop", text: [
      "The Linux ARM64 virtual machine ran the same shop with a fresh SQLite database for each launch. One load generator drove both the single-client and 32-client workloads. The trial explorer includes both."
    ]
  },
  {
    id: "part-6", title: "How we measured alpha.15", text: [
      "We tested alpha.15 from npm on December 25, 2026 UTC. The local machine was a 14-core Apple M4 Pro with macOS 26.6.2. The macOS catalog and shop used a Node.js 22.18.0 client. Linux used Node.js 26.15.1. All Node production servers in the catalog and shop used 26.15.1.",
      "Vessel used Blood and Node. TanStack Start used Nitro. React Router Serve and the Node adapter used the same application build. The summary charts show the Node adapter. The tables show both servers. React projects installed React 19.3.1.",
      "Astro used its Node adapter, a React island hydrated on load and its client router. SvelteKit used adapter-node. Nuxt used Nitro and Vue.",
      "For each workload we rotated server order and warmed each block. Clients reused HTTP connections on loopback and validated every response. Four driver threads shared the 32-client catalog. The server and driver shared the host, which can limit throughput.",
      "Each round reports time through the last byte at the 50th, 95th and 99th percentiles. The tables take the median of each statistic across rounds. The alpha.15 Linux chart uses the unrounded medians with Next.js App Router as the baseline. These repeated rounds on one computer describe the tested setup.",
      "CPU time and resident memory (RSS) cover the process tree. We took the larger RSS reading from before and after each timed block. Shared pages may count twice. Linux CPU measurements have clock-tick resolution."
    ]
  },
  {
    id: "part-7", title: "Browser and development in alpha.15", text: [
      "Chrome 159 opened the same record in 12 isolated contexts per configuration. The clock ran from production server launch to verified HTML and then to a working click. Chrome was already open. Client navigation timed the move back to the catalog.",
      "The warm-server test started the clock at navigation. After 32 valid warmup pages, each of 12 processes served three new Chrome contexts. The charts show the median across the 12 sets of three visits. First contentful paint uses the browser clock. The click test waits for the counter to change.",
      "For the catalog, we compressed each external script separately at gzip level 6. The total includes React or the corresponding runtime and application code. It excludes inline scripts, headers and HTML. The form study above uses the actual transferred response bodies.",
      "Build timings include 12 clean builds with dependencies already installed. Each edited build follows an unchanged rebuild. Vessel, Next.js, React Router and TanStack Start include type checks. The other build commands omit a separate check.",
      "In the first development run, one Astro page failed to connect after a temporary port opened. We repeated the entire run for every framework. The charts use that second run, including the time spent waiting for Astro and Nuxt to report readiness. The download keeps both sets of launches.",
      "Each of 12 development launches attempts ten edits. An edit must update the heading and preserve the counter, search filter and document through two animation frames. We take the median of ten edits within a launch, then the median across launches. Only complete sets of 12 sequences qualify.",
      ...(excluded ? [excluded + " The download includes the full edit coverage."] : [])
    ]
  }
]

export function result(id: string) {
  const section = sections.find(item => item.id === id)
  if (!section) throw new Error("No benchmark section " + id)
  return section
}
