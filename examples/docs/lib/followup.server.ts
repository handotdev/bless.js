import { testLabel } from "./benchmark-copy.ts"
import data16 from "../public/benchmarks-alpha-16.json" with { type: "json" }
import data17 from "../public/benchmarks-alpha-17.json" with { type: "json" }
import data18 from "../public/benchmarks-alpha-18.json" with { type: "json" }

// Only send the chart summaries. Full precision measurements stay in the separate download.
type Sample = { position: number[]; rounds: number[][] }
type Series = Record<string, Sample>
type Label = { name: string; version: string }
function summarize(data: typeof data16 | typeof data17 | typeof data18, edition: "16" | "17" | "18") {
  const roster: Record<string, Label> = data.servers
  const [oldPackage, newPackage] = data.packages
  const labels: Record<string,Label> = {
    ...roster,
    "current-blood": { name: "Vessel", version: newPackage.framework.version },
    "prior-blood": { name: "Vessel", version: oldPackage.framework.version },
  }
  function middle(xs:number[]) {
    const sorted = [...xs].sort((a,b)=>a-b)
    if (sorted.length !== data.rounds) throw Error("Incomplete set of measurements")
    const mid = Math.floor(sorted.length / 2)
    return (sorted[mid] + sorted[sorted.length - mid - 1]) / 2
  }
  function table(id:string, name:string, columns:string[], source:Series) {
    return {
      id, name: testLabel(id, name), rounds: data.rounds, columns,
      rows: Object.entries(source).map(([key, sample])=>({
        id: key, name: labels[key].name, version: labels[key].version,
        metrics: columns.map((_, i)=>{
          const v=sample.rounds.map(row=>row[i])
          return [middle(v),Math.min(...v),Math.max(...v)]
        })
      }))
    }
  }
  function group(id:string) {
    const found=data.tests.find(t=>t.id===id)
    if(!found) throw Error("Missing follow-up results for "+id)
    return found
  }
  function pairedChanges(set:Series,current:string,reference:string) {
    const now=set[current].rounds
    const prior=set[reference].rounds
    return now.map((row,i)=>100*(1-row[0]/prior[i][0]))
  }
  function change(set:Series,current:string,reference:string) {
    const paired=pairedChanges(set,current,reference)
    const pct=middle(paired)
    const delta=Math.abs(pct)<.05?"under 0.05% change":Math.abs(pct).toFixed(1)+"% "+(pct>0?"lower":"higher")+" median response time"
    const wins=paired.filter(n=>n>0).length
    return delta+" ("+wins+" of "+paired.length+" rounds faster)"
  }
  function workloadNotes() {
    if (edition !== "18") return []
    const reductions = data.lists.filter(test => test.records === 1024).map(test =>
      middle(pairedChanges(test.configurations, "current-blood", "prior-blood")))
    const first = data.paths.find(test => test.id === "path-first")
    if (reductions.length !== 4 || !first) throw Error("Missing list or route measurements")
    const low = Math.min(...reductions)
    const high = Math.max(...reductions)
    const range = low.toFixed(1) + "% to " + high.toFixed(1) + "%"
    const time = (id: keyof typeof shop, column: number) =>
      middle(shop[id].rounds.map(r => r[column])).toFixed(2) + " ms"
    return [
      "With 32 clients in the shop, Vessel’s median response time was " + time("vessel", 0) + " and SvelteKit’s was " + time("svelte", 0) +
      ". At p95, SvelteKit took " + time("svelte", 1) + ", TanStack Start " + time("start", 1) +
      " and Vessel " + time("vessel", 1) + ". One in five requests wrote to SQLite.",
      "With 1,024 records, the drop in median response time from alpha.15 to alpha.18 ranged from " + range +
      " across the HTML and navigation tests with and without gzip. On the first of 256 routes, alpha.18 recorded " +
      change(first.configurations, "current-blood", "prior-blood") + " compared with alpha.15."
    ]
  }
  const views = [
    ...data.tests.map(t=>table(t.id,t.name,t.columns,t.configurations)),
    ...data.lists.map(t=>table(t.id,
      (t.response==="nav"?"Navigation":"HTML")+" · "+t.records.toLocaleString("en-US")+" records"+(t.encoding==="gzip"?" · gzip":" · plain"),
      data.listColumns,t.configurations)),
    ...data.paths.map(t => {
      const now = t.configurations["current-blood"].status
      const before = t.configurations["prior-blood"].status
      const status = now === before ? "Both responses returned HTTP " + now + "." :
        "Alpha." + edition + " returned HTTP " + now + " and alpha.15 returned HTTP " + before + "."
      return {
        ...table(t.id, t.name, data.pathColumns, t.configurations),
        detail: t.clients + " clients on the same computer. Each round used " + t.warmup.toLocaleString("en-US") + " warmups and " +
          t.count.toLocaleString("en-US") + " checked requests for each release. " + status,
      }
    })
  ]
  const bytes = (n:number)=>n.toLocaleString("en-US")
  const shop=group("shop").configurations
  const html=group("html").configurations
  const dates=[data.first,data.lastStart].map(d=>new Date(d).toISOString().slice(0,10))
  const range=dates[0]===dates[1]?dates[0]:dates.join(" to ")
  const newer = edition !== "16"
  return {
    id: "alpha-" + edition,
    title: edition === "18" ? "Compare tests on macOS" : "Alpha." + edition + " on macOS",
    followup: views,
    text: [
      "The tables show alpha." + edition + ", alpha.15 and seven other configurations over " + data.rounds + " rounds on one Apple M4 Pro (" + range + " UTC). The [30-pair cloud study](#cloud) tested alpha.15.",
      "In the shop test with signed-in users, alpha." + edition + " recorded " + change(shop, "vessel", "previous") + " compared with alpha.15. On the in-memory catalog it recorded " + change(html, "vessel", "previous") + ". Each figure is the median percentage change within matched rounds at 32 clients.",
      ...workloadNotes(),
      "The npm archive for `vessel-react` went from " + bytes(oldPackage.framework.size) + " to " + bytes(newPackage.framework.size) + " bytes.",
      newer ? "Each follow-up includes its own alpha.15 measurements. Compare releases within a session. Machine conditions can change between sessions." :
        "Two synthetic users alternate requests for the same page in the list tests. The server bypasses shared caching and returns all records for the right user. HTML initially shows eight list items. These tests omit login services and databases.",
    ],
    after: newer ? "[How we ran Vessel](#server-modes) or [see the earlier follow-up](#alpha-" + (Number(edition) - 1) + ")." :
      "[How we ran Vessel](#server-modes) or [read the alpha.16 release notes](/changelog#v0.2.0-alpha.16)."
  }
}
export const followupSection = summarize(data16, "16")
export const previousSection = summarize(data17, "17")
export const latestSection = summarize(data18, "18")
export type FollowupViews = (typeof followupSection.followup[number] & { detail?: string })[]
