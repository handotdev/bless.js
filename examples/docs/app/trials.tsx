import type { FollowupViews } from "../lib/followup.server"
import { useState } from "react"
import type { release as studyResults } from "../lib/delivery.server"
import type { CloudResults, ReleaseMetric, SdkChanges } from "../lib/cloud-results"
import type measurements from "../public/benchmarks.json"
import { format, median } from "../lib/trial-stats"
import { FrameworkLabel } from "./framework-label"
import styles from "./trials.module.css"

const measures = {
  median: ["Completion · p50", "ms", 3],
  end: ["Completion · p95", "ms", 3],
  tail: ["Completion · p99", "ms", 3],
  first: ["First byte · p95", "ms", 3],
  cpu: ["CPU per request", "µs", 1],
  rss: ["Process tree RSS", "MiB", 1],
} as const
type Metric = keyof typeof measures
type Results = {
  frameworks: Record<string, { name: string; version: string }>
  studies: typeof measurements.studies
}
function versionOf(data: Results, study: Results["studies"][number], id: string) {
  return id === "vessel" ? study.vesselVersion : data.frameworks[id].version
}
const signed = (n: number) =>
  Math.abs(n) < 0.05 ? "≈0%" : (n > 0 ? "+" : "−") + format(Math.abs(n), 1) + "%"

type Release = typeof studyResults

export function Delivery({ study, release }: { study: "scripts" | "timing" | "package"; release: Release }) {
  const [run, setRun] = useState(0)
  const [load, setLoad] = useState(0)
  if (study === "scripts") return (
    <div className="facts">
      {release.initial.map(page => (
        <div key={page.key} className="table-scroll" tabIndex={0} role="region" aria-label={page.label + " in bytes"}>
          <table>
            <thead><tr>
              <th scope="col">{page.label}</th><th scope="col">External JS</th>
              <th scope="col">Inline</th><th scope="col">HTML</th>
            </tr></thead>
            <tbody>{page.values.map(row => (
              <tr key={row.id}>
                <th scope="row"><FrameworkLabel id={row.id}>{row.id === "vessel" ? "Vessel" : "Next.js"}</FrameworkLabel></th>
                <td>{format(row.value, 0)}</td><td>{format(row.inline, 0)}</td><td>{format(row.html, 0)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ))}
      <p className="footnote">All sizes in bytes. Chrome measured external response bodies after transfer compression, excluding headers. Inline script and data bytes already count toward the uncompressed HTML total.</p>
    </div>
  )
  if (study === "package") return (
    <>
      <dl>{release.packages.map(pkg => <div key={pkg.version}>
        <dt>{pkg.version}</dt><dd>{format(pkg.compressed, 0)} bytes</dd>
      </div>)}</dl>
    </>
  )
  const block = release.reads[run][load]
  const label = (run ? "Repeat" : "First run") + " · " + block.clients + (block.clients === 1 ? " client" : " clients")
  return (
    <div className="facts">
      <div className={styles.selectors + " " + styles.readFilters}>
        <label>Run
          <select value={run} onChange={e => setRun(Number(e.target.value))}>
            <option value={0}>First run</option>
            <option value={1}>Repeat</option>
          </select>
        </label>
        <label>Concurrent readers
          <select value={load} onChange={e => setLoad(Number(e.target.value))}>
            {release.reads[run].map(({ clients }, i) =>
              <option value={i} key={clients}>{clients} {clients === 1 ? "client" : "clients"}</option>)}
          </select>
        </label>
      </div>
      <div className="table-scroll" tabIndex={0} role="region" aria-label={label}>
        <table>
          <thead><tr>
            <th scope="col">Server</th><th scope="col">Pages/s</th>
            <th scope="col">p50 ms</th><th scope="col">p95 ms</th><th scope="col">p99 ms</th>
          </tr></thead>
          <tbody>{block.rows.map(row => (
            <tr key={row.engine}>
              <th scope="row"><FrameworkLabel id={row.engine === "next" ? "next" : "vessel"}>{row.name}</FrameworkLabel></th>
              <td>{format(row.rate, 0)}</td><td>{format(row.p50, 3)}</td>
              <td>{format(row.p95, 3)}</td><td>{format(row.p99, 3)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="footnote" aria-live="polite">{label} · Time to the last byte in milliseconds. At p95, 95% of reads finished in that time or less.</p>
    </div>
  )
}

type Sizes = { panels: typeof measurements.sizes; frameworks: Results["frameworks"] }

export function SizeTable({ panels, frameworks }: Sizes) {
  const [id, setId] = useState(panels[0].id)
  const panel = panels.find(view => view.id === id)!
  return (
    <div className="facts">
      <div className={styles.panel}>
        <div className={styles.pickers}>
          <label className={styles.full}>Size comparison
            <select value={id} onChange={e => setId(e.target.value)}>
              {panels.map(p => <option key={p.id} value={p.id}>{p.label + " (" + p.unit + ")"}</option>)}
            </select>
          </label>
        </div>
        <div className={styles.cloudTable}>
          <div className="table-scroll" role="region" aria-label={panel.label} tabIndex={0}>
            <table role="table">
              <thead role="rowgroup"><tr role="row">
                <th role="columnheader" scope="col">Configuration</th>
                {panel.columns.map(name => <th key={name} scope="col">{name} {panel.unit}</th>)}
              </tr></thead>
              <tbody role="rowgroup">{panel.rows.map(row => (
                <tr role="row" key={row.id}>
                  <th role="rowheader" scope="row">
                    <FrameworkLabel id={row.id}>
                      {frameworks[row.id].name} <small className={styles.version}>v{frameworks[row.id].version}</small>
                    </FrameworkLabel>
                  </th>
                  {row.values.map((bytes, i) => <td role="cell" data-label={panel.columns[i] + " " + panel.unit} key={panel.columns[i]}>{format(bytes / panel.divisor, 3)}</td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className="footnote" aria-live="polite">
            {panel.unit === "kB"
              ? "Each column is a median over 12 Chrome visits on macOS, in decimal kB. We compressed each resource at gzip level 6. Scripts are external files. HTML includes inline data. Other covers stylesheets and fetch or XHR responses. Headers and images are excluded."
              : "Decimal MB. Package is the main npm archive. The archive total includes that package and each distinct installed dependency, including development tools. Installed counts files in node_modules. Build counts the output directory. Both React Router servers use the same build."}
          </p>
        </div>
      </div>
    </div>
  )
}

const releaseMeasures = {
  p50: measures.median,
  p95: measures.end,
  p99: measures.tail,
  cpu: measures.cpu,
}

export function ReleaseTable({ groups }: { groups: SdkChanges[] }) {
  const [id, setId] = useState(groups[0].id)
  const test = groups.find(g => g.id === id)!
  const [metric, setMetric] = useState<ReleaseMetric>("p50")
  const [caption, units, precision] = releaseMeasures[metric]
  return (
    <div className="facts">
      <div className={styles.panel}>
        <div className={styles.pickers}>
          <label>SDK configuration
            <select value={id} onChange={e => setId(e.target.value)}>
              {groups.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
          </label>
          <label>Release metric
            <select value={metric} onChange={e => setMetric(e.target.value as ReleaseMetric)}>
              {Object.entries(releaseMeasures).map(([key, [name]]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </label>
        </div>
        <div className={styles.cloudTable}>
          <div className="table-scroll" tabIndex={0} role="region" aria-label={test.label + " · " + caption}>
            <table role="table">
              <thead role="rowgroup"><tr role="row">
                <th role="columnheader" scope="col">Workload</th><th role="columnheader" scope="col">Clients</th>
                <th role="columnheader" scope="col">α14 {units}</th><th role="columnheader" scope="col">α15 {units}</th>
                <th role="columnheader" scope="col">Savings</th><th role="columnheader" scope="col">Wins</th>
              </tr></thead>
              <tbody role="rowgroup">{test.rows.map(row => (
                <tr role="row" key={row.id}>
                  <th role="rowheader" scope="row">{row.label}</th><td role="cell" data-label="Clients">{row.clients}</td>
                  <td role="cell" data-label={"α14 " + units}>{format(row.values[metric].before, precision)}</td>
                  <td role="cell" data-label={"α15 " + units}>{format(row.values[metric].after, precision)}</td>
                  <td role="cell" data-label="Savings">{signed(row.values[metric].paired)}</td><td role="cell" data-label="Wins">{row.values[metric].wins} / 12</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className="footnote" aria-live="polite">
            {test.label} · {caption} · A win means alpha.15 had the lower value in that round.{" "}
            {id.endsWith("-load")
              ? "Follow-up to the Gzip test. Each server warmed up for 384 requests, then compressed 3,072 fresh HTML responses per round. The field contains 256 KiB of catalog text or base64 before compression."
              : id.endsWith("-cache")
              ? "Each launch used 512 warmups and 2,560 requests for 64 KiB of catalog data over gzip. In the last row, 80% of requests went to 32 popular records."
              : id.endsWith("-gzip")
              ? "These tests compress every response. Sizes refer to the data field before compression. Base64 encodes pseudo-random bytes."
              : "The default server returned the full file on repeat requests in both releases."}
          </p>
        </div>
      </div>
    </div>
  )
}

const experiments = {
  registered: "React servers",
  expanded: "Additional frameworks",
  defaultPair: "Vessel by release"
} as const
type Experiment = keyof typeof experiments

export function CloudTable({ cloud, frameworks }: { cloud: CloudResults; frameworks: Results["frameworks"] }) {
  const [mode, setMode] = useState<Experiment>("registered")
  const [display, setDisplay] = useState("times")
  const [group, setGroup] = useState("all")
  const test = cloud[mode]
  const view = test.cells.find(c => c.key === group) ?? test.cells[0]
  const changes = view.changes.filter(row => row.current === display)
  const paired = display !== "times"
  const focus = "Vessel"
  const conditions = experiments[mode] + " · " + view.label + (paired ? " · " + focus + " paired differences" : " · Response times")
  function identify(id: string) {
    const prior = id === "prior"
    const brand = prior ? "vessel" : id
    const app = frameworks[brand]
    return (
      <FrameworkLabel id={brand}>
        {app.name} <small className={styles.version}>v{prior ? cloud.previous : app.version}</small>
      </FrameworkLabel>
    )
  }
  function signed(value: number, places: number) {
    if (value === 0) return format(0, places)
    return Math.abs(value) < 0.5 * 10 ** -places ? "≈0" : (value > 0 ? "+" : "") + format(value, places)
  }
  const hint = mode === "expanded"
    ? "These frameworks ran in a separate test. This table has no matched Vessel measurement."
    : mode === "defaultPair"
      ? "Both releases used Blood for HTTP and Node.js to render React."
      : "We calculate one median per server and pair, then take the median across pairs."
  return (
    <div className="facts" data-cloud={mode} data-view={display} data-group={view.key}>
      <div className={styles.panel}>
        <div className={styles.pickers}>
          <label>Cloud test
            <select value={mode} onChange={e => {
              const next = e.target.value as Experiment
              setMode(next)
              setDisplay("times")
              if (!cloud[next].cells.some(c => c.key === group)) setGroup("all")
            }}>
              {Object.entries(experiments).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </label>
          <label>Server group
            <select value={view.key} onChange={e => setGroup(e.target.value)}>
              {test.cells.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
          <label className={styles.cloudMeasure}>Cloud measure
            <select value={display} disabled={mode === "expanded"} onChange={e => setDisplay(e.target.value)}>
              <option value="times">Response times and throughput</option>
              {mode !== "expanded" && <option value="vessel">Paired changes for Vessel</option>}
            </select>
          </label>
        </div>
        <div className={styles.cloudTable}>
          <div className="table-scroll" tabIndex={0} role="region" aria-label={conditions}>
            {paired ? (
              <table role="table">
                <thead role="rowgroup"><tr role="row">
                  <th role="columnheader" scope="col">Compared with</th>
                  <th role="columnheader" scope="col">p50 reduction</th>
                  <th role="columnheader" scope="col">ms saved</th>
                  <th role="columnheader" scope="col">Pairs faster</th>
                  <th role="columnheader" scope="col">{view.pairs === 30 ? "Median bounds" : "Observed range"}</th>
                </tr></thead>
                <tbody role="rowgroup">{changes.map(row => (
                  <tr role="row" key={row.other} data-cloud-peer={row.other}>
                    <th role="rowheader" scope="row">{identify(row.other)}</th>
                    <td role="cell" data-label="p50 reduction">{signed(row.pct, 1)}%</td>
                    <td role="cell" data-label="ms saved">{signed(row.ms, 3)}</td>
                    <td role="cell" data-label="Pairs faster">{row.improved} / {view.pairs}</td>
                    <td role="cell" data-label={view.pairs === 30 ? "Median bounds" : "Observed range"}>{signed(row.lower, 1)}% to {signed(row.upper, 1)}%</td>
                  </tr>
                ))}</tbody>
              </table>
            ) : (
              <table role="table">
                <thead role="rowgroup"><tr role="row">
                  <th role="columnheader" scope="col">Server</th>
                  <th role="columnheader" scope="col">p50 ms</th>
                  <th role="columnheader" scope="col">p95 ms</th>
                  <th role="columnheader" scope="col">p99 ms</th>
                  <th role="columnheader" scope="col">Req/s</th>
                </tr></thead>
                <tbody role="rowgroup">{view.servers.map(row => (
                  <tr role="row" key={row.id} data-cloud-server={row.id}>
                    <th role="rowheader" scope="row">{identify(row.id)}</th>
                    <td role="cell" data-label="p50 ms">{format(row.p50, 3)}</td>
                    <td role="cell" data-label="p95 ms">{format(row.p95, 3)}</td>
                    <td role="cell" data-label="p99 ms">{format(row.p99, 3)}</td>
                    <td role="cell" data-label="Req/s">{format(row.rate, 0)}</td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </div>
          <p className="footnote" aria-live="polite">
            {view.label} · {view.pairs} pairs · {test.rounds} rounds · {test.seconds} seconds per server per round.{" "}
            {paired
              ? "Positive values mean " + focus + " took less time. Counts include every pair with a positive reduction. " +
                (view.pairs === 30 ? "The bounds estimate uncertainty across machines." : "The range spans the smallest and largest observed changes.")
              : hint}
            {view.flaggedPairs
              ? " We kept " + view.flaggedBlocks + (view.flaggedBlocks === 1 ? " flagged block on " : " flagged blocks on ") +
                view.flaggedPairs + (view.flaggedPairs === 1 ? " pair." : " pairs.")
              : " No diagnostic warnings in this group."}
          </p>
        </div>
      </div>
      <p><a href="/benchmark-cloud.json" download>Download the cloud measurements and method (JSON)</a></p>
    </div>
  )
}

type ServerRow = { id: string; name: string; version: string; values: string[] }

// The row heading spans all measurements on phones. Keep native table
// semantics and a single set of values at every width.
export function ServerTable({ label, columns, rows }: {
  label: string; columns: string[]; rows: ServerRow[]
}) {
  return <div className="table-scroll" tabIndex={0} role="region" aria-label={label}>
    <table role="table" data-columns={columns.length}>
      <thead role="rowgroup"><tr role="row">
        <th role="columnheader" scope="col">Server</th>
        {columns.map(column => <th role="columnheader" scope="col" key={column}>{column}</th>)}
      </tr></thead>
      <tbody role="rowgroup">{rows.map(row => (
        <tr role="row" key={row.id}>
          <th role="rowheader" scope="row">
            <FrameworkLabel id={row.id}>
              {row.name} <small className={styles.version}>v{row.version}</small>
            </FrameworkLabel>
          </th>
          {row.values.map((value, i) => <td role="cell" data-label={columns[i]} key={columns[i]}>{value}</td>)}
        </tr>
      ))}</tbody>
    </table>
  </div>
}

export function ResultsTable({ data, workload, clients = 32, round = 0 }: {
  data: Results; workload: string; clients?: number; round?: number
}) {
  const study = data.studies.find(s => s.key === workload && s.clients === clients)!
  const measured = (values: number[]) => round ? values[round - 1] : median(values)
  const selected = round ? "Round " + round : "Median of " + study.rounds + " rounds"
  return (
    <div className="facts workload">
      <ServerTable
        label={study.label + " · " + selected}
        columns={["Req/s", "p50 ms", "p95 ms", "CPU µs/req", "RSS MiB"]}
        rows={study.series.map(row => ({
          id: row.id,
          name: data.frameworks[row.id].name,
          version: versionOf(data, study, row.id),
          values: [format(measured(row.rate), 0), format(measured(row.median), 2), format(measured(row.end), 2),
            format(measured(row.cpu), 1), format(measured(row.rss), 1)],
        }))}
      />
      <p className="footnote" aria-live="polite">
        {selected} · {clients === 1 ? "1 client" : clients + " clients"} · {format(study.samples, 0)} timed requests per server after {format(study.warmup, 0)} warmups per round
      </p>
    </div>
  )
}

export function Trials({ data }: { data: Results }) {
  const [load, setLoad] = useState("linux")
  const [metric, setMetric] = useState<Metric>("median")
  const [clients, setClients] = useState(32)
  const [round, setRound] = useState(0)
  const [compare, setCompare] = useState("next")
  const [label, unit, places] = measures[metric]
  const variants = data.studies.filter(s => s.key === load)
  const study = variants.find(s => s.clients === clients)!
  const entries = study.series.map(row => {
    const values = row[metric]
    return { id: row.id, title: data.frameworks[row.id].name, values, value: round ? values[round - 1] : median(values) }
  })
  const [vessel, ...peers] = entries
  const peer = peers.find(p => p.id === compare) ?? peers[0]
  const max = Math.max(...entries.flatMap(item => item.values))
  const percent = (value: number) => 100 * value / max + "%"
  const delta = (vessel.value / peer.value - 1) * 100
  const paired = vessel.values.map((v, i) => (v / peer.values[i] - 1) * 100)
  const leads = paired.filter(n => n < 0).length
  const change = Math.abs(delta) < 0.05 ? "within 0.05% of" :
    format(Math.abs(delta), 1) + "% " + (delta > 0 ? "higher than" : "lower than")

  return <>
    <p>{study.detail}</p>
    <div className={styles.selectors}>
      <label>Workload
        <select value={load} onChange={e => { setLoad(e.target.value); setClients(32); setRound(0) }}>
          {data.studies.filter(s => s.clients === 32).map(s =>
            <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </label>
      <label>Clients
        <select value={clients} disabled={variants.length === 1}
          onChange={e => { setClients(Number(e.target.value)); setRound(0) }}>
          {variants.map(s => <option key={s.clients}>{s.clients}</option>)}
        </select>
      </label>
      <label>Results
        <select value={round} onChange={e => setRound(Number(e.target.value))}>
          <option value={0}>Median</option>
          {Array.from({length:study.rounds}, (_,i) => <option key={i} value={i+1}>Round {i+1}</option>)}
        </select>
      </label>
    </div>
    <ResultsTable data={data} workload={load} clients={clients} round={round} />
    <details className={styles.panel}>
      <summary>Compare individual measurements</summary>
      <div className={styles.pickers}>
        <label>Measurement
          <select value={metric} onChange={e => setMetric(e.target.value as Metric)}>
            {Object.entries(measures).map(([id, [name]]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label>Compare with
          <select value={peer.id} disabled={peers.length === 1} onChange={e => setCompare(e.target.value)}>
            {peers.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>
      </div>
      <div className={styles.chart}>
        <div className={styles.header}>
          <span>Lower is better</span>
          <span>{round ? "Round " + round : "Median of " + study.rounds + " rounds"}</span>
        </div>
        <div aria-live="polite" aria-atomic="true">
          {entries.map(({ title, value, values, id }) =>
            <div className={styles.row} key={id} data-engine={id} data-peer={id === peer.id || undefined}>
              <div className={styles.label}>
                <FrameworkLabel id={id}>
                  {title} <small className={styles.version}>v{versionOf(data, study, id)}</small>
                </FrameworkLabel>
                <strong>{format(value, places)} {unit}</strong>
              </div>
              <div className={styles.track} aria-hidden="true">
                <span style={{ width: percent(value) }} />
                {values.map((v, i) => <b key={i} style={{ left: percent(v) }} data-active={i + 1 === round || undefined} />)}
              </div>
            </div>
          )}
          <div className={styles.delta}>
            <p>{round ? "Round " + round : "Median"} · {label} for {vessel.title} is <strong>{change}</strong> for {peer.title}.</p>
            <p data-pairs="">{vessel.title} led in <strong>{leads} of {study.rounds}</strong> rounds. The median paired change was <strong>{signed(median(paired))}</strong>.</p>
          </div>
        </div>
        <div role="group" aria-label="Show round" className={styles.rounds}>
          <button aria-pressed={!round} onClick={() => setRound(0)}>Median</button>
          {paired.map((_, i) => <button key={i} aria-pressed={round === i + 1} aria-label={"Round " + (i + 1)}
            onClick={() => setRound(i + 1)}>{i + 1}</button>)}
        </div>
        <p className={styles.note}>Each dot marks one round. Bars start at zero and keep the same scale across rounds.</p>
      </div>
      <div className={styles.detail}>
        <p>A paired change compares Vessel with {peer.title} in each round before taking the median.</p>
        <details>
          <summary>All values in {unit}</summary>
          <div className="table-scroll" role="region" aria-label="Trial values" tabIndex={0}>
            <table>
              <thead><tr>
                <th scope="col">Round</th>
                {entries.map(r => <th scope="col" key={r.id}><FrameworkLabel id={r.id}>{r.title}</FrameworkLabel></th>)}
                <th scope="col">{vessel.title} vs {peer.title}</th>
              </tr></thead>
              <tbody>{paired.map((difference, i) =>
                <tr key={i}><th scope="row">{i + 1}</th>{entries.map(r => <td key={r.id}>{format(r.values[i], places)}</td>)}<td>{signed(difference)}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      </div>
    </details>
  </>
}

export function FollowupTable({ views, id: section }: { views: FollowupViews, id: string }) {
  const edition = section === "alpha-16" ? "16" : "17"
  const linux = section === "linux-17"
  const name = linux ? "Linux alpha.17" : "Alpha." + edition
  const file = linux ? "/benchmarks-linux-17.json" : "/benchmarks-alpha-" + edition + ".json"
  const [id, setId] = useState("html")
  const [field, select] = useState(0)
  const view = views.find(t=>t.id === id)!
  const metric = view.columns[field]
  const higher = metric === "Valid req/s"
  const rows = [...view.rows].sort((a,b) => (higher ? -1 : 1) * (a.metrics[field][0] - b.metrics[field][0]))
  const decimals = higher ? 0 : metric === "RSS MiB" ? 1 : 3
  const lists = views.filter(t => t.rows.length === 2 && !t.id.startsWith("path-"))
  const paths = views.filter(t => t.id.startsWith("path-"))
  const controls = view.rows.length === 2
  const single = id.startsWith("single-")
  const key = single ? id.slice(7) : id
  const notes: Record<string, string> = {
    html: "A fresh page for every request, with a new identifier.",
    shop: "Logged-in reads and writes across distinct SQLite sessions.",
    api: "Fresh JSON from the catalog API.",
    static: "The same 283-byte SVG file on every server.",
    wave: "The same 10,121-byte SVG file on every server.",
    launch: "From process launch until the first TCP connection. Memory is the process tree RSS after a short idle interval.",
    index: "The catalog home page in fresh Chrome contexts. JS and HTML use gzip level 6 in decimal kB. Cold click includes launching the server.",
    repeat: "A second production build in the same project without any edits.",
    browser: "Fresh Chrome contexts at the detail page. External scripts and HTML use gzip level 6 in decimal kB. Cold click includes launching the server.",
    warm: "Navigation to a verified counter click or first contentful paint. Each round uses the median of three fresh browser contexts on a warm server.",
    build: "Twelve clean builds with dependencies installed. Vessel, Next.js, React Router and TanStack Start include type checks. Output uses decimal MB.",
    edit: "An edit after a clean build and an unchanged rebuild. Each round starts with a fresh project.",
  }
  return (
    <div className="facts">
      <div className={styles.panel}>
        <div className={styles.pickers}>
          <label>{name} test
            <select value={id} onChange={e => { setId(e.target.value); select(0) }}>
              <optgroup label="Frameworks">
                {views.filter(t=>t.rows.length !== 2).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
              </optgroup>
              {paths.length > 0 && <optgroup label="Vessel routes">
                {paths.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
              </optgroup>}
              {lists.length > 0 && <optgroup label="Personalized lists">
                {lists.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
              </optgroup>}
            </select>
          </label>
          <label>{name} measure
            <select value={String(field)} onChange={e=>select(Number(e.target.value))}>
              {view.columns.map((label,i)=><option key={label} value={i}>{label}</option>)}
            </select>
          </label>
        </div>
        <div className={styles.cloudTable}>
          <div className="table-scroll" role="region" aria-label={view.name + ", " + metric} tabIndex={0}>
            <table role="table">
              <thead role="rowgroup"><tr role="row">
                <th role="columnheader" scope="col">Configuration</th><th role="columnheader" scope="col">Median</th><th role="columnheader" scope="col">Lowest</th><th role="columnheader" scope="col">Highest</th>
              </tr></thead>
              <tbody role="rowgroup">{rows.map(row => (
                <tr role="row" key={row.id} data-series={row.id}>
                  <th role="rowheader" scope="row">
                    <FrameworkLabel id={controls || row.name.startsWith("Vessel") ? "vessel" : row.id}>
                      {row.name} <small className={styles.version}>v{row.version}</small>
                    </FrameworkLabel>
                  </th>
                  {row.metrics[field].map((n,i)=><td role="cell" data-label={["Median", "Lowest", "Highest"][i]} key={i}>{format(n,decimals)}</td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className="footnote" aria-live="polite">
            {metric} over 12 rounds. {higher ? "Higher" : "Lower"} is better. {view.detail || notes[key] || "The list tests compare two Vessel releases. Each request must return the expected body for the active user."}
            {!view.detail && (controls || view.columns.length === 6) && (single ? " Load uses one client on loopback." : " Load uses 32 clients on loopback.")}
            {!controls && " Astro uses a React island."}
          </p>
        </div>
      </div>
      <p><a href={file} download>Download the {linux ? "Linux " : ""}alpha.{edition} measurements (JSON)</a></p>
    </div>
  )
}
