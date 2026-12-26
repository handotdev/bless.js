// Historical benchmark reader. No package builds, servers or network required.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'

const ids = ['reference','blood','node','standalone']
const processes = {reference:3,blood:2,node:1,standalone:1}
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const sha = /^[0-9a-f]{64}$/
const titles = ['alpha.18','Phase 1','Direct Node','Standalone']
const sdk = 'sha512-+IkT9siY/o8s/XLu/2awQQBl/PPJQ9dyoogjBqMA/HBOHM7x+VXgAHVAT/p4l8Usd73Wraxe315c3zJPk+el4w=='
const control = 'sha512-yjtOs5KG0RaJD9UC8sRAQzlJKI2c2bruL+HicjRXe/eTNlvS2r/r0dukMENFihtfTBUiJ0Om/jX3JLVQtRs4mg=='
const listeners = {
  'darwin-arm64':'d2a2c871b4505595cf0e96a3c7f59ec06a986622668e248d9c34bcf681257c56',
  'linux-arm64':'d68412e9ef7606d7500ee55cf7d951250880e3ba9b8545dabc6b6fdbb1c5588a'
}

// Freeze the workload definitions here so future harness changes cannot
// silently reinterpret the historical results. The final field is decoded
// bytes on a normal 200, before any optional gzip or conditional request.
const workloads = {
  oneSmall: ['Small HTML',1,2048,202],
  one64: ['64 KiB HTML',1,1024,66368],
  one256: ['256 KiB HTML',1,512,262978],
  oneFile: ['4 MiB file',1,96,4194304],
  paced256: ['256 KiB HTML at 512/s',4,512,262978],
  pacedFile: ['4 MiB file at 96/s',4,96,4194304],
  small: ['Small HTML',32,4096,202],
  mixed: ['Small HTML with 4 downloads',4,2048,202],
  html64: ['64 KiB HTML',16,1024,66368],
  html256: ['256 KiB HTML',16,512,262978],
  records: ['192 records',16,512,67130],
  gzip256: ['256 KiB HTML gzip',16,512,262978],
  json64: ['64 KiB cached JSON',32,1024,65766],
  json256: ['256 KiB cached JSON',16,512,262375],
  jsonGzip: ['256 KiB cached JSON gzip',16,512,262375],
  file256: ['256 KiB file',16,512,262144],
  file2048: ['2 MiB file',8,192,2097152],
  repeat: ['Repeat 256 KiB file',16,512,262144],
  file4096: ['4 MiB file',8,128,4194304],
  prebuilt: ['Public HTML',32,4096,198],
  prebuiltData: ['Public navigation',32,4096,223],
  private: ['Same URL with cookie',32,4096,200]
}
const configured = {
  redirect: ['307 redirect',32,4096,0],
  redirectNav: ['Navigation redirect',32,4096,24],
  file256: workloads.file256
}
const sitePages = {
  siteHome: ['Homepage',16,768,44901],
  siteGuide: ['Getting started gzip',16,768,23463],
  siteNav: ['Guide navigation gzip',16,768,4929],
  siteReport: ['Benchmark report',8,192,369809],
  sitePrivate: ['Homepage with cookie',16,768,44901]
}

function same(values) {
  assert.equal(new Set(values).size,1,'Inconsistent samples')
}

function positive(...numbers) {
  for (const value of numbers) assert.ok(Number.isFinite(value) && value>0)
}

function timing(row) {
  positive(row.ttfb,row.p50,row.p95,row.p99)
  assert.ok(row.ttfb<=row.p50 && row.p50<=row.p95 && row.p95<=row.p99)
}

function decision(name,modern) {
  if (name.startsWith('site')) return modern && name!=='sitePrivate' ? 'prerender' : 'fresh'
  if (name.startsWith('json')) return 'hit'
  if (name.startsWith('prebuilt') && modern) return 'prerender'
  if (['oneSmall','small','mixed'].includes(name)) return 'none'
  if (/file|repeat|redirect/i.test(name)) return undefined
  return 'fresh'
}

function checkBlock(row,[,clients,count,bytes]) {
  const {name,id,bulk,pace} = row
  const modern = id==='blood' || id==='node'
  const status = name==='repeat' && modern ? 304 : name==='redirect' ? 307 : 200
  const gzip = ['gzip256','jsonGzip','siteGuide','siteNav'].includes(name)
  if (id==='standalone' && ['siteHome','sitePrivate'].includes(name)) bytes=39889
  assert.deepEqual([row.clients,row.count,row.processes,row.status],[clients,count,processes[id],status])
  assert.equal(row.decision,decision(name,modern))
  assert.equal(row.location,name==='redirect'?'/prebuilt':undefined)
  assert.equal(row.redirect,name==='redirectNav'?'1':undefined)
  assert.equal(row.encoding,gzip?'gzip':'identity')
  for (const value of [row.sha,row.logical,row.source]) assert.match(value,sha)
  if (gzip) assert.ok(Number.isSafeInteger(row.bytes) && row.bytes>0 && row.bytes<bytes)
  else {
    assert.equal(row.bytes,status===304?0:bytes)
    assert.equal(row.sha,status===304?hash(''):row.source)
  }
  timing(row)
  positive(row.ttfb95,row.rate,row.rss)
  assert.ok(row.ttfb<=row.ttfb95 && row.ttfb95<=row.p95)
  assert.ok(Number.isFinite(row.cpu) && row.cpu>=0)
  assert.equal(!!bulk,name==='mixed')
  if (bulk) {
    assert.equal(bulk.clients,4)
    assert.equal(bulk.bytes,4194304)
    positive(bulk.count,bulk.mibPerSecond)
    assert.ok(Math.abs(bulk.count*4*row.rate/row.count-bulk.mibPerSecond)<1e-6)
  }
  assert.equal(!!pace,name.startsWith('paced'))
  if (pace) {
    timing(pace)
    assert.equal(pace.target,count)
    assert.ok(0<=pace.late95 && pace.late95<=pace.late99)
    for (const key of ['ttfb','p50','p95','p99']) assert.ok(pace[key]>=row[key])
  }
}

export function validate(data,target,routing=false,site=false) {
  const {host,framework,binaries,rounds,idle,slow,rows} = data
  const suite = site ? sitePages : routing ? configured : workloads
  const engines = routing ? ids.slice(0,3) : ids
  assert.equal(rounds,engines.length*2)
  assert.equal(host.os+'-'+host.arch,target)
  assert.ok(Date.parse(host.started)<Date.parse(host.finished))
  assert.equal(framework.target,target)
  assert.equal(framework.routing,routing)
  assert.equal(framework.site,site)
  assert.equal(framework.version,'0.2.0-alpha.19')
  assert.equal(framework.integrity,sdk)
  assert.equal(framework.reference,control)
  assert.equal(framework.revision,'0ba35cf4ea49ba7e2958b88280de0e41efd9696d')
  assert.equal(framework.driver,'a3cc536758d07805915445cdecd3dc0f8ce21ff0c5d52f985062139eb7c69554')
  assert.match(framework.build,/^[0-9a-f]{16}$/)
  assert.deepEqual(Object.keys(binaries).sort(),engines.toSorted())
  for (const id of engines) assert.match(binaries[id],sha)
  assert.equal(binaries.blood,listeners[target])
  assert.notEqual(binaries.blood,binaries.reference)
  assert.equal(idle.length,rounds*engines.length)
  assert.equal(rows.length,idle.length*Object.keys(suite).length)
  assert.equal(slow.length,routing||site?0:idle.length)
  for (let round=1;round<=rounds;round++) for (const id of engines) {
    const inBlock = x => x.id===id && x.round===round
    const tree = idle.filter(inBlock)
    assert.equal(tree.length,1)
    assert.equal(tree[0].processes,processes[id])
    positive(tree[0].rss,tree[0].main)
    if (!routing && !site) {
      const samples = slow.filter(inBlock)
      assert.equal(samples.length,1)
      const s = samples[0]
      positive(s.before,s.paused,s.after)
      assert.deepEqual([s.clients,s.bytes,s.sha],[48,2097152,rows.find(r=>r.name==='file2048').source])
    }
    const measured = rows.filter(inBlock)
    assert.deepEqual(measured.map(r=>r.name).sort(),Object.keys(suite).sort())
    for (const row of measured) checkBlock(row,suite[row.name])
  }
  for (const name of Object.keys(suite)) {
    const group = rows.filter(r=>r.name===name)
    same(group.map(r=>r.logical))
    same(group.filter(r=>r.id!=='standalone').map(r=>r.source))
    for (const id of engines) {
      const perEngine = group.filter(r=>r.id===id)
      same(perEngine.map(r=>r.sha))
      same(perEngine.map(r=>r.bytes))
    }
  }
  // Every engine must occupy every position twice.
  for (let i=0;i<engines.length;i++) for (const id of engines)
    assert.equal(idle.filter((r,j)=>j%engines.length===i && r.id===id).length,2)
}

export function validateSoak(data) {
  const {windows,count} = data
  assert.equal(data.target,'darwin-arm64')
  assert.equal(data.integrity,sdk)
  assert.equal(data.pages,19)
  assert.ok(data.bytes>32*1024*1024)
  assert.equal(data.seconds,600)
  assert.ok(data.ms>=600000)
  positive(data.replaceMs)
  const batches=count.conditional
  assert.ok(batches>10000)
  assert.deepEqual(count,{public:batches+1,private:5*batches,conditional:batches,stale:batches,
    cancelled:Math.ceil(batches/10),large:Math.ceil(batches/10)+2})
  assert.ok(windows.length>=58)
  assert.equal(windows[0].replaced,false)
  assert.equal(windows.at(-1).replaced,true)
  for (const [i,w] of windows.entries()) {
    positive(w.listenerFD,w.listenerRSS,w.rss,w.totalFD)
    assert.ok(w.ms>(windows[i-1]?.ms??0) && w.ms<=data.ms)
    assert.ok(w.batch>(windows[i-1]?.batch??0) && w.batch<=batches)
    assert.equal(w.replaced,w.ms>=300000)
    assert.ok(w.listenerRSS<64)
  }
  const descriptors=windows.map(w=>w.listenerFD)
  assert.ok(Math.max(...descriptors)-Math.min(...descriptors)<32)
}

export function median(samples) {
  const values=samples.toSorted((a,b)=>a-b)
  const n=values.length
  assert.ok(n>0)
  return (values[Math.floor(n/2)]+values[Math.floor((n-1)/2)])/2
}

const line = cells => '| '+cells.join(' | ')+' |'
function table(head,rows) {
  return [line(head),line(head.map((_,i)=>i?'---:':'---')),...rows.map(line),''].join('\n')
}

function compare(data,suite,show) {
  const engines = ids.slice(0,Object.keys(data.binaries).length)
  const summary=[]
  for (const [name,[label,clients]] of Object.entries(suite)) {
    const group = data.rows.filter(row=>row.name===name)
    const trial = id => group.filter(row=>row.id===id).sort((a,b)=>a.round-b.round)
    const values=engines.map(id=>show(trial(id),name))
    const old=trial('reference')
    const wins=trial('blood').filter((row,i)=>row.p50<old[i].p50).length
    summary.push([label,clients,...values,wins+'/'+data.rounds])
  }
  return table(['Workload','Clients',...titles.slice(0,engines.length),'Wins'],summary)
}

function med(rows,fn,places=3) {
  return median(rows.map(fn)).toFixed(places)
}

const latency = rows => ['ttfb','p50','p95'].map(key=>med(rows,r=>r[key])).join(' / ')
const resources = rows => med(rows,r=>r.rate,0)+' / '+med(rows,r=>r.cpu,1)

function section(data,routing,site) {
  const {host,framework,rows,rounds,idle,slow}=data
  const total=rows.concat(routing.rows,site.rows).reduce((n,r)=>n+r.count,0)
  const group=(name,id)=>rows.filter(r=>r.name===name && r.id===id)
  const detail=(label,fn)=>[label,...ids.map(fn)]
  const memory=(label,list,field)=>detail(label,id=>med(list.filter(r=>r.id===id),field,2))
  const paced = ['paced256','pacedFile'].map(name=>detail(workloads[name][0],id=>{
    const rows=group(name,id)
    return ['p50','p95','late95'].map(k=>med(rows,r=>r.pace[k])).join(' / ')
  }))
  const heading = host.os==='linux'?'Linux ARM64 in Docker':'macOS ARM64'
  return [
    '## '+heading,
    '',
    [host.cpu==='unknown'?'Docker guest':host.cpu,host.cpus+' logical CPUs available','Node '+host.node,'React '+framework.react,
      'build `'+framework.build+'`',total.toLocaleString('en-US')+' verified timed responses'].join(' · '),
    '',
    '### Vessel website',
    '',
    'Each cell shows first byte p50 / completion p50 / completion p95 in ms over '+rounds+' rounds. Build `'+site.framework.build+'` includes all 16 public pages. The cookie forces live rendering on the same homepage URL.',
    '',
    compare(site,sitePages,latency),
    'Actual response body bytes follow. Standalone minifies the homepage’s inline animation. Encoders also produce different gzip sizes.',
    '',
    table(['Workload',...titles],Object.entries(sitePages).map(([name,[label]])=>detail(label,
      id=>site.rows.find(r=>r.id===id && r.name===name).bytes))),
    '### Controlled response time',
    '',
    'First byte p50 / completion p50 / completion p95 in ms over '+rounds+' rounds.',
    '',
    compare(data,workloads,latency),
    '### Configured routing',
    '',
    'The same timing columns cover '+routing.rounds+' rounds on build `'+routing.framework.build+'`. Standalone lacks these redirect rules.',
    '',
    compare(routing,configured,latency),
    '### Scheduling and competing downloads',
    '',
    'For fixed rates the clock starts at the scheduled send. Each cell shows completion p50 / completion p95 / dispatch delay p95 in ms. The final row is aggregate background throughput during the small HTML test.',
    '',
    table(['Workload',...titles],[...paced,detail('Background MiB/s',id=>med(group('mixed',id),r=>r.bulk.mibPerSecond,1))]),
    '### Resident memory',
    '',
    'MiB summed across the server tree. Shared pages can count more than once. The paused-reader test starts a separate server and checks all 96 MiB on resume.',
    '',
    table(['Sample',...titles],[
      detail('Processes',id=>processes[id]),memory('Idle',idle,r=>r.rss),
      memory('Idle main process',idle,r=>r.main),
      memory('Before 48 paused readers',slow,r=>r.before),
      memory('While paused',slow,r=>r.paused),
      memory('Increase while paused',slow,r=>r.paused-r.before),
      memory('After reading',slow,r=>r.after)
    ]),
    '### Throughput and CPU',
    '',
    'Cells show completed requests per second / server CPU microseconds per foreground request. Background download CPU is included in the mixed case. Wins refer to median completion latency throughout.',
    '',
    compare(data,workloads,resources),
    compare(site,sitePages,resources),
    compare(routing,configured,resources)
  ].join('\n')
}

export function load(name) {
  const archive=readFileSync(new URL(name+'.json.gz',import.meta.url))
  return JSON.parse(gunzipSync(archive,{maxOutputLength:2*1024*1024}))
}

export function report() {
  const mac=load('macos')
  const linux=load('linux-arm64')
  const macRoutes=load('macos-routing')
  const linuxRoutes=load('linux-arm64-routing')
  const macSite=load('macos-site')
  const linuxSite=load('linux-arm64-site')
  const soak=load('soak')
  for (const [target,main,routing,site] of [['darwin-arm64',mac,macRoutes,macSite],['linux-arm64',linux,linuxRoutes,linuxSite]]) {
    validate(main,target)
    validate(routing,target,true)
    validate(site,target,false,true)
    for (const other of [routing,site]) {
      for (const id of ['blood','node','reference']) assert.equal(main.binaries[id],other.binaries[id])
      assert.equal(main.host.node,other.host.node)
      assert.equal(main.host.image,other.host.image)
      assert.equal(main.framework.react,other.framework.react)
    }
  }
  validateSoak(soak)
  const runs=[mac,linux,macRoutes,linuxRoutes,macSite,linuxSite].map(d=>d.host)
    .sort((a,b)=>Date.parse(a.started)-Date.parse(b.started))
  for (let i=1;i<runs.length;i++) assert.ok(Date.parse(runs[i-1].finished)<=Date.parse(runs[i].started))
  const range=key=>{
    const values=soak.windows.map(w=>w[key])
    return Math.min(...values)+' to '+Math.max(...values)
  }
  const {count} = soak
  return [
    '# Phase 1 response delivery',
    '',
    'See the [method and interpretation](README.md). Regenerate with `node native/experiments/phase1/report.mjs`. Each number is the median of per-round measurements. Wins count rounds in which default Vessel completed a median request faster than alpha.18. Differences in work matter. A repeat file request gets a 304 on Phase 1 and direct Node, and a full 200 on alpha.18 and standalone. Public page rows compare an explicit snapshot with live rendering on the older engines.',
    '',
    section(mac,macRoutes,macSite),
    section(linux,linuxRoutes,linuxSite),
    '## Sustained recovery test',
    '',
    'A separate '+soak.seconds+' second macOS run served '+soak.pages+' public paths ('+soak.bytes+' uncompressed bytes). After killing the renderer, three public reads and identification of the new renderer took '+soak.replaceMs+' ms together. The test observed exactly one restart.',
    '',
    'Across '+soak.windows.length+' samples the listener held '+range('listenerFD')+' file descriptors and used '+range('listenerRSS')+' MiB of resident memory.',
    '',
    table(['Verified operation','Count'],[
      ['Small public HTML',count.public],['Large public HTML or JSON',count.large],
      ['Private or unlisted read',count.private],['Conditional file read',count.conditional],
      ['Stale navigation',count.stale],['Cancelled download',count.cancelled]
    ])
  ].join('\n')
}

if (process.argv[1]===fileURLToPath(import.meta.url)) process.stdout.write(report())
