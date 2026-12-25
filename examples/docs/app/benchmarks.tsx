import type results from "../public/benchmarks.json"
import { Artwork, useInView } from "./artwork"
import { FrameworkLabel } from "./framework-label"

type Metric = Pick<typeof results.metrics[number], "key" | "label" | "detail" | "unit" | "precision"> & {
  values: { id: string; version?: string; value: number }[]
}
type Frameworks = Record<string, { name: string; version: string }>
const groups = ["Browser", "Server", "Development"]
const notes: Record<string, string> = {
  Browser: "12 fresh Chrome sessions per build. Each visit opens the same record. Sizes include React and app code, with each external script gzipped separately.",
  Server: "32 clients on loopback. Each request renders a fresh HTML page.",
  Development: "8 builds, 12 dev launches and 120 edits per framework.",
}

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
            {value.toLocaleString("en-US", {
              minimumFractionDigits: metric.precision,
              maximumFractionDigits: metric.precision,
            })}{" "}
            {metric.unit === "µs" ? <abbr title="microseconds">µs</abbr> : metric.unit}
          </code>
        </div>
      ))}
    </div>
  )
}

type Props = Pick<typeof results, "metrics" | "headline"> & {
  frameworks: Frameworks
  initial: Metric[]
  paused: boolean
}
export function Benchmarks({ metrics, initial, frameworks, headline, paused }: Props) {
  const lead = metrics.find(m => m.group === "lead")!
  return (
    <section className="wrap" id="benchmarks">
      <h2>
        Benchmarks
        <span>
          Apple M4 Pro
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
          Local production builds · Lower is better
        </span>
      </h2>
      <div role="group" aria-label="Initial JavaScript">
        <div className="benchmarkGroup">
          Initial JavaScript
          <a href="/benchmarks#delivery">How we measured <span aria-hidden="true">→</span></a>
        </div>
        <div className="trials">
          {initial.map(metric => <Chart key={metric.key} metric={metric} frameworks={frameworks} />)}
        </div>
        <p className="benchmarkNote">
          External script bytes on the first visit in Chrome. Both forms work with JavaScript disabled.
          {" "}<a href="/rendering">Choose what to hydrate</a>
        </p>
      </div>
      <div className="benchmarkGroup">
        100-page catalog
        <a href="/benchmarks#part-1">Explore all trials <span aria-hidden="true">→</span></a>
      </div>
      <div className="trials">
        <article className="lead">
          <Artwork kind="benchmark" paused={paused} />
          <div>
            <strong className="multiplier">{headline.reduction.toFixed(1) + "%"}</strong>
            <h3>Lower median response time</h3>
            <p>vs. {frameworks.next.name} · Linux ARM64</p>
          </div>
          <Chart metric={lead} frameworks={frameworks} />
        </article>
      </div>
      {groups.map(group => (
        <div key={group} role="group" aria-label={group}>
          <div className="benchmarkGroup">{group}</div>
          <div className="trials">
            {metrics.filter(m => m.group === group).map(m => (
              <Chart key={m.key} metric={m} frameworks={frameworks} />
            ))}
          </div>
          <p className="benchmarkNote">{notes[group]}</p>
        </div>
      ))}
      <div className="method">
        <span>Vessel · Standalone production build · One V8 worker</span>
        <a href="/benchmarks.json" download>Download catalog data</a>
      </div>
    </section>
  )
}
