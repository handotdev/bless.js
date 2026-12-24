import type results from "../public/benchmarks.json"
import { Artwork, useInView } from "./artwork"
const columns = ["VesselJS on Blood", "VesselJS on Node.js", "Next.js 16.5.3"]
const logos = ["blood", "node", "next"]
const measurements: Record<string, [string, number]> = {
  build: ["100 pages with type checks", 3],
  startup: ["Cold start to first click in Chrome", 2],
  edit: ["Save to repaint with state intact", 2],
  js: ["First visit, compressed with gzip", 1],
  ssr: ["Time to first byte at 32 clients", 3],
}
type Metrics = typeof results.metrics
function Chart({ metric }: { metric: Metrics[number] }) {
  const { ref, entered } = useInView<HTMLDivElement>()
  const [subtitle, precision] = measurements[metric.key]
  const max = Math.max(...metric.numbers)
  return (
    <div className={"trial" + (entered ? " entered" : "")} ref={ref}>
      <h3>
        {metric.key === "ssr" ? "Fresh HTML · p95" : metric.label}
        {metric.key === "edit" && <small>Preview</small>}
      </h3>
      <p>{subtitle}</p>
      {metric.numbers.map((n, i) => (
        <div className="result" key={columns[i]}>
          <span>
            <img src={"/river/" + logos[i] + ".svg"} alt="" />
            {columns[i]}
          </span>
          <i>
            <b style={{ width: (100 * n) / max + "%" }} />
          </i>
          <code>
            {n.toLocaleString("en-US", {
              minimumFractionDigits: precision,
              maximumFractionDigits: precision,
            })}{" "}
            {metric.unit}
          </code>
        </div>
      ))}
    </div>
  )
}
export function Benchmarks({
  metrics,
  paused,
  toggle,
}: {
  metrics: Metrics
  paused: boolean
  toggle: () => void
}) {
  const ssr = metrics.find((m) => m.key === "ssr")!
  const reduction = (100 * (1 - ssr.numbers[0] / ssr.numbers[2])).toFixed(1) + "%"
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
          100-page catalog · Median of five runs
        </span>
      </h2>
      <div className="trials">
        <article className="lead">
          <Artwork kind="benchmark" paused={paused} />
          <div>
            {reduction === "90.5%" ? (
              <img width="298" height="89" className="percent" src="/river/p95.svg" alt={reduction} />
            ) : (
              <strong>{reduction}</strong>
            )}
            <h3>Lower time to first byte</h3>
            <p>On Blood vs. Next.js at p95</p>
          </div>
          <Chart metric={ssr} />
        </article>
        {metrics
          .filter((m) => m !== ssr)
          .map((m) => (
            <Chart key={m.key} metric={m} />
          ))}
      </div>
      <div className="method">
        <span>
          Both VesselJS configurations use Node.js to render React.
          <br />
          Edit to paint uses a preview build with 50 saves per engine.
        </span>
        <button onClick={toggle}>{paused ? "Play" : "Pause"} motion</button>
        <a href="/benchmarks.json" download>
          Download trial data
        </a>
      </div>
    </section>
  )
}
