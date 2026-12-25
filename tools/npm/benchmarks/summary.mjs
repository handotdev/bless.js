import assert from 'node:assert/strict'
import { round, stats } from '../../../bench/http.mjs'
import { json } from '../../../tests/support.mjs'

const median = list => {
  const sorted = [...list].sort((a,b)=>a-b)
  assert(sorted.length && sorted.every(Number.isFinite))
  const mid = sorted.length/2
  return round((sorted[Math.floor(mid)]+sorted[Math.ceil(mid)-1])/2)
}

function compare(rows, value) {
  const a = rows.filter(r=>r.arm==='baseline').sort((x,y)=>x.i-y.i)
  const b = rows.filter(r=>r.arm==='candidate').sort((x,y)=>x.i-y.i)
  assert.deepEqual(a.map(r=>r.i),b.map(r=>r.i))
  const ratios = a.map((r,i)=>value(b[i])/value(r))
  return {baseline:median(a.map(value)), candidate:median(b.map(value)), pairedRatio:median(ratios),
    pairs:a.length, lower:ratios.filter(r=>r<1).length}
}
export function firstInstall(data) {
  assert(data.finished && data.rows.length === data.rounds * 2)
  const result = {}
  for (const phase of ['install','build','elapsed']) result[phase] = compare(data.rows, row=>row[phase])
  return result
}

export function summarize(data) {
  const result = {}
  const {build,edit,http} = data
  if (build.length) for (const phase of ['clean','unchanged','edit','restored']) {
    if (build[0][phase]) result[phase] = compare(build,r=>r[phase].ms)
  }
  if (http.length) for (const clients of [1,32]) {
    const rows = http.filter(r=>r.concurrency===clients)
    assert(rows.every(r=>!r.failed && r.complete.n===data.options.requests))
    result['ssr'+clients] = {
      requests:rows.length*data.options.requests,
      perSecond:compare(rows,r=>r.okPerSecond), p95:compare(rows,r=>r.complete.p95)
    }
  }
  if (edit.length) for (const schedule of ['fixed','varied']) {
    const rows = edit.filter(r=>r.schedule===schedule)
    const block = { visits:rows.length, visitMedian:compare(rows,r=>median(r.samples.map(s=>s.elapsed))) }
    for (const arm of ['baseline','candidate']) {
      const visits = rows.filter(r=>r.arm===arm)
      const all = visits.flatMap(r=>r.samples)
      block[arm] = {
        n:all.length, paint:median(all.map(s=>s.elapsed)), p95:stats(all.map(s=>s.elapsed)).p95,
        domLower:median(all.map(s=>s.lower)), domUpper:median(all.map(s=>s.upper)),
        compiler:median(visits.flatMap(r=>r.rebuilds)), rebuilds:visits.flatMap(r=>r.rebuilds).length,
        firstInteraction:median(visits.map(r=>r.interactiveMs))
      }
    }
    result[schedule] = block
  }
  return result
}
if (process.argv[1] === import.meta.filename) {
  const data = json(process.argv[2])
  assert(data.finished,'Incomplete comparison')
  const summary = data.transfers ? firstInstall(data) : summarize(data)
  if (!data.transfers) assert.deepEqual(data.summary,summary)
  console.log(JSON.stringify(summary,null,2))
}
