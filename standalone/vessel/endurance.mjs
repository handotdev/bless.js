// Derive a small, offline time series from the five verified shop runs.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readFileSync,writeFileSync} from 'node:fs'
import {evidence,json,digest,text} from './shared.mjs'

const doc=join(import.meta.dirname,'ENDURANCE.md')
const picture=join(import.meta.dirname,'endurance.svg')
const fmt=(n,d=0)=>n.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d})
const names={'darwin-arm64':'Mac arm64','linux-arm64':'Linux arm64','linux-x64':'Linux x64¹'}
function load(item){
  const {tag,soak:s}=item
  const dir=join(evidence,'verify',tag)
  const f=join(dir,s.raw)
  assert.equal(digest(join(dir,'cases.json')),item.receipt)
  assert.equal(digest(f),json(join(dir,'cases.json')).artifacts[s.raw])
  const raw=json(f)
  assert.equal(raw.sha256,s.sha256)
  assert(raw.passed&&raw.errors===0&&raw.timeouts===0)
  const vm=join(dir,raw.metrics.path)
  assert.equal(digest(vm),raw.metrics.sha256)
  const data=JSON.parse(gunzipSync(readFileSync(vm)))
  // Approximate a shared wall clock without assuming identical start times.
  // The first sample records both the UTC observation and monotonic offset.
  const epoch=Date.parse(raw.process[0].time)-raw.process[0].elapsedMs
  const trace=join(dir,raw.samples.path)
  assert.equal(digest(trace),raw.samples.sha256)
  const traffic=JSON.parse(gunzipSync(readFileSync(trace)))
  assert.equal(traffic.length,s.count)
  assert.deepEqual(raw.columns.slice(0,6),['startMs','kind','status','ttfbMs','headersMs','completionMs'])
  const long=traffic.filter(p=>p[5]>=500).map(p=>({
    tag,start:epoch+p[0],end:epoch+p[0]+p[5],action:p[1],ms:p[5],body:p[5]-p[3]
  }))
  const rss=raw.process.slice(0,-1).map(r=>[r.elapsedMs/1000,r.rssMiB])
  const latency=raw.windows.map((r,i)=>[Math.min((i+1)*30,s.seconds),r.completion.p95])
  const heaps=raw.vm.map((_,i)=>{
    const series=data.filter(p=>p.worker===i)
    const start=series[0].time
    return series.map(p=>[p.time-start,p.heap/1048576])
  })
  const last=heaps.map(points=>points.at(-1)[0])
  assert(last.every(t=>t>=s.seconds-10&&t<=s.seconds+40))
  assert.equal(raw.summary.count,s.count)
  assert.equal(raw.probes.length,s.faults)
  assert.equal(raw.restart.sessions,raw.sqlite.verifiedSessions)
  assert.equal(raw.sqlite.integrity,'ok')
  assert.equal(raw.sqlite.foreignKeys,'ok')
  assert.equal(s.totals.errors,0)
  for(const series of [rss,latency,...heaps]){
    for(const [i,[x,y]] of series.entries()){
      assert(Number.isFinite(x)&&x>=0&&Number.isFinite(y)&&y>=0)
      if(i)assert(series[i-1][0]<=x)
    }
  }
  const name=names[s.target]+' × '+s.workers
  return {s,name,link:'['+name+'](../evidence/vessel/verify/'+tag+'/'+s.raw+')',
    rss:[rss],heap:heaps,latency:[latency],long,slip:raw.maxDriverSlipMs,stalls:raw.driverStalls.length}
}
function chart(rows){
  const columns=[['rss','Resident memory','MiB','#c13531',20],['heap','Used JS heap per worker','MiB','#854867',5],['latency','Window p95','ms','#246b67',5]]
  const w=272,h=73,space=318,step=111
  const parts=[`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1144 695" role="img" aria-labelledby="title desc">
<title id="title">Record shop endurance on the three test targets</title>
<desc id="desc">Five runs of thirty and a half minutes. Each row shows server memory, the used heap of every worker and the latency of the ninety-fifth percentile of responses in each half-minute window.</desc>
<rect width="1144" height="695" rx="16" fill="#fbf9f6"/>
<g font-family="system-ui, sans-serif" font-size="14" fill="#322c2f">
<text x="20" y="34" font-size="15" font-weight="650">Vessel</text>
<text x="20" y="55" fill="#685e61" font-size="13">Record shop</text>`]
  for(const [i,row] of rows.entries()){
    const y=85+i*step
    parts.push(`<text x="20" y="${y+23}" font-weight="600">${row.name}</text>
<text x="20" y="${y+45}" font-size="13" fill="#685e61">${fmt(row.s.count)} requests</text>`)
  }
  for(const [j,[key,title,unit,stroke,inc]] of columns.entries()){
    const x=182+j*space
    const values=rows.flatMap(r=>r[key].flat().map(p=>p[1]))
    const max=Math.max(inc,inc*Math.ceil(Math.max(...values)/inc))
    parts.push(`<text x="${x}" y="34" font-size="15" font-weight="600">${title}</text>
<text x="${x}" y="55" fill="#685e61" font-size="13">0 – ${max} ${unit}</text>`)
    for(const [i,row] of rows.entries()){
      const y=85+i*step
      parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="#eae5df"/>
<path d="M${x},${y+h/2}h${w} M${x+w/2},${y}v${h}" fill="none" stroke="#dfdbd7" stroke-dasharray="3 3"/>`)
      for(const series of row[key]){
        const opacity=row[key].length===1?'1':'0.54'
        const width=row[key].length===1?'1.7':'1.05'
        const line=series.map(([t,v])=>[(x+Math.min(1,t/row.s.seconds)*w).toFixed(2),(y+h-v/max*h).toFixed(2)].join(',')).join(' ')
        parts.push(`<polyline points="${line}" stroke="${stroke}" stroke-opacity="${opacity}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" fill="none"/>`)
      }
    }
    for(const [k,time] of [0,15.25,30.5].entries())parts.push(`<text x="${x+k*w/2}" y="629" text-anchor="${['start','middle','end'][k]}" fill="#685e61" font-size="12">${time} min</text>`)
  }
  parts.push(`<text x="20" y="674" font-size="13" fill="#685e61">¹ Linux x64 ran under translation. Each column uses a fixed scale. Memory samples exclude the final drain.</text>
</g></svg>`)
  return parts.join('\n')+'\n'
}
function stalls(rows){
  const events=rows.flatMap(r=>r.long).sort((a,b)=>a.start-b.start)
  const periods=[]
  for(const event of events){
    let block=periods.at(-1)
    if(!block||block.end<event.start){
      block={start:event.start,end:event.end,events:[]}
      periods.push(block)
    }
    block.end=Math.max(block.end,event.end)
    block.events.push(event)
  }
  if(!periods.length)return 'No ordinary response took half a second.'
  const t=n=>new Date(n).toISOString().slice(11,-1)
  const details=periods.map(({start,end,events})=>{
    const groups=rows.map(r=>events.filter(q=>r.long.includes(q))).filter(g=>g.length)
    const ends=groups.map(g=>Math.max(...g.map(e=>e.end)))
    const peak=Math.max(...events.map(q=>q.ms))
    return [t(start),t(end),groups.length,events.length,events.filter(q=>q.action==='pick').length,
      fmt(peak,1),fmt(Math.max(...ends)-Math.min(...ends),1)].join(' | ')
  })
  const after=Math.max(...events.map(e=>e.body))
  return `Of ${fmt(rows.reduce((sum,r)=>sum+r.s.count,0))} ordinary responses, ${events.length} took at least 500 ms. For those requests, completion followed the first byte by at most ${fmt(after,2)} ms. We group overlapping slow responses using the first process sample to estimate UTC from the monotonic clock. End spread compares the last slow response in each affected run.

| Start UTC | End UTC | Runs | Slow responses | Save requests | Worst ms | End spread ms |
| --- | --- | --- | --- | --- | --- | --- |
${details.map(x=>'| '+x+' |').join('\n')}

The simultaneous delays include independent SQLite saves in different processes and databases. A synchronous write can hold up other work in its own JS worker. The shared host or storage path could explain the timing. The traces do not identify which system call stalled. In particular, these saves succeeded and cannot explain the separate HTTP 500 from the earlier regression.`
}
function report(rows){
  const sum=f=>fmt(rows.reduce((n,r)=>n+f(r.s),0))
  const median=(field,r)=>[r.s[field].first,r.s[field].last].map(x=>fmt(x,field==='fds'?0:1)).join(' → ')
  const recent=rows.map(r=>[r.link,fmt(r.s.count),fmt(r.s.complete.p50,2),fmt(r.s.complete.p95,2),
    fmt(r.s.complete.p99,2),fmt(r.s.maxGapMs,1),r.s.faults,r.s.sqlite.picks].join(' | '))
  const resources=rows.map(r=>[r.name,median('rssMiB',r),fmt(r.s.rssMiB.max,1),
    fmt(r.s.maxWorkerHeapMiB,1),median('fds',r),r.s.queuePeak,fmt(r.slip,1),r.stalls].join(' | '))
  return `# Record shop endurance

[Verification](VERIFICATION.md) · [Checklist](../evidence/vessel/checklist.json) · [Source of the traffic](../bench/soak.mjs) · [Separately timed comparisons](../frameworks/README.md)

**${sum(s=>s.count)} mixed responses, ${sum(s=>s.errors)} unexpected errors and ${sum(s=>s.timeouts)} timeouts.** Each of the ${rows.length} runs lasted 30 minutes and 30 seconds. Across ${sum(s=>s.faults)} fault cycles, the checks covered deliberate 400, 404 and 500 responses, a cancellation, a delayed request, a paused reader, cache invalidation and recovery. Each restart restored every private list and an independent guest view. SQLite checked ${sum(s=>s.sqlite.verifiedSessions)} sessions, ${sum(s=>s.sqlite.picks)} final picks and all foreign keys.

![Server memory, JS heap and p95 completion throughout each test](endurance.svg)

## Responses

| Target and workers | Requests | p50 ms | p95 ms | p99 ms | Longest gap ms | Fault cycles | Picks after restart |
| --- | --- | --- | --- | --- | --- | --- | --- |
${recent.map(line=>'| '+line+' |').join('\n')}

¹ Linux x64 ran through Rosetta. Linux arm64 used the same chip as the Mac. The five sessions overlapped on this host. Each paced driver cycled through 32 clients and periodically sent a burst from all clients. This is a recovery test at a fixed pace. Use the separate throughput study to compare speed. The table covers the complete run. The chart uses per-window p95 values from successive intervals of about 30 seconds. Gap measures the longest pause between request starts.

## Slow periods

${stalls(rows)}

## Resources

| Target and workers | RSS MiB | Peak RSS MiB | Peak used JS heap MiB | FDs | Peak queue | Max driver slip ms | Slips ≥250 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
${resources.map(line=>'| '+line+' |').join('\n')}

Arrows compare the median of the first ten active samples with the last ten. RSS is resident memory for the full process. FDs count open descriptors. The heap column gives the largest sampled **individual** V8 heap. Lines in the middle chart show each worker separately, measured from its first sample. RSS also includes code, stacks, native allocations and pages retained for reuse. Driver slip measures delay in the observer’s 100 ms clock. The final drain had no outstanding requests, queued jobs, fetches, timers or worker errors. The one-worker heaps dropped after growing. The eight-worker traces were still growing at the end, with far fewer requests per heap. A 30-minute test cannot establish a long-term memory ceiling. The [higher-volume shop runs](MEMORY.md) follow those heaps over more requests and include the worst individual responses.

[Earlier failed Linux regression](VERIFICATION.md#concurrent-saves) · [Replay logic](soak-audit.mjs) · [Time series generator](endurance.mjs). Run ${'`node standalone/vessel/endurance.mjs --check`'} after the checklist replay.
`
}
export function render(items){
  const rows=items.map(load)
  return {svg:chart(rows),md:report(rows)}
}
if(import.meta.filename===process.argv[1]){
  assert([undefined,'--check'].includes(process.argv[2]))
  const items=json(join(evidence,'checklist.json')).machines.flatMap(m=>m.soaks)
  assert.equal(items.length,5)
  const {md,svg}=render(items)
  for(const [f,content] of [[doc,md],[picture,svg]]){
    if(!process.argv[2])writeFileSync(f,content)
    assert.equal(text(f)===content,true,'Regenerate '+f)
  }
  console.log('Verified',items.length,'soaks and both reports',digest(doc))
}
