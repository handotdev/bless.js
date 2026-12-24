import { useState, type CSSProperties, type Ref } from "react"
import type results from "../public/benchmarks.json"

export type Metrics = Omit<typeof results.metrics[number], "source" | "sha256" | "n" | "ranges">[]
const names = ["Vessel", "TanStack Start", "Next.js App"]

function value(n: number, places: number) {
  if (places > 0) return n.toFixed(places)
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

export function Measures({ metrics, table }: { metrics: Metrics; table: Ref<HTMLTableElement> }) {
  const [rates, showRates] = useState(true)
  const rows = metrics.filter(m => m.rate === rates)
  return (
    <section id="table" aria-labelledby="bench-title">
      <div className="measure-heading">
        <h2 id="bench-title">Benchmarks</h2>
        <div role="group" aria-label="Compare results by" className="measure-switch">
          <button type="button" aria-pressed={rates} onClick={() => showRates(true)}>Throughput</button>
          <button type="button" aria-pressed={!rates} onClick={() => showRates(false)}>Timings</button>
        </div>
      </div>
      <p className="measure-summary">
        <span role="status">{rates ? "Higher is better ↑" : "Lower is better ↓"}</span>
        {rates ? "Requests per second on one Apple M4 Pro." : "Build, interaction and response times on one Apple M4 Pro."}
      </p>
      <div className="matrix">
        <table ref={table} aria-label={rates ? "Requests per second" : "Time by workload"}>
          <colgroup>
            <col style={{ width: "29.6%" }} />
            <col style={{ width: "24.2%" }} />
            <col style={{ width: "24.2%" }} />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th scope="col"><span>Workload</span></th>
              {names.map(name => <th key={name} scope="col"><span>{name}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, detail, numbers, unit, places, link }, index) => {
              const max = Math.max(...numbers)
              return (
                <tr key={index}>
                  <th scope="row">
                    <b><a href={link} aria-label={label + " · " + detail + " · explore the report"}>{label}</a></b>
                    <small>{detail}</small>
                  </th>
                  {numbers.map((n, i) => (
                    <td key={names[i]}>
                      <span className="metricLabel" aria-hidden="true">{names[i]}</span>
                      <div style={{ "--ratio": (100 * n / max) + "%" } as CSSProperties}>
                        <code>{value(n, places)}{unit && " " + unit}</code>
                      </div>
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <small className="note">
        <span>
          {rates
            ? "Medians over 12 rounds. Vessel used one worker. Each row has its own scale."
            : "Eight builds, 12 production rounds and 120 edits per framework. Vessel uses Node in development."}
        </span>
        <a href="/results.html#http-ssr-32/rate/next">Explore all 17 studies <span aria-hidden="true">↗</span></a>
      </small>
      <small className="measure-links">
        <a href="/benchmarks">How we tested</a>
        <a href="/benchmarks.json" download>Download measurements</a>
      </small>
    </section>
  )
}
