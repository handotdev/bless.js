// Historical benchmark reader. No package builds, servers or network required.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'

const ids = ['reference','blood','node','standalone']
const processes = {reference:3,blood:2,node:1,standalone:1,archive:2}
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const sha = /^[0-9a-f]{64}$/
const titles = ['alpha.18','Phase 1','Direct Node','Standalone']
const sdk = 'sha512-+IkT9siY/o8s/XLu/2awQQBl/PPJQ9dyoogjBqMA/HBOHM7x+VXgAHVAT/p4l8Usd73Wraxe315c3zJPk+el4w=='
const control = 'sha512-yjtOs5KG0RaJD9UC8sRAQzlJKI2c2bruL+HicjRXe/eTNlvS2r/r0dukMENFihtfTBUiJ0Om/jX3JLVQtRs4mg=='
const upstream = {
  'darwin-arm64':'a807a3d26da99b74c521381cb15484063aa5014500d880a05cde0042a3c400ac',
  'linux-arm64':'b56c1878da757a71980ed2c9047085f970aa76fda442e3b4a62cdd73573b31e9'
}
const image = 'node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e'
const listeners = {
  'darwin-arm64':'d2a2c871b4505595cf0e96a3c7f59ec06a986622668e248d9c34bcf681257c56',
  'linux-arm64':'d68412e9ef7606d7500ee55cf7d951250880e3ba9b8545dabc6b6fdbb1c5588a'
}
// The initial release and the follow-up have different native binaries,
// SDKs, site content and drivers. Each study verifies only its own inputs.
const studies = {
  initial:{
    sdk, listeners, home:44901, standalone:39889, report:369809,
    revision:'0ba35cf4ea49ba7e2958b88280de0e41efd9696d',
    driver:'a3cc536758d07805915445cdecd3dc0f8ce21ff0c5d52f985062139eb7c69554'
  },
  archive:{
    sdk:'sha512-n07hJ8uXQueJcBkL+Sy9dljQPTNoPo3i5zLZZ7ECD3M+2LLaxDmqNFvSFpnqu8V+xyt/IHccVzb82kGas1nTLQ==',
    listeners:{
      'darwin-arm64':'d91cb36de8cd99540969521ec1348b82d60bb1c14b588b50bd31f28345c65f11',
      'linux-arm64':'477aee5f075132b8328ac954a1aa87bba1a452304d11a7073f3a292cc93d7c3e'
    },
    home:46383, standalone:41368, report:664904,
    revision:'da2db80f27840c2d45165509adbf86a1e51ad804',
    driver:'deb52e0972727a779bed08c320000d375b81f8ed1df2648790d2bf5e9c5966f0'
  }
}

studies.reads = {
  ...studies.archive,
  build:'94785592c814f133',siteBuild:'fe0f3ef6d4f41dd8',
  listeners:{
    'darwin-arm64':'754aa14fc99ac4ec85999b751e0cde619992610266e394d5dcec624aadd8c625',
    'linux-arm64':'d85d592afbee0e81f5bb103a73d916f8e8020dfbd9cf401e1240cc3831bdf432'
  },
  sdk:'sha512-InFyCjLpGxC42pUksAezKR7kASqHcIeUe89yctK1ObxacpEAPAF9Zsx8EQsT0zXYfK7A2ciys9B+IwLrA4eUxQ==',
  revision:'c16a1cd98545c2d1d6a2fd3c9032f94c5148b8e8',
  driver:'d9da603d1e2e0a342607f0caae7e5eaff5b417fd0f7488bdcd050c6d95ab8f1f'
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
const reads = {
  oneParam:['Route parameter',1,2048,247],
  param:['Route parameter',32,4096,247],
  plain:['No loader argument',32,4096,199],
  oneSmall:workloads.oneSmall,
  one64:workloads.one64,
  small:workloads.small,
  html256:workloads.html256,
  records:workloads.records,
  json64:workloads.json64,
  private:workloads.private
}
const configured = {
  redirect: ['307 redirect',32,4096,0],
  redirectNav: ['Navigation redirect',32,4096,24],
  file256: workloads.file256
}
const competition = {
  quiet: ['Small HTML alone',4,null,202],
  fixed: ['Small HTML with 128 MiB/s of downloads',4,null,202]
}
const pages = study => ({
  siteHome: ['Homepage',16,768,study.home],
  siteGuide: ['Getting started gzip',16,768,23463],
  siteNav: ['Guide navigation gzip',16,768,4929],
  siteReport: ['Benchmark report',8,192,study.report],
  sitePrivate: ['Homepage with cookie',16,768,study.home],
  ...(study===studies.reads && {
    siteProxy:['Homepage with forwarding headers',16,768,study.home],
    siteProxyPrivate:['Forwarding headers plus cookie',16,768,study.home]
  })
})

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
  if (name.startsWith('site')) return modern && !name.endsWith('Private') ? 'prerender' : 'fresh'
  if (name.startsWith('json')) return 'hit'
  if (name.startsWith('prebuilt') && modern) return 'prerender'
  if (['oneSmall','small','mixed','quiet','fixed'].includes(name)) return 'none'
  if (/file|repeat|redirect/i.test(name)) return undefined
  return 'fresh'
}

function checkBlock(row,[,clients,count,bytes],study) {
  const {name,id,bulk,pace} = row
  const modern = id==='blood' || id==='node' || (id==='archive' && name!=='siteProxy')
  const status = name==='repeat' && modern ? 304 : name==='redirect' ? 307 : 200
  const gzip = ['gzip256','jsonGzip','siteGuide','siteNav'].includes(name)
  if (id==='standalone' && ['siteHome','sitePrivate','siteProxy','siteProxyPrivate'].includes(name)) bytes=study.standalone
  if (count===null) {
    count=row.count
    assert.ok(Number.isSafeInteger(count) && count>0)
    assert.ok(count/row.rate>=1.999,'Incomplete foreground interval')
  }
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
  assert.equal(!!bulk,name==='mixed' || name==='fixed')
  if (bulk) {
    assert.equal(bulk.clients,4)
    assert.equal(bulk.bytes,4194304)
    positive(bulk.count,bulk.mibPerSecond)
    assert.ok(Number.isSafeInteger(bulk.count))
    assert.ok(Math.abs(bulk.count*4*row.rate/row.count-bulk.mibPerSecond)<1e-6)
    if (name==='fixed') {
      assert.equal(bulk.count,64)
      assert.equal(bulk.targetMiB,128)
      assert.ok(Number.isFinite(bulk.maxLate) && bulk.maxLate>=0)
      assert.ok(Number.isFinite(bulk.last) && bulk.last>=1968 && bulk.last<=count/row.rate*1000+1)
    }
  }
  assert.equal(!!pace,name.startsWith('paced'))
  if (pace) {
    timing(pace)
    assert.equal(pace.target,count)
    assert.ok(0<=pace.late95 && pace.late95<=pace.late99)
    for (const key of ['ttfb','p50','p95','p99']) assert.ok(pace[key]>=row[key])
  }
}

export function validate(data,target,routing=false,site=false,edition='initial',matched=false) {
  const {host,framework,binaries,rounds,idle,slow,rows} = data
  const study=studies[edition]
  assert.ok(study && [routing,site,matched].filter(Boolean).length<=1)
  const followup = edition==='reads'
  if (followup) {
    assert.ok(!routing && !matched)
    assert.equal(framework.build,site?study.siteBuild:study.build)
    assert.equal(framework.archive,studies.archive.sdk)
    assert.notEqual(framework.archive,framework.integrity)
    assert.equal(binaries.archive,studies.archive.listeners[target])
    assert.equal(framework.loaders,!site)
  } else {
    assert.equal(framework.archive,undefined)
    assert.equal(framework.loaders,undefined)
  }
  const suite = matched ? competition : site ? pages(study) : routing ? configured : followup ? reads : workloads
  const engines = routing ? ids.slice(0,3) : followup ? [...ids,'archive'] : ids
  assert.equal(rounds,engines.length*2)
  assert.equal(host.os+'-'+host.arch,target)
  if (followup && !site && target==='darwin-arm64') assert.ok(['v22.18.0','v24.5.0'].includes(host.node))
  else assert.equal(host.node,target==='linux-arm64'?'v22.24.0':'v22.18.0')
  assert.equal(host.image,target==='linux-arm64'?image:undefined)
  assert.equal(framework.react,'19.3.1')
  assert.ok(Date.parse(host.started)<Date.parse(host.finished))
  assert.equal(framework.target,target)
  assert.equal(framework.routing,routing)
  assert.equal(framework.site,site)
  assert.equal(framework.matched,edition==='initial'?undefined:matched)
  assert.equal(framework.version,'0.2.0-alpha.19')
  assert.equal(framework.integrity,study.sdk)
  assert.equal(framework.reference,control)
  assert.equal(framework.revision,study.revision)
  assert.equal(framework.driver,study.driver)
  assert.match(framework.build,/^[0-9a-f]{16}$/)
  assert.deepEqual(Object.keys(binaries).sort(),engines.toSorted())
  for (const id of engines) assert.match(binaries[id],sha)
  assert.equal(binaries.blood,study.listeners[target])
  assert.equal(binaries.reference,upstream[target])
  assert.equal(idle.length,rounds*engines.length)
  assert.equal(rows.length,idle.length*Object.keys(suite).length)
  assert.equal(slow.length,routing||site||matched||followup?0:idle.length)
  // Replay the complete schedule, including the reverse cycle. Reordering
  // workloads or picking a replacement block changes the comparison.
  const order = ['blood','node','reference','standalone','archive'].slice(0,engines.length)
  const names = Object.keys(suite)
  const rotate = (values,i) => values.map((_,j)=>values[(i+j)%values.length])
  let block=0, index=0
  for (let i=0;i<rounds;i++) {
    const sequence=rotate(order,i)
    if (i>=order.length) sequence.reverse()
    for (const id of sequence) {
      const tree=idle[block]
      assert.deepEqual([tree.round,tree.id,tree.processes],[i+1,id,processes[id]])
      positive(tree.rss,tree.main)
      if (slow.length) {
        const s=slow[block]
        assert.deepEqual([s.round,s.id],[i+1,id])
        positive(s.before,s.paused,s.after)
        assert.deepEqual([s.clients,s.bytes,s.sha],[48,2097152,rows.find(r=>r.name==='file2048').source])
      }
      for (const name of rotate(names,i)) {
        const row=rows[index++]
        assert.deepEqual([row.round,row.id,row.name],[i+1,id,name])
        checkBlock(row,suite[name],study)
      }
      block++
    }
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
  if (followup) {
    const identical=site ? [['siteHome','sitePrivate','siteProxy','siteProxyPrivate']] : [['oneParam','param'],['oneSmall','small']]
    for (const names of identical) {
      const group=rows.filter(r=>names.includes(r.name))
      same(group.map(r=>r.logical))
      for (const id of engines) same(group.filter(r=>r.id===id).map(r=>r.source))
    }
  }
}

export function validateSoak(data,edition='initial') {
  const {windows,count} = data
  assert.equal(data.target,'darwin-arm64')
  assert.equal(data.integrity,studies[edition].sdk)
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
  const followup = !!data.framework.archive
  const engines = followup ? ['reference','archive','blood','node','standalone'] : ids.slice(0,Object.keys(data.binaries).length)
  const names = followup ? ['alpha.18','Earlier preview','Updated preview','Direct Node','Standalone'] : titles.slice(0,engines.length)
  const summary=[]
  for (const [name,[label,clients]] of Object.entries(suite)) {
    const group = data.rows.filter(row=>row.name===name)
    const trial = id => group.filter(row=>row.id===id).sort((a,b)=>a.round-b.round)
    const values=engines.map(id=>show(trial(id),name))
    const old=trial(followup?'archive':'reference')
    const wins=trial('blood').filter((row,i)=>row.p50<old[i].p50).length
    summary.push([label,clients,...values,wins+'/'+data.rounds])
  }
  return table(['Workload','Clients',...names,'Wins'],summary)
}

function med(rows,fn,places=3) {
  return median(rows.map(fn)).toFixed(places)
}

const latency = rows => ['ttfb','p50','p95'].map(key=>med(rows,r=>r[key])).join(' / ')
const resources = rows => med(rows,r=>r.rate,0)+' / '+med(rows,r=>r.cpu,1)

function matchedTraffic(data) {
  const downloads=id=>data.rows.filter(r=>r.id===id && r.name==='fixed').map(r=>r.bulk)
  const detail=(label,fn)=>[label,...ids.map(id=>fn(downloads(id)))]
  return [
    '### Equal download volume',
    '',
    'Four foreground clients repeatedly fetch small HTML for two seconds. Four other sockets download exactly 64 files of 4 MiB each, staggered across that window. Times show first byte p50 / completion p50 / completion p95 in ms. Foreground request counts vary with latency. The background delivery columns include all scheduled downloads.',
    '',
    compare(data,competition,latency),
    table(['Download measure',...titles],[
      detail('Median delivered MiB/s',rows=>med(rows,r=>r.mibPerSecond,2)),
      detail('Slowest dispatch delay, ms',rows=>Math.max(...rows.map(r=>r.maxLate)).toFixed(2)),
      detail('Latest completion, ms',rows=>Math.max(...rows.map(r=>r.last)).toFixed(2))
    ]),
    'Foreground requests per second / server CPU microseconds per foreground request, including transfers.',
    '',
    compare(data,competition,resources)
  ]
}

function section(data,routing,site,matched) {
  const sitePages=pages(matched?studies.archive:studies.initial)
  const {host,framework,rows,rounds,idle,slow}=data
  const total=rows.concat(routing.rows,site.rows,matched?.rows??[]).reduce((n,r)=>n+r.count,0)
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
    ...(matched?matchedTraffic(matched):[]),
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

function recovery(soak) {
  const range=key=>{
    const values=soak.windows.map(w=>w[key])
    return Math.min(...values)+' to '+Math.max(...values)
  }
  const {count} = soak
  return [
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
  ]
}

function readComparison() {
  const runs = [], sections = [], bodies = new Map()
  let requests = 0
  for (const [name,target,version,title] of [
    ['macos','darwin-arm64','v22.18.0','macOS ARM64'],
    ['linux-arm64','linux-arm64','v22.24.0','Linux ARM64'],
    ['macos-24','darwin-arm64','v24.5.0','macOS ARM64']
  ]) {
    const main = load('reads/'+name)
    const site = !name.endsWith('-24') && load('reads/'+name+'-site')
    validate(main,target,false,false,'reads')
    assert.equal(main.host.node,version)
    if (site) {
      validate(site,target,false,true,'reads')
      for (const id of ['archive','blood','node','reference']) assert.equal(main.binaries[id],site.binaries[id])
    }
    const pairs = [[main,reads]]
    if (site) pairs.push([site,pages(studies.reads)])
    for (const [data] of pairs) {
      for (const row of data.rows) {
        if (bodies.has(row.name)) assert.equal(row.logical,bodies.get(row.name),'Content changed across hosts')
        else bodies.set(row.name,row.logical)
        requests += row.count
      }
      runs.push(data.host)
    }
    const tables = show => pairs.map(([data,suite])=>compare(data,suite,show)).join('\n')
    sections.push('## '+title+' with Node '+version,'',
      'First byte p50 / completion p50 / completion p95 in milliseconds.','',tables(latency),
      'Completed requests per second / server CPU microseconds per request. Wins still count completion p50.','',tables(resources))
  }
  runs.sort((a,b)=>Date.parse(a.started)-Date.parse(b.started))
  for (let i=1;i<runs.length;i++) assert.ok(Date.parse(runs[i-1].finished)<=Date.parse(runs[i].started))
  const soak=load('reads/soak')
  validateSoak(soak,'reads')
  return [
    '# Live loaders and public pages behind a proxy','',
    'The [five-way comparison](README.md) verified '+requests.toLocaleString('en-US')+' timed responses. Cells show medians of ten rounds. Wins count rounds in which the updated default server had lower median completion latency than the earlier preview. In both previews Blood supervises one Node renderer. The updated preview trims loader and tracing work and recognizes standard forwarding metadata.','',
    'All engines use the same app source, including the formatter change on the website. The three regular Vessel servers and direct Node share one build per fixture. Standalone uses a separate executable with its own V8. The two Mac runs vary the Node version for the regular servers.','',
    ...sections,...recovery(soak)
  ].join('\n')
}

export function report(edition='initial') {
  if (edition==='reads') return readComparison()
  assert.ok(['initial','archive'].includes(edition))
  const updated=edition==='archive'
  const read=name=>load(updated?'archive/'+name:name)
  const runs=[]
  function platform(target,prefix) {
    const main=read(prefix)
    const routing=read(prefix+'-routing')
    const site=read(prefix+'-site')
    const matched=updated && read(prefix+'-competition')
    validate(main,target,false,false,edition)
    validate(routing,target,true,false,edition)
    validate(site,target,false,true,edition)
    runs.push(main.host,routing.host,site.host)
    if (matched) {
      validate(matched,target,false,false,edition,true)
      runs.push(matched.host)
      assert.equal(matched.framework.build,main.framework.build)
      assert.equal(matched.binaries.standalone,main.binaries.standalone)
      const expected=main.rows.find(r=>r.name==='small').source
      for (const row of matched.rows) assert.equal(row.source,expected)
    }
    for (const other of [routing,site,matched].filter(Boolean)) {
      for (const id of ['blood','node','reference']) assert.equal(main.binaries[id],other.binaries[id])
      assert.equal(main.host.node,other.host.node)
      assert.equal(main.host.image,other.host.image)
      assert.equal(main.framework.react,other.framework.react)
    }
    return section(main,routing,site,matched)
  }
  const mac=platform('darwin-arm64','macos')
  const linux=platform('linux-arm64','linux-arm64')
  const soak=read('soak')
  validateSoak(soak,edition)
  runs.sort((a,b)=>Date.parse(a.started)-Date.parse(b.started))
  for (let i=1;i<runs.length;i++) assert.ok(Date.parse(runs[i-1].finished)<=Date.parse(runs[i].started))
  return [
    updated?'# Default Vessel with the shared page archive':'# Phase 1 response delivery',
    '',
    'See the [method and interpretation](README.md). Regenerate with `node native/experiments/phase1/report.mjs'+(updated?' archive':'')+'`. Each number is the median of per-round measurements. Wins count rounds in which default Vessel completed a median request faster than alpha.18. Differences in work matter. A repeat file request gets a 304 on Phase 1 and direct Node, and a full 200 on alpha.18 and standalone. Public page rows compare an explicit snapshot with live rendering on the older engines.',
    '',
    mac,
    linux,
    ...recovery(soak)
  ].join('\n')
}

if (process.argv[1]===fileURLToPath(import.meta.url)) process.stdout.write(report(process.argv[2]))
