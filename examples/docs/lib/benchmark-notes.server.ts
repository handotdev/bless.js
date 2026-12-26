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
export const archives = [
  { version: "0.2.0-alpha.17", sdk: 882674, generator: 80089, runtime: 17312133 },
  { version: "0.2.0-alpha.16", sdk: 912554, generator: 80085, runtime: 17293416 },
  { version: after.version, sdk: after.compressed, generator: 80085, runtime: 17293416 },
]
const latest = archives[0]
export const archiveChange = (100 * (1 - latest.sdk / after.compressed)).toFixed(1)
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

// The same summary drives the headline, the guide and the downloadable table.
export const cloud: CloudResults = benchmarks.cloud

function cloudSections(study: CloudResults) {
  const r = study.registered
  const [lo, hi] = r.interval.map(n => (100 * n).toFixed(1))
  const probability = r.exactP < 0.0001 ? "p < 0.0001" : "p = " + r.exactP.toFixed(4)
  const windows = r.postHoc
  const drift = r.flags["within-block-drift"] ?? 0
  const controls = [study.expanded, study.defaultPair].map(x => x.pairs)
  const viteComparison = (key: string, label: string) => {
    const group = study.expanded.cells.find(c => c.key === key)!
    const peer = group.changes.find(c => c.other === "vite")!
    const direction = peer.pct > 0 ? "lower" : "higher"
    return `${Math.abs(peer.pct).toFixed(1)}% ${direction} on ${label} (faster on ${peer.improved} of ${group.pairs} pairs)`
  }
  return [{
    id: "cloud", title: "AWS and Google Cloud", cloud: true, text: [
      `Vessel standalone reduced median response time by more than ${r.margin}% against each of four React configurations on ${r.passed} of ${r.pairs} server and driver pairs. The study ${r.decision === "met" ? "met" : "did not meet"} its preselected target of at least ${r.threshold} pairs. All ${label(r.requests)} timed responses passed validation.`,
      `Each server rendered a fresh record from memory for ${study.clients} concurrent clients on a separate machine in the same zone. Each pair ran 12 matched rounds across two boots on December 25, 2026. We warmed each server for 30 seconds, then measured 60 seconds of traffic. The table gives each pair equal weight.`,
      "Filter by architecture, provider or both. The paired view shows how much time Vessel saved or lost on the same machines. The additional frameworks and previous release ran in separate, shorter comparisons.",
      `The comparison with a custom Vite + React server depended on the machine group. Using the median of within-pair changes, standalone latency was ${viteComparison("arm64", "ARM64")} and ${viteComparison("x64", "x64")}. The groups used different VM families and regions, so we can’t attribute that difference to the CPU architecture alone.`
    ],
  }, {
    id: "cloud-method", title: "Reading the cloud results", text: [
      "The four comparisons were Next.js App Router, Next.js Pages Router, React Router on Node and TanStack Start. For each pair we calculated the percentage reduction in p50 time within each round, then took the median for each comparison. The smallest of the four had to exceed 10%. Any delivery or validation error counted against the pair.",
      `The exact 95% interval for the probability of clearing that margin was ${lo}% to ${hi}% (two-sided binomial test against 50%, ${probability}). This assumes independent draws from this machine mix. The sample is 30 application VMs. The millions of individual requests are repeated observations on those machines.`,
      "The paired view compares both servers within each round. We first take the median change for each machine, then the median across machines. We calculate percentages and milliseconds separately. The pair count shows how often the median percentage favored Vessel by any amount. Only the joint React result uses the 10% margin.",
      "For all 30 pairs, the bounds on the median reduction use the eighth and twenty-third ordered changes. Under the same independence assumption, the intervals cover all eight React comparisons together with at least 95.8% confidence. For the six shorter comparisons the corresponding figure is 96.8%. Smaller groups show the observed range.",
      r.flaggedPairs
        ? `We kept all ${r.flaggedBlocks} warnings across ${r.flaggedPairs} pairs in the score. In ${drift} blocks, median latency changed by more than 20% between the first and last ten seconds. Google Cloud T2A accounted for ${windows.flagsByCell["B-arm64"]} warnings. Across all machines, ${windows.flagsByServer.vessel} were on standalone and ${windows.flagsByServer.default} on default. Counting every pair with a warning as a failure leaves ${r.cleanPasses} passes, ${r.cleanPasses >= r.threshold ? "enough to meet" : "below"} the target of ${r.threshold}.`
        : "No pair crossed the preset diagnostic thresholds for drift, driver load, dispatch delay, socket reuse or system pressure.",
      `After scoring, we tried two checks. Removing all six measurements in each of the ${windows.omittedRounds} affected rounds left ${windows.omitPasses} of ${r.pairs} pairs above the margin. Comparing standalone’s slower ten-second window against each peer’s faster window across all rounds gave ${windows.endpointPasses} of ${r.pairs}. Neither check explains the variation or changes the original test.`,
      "We used 17 AWS and 13 Google Cloud pairs across x64 and ARM64, with four virtual CPUs per server. We reused the VM allocations from a paused alpha.12 test and started fresh sessions. All reported timings use alpha.15 and the comparison builds. VM identity does not guarantee distinct physical hosts. Shared infrastructure may affect independence. The test excludes databases, external services, TLS and CDNs. It cannot predict a particular deployment or isolate the effect of Blood.",
      `The additional framework test covered ${controls[0]} pairs in six rounds per pair. The separate comparison of the default servers covered ${controls[1]} pairs in four rounds. Each used five seconds of warmup and ten seconds of measurement. These comparisons are exploratory. The statistical test applies only to the joint React comparison above.`,
    ],
  }]
}

const sections = [
  {
    id: "server-modes", title: "What the Vessel rows mean", text: [
      "Both builds run the same React app and use Blood for HTTP. They differ in how they run your server code.",
      "Vessel default runs loaders and renders React in a separate Node.js process. Use `npm run build` and `npm start`. This mode supports the full routing feature set and native Node addons.",
      "Vessel standalone bundles the app, public assets and an embedded V8 engine in one executable. Our tests used one worker. It renders pages and runs APIs without a Node.js installation on the host. Build it with `npm run build -- --standalone`. This experimental mode supports fewer Node APIs and routing features.",
      "The direct Node control also uses the regular build. It lets Node handle HTTP as well as rendering. We measured each complete configuration, so differences include the cost of moving requests between processes."
    ],
    after: "[Compare deployment options](/deployment#builds) or [build a standalone server](/deployment#part-4)."
  },
  {
    id: "browser-bytes", title: "External scripts, inline code and HTML", study: "scripts" as const, text: [
      `Vessel ${code(version)} sent zero bytes of JavaScript for a record page with a native Save form. Adding a React counter brought the external scripts to 70,447 bytes, 48.6% less than Next.js App Router ${code(frameworks.next.version)} on the same page. All three Vessel servers delivered the same script sizes.`,
      "Both apps read a cookie, query SQLite and handle a native POST to the same endpoint. Each visit saved and removed a record, checked both redirects and clicked the counter when scripting was enabled. Server Actions are outside this comparison."
    ],
    after: "We made 96 visits in fresh Chrome 159 contexts across two runs. Each page and server had six visits with scripting enabled and six with it disabled. All forms worked in both cases. [Try an HTML-only form](/data#forms) or [hydrate a single control](/rendering#islands)."
  },
  {
    id: "requests", title: "Reading the saved record", study: "timing" as const, text: [
      `At 16 clients, standalone Vessel served ${rate(0)} pages per second in the first run and ${rate(1)} in the repeat. Background work varied on the shared Apple M4 Pro. Compare complete servers within each run. These measurements cannot isolate the effect of Blood.`,
      "Readers alternated between anonymous and saved visits. We timed complete, uncompressed pages over reused local connections. We excluded writes, TLS and CDN caching. Each cell is the median of eight rounds with 192 warmups and 1,536 timed reads per server and client count."
    ],
    after: "Both runs used macOS ARM64 and Node.js 22.18.0. Both apps installed React 19.3.1. Next.js App Router bundles its own React canary. Vessel standalone used Blood and one V8 worker. The default server used Blood for HTTP and Node.js to render React."
  },
  {
    id: "package-versions", title: "npm downloads through alpha.17", text: [
      `The ${code("vessel-react")} archive for ${latest.version} is ${label(after.compressed - latest.sdk)} bytes smaller than alpha.15, a ${archiveChange}% reduction. These are the compressed files on npm, before installing dependencies.`,
      "The starter generator runs when creating an app. Only standalone builds fetch the platform runtime. The table shows bytes for Apple silicon. Browser JavaScript is measured separately.",
    ],
    comparison: {
      label: "Compressed npm archives in bytes",
      headings: ["Release", "SDK (bytes)", "Generator (bytes)", "Mac ARM64 runtime (bytes)"],
      short: ["SDK", "Generator", "Mac runtime"],
      rows: archives.map(({ version, sdk, generator, runtime }) => [version, label(sdk), label(generator), label(runtime)]),
    },
  },
  {
    id: "package", title: "SDK downloads through alpha.15", study: "package" as const, text: [
      `The ${code("vessel-react")} archive grew by ${label(sizeDelta)} bytes from alpha.14 to alpha.15. It is ${reduction.toFixed(1)}% smaller than alpha.12. Starting with alpha.13, standalone builds fetch a separate runtime for the chosen platform.`,
      "These are compressed SDK downloads from npm. Dependencies, the starter generator and optional runtime are separate downloads. For example, the alpha.15 Apple silicon runtime added 17,293,416 bytes on the first standalone build. Browser JavaScript is a separate cost."
    ],
    after: "[Upgrade an app](/start#upgrade) · [Choose a deployment](/deployment)"
  },
  {
    id: "sizes", title: "Project and page sizes", sizes: benchmarks.sizes, text: [
      "The 100-page catalog has a search field, a counter and client navigation. Choose a browser view to compare what a visitor needs. Choose a project view to see what the developer downloads, installs and builds.",
      "The default and standalone Vessel builds share the same dependencies. Standalone bundles its server runtime into one executable. Most other builds need a separate Node.js installation and some also need packages at runtime. Build size alone cannot tell you the total cost of deployment."
    ]
  },
  {
    id: "first-build", title: "From install to first build", text: [
      `Creating the alpha.15 starter downloaded ${label(median(setup.install_bytes))} bytes of npm archives, including dependencies. With the first standalone build the total was ${label(median(setup.total_bytes))} bytes. The resulting macOS executable was ${label(median(setup.executable_bytes))} bytes. The starter sent ${label(median(setup.external_bytes))} bytes of external JavaScript to Chrome.`,
      `We tested 12 fresh projects per release on Apple silicon with Node.js 22.18.0 and npm 10.9.3. The alpha.15 median was ${(median(setup.elapsed_ms) / 1000).toFixed(2)} seconds from project creation through the first build. A local npm mirror removes internet download time. The repeat build worked offline and produced an identical executable.`,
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
    id: "part-1", title: "Fresh HTML on Linux", table: "linux", text: [
      `At 32 clients, standalone Vessel ${code(version)} had ${headline.reduction.toFixed(1)}% lower median response time than Next.js App Router. A full response took ${value("linux", "vessel")} for Vessel and ${value("linux", "next")} for Next.js at p50. Vessel had the lower p50 in ${headline.wins} of 12 rounds.`,
      `Vessel used ${headline.cpuReduction.toFixed(1)}% less CPU time per request and ${headline.memoryReduction.toFixed(1)}% less resident memory across the server processes. At p95, responses took ${value("linux", "vessel", "end")} for Vessel and ${value("linux", "next", "end")} for Next.js.`,
      `The smallest median in this test was ${value("linux", "vite")} for a custom React server built with Vite. Vite supplies the build tools. This small server implements routing, server rendering and hydration for the catalog, with fewer features than a full framework.`,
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
      `Standalone Vessel served ${value("ssr", "vessel", "rate")} requests per second with a median response time of ${value("ssr", "vessel")}. The default server served ${value("ssr", "default", "rate")} requests per second at ${value("ssr", "default")}. Next.js App Router served ${value("ssr", "next", "rate")} requests per second at ${value("ssr", "next")}.`
    ]
  },
  {
    id: "part-4", title: "Signed-in shop on macOS", table: "shop", text: [
      "Shoppers searched the catalog, opened records, saved a record and removed it. Every ten requests included six fresh pages, two JSON reads and two SQLite writes. Each shopper had a separate session. The test checked the final list for every shopper against the database.",
      "The Pages Router used getServerSideProps for HTML. Both Next.js builds used an App Router handler for JSON. An additional 12-round comparison added Astro, SvelteKit, Nuxt and the custom Vite server. Choose Extended shop in the trial explorer to see it separately."
    ]
  },
  {
    id: "part-5", title: "Signed-in shop on Linux", table: "linux-shop", text: [
      "The Linux ARM64 virtual machine ran the same shop with a fresh SQLite database for each launch. One load generator drove both the single-client and 32-client workloads. The trial explorer includes both."
    ]
  },
  {
    id: "part-6", title: "How we measured", text: [
      "We tested alpha.15 from npm on December 25, 2026 UTC. The local machine was a 14-core Apple M4 Pro with macOS 26.6.2. The macOS catalog and shop used a Node.js 22.18.0 client. Linux used Node.js 26.15.1. All Node production servers in the catalog and shop used 26.15.1.",
      "Vessel standalone ran one embedded V8 worker. Vessel default used Blood and Node. TanStack Start used Nitro. React Router Serve and the Node adapter used the same application build. The summary charts show the Node adapter. The tables show both servers. React projects installed React 19.3.1.",
      "Astro used its Node adapter, a React island hydrated on load and its client router. SvelteKit used adapter-node. Nuxt used Nitro and Vue. The custom Vite server used React renderToString and hydrateRoot. The implementations produced the same interactive catalog with different routing and hydration strategies.",
      "For each workload we rotated server order and warmed each block. Clients reused HTTP connections on loopback and validated every response. Four driver threads shared the 32-client catalog. The server and driver shared the host, which can limit throughput.",
      "Each round reports time through the last byte at the 50th, 95th and 99th percentiles. The tables take the median of each statistic across rounds. The Linux headline uses the unrounded medians with Next.js App Router as the baseline. These repeated rounds on one computer describe the tested setup.",
      "CPU time and resident memory (RSS) cover the process tree. We took the larger RSS reading from before and after each timed block. Shared pages may count twice. Linux CPU measurements have clock-tick resolution."
    ]
  },
  {
    id: "part-7", title: "Browser and development", text: [
      "Chrome 159 opened the same record in 12 isolated contexts per configuration. The clock ran from production server launch to verified HTML and then to a working click. Chrome was already open. Client navigation timed the move back to the catalog.",
      "The warm-server test started the clock at navigation. After 32 valid warmup pages, each of 12 processes served three new Chrome contexts. The charts show the median across the 12 sets of three visits. First contentful paint uses the browser clock. The click test waits for the counter to change.",
      "For the catalog, we compressed each external script separately at gzip level 6. The total includes React or the corresponding runtime and application code. It excludes inline scripts, headers and HTML. The form study above uses the actual transferred response bodies.",
      "Build timings include 12 clean builds with dependencies and any standalone runtime already installed. Each edited build follows an unchanged rebuild. Vessel, Next.js, React Router and TanStack Start include type checks. The other build commands omit a separate check. Vite builds the client and server separately.",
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
