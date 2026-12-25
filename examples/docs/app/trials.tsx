import { useState } from "react"
import type { release as studyResults } from "../lib/delivery.server"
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
