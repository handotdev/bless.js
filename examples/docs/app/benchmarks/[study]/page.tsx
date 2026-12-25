import { useState } from "react"
import { Link, type LoadContext, type PageProps } from "vessel-react"
import { studyReport } from "../../../lib/study-report.server"
import { studyDate } from "../../../lib/studies"
import { format } from "../../../lib/trial-stats"
import { ChartGrid } from "../../benchmark-charts"
import { Metadata } from "../../metadata"
import { Page } from "../../site"
import { Delivery, ServerTable, Trials } from "../../trials"
import "../style.css"
import "./study.css"

export function load({ params }: LoadContext<"study">) {
  return studyReport(params.study)
}

type Report = PageProps<typeof load>["data"]["report"]

type CatalogReport = Extract<Report, { kind: "catalog" }>

function Cloud({ results, frameworks }: {
  results: NonNullable<CatalogReport["cloud"]>
  frameworks: Record<string, { name: string, version: string }>
}) {
  const [group, setGroup] = useState("all")
  const cell = results.cells.find(item => item.key === group)!
  const { previous } = results
  const groupName = (entry: typeof cell) => entry.key === "all"
    ? "All " + entry.pairs + " pairs" : entry.label + " · " + entry.pairs + " pairs"

  return <section id="cloud" className="benchmarkBlock">
    <h2>Fresh HTML on AWS and Google Cloud</h2>
    <p>One machine served the catalog while a second requested pages over 32 connections. On all {results.passed} pairs, standalone Vessel’s median response time was more than {results.margin}% lower than each of the four other React setups.</p>
    <div className="facts workload">
      <label className="cloudFilter">Server group
        <select value={group} onChange={event => setGroup(event.target.value)}>
          {results.cells.map(option => <option key={option.key} value={option.key}>{groupName(option)}</option>)}
        </select>
      </label>
      <ServerTable
        label={"Cloud results · " + groupName(cell)}
        columns={["Req/s", "p50 ms", "p95 ms", "p99 ms"]}
        rows={cell.servers.map(row => ({
          id: row.id,
          ...frameworks[row.id],
          values: [format(row.rate, 0), format(row.p50, 2), format(row.p95, 2), format(row.p99, 2)],
        }))}
      />
      <p className="footnote" aria-live="polite">{groupName(cell)} · {results.rounds} rounds per pair. Each value is the median across pairs after taking the median of each pair’s rounds.</p>
    </div>
    <p>On {results.flaggedPairs} pairs, median response time drifted by more than 20% during a run. The study kept those results. Counting every flagged pair as a failure would leave {results.cleanPasses} passes, below the study’s threshold of {results.threshold}.</p>
    <details className="benchmarkDetails">
      <summary>How a server pair passed</summary>
      <p>Each round tested six configurations. After 30 seconds of warmup, each server ran for 60 seconds. Every response had to be correct. Each request used a fresh identifier and an in-memory lookup. The test excluded database work, TLS, compression and CDN caching.</p>
      <p>Within each round, we calculated the percentage reduction in median response time (p50) from each comparison server to standalone Vessel. The median reduction across {results.rounds} rounds had to exceed {results.margin}% for each of Next.js App Router, Next.js Pages Router, TanStack Start and React Router. Dividing the table values can give a different result.</p>
    </details>
    <details className="benchmarkDetails">
      <summary>How did alpha 15 compare with alpha 14?</summary>
      <p>In separate, shorter runs, the default server’s median paired response time fell {format(previous.default.pct, 1)}%. It improved on {previous.default.improved} of {results.pairs} pairs. Standalone was close to unchanged, with a {format(Math.abs(previous.standalone.pct), 1)}% increase and lower times on {previous.standalone.improved} of {results.pairs} pairs.</p>
      <p>Each server ran for 10 seconds after a 5-second warmup. The default servers ran four matched rounds, and the standalone servers ran six. These exploratory comparisons use a different schedule from the table above.</p>
    </details>
  </section>
}

function Catalog({ report }: { report: CatalogReport }) {
  const extended = report.cloud !== null
  return <>
    {report.cloud && <Cloud results={report.cloud} frameworks={report.trials.frameworks} />}
    <section id="server" className="benchmarkBlock">
      <h2>{extended ? "Local server tests" : "Server response time"}</h2>
      <p>{extended ? "In these tests, the client and server shared one Mac. The Linux tests ran inside an ARM64 virtual machine." : "The headline times measure fresh HTML on Linux with 32 concurrent clients."} Both Vessel servers use Blood for HTTP. Standalone renders in one embedded V8 worker. The default server renders in a separate Node.js process.</p>
      {extended ? <p>For the signed-in shop, one in five requests wrote to SQLite. With 32 clients on Linux, median response time was 2.35 ms for standalone and 3.47 ms for the default server. Select Linux · Record shop to compare all seven configurations.</p>
        : <p>The result depended on the request. Standalone finished the median HTML request first, while React Router served the small SVG in 0.475 ms compared with 0.520 ms for standalone.</p>}
      <Trials data={report.trials} />
    </section>
    <section id="browser" className="benchmarkBlock">
      <h2>What the visitor downloads</h2>
      <p>Both Vessel servers sent the same amount of JavaScript. A faster server response didn’t always mean an earlier click. Chrome opened a fresh browser context against a warm server and waited for the counter to update.</p>
      <ChartGrid metrics={report.browser} frameworks={report.trials.frameworks} />
      <p className="footnote">Each value summarizes 12 rounds. We compressed each external script separately and counted 1,000 bytes per kB. The click test includes loading and running the app. It excludes server startup.</p>
    </section>
    {extended && <section id="development" className="benchmarkBlock">
      <h2>Building and editing</h2>
      <p>Vessel built the default app in 1.72 seconds and the standalone executable in 2.14 seconds. The development server preserved the counter, the filter and the open document through 120 edits.</p>
      <ChartGrid metrics={report.development} frameworks={report.trials.frameworks} />
      <p className="footnote">The build clock starts after installation and runtime preparation. Build scripts differ in their type checks. For edits, we took the median of ten saves per launch, then the median across 12 launches. Only configurations that completed the state checks appear in that chart.</p>
    </section>}
    <section id="methodology" className="benchmarkBlock">
      <h2>How to read this study</h2>
      <p>In each round the servers took turns on the same machine. Clients reused local connections and checked every response. The tables report the median across rounds. The p50 and p95 columns measure time to receive the entire response for 50% and 95% of requests.</p>
      {extended ? <>
        <p>The local tests used a 14-core Apple M4 Pro, macOS 26.6.2 and Chrome 159. Repeated rounds measure variation on that machine. In the cloud tests each server and its driver ran in the same zone on separate machines.</p>
        <p>Vite used a custom React server with fewer responsibilities. Astro used a React island. Nuxt and SvelteKit used their own renderers. The extended shop ran separately from the seven-server shop. Compare results within each workload.</p>
      </> : <p>The server tests used Linux ARM64. Browser tests ran on an Apple M4 Pro with Chrome 159. Each server occupied every launch position twice. We warmed it with eight requests and one browser visit before timing a new visit.</p>}
    </section>
  </>
}

function RecordPage({ report }: { report: Extract<Report, { kind: "record" }> }) {
  const { release } = report
  return <>
    <section id="browser-bytes" className="benchmarkBlock">
      <h2>A native form and a counter</h2>
      <p>Both pages read a visitor’s cookie, query SQLite and show a saved count. Submitting the form posts to <code>/pick</code>. The second page adds a React counter. All three Vessel servers sent the same script sizes.</p>
      <ChartGrid metrics={release.initial} frameworks={report.frameworks} />
      <Delivery study="scripts" release={release} />
    </section>
    <section id="requests" className="benchmarkBlock">
      <h2>Reading a personalized page</h2>
      <p>Readers alternated between anonymous and saved visits. With 16 readers, standalone Vessel served 27,820 pages per second in the first run and 21,164 in the repeat. At one reader, the default and Node-only servers changed places between runs.</p>
      <Delivery study="timing" release={release} />
    </section>
    <section id="package" className="benchmarkBlock">
      <h2>What changed in the package</h2>
      <p>The compressed SDK shrank by 98.4% when the standalone runtime became a separate download. Package sizes exclude the generator, dependencies and optional runtime.</p>
      <Delivery study="package" release={release} />
    </section>
    <section id="methodology" className="benchmarkBlock">
      <h2>How we checked the results</h2>
      <p>Chrome 159 made 96 visits on an Apple M4 Pro. Half used JavaScript. Each visit saved and removed a record and verified both redirects and counts. All forms worked with scripts disabled.</p>
      <p>The two server runs covered 196,608 timed reads. Every block included 192 warmups and 1,536 validated reads. The tables use medians across eight rounds and exclude writes, TLS and CDN caching. Background load changed between runs.</p>
    </section>
  </>
}

export default function Study({ data }: PageProps<typeof load>) {
  const { report } = data
  return (
    <Page current="benchmarks">
      <Metadata path={data.path} title={data.title} description={data.hint} />
      <main className="wrap benchmarkPage studyPage">
        <Link className="studyBack" href="/benchmarks#history"><span aria-hidden="true">← </span>Historical studies</Link>
        <div className="studyMeta">
          <span>v{data.version}</span>
          <time dateTime={data.date}>{studyDate(data.date)}</time>
        </div>
        <h1>{data.topic}</h1>
        <p className="benchmarkIntro">{data.hint}</p>
        <dl className="studyHighlights">
          {report.highlights.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        {report.kind === "catalog" ? <Catalog key={data.path} report={report} /> : <RecordPage report={report} />}
        <div className="benchmarkDownloads">
          <a href={data.download} download>{data.cloudDownload ? "Download local data (JSON)" : "Download study data (JSON)"}</a>
          {data.cloudDownload && <a href={data.cloudDownload} download>Download cloud data (JSON)</a>}
          <Link href="/benchmarks#history">All studies <span aria-hidden="true">→</span></Link>
        </div>
      </main>
    </Page>
  )
}
