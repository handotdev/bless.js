import { useState } from "react"
import type measurements from "../lib/trials.json"
import styles from "./trials.module.css"

const engines = [
  ["blood","VesselJS on Blood"], ["node","VesselJS on Node.js"], ["next","Next.js"]
] as const
const workloads = [
  ["ssr","Fresh HTML","Every render includes a new, checked ID and all twelve records."],
  ["json","JSON endpoint","The API returns a different verified value on every request."],
  ["static","Small poster","Each response contains the same 283-byte SVG."],
  ["wave","Large graphic","Each response contains all 10,121 bytes of the graphic."],
  ["hit","Cache hit","A warm public data result goes through a new HTML render."],
  ["miss","Cache miss","A new key on each request forces a load and HTML render."]
] as const
const measures = {
  first:["First byte · p95","ms",3],
  median:["First byte · p50","ms",3],
  tail:["First byte · p99","ms",3],
  end:["Complete · p95","ms",3],
  rate:["Throughput","req/s",0],
  cpu:["CPU per response","µs",1],
  rss:["Process tree RSS","MiB",1]
} as const
type Metric = keyof typeof measures
const format = (n:number,places:number)=>n.toLocaleString("en-US",{
  minimumFractionDigits:places,maximumFractionDigits:places
})
const middle = (values:number[])=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)]
const signed = (n:number)=>Math.abs(n)<0.05?"≈0%":(n>0?"+":"−")+format(Math.abs(n),1)+"%"

export function Trials({data}:{data:typeof measurements}) {
  const [load,setLoad] = useState("ssr")
  const [metric,setMetric] = useState<Metric>("first")
  const [clients,setClients] = useState(32)
  const [round,setRound] = useState(0)
  const [zoom,setZoom] = useState(false)
  const [,unit,places] = measures[metric]
  const names = {first:"p95 first-byte time",median:"median first-byte time",tail:"p99 first-byte time",
    end:"p95 completion time",rate:"throughput",cpu:"CPU time per response",rss:"process tree RSS"}
  const blocks = data.series.filter(b=>b.clients===clients && b.load===load)
  const entries = engines.filter(([id])=>!zoom || id!=="next").map(([id,title])=>{
    const values = blocks.filter(b=>b.engine===id).sort((a,b)=>a.round-b.round).map(b=>b[metric])
    const value = round ? values[round-1] : middle(values)
    return { id, title, value, values }
  })
  // Keep the same axis when selecting a different round. The dots mark every
  // observed block, so a slow trial remains visible even at the median.
  const max = Math.max(...entries.flatMap(item=>item.values))
  const percent = (value:number)=>100*value/max+"%"
  const delta = (entries[0].value/entries[1].value-1)*100
  // The median of five ratios can disagree with a ratio of the medians.
  // Pair the same chronological round, even while a single bar is selected.
  const paired = entries[0].values.map((value,i)=>(value/entries[1].values[i]-1)*100)
  const leads = paired.filter(n=>metric==="rate"?n>0:n<0).length
  return <div className={styles.panel}>
    <div className={styles.pickers}>
      <label>Workload
        <select value={load} onChange={e=>setLoad(e.target.value)}>
          {workloads.map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label>Measurement
        <select value={metric} onChange={e=>setMetric(e.target.value as Metric)}>
          {Object.entries(measures).map(([id,[label]])=><option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label>Clients
        <select value={clients} onChange={e=>setClients(Number(e.target.value))}>
          <option>1</option><option>32</option>
        </select>
      </label>
    </div>
    <div className={styles.chart}>
      <div className={styles.header}>
        <span>{metric==="rate"?"Higher is better":"Lower is better"}</span>
        <label><input type="checkbox" checked={zoom} onChange={e=>setZoom(e.target.checked)}/> VesselJS only</label>
      </div>
      <div aria-live="polite" aria-atomic="true">
        {entries.map(({title,value,values,id})=>
          <div className={styles.row} key={id} data-engine={id}>
            <div className={styles.label}>{title}<strong>{format(value,places)} {unit}</strong></div>
            <div className={styles.track} aria-hidden="true">
              <span style={{width:percent(value)}}/>
              {values.map((v,i)=><b key={i} style={{left:percent(v)}} data-active={i+1===round||undefined}/>)}
            </div>
          </div>
        )}
        <div className={styles.delta}>
          <p>{round?"Round "+round:"Comparing medians"} · Blood’s {names[metric]} is <strong>{Math.abs(delta)<0.05?"within 0.05% of":format(Math.abs(delta),1)+"% "+(delta>0?"higher than":"lower than")}</strong> direct Node’s.</p>
          <p data-pairs="">Blood led Node in <strong>{leads} of {data.rounds}</strong> rounds. The median paired change was <strong>{signed(middle(paired))}</strong>.</p>
        </div>
      </div>
      <div role="group" aria-label="Show round" className={styles.rounds}>
        <button aria-pressed={!round} onClick={()=>setRound(0)}>Median</button>
        {Array.from({length:data.rounds},(_,i)=><button key={i} aria-pressed={round===i+1} aria-label={"Round "+(i+1)}
          onClick={()=>setRound(i+1)}>{i+1}</button>)}
      </div>
      <p className={styles.note}>Dots show all five trials. Each bar starts at zero. The scale stays fixed across rounds.</p>
    </div>
    <div className={styles.detail}>
      <p>{workloads.find(w=>w[0]===load)?.[2]}</p>
      <p>{format(data.count,0)} responses per trial after {data.warmup} warmups. {metric==="rss"?"RSS is sampled and can count shared memory twice.":metric==="tail"?"Only the slowest 1% of requests determine this tail.":"All timed responses passed."}</p>
      <details>
        <summary>All values in {unit}</summary>
        <div className="table-scroll" role="region" aria-label="Trial values" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">Round</th>{entries.map(r=><th scope="col" key={r.id}>{r.title}</th>)}<th scope="col">Blood vs Node</th></tr></thead>
            <tbody>{Array.from({length:data.rounds},(_,i)=>
              <tr key={i}><th scope="row">{i+1}</th>{entries.map(r=><td key={r.id}>{format(r.values[i],places)}</td>)}<td>{signed(paired[i])}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  </div>
}
