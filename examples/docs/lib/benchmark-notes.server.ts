import alpha16 from "../public/benchmarks-alpha-16.json" with { type: "json" }
import alpha17 from "../public/benchmarks-alpha-17.json" with { type: "json" }
import alpha18 from "../public/benchmarks-alpha-18.json" with { type: "json" }
import benchmarks from "../public/benchmarks.json" with { type: "json" }
import { release } from "./delivery.server.ts"
import type { CloudResults, ReleaseMetric, SdkChanges } from "./cloud-results.ts"

// Generate the copy and the charts from the same download. Keep full precision
// until the final display step. These medians describe blocks on one computer.
const { headline, frameworks, studies, observations, versions } = benchmarks
const version = frameworks.vessel.version
const linux = studies.find(s => s.key === "linux" && s.clients === 32)!
const shop = studies.find(s => s.key === "shop" && s.clients === 32)!
const expandedShop = studies.find(s => s.key === "wide-shop" && s.clients === 32)!
const label = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 })
const code = (s: string) => "`" + s + "`"
const rate = (run: number) => label(release.reads[run][0].rows[0].rate)
const [before, after] = release.packages.slice(-2)
const dev = benchmarks.development.vessel
const chrome = versions.chrome.split(".")[0]
const sizeDelta = after.compressed - before.compressed
const reduction = 100 * (1 - after.compressed / release.packages[0].compressed)
// Compressed npm archives, checked byte for byte against the registry integrity values.
// Keep newer downloads separate from the dated measurements in delivery.json.
const archives = [alpha18.packages[1], alpha17.packages[1], alpha16.packages[1], alpha18.packages[0]].map(({ framework, generator }) => ({
  version: framework.version,
  sdk: framework.size,
  generator: generator.size,
}))
const latest = archives[0]
const archiveChange = (100 * (1 - latest.sdk / after.compressed)).toFixed(1)
const { paths, starter } = benchmarks.releaseChecks
const sdkRounds = paths[0].rows[0].current.p50.length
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
        paired: median(savings), rounds: savings.length, wins: savings.filter(n => n > 0).length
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
  .filter(([, result]) => result.valid_series !== result.observations.length)
  .map(([id, result]) => {
    const name = frameworks[id as keyof typeof frameworks].name
    return `${name} retained state on ${result.retained} of ${result.edits} observed edits and completed ${result.valid_series} of ${result.observations.length} sequences.`
  }).join(" ")

// The same summary drives the headline, the guide and the downloadable table.
export const cloud: CloudResults = benchmarks.cloud

function cloudSections(study: CloudResults) {
  const r = study.registered
  const group = r.cells.find(c => c.key === "all")!
  const app = group.changes.find(c => c.other === "next")!
  const router = group.changes.find(c => c.other === "router-node")!
  return [{
    id: "cloud-times", text: [
      `We tested the catalog on ${r.pairs} pairs of machines. In each pair, one served the app and the other sent requests from ${study.clients} clients in the same cloud zone.`,
    ],
  }, {
    id: "cloud", title: "Compare providers and server types", cloud: true, text: [
      `Across pairs, Vessel alpha.15 reduced median response time by ${app.pct.toFixed(1)}% compared with Next.js App Router and ${router.pct.toFixed(1)}% compared with React Router. These percentages compare the servers within each round.`,
    ],
  }, {
    id: "cloud-method", title: "Cloud setup and calculations", text: [
      "We chose these comparisons after collecting the data. The original study tested a different server configuration. Its pass criterion does not apply here. We ran both Next.js routers, TanStack Start and React Router with the Node adapter.",
      `We used ${r.pairs} server and load generator pairs, 17 on AWS and 13 on Google Cloud. Each pair had a four-vCPU application server and a separate load generator in the same zone. Hosts may share physical infrastructure. Each pair completed ${r.rounds} matched rounds across two boots on one day, with 30 seconds of warmup followed by 60 seconds of measurement per server.`,
      `The React comparison includes ${label(r.requests)} checked responses with ${r.errors} errors across the five configurations shown. We kept all ${r.flaggedBlocks} timing warnings across ${r.flaggedPairs} pairs. These blocks differed by more than 20% in p50 between their first and last ten seconds.`,
      "For each round we divide Vessel’s p50 by the other server’s p50, subtract that ratio from one and express it as a percentage. We take the median across rounds for each pair, then across pairs. A ratio of the displayed time medians can give a different answer.",
      "The bounds use the eighth and twenty-third ordered changes among 30 pairs. For smaller groups, we show the observed range. Groups overlap. Each pair counts once within a group, regardless of request volume.",
      `The other frameworks ran separately for ${study.expanded.rounds} rounds. That comparison has no matched Vessel result. We tested alpha.15 against alpha.14 over ${study.defaultPair.rounds} rounds. Both shorter tests used a five-second warmup and ten measured seconds per server.`,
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
    id: "browser-bytes", title: "See the form tests with and without JavaScript", study: "scripts" as const, text: [
      `Vessel ${code(version)} sent zero bytes of JavaScript for a record page with a native Save form. Adding a React counter brought the external scripts to 70,447 bytes, 48.6% less than Next.js App Router ${code(frameworks.next.version)} on the same page. All three Vessel servers delivered the same script sizes.`,
      "Both apps read a cookie, query SQLite and handle a native POST to the same endpoint. Each visit saved and removed a record, checked both redirects and clicked the counter when scripting was enabled. Server Actions are outside this comparison."
    ],
    after: "We made 48 visits in fresh Chrome 159 contexts across two runs. Each page and server had six visits with scripting enabled and six with it disabled. All forms worked in both cases. [Try an HTML-only form](/data#forms) or [hydrate a single control](/rendering#islands)."
  },
  {
    id: "requests", title: "Reading saved records from a database", study: "timing" as const, text: [
      `At 16 clients, Vessel served ${rate(0)} pages per second in the first run and ${rate(1)} in the repeat. Background work varied on the shared Apple M4 Pro. Compare complete servers within each run. These measurements cannot isolate the effect of Blood.`,
      "Readers alternated between anonymous and saved visits. We timed complete, uncompressed pages over reused local connections. We excluded writes, TLS and CDN caching. Each cell is the median of eight rounds with 192 warmups and 1,536 timed reads per server and client count."
    ],
    after: "Both runs used macOS ARM64 and Node.js 22.18.0. Both apps installed React 19.3.1. Next.js App Router bundles its own React canary."
  },
  {
    id: "package-versions", title: "npm downloads through " + latest.version.split("-")[1], text: [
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
    id: "sizes", title: "Compare page downloads, installed packages and builds", sizes: benchmarks.sizes, text: [
      "The browser measurements cover a first visit. The installation and build measurements cover the same 100-page app on disk."
    ]
  },
  {
    id: "first-build", title: "Installing the starter", text: [
      `Creating the alpha.15 starter downloaded ${label(median(setup.install_bytes))} bytes of npm archives, including dependencies. We tested ${setup.install_bytes.length} projects per release on Apple silicon with Node.js 22.18.0 and npm 10.9.3, using a local mirror and an empty npm cache.`,
      "On the same Mac, the alpha.15 generator failed with `EEXIST` while copying the template on Node.js 24.24.0 and 26.15.1. The copy succeeded on 22.18.0, 22.24.0 and 24.5.0. This check covers new and empty folders. The [catalog data](#downloads) includes the Node.js checks, transfers and timings for all four releases."
    ]
  },
  {
    id: "release", title: "What changed from alpha.14 to alpha.15", changes: sdkChanges, text: [
      `Alpha.15 can reuse compressed responses. With 32 clients requesting a cached 64 KiB catalog over gzip, the default server took ${change("linux-blood-gzip", "catalog-warm")} time at p50 in Linux and ${change("mac-blood-gzip", "catalog-warm")} time on macOS.`,
      `The gain depended on reuse. Cycling through 32 records took ${change("linux-blood-cache", "keys32")} time in Linux. Cycling through 512 took ${change("linux-blood-cache", "keys512")} time. Generating 256 KiB of uncompressed HTML took ${change("linux-blood", "html256")} time.`,
      `With 64 clients requesting pages that include a 256 KiB base64 field, the default server on Linux took ${change("linux-blood-load", "opaque-c64")} time at p50 and ${change("linux-blood-load", "opaque-c64", "p95")} at p95. The p95 time was higher in all ${sdkRounds} rounds. The same macOS test took ${change("mac-blood-load", "opaque-c64", "p95")} time at p95.`,
      `At 32 clients the p95 result varied. It took ${change("linux-blood-gzip", "opaque-high", "p95")} time in the first gzip test and ${change("linux-blood-load", "opaque-c32", "p95")} in the longer follow-up. Choose Concurrency for the longer tests.`,
      `Each row covers ${sdkRounds} matched rounds. Savings use the median percentage change within rounds. Positive savings mean less time or CPU per request.`
    ]
  },
  {
    id: "static-export", title: "Exporting 257 static pages", text: [
      `A static export renders one page at a time by default. With a simulated 4 ms delay in each record loader, alpha.15 took ${duration(exportTiming[1].delayed)} at the default setting and ${duration(exportTiming[3].delayed)} with ${code("vessel export --concurrency 16")}. When loaders returned immediately, parallelism made little difference.`,
      `We timed the full command on macOS over ${exportTiming[0].immediate.length} rounds per setting. Each export produced an index and 256 record pages. The delay models independent requests. A real service may limit how many requests it can handle at once.`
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
    id: "part-1", title: "How we measured response time", table: "linux", text: [
      `We ran each framework on the same Linux ARM64 virtual machine on an Apple M4 Pro. The server generated a record page for each request using data in memory. We timed the request through the last byte of HTML, before the browser drew the page.`,
      `${linux.clients} clients sent requests at the same time. For each framework, we ran ${linux.rounds} rounds of ${label(linux.samples)} measured requests after ${label(linux.warmup)} warmups per round. We took the median response time in each round, then the median of those results.`,
      `Vessel ${code(version)} took ${value("linux", "vessel")} and Next.js App Router took ${value("linux", "next")}. We calculated the ${headline.reduction.toFixed(1)}% reduction from the unrounded values. Vessel had a lower median in ${headline.wins} of ${linux.rounds} rounds.`,
      `At the 95th percentile, response times were ${value("linux", "vessel", "end")} and ${value("linux", "next", "end")}, respectively. Vessel used ${headline.cpuReduction.toFixed(1)}% less CPU time per request and ${headline.memoryReduction.toFixed(1)}% less server memory.`,
    ],
    after: "[See individual runs](#part-2) · [Check the test environment](#part-6)"
  },
  {
    id: "part-2", title: "Compare server tests", explorer: true, text: [
      "Try a page, a shop with a database, a JSON API or a static image. Each client sends one request at a time."
    ]
  },
  {
    id: "part-3", title: "Page requests and memory on macOS", table: "ssr", text: [
      `We repeated the page test on macOS. At 32 clients, Vessel served ${value("ssr", "vessel", "rate")} requests per second with a median response time of ${value("ssr", "vessel")}. Next.js App Router served ${value("ssr", "next", "rate")} requests per second at ${value("ssr", "next")}.`
    ]
  },
  {
    id: "part-4", title: "Signed-in shop on macOS", table: "shop", text: [
      "Shoppers searched the catalog, opened records, saved a record and removed it. Every ten requests included six page views, two JSON reads and two SQLite writes. Each shopper had a separate session. The test checked the final list for every shopper against the database.",
      `The main shop comparison used ${shop.rounds} rounds. The Pages Router used getServerSideProps for HTML. Both Next.js builds used an App Router handler for JSON. A separate ${expandedShop.rounds}-round test added Astro, SvelteKit and Nuxt. Choose the expanded shop in [server tests](#part-2) to see those results.`
    ]
  },
  {
    id: "part-5", title: "Signed-in shop on Linux", table: "linux-shop", text: [
      "The Linux ARM64 virtual machine ran the same shop with a fresh SQLite database for each launch. One load generator drove both the single-client and 32-client workloads. Both client counts are available in [server tests](#part-2)."
    ]
  },
  {
    id: "part-6", title: "Test environment and calculations", text: [
      `We installed Vessel ${code(version)} from npm and tested it on ${benchmarks.date} UTC. We used a 14-core Apple M4 Pro running macOS ${versions.macOS}. The test clients ran Node.js ${versions.macClient} on macOS and ${versions.linuxClient} on Linux. The catalog and shop servers ran Node.js ${versions.node}.`,
      "Vessel used Blood and Node. TanStack Start used Nitro. React Router Serve and the Node adapter used the same application build. The summary charts show the Node adapter. The tables show both servers. React projects installed React 19.3.1.",
      "Astro used its Node adapter, a React island hydrated on load and its client router. SvelteKit used adapter-node. Nuxt used Nitro and Vue.",
      "We varied the order of the servers in each round and sent warmup requests before timing them. The test client reused local HTTP connections and checked every response. Four driver threads handled the 32 clients in the catalog test. They shared a computer with the server, which can limit throughput.",
      "A round tests each framework once under the same conditions. The median (p50) is the middle response time. For p95 and p99, 95% and 99% of requests finished within the reported time in that round. We take the median of each statistic across rounds. The results describe this setup on one computer.",
      "CPU time and resident memory (RSS) cover the process tree. We took the larger RSS reading from before and after each timed block. Shared pages may count twice. Linux CPU measurements have clock-tick resolution."
    ]
  },
  {
    id: "part-7", title: "Browser, build and edit tests", text: [
      `Chrome ${chrome} opened the same record in ${observations.click.vessel.length} isolated sessions per server. We measured time from server launch until the browser received the full HTML and until a click changed the counter. Chrome was already open. Navigation measured the return to the catalog.`,
      `For the running server tests, we started timing when the browser requested the page. After 32 warmup pages, each of ${observations.resident.vessel.length} server processes handled three new visits. We took the median within each set of visits, then across sets. Chrome recorded first contentful paint.`,
      "For the catalog, we compressed each external script separately at gzip level 6. The total includes React or the corresponding runtime and application code. It excludes inline scripts, headers and HTML. The form study above uses the actual transferred response bodies.",
      `We timed ${observations.build.vessel.length} clean builds with dependencies already installed. Each edited build followed a rebuild with no changes. Vessel, Next.js, React Router and TanStack Start included type checks. The other build commands omitted a separate check.`,
      "In the first development run, one Astro page failed to connect after a temporary port opened. We repeated the entire run for every framework. The charts use that second run, including the time spent waiting for Astro and Nuxt to report readiness. The download keeps both sets of launches.",
      `Each of ${dev.observations.length} development launches included up to ${dev.observations[0].edits} edits. Every save had to update the heading and preserve the counter, search filter and document for two animation frames. We took the median within each launch and then across launches. Only complete runs qualified.`,
      ...(excluded ? [excluded + " The download includes the full edit coverage."] : [])
    ]
  }
]

export function result(id: string) {
  const section = sections.find(item => item.id === id)
  if (!section) throw new Error("No benchmark section " + id)
  return section
}
