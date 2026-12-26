import { useLayoutEffect } from "react"
import { Link, type PageProps } from "vessel-react"
import { benchmarkReport, type BenchmarkSection } from "../../lib/benchmarks.server"
import { FrameworkLabel } from "../framework-label"
import { ChartGrid } from "../benchmark-charts"
import { CloudTable, Delivery, FollowupTable, ReleaseTable, ResultsTable, SizeTable, Trials } from "../trials"
import { studies, studyDate } from "../../lib/studies"
import { Metadata } from "../metadata"
import { prose } from "../prose"
import { Page } from "../site"
import "./style.css"

export function load() {
  return benchmarkReport()
}

type Report = PageProps<typeof load>["data"]

function Results({ section, data }: { section: BenchmarkSection, data: Report }) {
  const comparison = section.comparison
  const columns = comparison?.short ?? comparison?.headings.slice(1) ?? []
  const contents = <>
    {section.followup && <FollowupTable views={section.followup} id={section.id} />}
    {section.followup && <h3>Test setup and results</h3>}
    {section.text?.map(line => <p key={line}>{prose(line)}</p>)}
    {section.latest && <ChartGrid metrics={section.latest} frameworks={data.latest.frameworks} reduction={data.latest.headline.reduction} />}
    {section.charts && <ChartGrid metrics={section.charts} frameworks={data.frameworks} />}
    {section.sizes && <SizeTable panels={section.sizes} frameworks={data.trials.frameworks} />}
    {section.changes && <ReleaseTable groups={section.changes} />}
    {section.cloud && <CloudTable cloud={data.cloud} frameworks={data.trials.frameworks} />}
    {comparison && <div className="facts workload">
      <div className="table-scroll" role="region" tabIndex={0} aria-label={comparison.label}>
        <table role="table" data-columns={columns.length}>
          <thead role="rowgroup"><tr role="row">
            {comparison.headings.map(column => <th role="columnheader" scope="col" key={column}>{column}</th>)}
          </tr></thead>
          <tbody role="rowgroup">{comparison.rows.map(([version, ...values], index) => (
            <tr role="row" key={version + "-" + values[0]}>
              <th role="rowheader" scope="row">
                {comparison.brands
                  ? <FrameworkLabel id={comparison.brands[index]}>{version}</FrameworkLabel>
                  : version}
              </th>
              {values.map((value, i) => <td role="cell" data-label={columns[i]} key={columns[i]}>{value}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>}
    {section.download && <p className="footnote"><a href={section.download.path} download>{section.download.label}</a></p>}
    {section.explorer && <Trials data={data.trials} />}
    {section.study && <Delivery study={section.study} release={data.trials.release} />}
    {section.table && <ResultsTable data={data.trials} workload={section.table} />}
    {section.after && <p className="footnote">{prose(section.after)}</p>}
  </>
  if (section.collapsed) return (
    <details id={section.id} className="benchmarkDetails">
      <summary>{section.title}</summary>
      {contents}
    </details>
  )
  return (
    <div className="benchmarkBlock" id={section.id}>
      {section.title && <h3>{section.title}</h3>}
      {contents}
    </div>
  )
}

function revealStudy() {
  const target = document.getElementById(location.hash.slice(1))
  const disclosure = target?.closest<HTMLDetailsElement>("details.benchmarkDetails")
  if (!target || !disclosure || disclosure.open) return
  disclosure.open = true
  target.scrollIntoView()
}

export default function Benchmarks({ data }: PageProps<typeof load>) {
  useLayoutEffect(() => {
    // Bookmarks and links from the Markdown report can target a closed section.
    revealStudy()
    window.addEventListener("hashchange", revealStudy)
    return () => window.removeEventListener("hashchange", revealStudy)
  }, [])

  return (
    <Page current="benchmarks">
      <Metadata path={data.path} title={data.title} description={data.hint} />
      <link rel="alternate" type="text/markdown" href="/benchmarks.md" />
      <main className="wrap benchmarkPage" onClick={event => {
        // A second visit to the same hash won't fire hashchange.
        const link = event.target instanceof Element && event.target.closest('a[href^="#"]')
        if (link && link.getAttribute("href") === location.hash &&
          !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) revealStudy()
      }}>
        <h1>{data.title}</h1>
        <p className="benchmarkIntro">
          We built the same 100-page record catalog in each framework. The timing charts show medians. Shorter bars are better.
        </p>
        <ul className="benchmarkJump" aria-label="Jump to benchmark results">
          <li><a href="#current">Server</a></li>
          <li><a href="#browser">Browser</a></li>
          <li><a href="#development">Development</a></li>
          <li><a href="#machines">Cloud</a></li>
          <li><a href="#releases">Releases</a></li>
          <li><a href="#server">Earlier tests</a></li>
          <li><a href="#methodology">How we tested</a></li>
          <li><a href="#downloads">Raw data</a></li>
        </ul>
        {data.groups.map(group => (
          <section key={group.id} id={group.id} aria-labelledby={group.id + "-heading"}>
            <div className="benchmarkHeading">
              <h2 id={group.id + "-heading"}>{group.title}</h2>
              <p>{group.caption}</p>
            </div>
            {group.sections.map(section => <Results key={section.id} data={data} section={section} />)}
          </section>
        ))}
        <section id="downloads" aria-labelledby="downloads-heading">
          <h2 id="downloads-heading">Raw data</h2>
          <p className="footnote">Alpha.18 measurements in JSON</p>
          <div className="benchmarkDownloads">
            <a href="/benchmarks-linux-18.json" download>Linux server tests</a>
            <a href="/benchmarks-alpha-18.json" download>macOS, browser and build tests</a>
            <a href="/benchmarks-dev-18.json" download>Development tests</a>
            <a href="/benchmarks-stress-18.json" download>Concurrent connections on macOS</a>
          </div>
          <p className="footnote">Earlier measurements and full report</p>
          <div className="benchmarkDownloads">
            <a href="/benchmarks.json" download>Alpha.15 catalog (JSON)</a>
            <a href="/delivery.json" download>Forms and database reads (JSON)</a>
            <a href="/benchmark-cloud.json" download>Cloud results (JSON)</a>
            <a href="/benchmarks.md" type="text/markdown">Full report (Markdown)</a>
            <Link href="/#benchmarks">Back to highlights <span aria-hidden="true">↑</span></Link>
          </div>
        </section>
        <section id="history" aria-labelledby="history-heading">
          <h2 id="history-heading">Earlier studies</h2>
          <div className="studyLinks">
            {studies.map(study => (
              <Link key={study.path} href={study.path}>
                <span className="studyMeta">
                  <span>v{study.version}</span>
                  <time dateTime={study.date}>{studyDate(study.date)}</time>
                </span>
                <h3>{study.topic} <span aria-hidden="true">→</span></h3>
                <p>{study.hint}</p>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </Page>
  )
}
