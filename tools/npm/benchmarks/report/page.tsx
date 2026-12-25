import type { PageProps } from "vessel-react"
import report from "./metrics.server"
import "./paper.css"

export const prerender = true
export function load() { return report }

export default function Measurements({ data }: PageProps<typeof load>) {
  return (
    <div className="sheet">
      <title>Vessel · The cost of a form</title>
      <header>
        <a className="logo" href="#top"><i aria-hidden="true" />Vessel</a>
        <span>Performance notes <b>/</b> <code>{data.version}</code></span>
      </header>
      <main id="top">
        <div className="lead">
          <p className="edition">Field test 01 <b>·</b> December 25, 2026 UTC</p>
          <h1>What does a form cost?</h1>
          <p>Two React apps read the same record. Both let you save it with JavaScript off.
            Compare the bytes they send, then see what changes when you add a counter.</p>
          <nav aria-label="Measurements">
            <a href="#browser">Browser</a><a href="#reads">Reads</a><a href="#writes">One save</a>
            <a href="#concurrent">Many saves</a><a href="#edits">Dev server</a>
            <a href="#builds">Builds</a><a href="#throughput">Serving</a>
          </nav>
        </div>
        {data.charts.map((chart, index) => (
          <section id={chart.id} key={chart.id}>
            <div className="intro">
              <span className="number">0{index + 1}</span>
              <h2>{chart.title}</h2>
              <p>{chart.description}</p>
            </div>
            <form>
              <fieldset>
                <legend>Choose a comparison for {chart.title}</legend>
                <input id={chart.id + "-a"} type="radio" name={chart.id} defaultChecked />
                <label htmlFor={chart.id + "-a"}>{chart.panels[0].label}</label>
                <input id={chart.id + "-b"} type="radio" name={chart.id} />
                <label htmlFor={chart.id + "-b"}>{chart.panels[1].label}</label>
                {chart.panels[2] && (
                  <>
                    <input id={chart.id + "-c"} type="radio" name={chart.id} />
                    <label htmlFor={chart.id + "-c"}>{chart.panels[2].label}</label>
                  </>
                )}
                {chart.panels.map((panel, i) => (
                  <div className="panel" data-option={i} key={panel.label}>
                    <table>
                      <caption>{chart.title} · {panel.label}</caption>
                      <thead>
                        <tr><th scope="col">Configuration</th>
                          <th scope="col">{chart.measure}</th><th scope="col">{chart.secondary}</th></tr>
                      </thead>
                      <tbody>
                        {panel.rows.map(row => (
                          <tr key={row.name} className={row.accent ? "focus" : ""}>
                            <th scope="row">{row.name}</th>
                            <td>
                              <span className="track" aria-hidden="true"><i style={row.bar} /></span>
                              <strong>{row.primary}</strong>
                            </td>
                            <td>{row.extra}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="note">{panel.note}</p>
                    <details>
                      <summary>How we measured</summary>
                      <p>{chart.method}</p>
                      {panel.rows[0].range && (
                        <ul>
                          {panel.rows.map(row => (
                            <li key={row.name}><b>{row.name}</b> {row.range} {chart.measure}</li>
                          ))}
                        </ul>
                      )}
                    </details>
                  </div>
                ))}
              </fieldset>
            </form>
          </section>
        ))}
        <aside>
          <h2>What the numbers cover</h2>
          <p>The browser and read tests compare Vessel with Next.js {data.next} App Router. The save tests compare three Vessel implementations. The last three tests use the same interactive app on Vessel main at <code>{data.hash}</code> and this preview.</p>
          <p>All measurements ran locally on an {data.cpu} with Node {data.node} and Chrome {data.chrome}. Each result covers one workload. The server comparisons include the renderer, runtime and response size. They cannot isolate the effect of Blood alone.</p>
        </aside>
      </main>
      <footer><span>Rendered by Vessel with zero browser JavaScript.</span><a href="#top">Back to top ↑</a></footer>
    </div>
  )
}
