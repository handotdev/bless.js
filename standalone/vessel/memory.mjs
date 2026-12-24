// Examine all blocks in wall-clock order. A drop in measured used heap
// shows that high-water growth did not continue monotonically. It does
// not prove the absence of leaks in the native code, VM or application.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {audit} from './retention.mjs'
import {here,evidence,digest,text,json,label,hash} from './shared.mjs'
import {round,stats} from '../../bench/http.mjs'
import {spread} from '../../bench/report.mjs'

const tags=['retained-single-01','retained-study-01']
const num=(x,d=0)=>x.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})
const size=x=>num(x,1)
const groupSize=(xs,n)=>Array.from({length:n},(_,i)=>xs.slice(Math.floor(i*xs.length/n),Math.floor((i+1)*xs.length/n)))
const width=449,height=164,pad=54
const chunks=8
const maximum=ns=>Math.max(...ns)
const by=(objects,key)=>objects.map(x=>x[key])

function delays(dir,r){
  const data=r.samples
  const col=r.columns.indexOf('completionMs'),route=r.columns.indexOf('kind')
  assert(col>0&&route>=0)
  let worst={ms:0},over100=0,over500=0,total=0
  for(const b of data){
    const compressed=readFileSync(join(dir,b.name))
    assert.equal(hash(compressed),b.sha256)
    const rows=JSON.parse(gunzipSync(compressed))
    assert.equal(rows.length,b.summary.count)
    let longest=0
    for(const row of rows){
      const ms=row[col]
      assert(ms>0&&Number.isFinite(ms))
      if(ms>=100)over100++
      if(ms>=500)over500++
      if(ms>worst.ms)worst={ms,route:row[route],index:b.index+1}
      longest=Math.max(longest,ms)
    }
    assert.equal(longest,b.summary.completion.max)
    total+=rows.length
  }
  const groups=groupSize(data,4).filter(v=>v.length)
  const tail=blocks=>spread(blocks.map(b=>b.summary.completion.p95)).median
  return {worst,over100,over500,total,first:tail(groups[0]),last:tail(groups.at(-1))}
}
export function series(tag,full=false){
  const dir=join(evidence,'retention',label(tag))
  const r=json(join(dir,'run.json'))
  const s=json(join(dir,'summary.json'))
  assert.equal(s.run,digest(join(dir,'run.json')))
  assert.equal(r.sha256,s.binary)
  assert(r.passed&&s.tag===tag&&r.tag===tag)
  if(full)assert.deepEqual(s,audit(tag))
  const zipped=readFileSync(join(dir,'vm.json.gz'))
  assert.equal(hash(zipped),r.metrics)
  const vm=JSON.parse(gunzipSync(zipped))
  const {workers,idle,count,blocks}=s.policy
  const rss=r.samples.map(({after:{rssMiB}},i)=>[(i+1)/blocks,rssMiB])
  const timelines=s.heaps.map(w=>{
    const points=vm.filter(v=>v.worker===w.worker)
    assert.equal(w.samples,points.length)
    for(const [i,v] of points.entries()){
      if(i)assert(v.served>=points[i-1].served)
      assert(v.heap>=0&&v.allocated>=v.heap)
    }
    assert.equal(points.at(-1).served,w.served)
    return points.map(v=>[v.served/w.served,v.heap/1048576])
  })
  const fds=r.samples.map(s=>s.after.fds)
  const lat=r.samples.map(s=>s.summary.completion.p95)
  assert.equal(rss.length,blocks)
  assert.equal(s.requests,count*blocks)
  assert.equal(timelines.length,workers)
  const slices=groupSize(rss,chunks).filter(t=>t.length>0)
  const windows=slices.map(q=>spread(q.map(x=>x[1])))
  const heaps=timelines.flatMap(history=>history.map(q=>q[1]))
  const reclaimed=timelines.map(history=>{
    let peak=0,freed=0,dips=0,previous=0
    for(const [,used] of history){
      if(previous-used>=1)dips++
      peak=Math.max(peak,used)
      freed=Math.max(freed,peak-used)
      previous=used
    }
    return {freed:round(freed),dips,peak:round(peak)}
  })
  const delay=delays(dir,r)
  assert.equal(delay.total,s.requests)
  return {tag,r,s,workers,idle,rss,timelines,windows,heaps,reclaimed,delay,
    count:count*blocks,served:spread(by(s.heaps,'served')),latency:stats(lat),
    fds:stats(fds),started:r.started,ended:r.ended}
}
function draw(runs){
  const h=151+runs.length*250
  const parts=[`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="${h}" viewBox="0 0 1080 ${h}" role="img" aria-labelledby="t d">
<title id="t">How the record shop uses memory</title>
<desc id="d">One row per run. Resident memory for the process is on the left and used JavaScript heap for each worker is on the right. Both charts start at zero.</desc>
<rect width="1080" height="${h}" rx="20" fill="#faf8f5"/>
<g fill="#2a2524" font-family="system-ui, sans-serif" font-size="13">
<text x="32" y="39" font-size="21" font-weight="670">Vessel</text>
<text x="114" y="38" font-size="16" fill="#655d5c">Record shop on macOS · Apple silicon</text>
<text x="32" y="80" font-size="16" font-weight="650">Process resident memory</text>
<text x="562" y="80" font-size="16" font-weight="650">Used V8 heap per worker</text>`]
  const dims=[{label:'RSS',cap:20,lines:r=>[r.rss],offset:0,color:'#c13737'},
    {label:'heap',cap:5,lines:r=>r.timelines,offset:530,color:'#1f7571'}]
  for(const {cap,lines,offset,color} of dims){
    const data=runs.flatMap(r=>lines(r).flatMap(line=>line.map(point=>point[1])))
    const hi=cap*Math.ceil(maximum(data)/cap)
    const x=offset+pad+16
    for(const [i,r] of runs.entries()){
      const y=132+i*250
      parts.push(`<text x="${offset+32}" y="${y-17}" fill="#655d5c">${r.workers} ${r.workers===1?'worker':'workers'} · ${offset?'each line follows one worker':num(r.count)+' requests'}</text>
<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#fff" stroke="#dcd7d3" />`)
      for(const q of [0,.5,1]){
        const yy=y+height*(1-q)
        parts.push(`<text x="${x-8}" y="${yy+4}" text-anchor="end" fill="#655d5c">${q*hi}</text>`)
      }
      for(const q of [.25,.5,.75])parts.push(`<path d="M${x+width*q},${y}v${height}M${x},${y+height*q}h${width}" stroke="#eae7e4" fill="none" stroke-dasharray="4 4"/>`)
      for(const line of lines(r)){
        const pts=line.map(([p,v])=>[(x+p*width).toFixed(2),(y+height*(1-v/hi)).toFixed(2)].join(',')).join(' ')
        const multi=lines(r).length>1
        parts.push(`<polyline points="${pts}" fill="none" stroke="${color}" stroke-opacity="${multi?.62:1}" stroke-linejoin="round" stroke-width="${multi?1.35:2}"/>`)
      }
      for(const q of [0,.5,1])parts.push(`<text x="${x+q*width}" y="${y+height+22}" text-anchor="${q===0?'start':q===1?'end':'middle'}" fill="#655d5c">${100*q}%</text>`)
    }
  }
  parts.push(`<text x="32" y="${h-20}" fill="#655d5c">Memory in MiB · Progress by completed requests for the process (left) or the individual worker (right).</text>
</g></svg>`)
  return parts.join('\n')+'\n'
}
const link=r=>'['+r.workers+' worker'+(r.workers===1?'':'s')+'](../evidence/vessel/retention/'+r.tag+'/summary.json)'
function report(runs){
  const sum=f=>runs.reduce((n,r)=>n+f(r),0)
  const windows=runs.map(r=>'| '+link(r)+' | '+r.windows.map(q=>size(q.median)).join(' | ')+' |')
  const summary=runs.map(r=>{
    const s=r.s,top=maximum(r.heaps)
    return '| '+[link(r),num(r.count),size(r.r.initial.rssMiB),size(s.rss.peak),size(r.r.loaded.rssMiB),size(s.afterIdle),
      r.fds.min+'–'+r.fds.max,size(top),maximum(by(r.s.heaps,'queue'))].join(' | ')+' |'
  })
  const tails=runs.map(r=>{
    const {first,last,over100,over500,worst}=r.delay
    return '| '+[link(r),num(first,2),num(last,2),num(r.latency.max,2),num(over100),num(over500),
      num(worst.ms,2),worst.route+' · '+worst.index].join(' | ')+' |'
  })
  const heaps=runs.flatMap(r=>r.s.heaps.map((w,i)=>{
    const m=r.reclaimed[i]
    return '| '+[r.workers+' / '+(i+1),num(w.served),w.samples,size(m.peak),size(m.freed),m.dips].join(' | ')+' |'
  }))
  return `# Memory under repeated shop traffic

[Run the shop](../START-HERE.md) · [Paced 30-minute tests](ENDURANCE.md) · [Verification](VERIFICATION.md)

Each run follows one process and the same 32 private shopping sessions throughout. Across the runs, **${num(sum(r=>r.count))} mixed requests** included **${num(sum(r=>r.s.writes))} changes to saved records**. The checks verified every list after a restart and inspected the database with a separate SQLite connection. Each run uses the identical macOS arm64 `+'`record-shop`'+` executable.

![Process RSS and used V8 heap as the same workers handle more requests](memory.svg)

## Process memory

The first reading follows session creation. Peak is the largest sample at a block boundary. Loaded is the reading after the final session check. Idle is the reading after the last pause with connections still open on the client. Memory values are in MiB. The queue column is the largest recorded worker queue.

| Run | Requests | First | Peak | Loaded | Idle | Descriptors | Peak used heap, one worker | Queue |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${summary.join('\n')}

The following medians are from successive eighths of each run. The column headings give the endpoint of each interval.

| Resident MiB | 12.5% | 25% | 37.5% | 50% | 62.5% | 75% | 87.5% | 100% |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${windows.join('\n')}

## Latency during the run

The first and last quarters use the median of their block p95 values. Peak p95 is the slowest block by that measure. The other columns count individual slow responses and identify the longest one by route type and block number. The 500 ms count is included in the 100 ms count. These runs exercise the app continuously within each block. Timing and heap samples alone cannot identify a garbage collection pause.

| Run | First p95 ms | Last p95 ms | Peak p95 ms | ≥100 ms | ≥500 ms | Worst ms | Route · block |
| --- | --- | --- | --- | --- | --- | --- | --- |
${tails.join('\n')}

## Worker memory

Internal counts include setup and checks, and can exclude static responses. The largest fall compares a sampled peak to a later sample of used JS heap in the same worker. A separate count includes adjacent readings that fell by at least one MiB. A fall in used heap need not return resident pages to the OS.

| Workers / ordinal | Served | Samples | Peak MiB | Largest fall MiB | Falls ≥1 MiB |
| --- | --- | --- | --- | --- | --- |
${heaps.join('\n')}

[Traffic and audit](retention.mjs) · [Chart source](memory.mjs). Resident memory includes SQLite, stacks, code and the embedded engine. Each block has 10,240 requests. The observer pauses to write the traces between blocks. Samples can miss peaks. The graph follows request progress, so two readings can have the same horizontal position during the final pause. These finite tests measure sampled behavior in these workloads and cannot establish a memory ceiling.

Reproduce the raw tests on a Mac from the repository root with two fresh run names.

`+'```sh'+`
node standalone/vessel/retention.mjs memory-one study 1
node standalone/vessel/retention.mjs memory-one --check
node standalone/vessel/retention.mjs memory-eight study 8
node standalone/vessel/retention.mjs memory-eight --check
`+'```'+`

Verify the saved traces and both outputs here with `+'`node standalone/vessel/memory.mjs --check`'+`.
`
}
export function render(ids=tags,check=false){
  const runs=ids.map(t=>series(t,check)).sort((a,b)=>a.started.localeCompare(b.started))
  assert.equal(new Set(runs.map(r=>r.s.binary)).size,1)
  for(const [i,r] of runs.entries()){
    assert(r.s.policy.mode==='study'||r.s.policy.mode==='long')
    if(i)assert(r.started>=runs[i-1].ended)
  }
  return {markdown:report(runs),svg:draw(runs)}
}
if(process.argv[1]===import.meta.filename){
  const check=process.argv[2]==='--check'
  assert(check||process.argv.length===2)
  const {markdown,svg}=render(tags,check)
  for(const [file,data] of [['memory.svg',svg],['MEMORY.md',markdown]]){
    const name=join(here,file)
    if(!check)writeFileSync(name,data)
    assert.equal(text(name),data)
    console.log(file,digest(name))
  }
}
