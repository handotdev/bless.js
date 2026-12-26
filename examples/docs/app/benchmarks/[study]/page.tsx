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
    <h2>Page response time on AWS and Google Cloud</h2>
    <p>On each of {results.pairs} pairs, one machine served fresh catalog pages. The second requested pages over 32 connections. The comparison covers Vessel and four configurations of three other React frameworks.</p>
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
    <p>On {results.flaggedPairs} pairs, median response time changed by more than 20% during a timed block. We kept these results.</p>
    <details className="benchmarkDetails">
      <summary>How we measured</summary>
      <p>After 30 seconds of warmup, each server ran for 60 seconds. Every request used an in-memory lookup and a new identifier. We verified each response. These descriptive timings cover the five configurations shown.</p>
      <p>For each server, we take the median of {results.rounds} rounds per pair and then the median across pairs. The two boot sessions on each pair share the same machines.</p>
    </details>
    <details className="benchmarkDetails">
      <summary>How did alpha 15 compare with alpha 14?</summary>
      <p>Across separate, shorter runs, Vessel’s median paired response time fell {format(previous.pct, 1)}%. It improved on {previous.improved} of {results.pairs} pairs.</p>
      <p>Each release ran for ten seconds after a five-second warmup across four matched rounds per pair. We calculated the percentage change within each round before taking the median by pair and then across pairs.</p>
    </details>
  </section>
}

function Catalog({ report }: { report: CatalogReport }) {
  const extended = report.cloud !== null
  return <>
    {report.cloud && <Cloud results={report.cloud} frameworks={report.trials.frameworks} />}
    <section id="server" className="benchmarkBlock">
      <h2>{extended ? "Local server tests" : "Server response time"}</h2>
      <p>{extended ? "In these tests, the client and server shared one Mac. The Linux tests ran inside an ARM64 virtual machine." : "The server rendered a page for each request. We measured how long 32 clients waited for the full page on Linux."} Vessel uses Blood for HTTP and renders React in Node.js.</p>
      {extended ? <p>In the signed-in shop, one in five requests wrote to SQLite. Choose a request type and client count to compare the servers under the same load.</p>
        : <p>Try a page, a JSON response or an image to see how the results change.</p>}
      <Trials data={report.trials} />
    </section>
    <section id="browser" className="benchmarkBlock">
      <h2>What the visitor downloads</h2>
      <p>A faster server response didn’t always mean an earlier click. Chrome opened a fresh browser context against a warm server and waited for the counter to update.</p>
      <ChartGrid metrics={report.browser} frameworks={report.trials.frameworks} />
      <p className="footnote">Each value summarizes 12 rounds. We compressed each external script separately and counted 1,000 bytes per kB. The click test includes loading and running the app. It excludes server startup.</p>
    </section>
    {extended && <section id="development" className="benchmarkBlock">
      <h2>Building and editing</h2>
      <p>Vessel built the app in {format(report.development[0].values.find(row => row.id === "vessel")!.value, 2)} seconds. The development server preserved the counter, the filter and the open document through 120 edits.</p>
      <ChartGrid metrics={report.development} frameworks={report.trials.frameworks} />
      <p className="footnote">The build clock starts after dependency installation. Build scripts differ in their type checks. For edits, we took the median of ten saves per launch, then the median across 12 launches. Only configurations that completed the state checks appear in that chart.</p>
    </section>}
    <section id="methodology" className="benchmarkBlock">
      <h2>How to read this study</h2>
      <p>In each round the servers took turns on the same machine. Clients reused local connections and checked every response. The tables report the median across rounds. The p50 and p95 columns measure time to receive the entire response for 50% and 95% of requests.</p>
      {extended ? <>
        <p>The local tests used a 14-core Apple M4 Pro, macOS 26.6.2 and Chrome 159. Repeated rounds measure variation on that machine. In the cloud tests each server and its driver ran in the same zone on separate machines.</p>
        <p>Astro used a React island. Nuxt and SvelteKit used their own renderers. The extended shop ran separately from the original shop. Compare results within each test.</p>
      </> : <p>The server tests used Linux ARM64. Browser tests ran on an Apple M4 Pro with Chrome 159. Each server occupied every launch position twice. We warmed it with eight requests and one browser visit before timing a new visit.</p>}
    </section>
  </>
}

function RecordPage({ report }: { report: Extract<Report, { kind: "record" }> }) {
  const { release } = report
  return <>
    <section id="browser-bytes" className="benchmarkBlock">
      <h2>A native form and a counter</h2>
      <p>Both pages read a visitor’s cookie, query SQLite and show a saved count. Submitting the form posts to <code>/pick</code>. The second page adds a React counter.</p>
      <ChartGrid metrics={release.initial} frameworks={report.frameworks} />
      <Delivery study="scripts" release={release} />
    </section>
    <section id="requests" className="benchmarkBlock">
      <h2>Reading a personalized page</h2>
      <p>Readers alternated between anonymous and saved visits. With 16 readers, Vessel served {format(release.reads[0][0].rows[0].rate, 0)} pages per second in the first run and {format(release.reads[1][0].rows[0].rate, 0)} in the repeat. Use the controls to compare the two runs at the same concurrency.</p>
      <Delivery study="timing" release={release} />
    </section>
    <section id="package" className="benchmarkBlock">
      <h2>What changed in the package</h2>
      <p>The compressed SDK shrank by 98.4% after the runtime moved into a separate package. These sizes exclude the generator and dependencies.</p>
      <Delivery study="package" release={release} />
    </section>
    <section id="methodology" className="benchmarkBlock">
      <h2>How we checked the results</h2>
      <p>Chrome 159 made 48 visits on an Apple M4 Pro. Half used JavaScript. Each visit saved and removed a record and verified both redirects and counts. All forms worked with scripts disabled.</p>
      <p>The two server runs covered 98,304 timed reads. Every block included 192 warmups and 1,536 validated reads. The tables use medians across eight rounds and exclude writes, TLS and CDN caching. Background load changed between runs.</p>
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
