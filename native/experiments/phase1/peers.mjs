// Offline replay of the Phase 1 eight-server comparison. Capture replays
// every compressed request sample through the exact experiment analyzer.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createReadStream,readFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {gzipSync} from 'node:zlib'
import {load,median,peerPins} from './report.mjs'
import {checkClock,checkHost,readHost} from '../../../bench/peers/clock.mjs'

const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const read=file=>JSON.parse(readFileSync(file))
const ids=['standalone','next','router','vessel','pages','start','reference','node']
const order=['vessel','reference','node','standalone','pages','next','router','start']
const labels=['Vessel preview','Vessel alpha.18','Direct Node','Standalone','Next.js Pages','Next.js App','React Router','TanStack Start']
const tags=['ssr32','ssr1','json32','svg32','vary32','paced']
const workloads=['Live HTML at 32 clients','Live HTML at 1 client','JSON at 32 clients','SVG at 32 clients','Rotating 1,000 URLs at 32 clients','Scheduled 500 reads per second']
const rounds=24
const studies=new Map([
  ['84e42a1567e036a66c46fca6155adaf08259f8d969b84fa55f341406388be793',{
    name:'summary',fixture:'gzip',trace:'1918203af1d469c60768e3ce100711a2af69a1def42aa7a04a0f8a2f31857bc8'
  }],
  ['88992f028445c1dde636b862567e03f414818ff87798331c55e0bec0296761b5',{
    name:'updated',fixture:'api',trace:'83cb00bb65e6be1e734830fb8e7eab250448d12568633650465a5d6f49dcf2cd'
  }],
  ['665d640ba30844b3eff934e224ff1a7d4c66c782c6bc63cfc115618f1bc9c575',{
    name:'pressure',fixture:'burst',trace:'073fe14829eff6aa1434fa057a6dced96a708bd287cfba5157a00cd1f4c276c5'
  }],
  ['7e3ea796308df3bafc41a1da0bf83712bc15c29e9a8f1aa7b6e6c77cb18c04e6',{
    name:'latest',fixture:'headers',trace:'3d84847e9a43b0233383cac0b9a316657117b70ec66b62a1b53914b67d5ec291'
  }]
])
const analyzer='c0ce0b1726f4f872c417d23cd2c3fb866b598942bb21e49de053efeba58d1c76'
const worker='039fe6f0641fa61d0d065ba5986bf5d59b3273b254dc1f357115a5b25054c860'
const receipt=new URL('../../../examples/docs/reports/evidence/input-receipt.json',import.meta.url)

async function capture(folder,stage) {
  const src=resolve(folder,'raw.ndjson')
  const script=resolve(stage,'bench/launch/analyze.mjs')
  const inputs=resolve(folder,'inputs.json')
  const input=sha(inputs)
  assert.equal(sha(script),analyzer)
  assert.ok(studies.has(input))
  assert.equal(sha(resolve(stage,'peers.json')),input)
  const {analyze}=await import(pathToFileURL(script))
  const {header,ended,sha256,total,starts,blocks}=await analyze(src)
  // Keep /proc snapshots as well as the timing summaries. This second
  // pass makes the memory and CPU arithmetic independently checkable.
  const hash=createHash('sha256')
  let launches=0,seen=0
  for await (const line of createInterface({input:createReadStream(src)})) {
    hash.update(line+'\n')
    const r=JSON.parse(line)
    if (r.kind==='process') {
      const s=starts[launches++]
      assert.deepEqual([r.id,r.index],[s.id,s.index])
      s.initial=r.initial
      s.engine=r.headers['x-bless-engine']??null
      s.cache=r.headers['x-bless-cache']??null
      s.started=r.started
    } else if (r.kind==='block') {
      const b=blocks[seen++]
      assert.deepEqual([r.id,r.index,r.tag],[b.id,b.index,b.tag])
      b.before=r.before
      b.after=r.after
    }
  }
  assert.equal(launches,starts.length)
  assert.equal(seen,blocks.length)
  assert.equal(hash.digest('hex'),sha256)
  const host=readHost(resolve(folder,'host.ndjson'))
  return {host,inputs:read(inputs),input:sha(inputs),header,ended,sha256,total,starts,blocks}
}

function positive(...items) {
  for (const n of items) assert.ok(Number.isFinite(n) && n>0)
}

const sum=nums=>nums.reduce((a,b)=>a+b,0)
const pages=procs=>sum(procs.map(p=>p.pages))
const mb=(h,n)=>h.page*n/1048576
const identity=proc=>[proc.pid,proc.parent,proc.start,proc.exe]
const binaries={
  vessel:['vessel-linux-arm64','node'],
  reference:['node','node','vessel-linux-arm64'],
  standalone:['listening-room']
}

function inspectProcesses(start,b,h) {
  const {initial,id}=start
  assert.deepEqual(initial.map(p=>p.exe),binaries[id]??['node'])
  const engine=({standalone:'standalone',vessel:'blood',reference:'blood',node:'node'})[id]
  if (engine) {
    assert.equal(start.engine,engine)
    assert.equal(start.cache,'fresh')
  }
  assert.equal(new Set(initial.map(p=>p.pid)).size,initial.length)
  for (const child of initial.slice(1)) assert.equal(child.parent,initial[0].pid)
  for (const sample of [initial,b.before,b.after]) {
    assert.deepEqual(sample.map(identity),initial.map(identity))
    for (const p of sample) {
      for (const k of ['pid','start','parent','pages']) assert.ok(Number.isSafeInteger(p[k]) && p[k]>0)
      assert.ok(Number.isSafeInteger(p.ticks) && p.ticks>=0)
    }
  }
  const deltas=b.after.map((p,j)=>{
    assert.ok(initial[j].ticks<=b.before[j].ticks && b.before[j].ticks<=p.ticks)
    return p.ticks-b.before[j].ticks
  })
  assert.equal(sum(deltas),b.cpuTicks)
  assert.equal(mb(h,Math.max(pages(b.before),pages(b.after))),b.rss)
}

export function validatePeers(data) {
  const {header:h,inputs,starts,blocks}=data
  checkClock(data)
  assert.equal(data.host.length,2)
  checkHost(data.host)
  assert.ok(data.host[0].wall<=Date.parse(h.started) && Date.parse(data.ended)<=data.host[1].wall+1000)
  const input=data.input
  const study=studies.get(input)
  assert.ok(study)
  assert.equal(data.sha256,study.trace)
  assert.equal(createHash('sha256').update(JSON.stringify(inputs,null,2)+'\n').digest('hex'),input)
  assert.equal(inputs.original,sha(receipt))
  assert.equal(inputs.files,572)
  assert.deepEqual(inputs.toolchain,read(receipt).toolchain)
  assert.equal(inputs.runner['analyze.mjs'],analyzer)
  assert.equal(inputs.runner['worker.mjs'],worker)
  assert.equal(h.worker,worker)
  assert.equal(h.mode,'study')
  assert.equal(h.node,'v26.15.1')
  assert.deepEqual([h.cores,h.page,h.ticks],[14,4096,100])
  positive(h.mem)
  assert.equal(inputs.dependencies,267)
  assert.equal(h.rounds,rounds)
  assert.deepEqual(h.ids,ids)
  assert.deepEqual(h.configs.map(c=>[c.tag,c.clients,c.count,c.warm]),[
    ['ssr32',32,10000,1024],['ssr1',1,2000,256],['json32',32,5000,512],
    ['svg32',32,5000,512],['vary32',32,undefined,1024],['paced',32,1200,256]
  ])
  assert.equal(h.configs[4].seconds,2)
  assert.equal(h.configs[5].rate,500)
  assert.deepEqual(h.builds.node,h.builds.vessel)
  assert.equal(h.builds.reference.build,h.builds.vessel.build)
  assert.match(h.builds.vessel.build,/^[a-f0-9]{16}$/)
  assert.equal(h.builds.standalone.runtime,inputs.runtime)
  const pins=peerPins(study.fixture)
  assert.equal(inputs.archives.vessel,pins.sdk)
  assert.equal(inputs.archives.reference,pins.reference)
  const source=read(receipt).sources['bench/shared/catalog.server.ts']
  for (const id of ids) {
    const app=h.builds[id]
    const key=['node','standalone'].includes(id)?'vessel':id
    assert.equal(app.lock,inputs.locks[key])
    assert.equal(app.loader,source)
    assert.equal(app.versions.react,'19.3.1')
    assert.equal(app.versions['react-dom'],'19.3.1')
    const [pkg,version]=({
      start:['@tanstack/react-start','1.170.3'],router:['react-router','8.5.5'],
      pages:['next','16.5.3'],next:['next','16.5.3']
    })[id]??['vessel-react',key==='reference'?'0.2.0-alpha.18':'0.2.0-alpha.19']
    assert.equal(app.versions[pkg],version)
    if (pkg==='vessel-react') {
      assert.equal(app.integrity,inputs.archives[key])
      assert.equal(app.listener,key==='reference'?pins.original:pins.listener)
    }
  }
  assert.equal(starts.length,rounds*ids.length)
  assert.equal(blocks.length,starts.length*tags.length)
  let total=0
  let clock=Date.parse(h.started)
  for (const [i,process] of starts.entries()) {
    const r=Math.floor(i/ids.length)
    const shift=r+Math.floor(r/8)*3
    const id=ids[(shift+[0,1,7,2,6,3,5,4][i%8])%8]
    assert.deepEqual([process.id,process.index,process.position],[id,r,i%8])
    positive(process.firstMs,process.bytes)
    assert.ok(Date.parse(process.started)>=clock)
    clock=Date.parse(process.started)
    for (let t=0;t<6;t++) {
      const cfg=h.configs[(r+Math.floor(r/6)*5+[0,1,5,2,4,3][t])%6]
      const b=blocks[i*6+t]
      assert.deepEqual([b.id,b.index,b.tag,b.clients,b.warm,b.failed],[id,r,cfg.tag,cfg.clients,cfg.warm,0])
      inspectProcesses(process,b,h)
      assert.ok(Number.isSafeInteger(b.n) && b.n>0)
      assert.ok(Number.isSafeInteger(b.reused) && b.reused>=0 && b.reused<=b.n)
      assert.ok(Number.isSafeInteger(b.miss20) && Number.isSafeInteger(b.miss5))
      assert.ok(b.miss20>=0 && b.miss20<=b.miss5 && b.miss5<=b.n)
      assert.ok(Number.isSafeInteger(b.maxInflight))
      if (cfg.rate) assert.ok(b.maxInflight>0 && b.maxInflight<=b.n)
      else assert.equal(b.maxInflight,0)
      if (cfg.seconds) assert.ok(b.ms>=2000)
      else assert.equal(b.n,cfg.count)
      assert.ok(Date.parse(b.at)>=clock)
      clock=Date.parse(b.at)
      positive(b.bytes,b.rss,b.p50,b.p95,b.p99,b.max,b.ms,b.rate,b.first95,b.dispatch95)
      assert.ok(b.p50<=b.p95 && b.p95<=b.p99 && b.p99<=b.max && b.first95<=b.p95)
      assert.ok(b.dispatch95<=b.p95 && b.lag95>=0 && b.lag95<=b.p95)
      if (!cfg.rate) {
        assert.equal(b.lag95,0)
        assert.equal(b.dispatch95,b.p95)
      }
      assert.equal(b.rate,b.n*1000/b.ms)
      assert.ok(Number.isSafeInteger(b.cpuTicks) && b.cpuTicks>=0)
      assert.equal(b.cpu,b.cpuTicks*1e6/h.ticks/b.n)
      total+=b.n
    }
  }
  assert.ok(clock<=Date.parse(data.ended))
  assert.equal(total,data.total)
}

const line=cells=>'| '+cells.join(' | ')+' |'
function table(headers,rows) {
  return [line(headers),line(headers.map((_,i)=>i?'---:':'---')),...rows.map(line),''].join('\n')
}
export function peerReport(data=load('peers/summary')) {
  validatePeers(data)
  const study=studies.get(data.input)
  const {blocks,header:h,starts,total}=data
  const sections=[]
  const count=x=>x.toLocaleString('en-US')
  const med=(rows,k,d=3)=>median(rows.map(r=>r[k])).toFixed(d)
  const rows=(id,tag)=>blocks.filter(b=>b.id===id && b.tag===tag)
  for(const [i,tag] of tags.entries()) {
    const paced=tag==='paced'
    const trial=rows('vessel',tag)
    const body=order.map((id,j)=>{
      const group=rows(id,tag)
      const wins=trial.filter((b,k)=>b.p50<group[k].p50).length
      return [labels[j],med(group,'p50'),med(group,'p95'),med(group,'p99'),med(group,'first95'),
        ...(paced?[med(group,'lag95'),med(group,'dispatch95')]:[med(group,'rate',0)]),
        med(group,'cpu',1),med(group,'rss',1),id==='vessel'?'':wins+'/'+rounds]
    })
    sections.push('## '+workloads[i],'')
    if (paced) sections.push('Latencies include delay from the planned send time. The two extra columns show p95 dispatch delay and p95 measured from actual send. All times are in ms.','')
    sections.push(table(['Server','p50','p95','p99','First byte p95',...(paced?['Delay','After send']:['Req/s']),'CPU µs','RSS MiB','Wins'],body))
  }
  return [
    '# Eight production configurations on Linux ARM64','',
    ...(study.name==='latest'?[
      'This study uses the same package as the [live read test](../headers/README.md). All catalog requests exercise live handlers or static file delivery. The warmup precedes each timed block.',''
    ]:[]),
    ...(study.name==='pressure'?[
      'This repeat uses the [private socket queue fix](../burst/README.md). The timed blocks follow warmup. See the [separate 256-client test](../burst/RESULTS.md) for fresh connections.',''
    ]:[]),
    ...(study.name==='updated'?[
      'This repeat uses the [API preview](../api/README.md). The [earlier comparison](RESULTS.md) uses the preceding SDK. Each study includes its own controls.',''
    ]:[]),
    'The [experiment](README.md) checked '+count(total)+' timed responses in '+blocks.length+' blocks across '+starts.length+' fresh process launches. Every block completed without request errors. The pilot and warmups are excluded.','',
    'The largest wall-clock gap outside a measured block was '+Math.round(checkClock(data))+' ms, including setup, teardown and warmup. The host wall and monotonic clocks differed by '+Math.abs(checkHost(data.host))+' ms over the whole run. See the [clock check](../../../../bench/peers/clock.mjs).','',
    'Each cell is the median of '+rounds+' round measurements. All times are in milliseconds. The first three percentiles measure full responses. The next column measures time to the first byte. Wins count the rounds in which the new default Vessel server had a lower p50 than the indicated row. The request counts vary only in the two-second test of 1,000 URLs.','',
    'CPU is server time in microseconds per completed request. RSS sums resident memory across the server processes using the larger of two snapshots per block. Shared pages can count more than once. The local container reported '+h.cores+' logical CPUs and '+(h.mem/2**30).toFixed(2)+' GiB of memory.','',
    ...sections,
    '## First response and variation','',
    'Startup runs from launching a production server to the first complete, verified page, including polling time. The ranges show the smallest and largest per-round median for fresh HTML at 32 clients. Body sizes exclude response headers.','',
    table(['Server','Startup ms','32-client p50 range, ms','HTML bytes','Requests checked'],order.map((id,i)=>{
      const group=rows(id,'ssr32'),times=group.map(r=>r.p50)
      return [labels[i],med(starts.filter(r=>r.id===id),'firstMs',1),
        Math.min(...times).toFixed(3)+' to '+Math.max(...times).toFixed(3),med(group,'bytes',0),
        count(blocks.filter(r=>r.id===id).reduce((n,b)=>n+b.n,0))]
    })),
    '## Process costs by role','',
    'Memory was sampled after the first response. CPU time covers the 10,000 timed HTML requests at 32 clients in each round, excluding startup, warmup and load generation. A separate Blood listener and Node renderer can work at the same time. End-to-end latency and CPU time measure different things.','',
    table(['Server','Role','RSS MiB','CPU µs/request'],order.slice(0,4).flatMap((id,i)=>{
      const launched=starts.filter(r=>r.id===id)
      const roles={
        vessel:['Blood listener and supervisor','Node renderer'],
        reference:['Node supervisor','Node renderer','Blood listener'],
        standalone:['Blood and embedded V8'],
        node:['Direct Node']
      }
      return roles[id].map((role,j)=>{
        const rss=launched.map(s=>mb(h,s.initial[j].pages))
        const cpu=rows(id,'ssr32').map(b=>(b.after[j].ticks-b.before[j].ticks)*1e6/h.ticks/b.n)
        return [labels[i],role,median(rss).toFixed(2),median(cpu).toFixed(1)]
      })
    })),
    'A value of 0.0 µs can mean the change was smaller than one 10 ms tick for an entire block. The component medians need not add up to the median of a sum. The memory samples above precede the workload snapshots used in the other tables.','',
    'The [archived measurements]('+study.name+'.json.gz) retain each block summary and launch. The original per-request trace had SHA-256 `'+data.sha256+'`. The staged inputs had SHA-256 `'+data.input+'`.',''
  ].join('\n')
}

if (process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])) {
  if (process.argv[2]==='--capture') {
    const data=await capture(process.argv[3],process.argv[4])
    validatePeers(data)
    process.stdout.write(gzipSync(JSON.stringify(data)+'\n',{level:9}))
  } else if (process.argv[2]==='--updated') process.stdout.write(peerReport(load('peers/updated')))
  else if (process.argv[2]==='--pressure') process.stdout.write(peerReport(load('peers/pressure')))
  else if (process.argv[2]==='--latest') process.stdout.write(peerReport(load('peers/latest')))
  else process.stdout.write(peerReport())
}
