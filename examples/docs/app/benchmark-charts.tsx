import { Link } from "vessel-react"
import { Artwork, useInView } from "./artwork"
import { FrameworkLabel } from "./framework-label"
import { benchmarkPage } from "../lib/contents"
import type { highlights, Metric } from "../lib/benchmarks.server"
import { format } from "../lib/trial-stats"

type Frameworks = Record<string, { name: string; version: string }>

function Chart({ metric, frameworks }: { metric: Metric; frameworks: Frameworks }) {
  const { ref, entered } = useInView<HTMLDivElement>()
  const max = Math.max(...metric.values.map(row => row.value))
  return (
    <div className={"trial" + (entered ? " entered" : "")} ref={ref} data-metric={metric.key}>
      <h3>{metric.label}</h3>
      <p>{metric.detail}</p>
      {metric.values.map(({ id, value, version }) => (
        <div className="result" data-series={id} key={id}>
          <FrameworkLabel id={id}>
            {frameworks[id].name} <small>{"v" + (version ?? frameworks[id].version)}</small>
          </FrameworkLabel>
          <i aria-hidden="true">
            <b style={{ width: (100 * value) / max + "%" }} />
          </i>
          <code>
            {format(value, metric.precision)}{" "}
            {metric.unit === "µs" ? <abbr title="microseconds">µs</abbr> : metric.unit}
          </code>
        </div>
      ))}
    </div>
  )
}

export function ChartGrid({ metrics, frameworks, reduction, paused }: {
  metrics: Metric[]
  frameworks: Frameworks
  reduction?: number
  paused?: boolean
}) {
  return <div className="trials">
    {metrics.map(metric => metric.key === "latency" && reduction !== undefined ? (
      <article className="lead" key={metric.key}>
        <Artwork kind="benchmark" paused={paused} />
        <div>
          <strong className="multiplier">{reduction.toFixed(1) + "%"}</strong>
          <h3>Lower median response time</h3>
          <p>Vessel standalone vs. {frameworks.next.name} · Fresh HTML</p>
        </div>
        <Chart metric={metric} frameworks={frameworks} />
      </article>
    ) : <Chart key={metric.key} metric={metric} frameworks={frameworks} />)}
  </div>
}

type Props = ReturnType<typeof highlights> & { paused: boolean }

export function BenchmarkHighlights({ metrics, frameworks, headline, replication, archive, paused }: Props) {
  return (
    <section className="wrap" id="benchmarks" aria-labelledby="benchmark-title">
      <div className="benchmarkHeading">
        <h2 id="benchmark-title">{benchmarkPage.title}</h2>
        <p>
          <svg
            aria-hidden="true"
            className="mac"
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="20"
            viewBox="0 0 18 20"
          >
            <path fill="#95858a" d="M2 16h14v3H2z" />
            <path fill="#c6b7b9" d="M1 1h16v16H1z" />
            <path fill="#e1d3d4" d="M1 1h16v1H2v14H1z" />
            <path fill="#a8999e" d="M16 2h1v15H1v-1h15z" />
            <rect x="3" y="3" width="12" height="9.5" rx="1.5" fill="#28161e" />
            <g fill="#ffacb1">
              <path id="mac-eyes" d="M6 5h1.5v2.5H6zm4.5 0H12v2.5h-1.5z" />
              <path d="M5.5 8.5H7v1H5.5zm1.5 1h4v1.25H7zm4-1h1.5v1H11z" />
            </g>
            <path fill="#42242e" d="M10 14h5v1h-5z" />
            <path fill="#c13e5c" d="M3 13.75h1.5v1.5H3z" />
          </svg>
          Alpha.15 · 100-page catalog · Apple M4 Pro
        </p>
      </div>
      <ChartGrid metrics={metrics} frameworks={frameworks} reduction={headline.reduction} paused={paused} />
      <div className="cloudFinding">
        <div>
          <span className="cloudCount">{replication.passed} / {replication.pairs}</span>
          <span>Cloud pairs</span>
        </div>
        <div>
          <h3>Alpha.15 on AWS and Google Cloud</h3>
          <p>
            Vessel standalone beat all four React configurations by more than {replication.margin}% in median response time on {replication.passed} of {replication.pairs} pairs.
            Each server rendered fresh HTML for {replication.clients} clients on a separate machine.
            Counting all {replication.flagged} pairs with a timing warning as failures leaves {replication.cleanPasses} passes, below the target of {replication.threshold}.
            {" "}<Link href="/benchmarks#cloud">See the cloud results</Link>
          </p>
          <p>
            <Link href="/benchmarks#server-modes">Compare the server modes</Link>
          </p>
          <p>
            <Link href="/benchmarks#package-versions">Vessel {archive.version}</Link> ships an SDK archive of {format(archive.bytes, 0)} bytes, {archive.change}% smaller than alpha.15.
          </p>
        </div>
      </div>
      <div className="method">
        <span>Medians · Lower is better</span>
        <Link href={benchmarkPage.path}>See all benchmarks <span aria-hidden="true">→</span></Link>
      </div>
    </section>
  )
}
