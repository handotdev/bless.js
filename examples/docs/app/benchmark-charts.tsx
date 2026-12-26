import { Link } from "vessel-react"
import { Artwork } from "./artwork"
import { FrameworkLabel } from "./framework-label"
import { benchmarkPage } from "../lib/contents"
import type { highlights, Metric } from "../lib/benchmarks.server"
import { format } from "../lib/trial-stats"

type Frameworks = Record<string, { name: string; version: string }>

const units: Record<string, string> = {
  ms: "milliseconds", "µs": "microseconds", s: "seconds",
  B: "bytes", kB: "kilobytes", MB: "megabytes", MiB: "mebibytes",
}

function Chart({ metric, frameworks }: { metric: Metric; frameworks: Frameworks }) {
  const max = Math.max(...metric.values.map(row => row.value))
  return (
    <div className="trial" data-metric={metric.key}>
      <h3>{metric.label}</h3>
      <p>{metric.detail}</p>
      <ul className="series" role="list" aria-label={metric.label + " by framework"}>
        {metric.values.map(({ id, value, version }) => (
          <li className="result" data-series={id} key={id}>
            <FrameworkLabel id={id}>
              {frameworks[id].name} <small>{"v" + (version ?? frameworks[id].version)}</small>
            </FrameworkLabel>
            <i aria-hidden="true">
              <b style={{ width: (100 * value) / max + "%" }} />
            </i>
            <code>
              {format(value, metric.precision)}{" "}
              <abbr title={units[metric.unit]}>{metric.unit}</abbr>
            </code>
          </li>
        ))}
      </ul>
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
          <strong className="multiplier">{Math.abs(reduction).toFixed(1) + "%"}</strong>
          <h3>{reduction >= 0 ? "Lower" : "Higher"} median response time</h3>
          <p>{frameworks.vessel.name} vs. {frameworks.next.name}</p>
        </div>
        <Chart metric={metric} frameworks={frameworks} />
      </article>
    ) : <Chart key={metric.key} metric={metric} frameworks={frameworks} />)}
  </div>
}

type Props = ReturnType<typeof highlights> & { paused: boolean }

export function BenchmarkHighlights({ metrics, frameworks, headline, paused }: Props) {
  return (
    <section className="wrap" id="benchmarks" aria-labelledby="benchmark-title">
      <div className="benchmarkHeading">
        <h2 id="benchmark-title">{benchmarkPage.title}</h2>
        <Link href={benchmarkPage.path}>See all benchmarks <span aria-hidden="true">→</span></Link>
      </div>
      <ChartGrid metrics={metrics} frameworks={frameworks} reduction={headline.reduction} paused={paused} />
      <p className="method">
        We tested the same 100-page catalog in each framework. Shorter bars are better.{" "}
        <Link href="/benchmarks#methodology">How we tested</Link>
      </p>
    </section>
  )
}
