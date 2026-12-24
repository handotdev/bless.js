import { useState } from "react"
import type results from "../public/benchmarks.json"
import { Artwork, useInView } from "./artwork"

type Metric = typeof results.metrics[number]
type Frameworks = Record<string, { name: string; version: string }>
const groups = ["Server", "Browser", "Development"]
const notes: Record<string, string> = {
  Server: "32 clients on loopback. Each request renders a fresh HTML page.",
  Browser: "12 cold launches in Chrome per server. Each visit opens the same record.",
  Development: "8 builds, 12 dev launches and 120 edits per framework. Vessel uses Node.js in dev.",
}

function Chart({ metric, frameworks }: { metric: Metric; frameworks: Frameworks }) {
  const { ref, entered } = useInView<HTMLDivElement>()
  const max = Math.max(...metric.values.map(row => row.value))
  return (
    <div className={"trial" + (entered ? " entered" : "")} ref={ref} data-metric={metric.key}>
      <h3>{metric.label}</h3>
      <p>{metric.detail}</p>
      {metric.values.map(({ id, value }) => (
        <div className="result" data-series={id} key={id}>
          <span>{frameworks[id].name} <small>{"v" + frameworks[id].version}</small></span>
          <i aria-hidden="true">
            <b style={{ width: (100 * value) / max + "%" }} />
          </i>
          <code>
            {value.toLocaleString("en-US", {
              minimumFractionDigits: metric.precision,
              maximumFractionDigits: metric.precision,
            })}{" "}
            {metric.unit}
          </code>
        </div>
      ))}
    </div>
  )
}

type Props = Pick<typeof results, "metrics" | "frameworks" | "headline"> & {
  paused: boolean
}
export function Benchmarks({ metrics, frameworks, headline, paused }: Props) {
  const [group, select] = useState(groups[0])
  const [selected, setSelected] = useState("latency")
  const lead = metrics.find(m => m.key === selected)!
  const highlights = [
    { key: "latency", label: "Lower median response time", reduction: headline.reduction },
    { key: "cpu", label: "Less CPU time per request", reduction: headline.cpuReduction },
    { key: "memory", label: "Less server memory", reduction: headline.memoryReduction },
  ]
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
          100-page React catalog · Lower is better
        </span>
      </h2>
      <div className="trials">
        <article className="lead">
          <Artwork kind="benchmark" paused={paused} />
          <div className="highlights" role="group" aria-labelledby="comparison">
            <h3 id="comparison">Vessel vs. {frameworks.next.name}</h3>
            <p>Fresh HTML · Median of {lead.count} rounds</p>
            {highlights.map(({ key, label, reduction }) => (
              <button
                key={key}
                aria-pressed={selected === key}
                aria-controls="comparisonChart"
                onClick={() => setSelected(key)}
              >
                <strong>{reduction.toFixed(1) + "%"}</strong>
                <span>{label}</span>
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
                  <path d="M5 2l6 6-6 6" stroke="currentColor" strokeWidth="2" fill="none" />
                </svg>
              </button>
            ))}
          </div>
          <div id="comparisonChart" aria-live="polite">
            <Chart metric={lead} frameworks={frameworks} />
          </div>
        </article>
      </div>
      <div className="benchmarkGroups" role="group" aria-label="Benchmark category">
        {groups.map(name => (
          <button key={name} aria-pressed={group === name} onClick={() => select(name)}>{name}</button>
        ))}
        <a href="/benchmarks">Explore all trials <span aria-hidden="true">→</span></a>
      </div>
      <div aria-live="polite">
        <div className="trials">
          {metrics.filter(m => m.group === group).map(m => (
            <Chart key={m.key} metric={m} frameworks={frameworks} />
          ))}
        </div>
        <p className="benchmarkNote">{notes[group]}</p>
      </div>
      <div className="method">
        <span>Vessel v{frameworks.vessel.version} · Standalone production build · One V8 worker</span>
        <a href="/benchmarks.json" download>Download trial data</a>
      </div>
    </section>
  )
}
