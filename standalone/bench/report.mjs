import { spread, summarize } from '../../bench/report.mjs'

function group(rows,fields,project) {
  const keys = new Map()
  for (const row of rows) {
    const values = Object.fromEntries(fields.map(k=>[k,row[k]]))
    const key = JSON.stringify(values)
    if (!keys.has(key)) keys.set(key,{values,rows:[]})
    keys.get(key).rows.push(row)
  }
  return [...keys.values()].map(({values,rows})=>({...values,...project(rows)}))
}

// Ratios are paired within rounds. Keep the spread even when the direction
// changes between runs. No estimate is emitted for a failed comparison.
function pairs(data) {
  const rows = []
  for (const row of data.http) for (const control of ['node','blood','next']) {
    if (row.engine!=='standalone' && !(row.engine==='blood' && control==='node')) continue
    const ref = data.http.find(b=>b.engine===control && b.workload===row.workload &&
      b.concurrency===row.concurrency && b.index===row.index)
    if (!ref || row.failed || ref.failed) continue
    rows.push({pair:row.engine+'/'+control,workload:row.workload,concurrency:row.concurrency,
      throughput:row.okPerSecond/ref.okPerSecond,p95:row.complete.p95/ref.complete.p95,
      cpu:row.cost.cpuMs/ref.cost.cpuMs,rss:row.cost.rssMiB/ref.cost.rssMiB})
  }
  return group(rows,['pair','workload','concurrency'],rows=>Object.fromEntries(
    ['throughput','p95','cpu','rss'].map(key=>[key,spread(rows.map(row=>row[key]))])))
}

export function summary(data) {
  const {http,browser} = summarize({...data,dev:[],builds:[]})
  for (const row of http) {
    const blocks = data.http.filter(r=>r.engine===row.engine && r.workload===row.workload && r.concurrency===row.concurrency)
    row.cpuMicrosPerRequest = spread(blocks.map(b=>b.cost.cpuMs===null ? null : 1000*b.cost.cpuMs/b.count))
    row.timeouts = blocks.reduce((n,b)=>n+b.timeouts,0)
    row.disconnects = blocks.reduce((n,b)=>n+b.disconnects,0)
  }
  for (const row of browser) {
    const samples = data.browser.filter(b=>b.slug===row.slug && b.engine===row.engine)
    row.ready = spread(samples.map(b=>b.readyMs))
    row.verified = spread(samples.map(b=>b.verifiedMs))
  }
  const processes = group(data.servers,['engine'],rows=>({
    startupMiB:spread(rows.map(r=>r.startup.rssMiB)),idleCPU:spread(rows.map(r=>r.idle.cost.cpuPercent)),
    idleMiB:spread(rows.map(r=>r.idle.cost.rssMiB)),idleFds:spread(rows.map(r=>r.idle.after.fds))
  }))
  const build = group(data.builds.filter(r=>r.phase!=='restore'),['engine','phase'],rows=>({ms:spread(rows.map(r=>r.ms))}))
  return {build,browser,processes,http,pairs:pairs(data)}
}

const n = (v,places=2)=>Number.isFinite(v) ? v.toFixed(places) : '—'
const med = (s,p=2)=>n(s?.median,p)
const range = (s,p=2)=>s ? `${med(s,p)} [${n(s.min,p)}, ${n(s.max,p)}]` : '—'
const quantiles = object=>['p50','p95','p99'].map(k=>med(object[k],3)).join(' / ')
const table = (heads,rows)=>[heads,heads.map(()=>'---'),...rows].map(row=>'| '+row.join(' | ')+' |').join('\n')

export function markdown(data,stats) {
  const {config,host} = data
  const {build,browser,processes,http,pairs} = stats
  const binary = data.artifacts.standalone?.executable
  const extra = data.fixtures[config.targets[0]]?.additions ?? []
  const lines = [
    '# Listening Room · '+config.label,
    `**${data.status}** · ${data.started} · ${config.pages} base pages · ${config.rounds} requested rounds`+
      (config.workers ? ' · tuned standalone with '+config.workers+' workers' : '')+
      (extra.length ? ' · extended fixture with '+extra.join(', ') : ''),
    `${host.cpu} · ${host.cores} logical CPUs · ${host.macOS ? 'macOS '+host.macOS : host.os+' '+host.release} ${host.arch} · ${host.power}`,
    `Node ${host.node} · React ${host.versions.react}`+(binary ? ` · Blood ${binary.blood} · ${binary.js}` : '')+
      (host.versions.next ? ` · Next ${host.versions.next} (internal React ${host.versions.bundledReact})` : '')+
      (data.chrome ? ' · Chrome '+data.chrome : ''),
    '[Run metadata](run.json) · [Medians and ranges](summary.json) · [Method](../../../bench/README.md)',
    'Repeat using `'+data.command+'`. Every run gets a new directory.',
    'Values are medians across trials. Brackets show the minimum and maximum. A dash means no measurement.'
  ]
  if (data.failure) lines.push('**This run stopped early.** '+data.failure.message.split('\n')[0].slice(0,240))
  if (config.quick || config.rounds<5 || config.samples<10000 || ![1,32].every(c=>config.concurrency.includes(c)))
    lines.push('**Exploratory run.** Small samples and fewer rounds cannot establish a performance lead.')
  if (config.samples<1000 && http.length) lines.push('Each p99 has fewer than ten samples in its upper tail.')
  if (binary) lines.push('## Standalone file',
    `${binary.bytes} bytes · ${binary.gzip6} bytes with gzip level 6 · SHA-256 ${binary.sha256}`,
    table(['Component','Bytes'],[['Reusable host',binary.hostBytes],...Object.entries(binary.sizes)]),
    'The host size includes its native libraries. Package metadata, framing and final signing also affect the executable size.')
  if (build.length) lines.push('## Production build',
    'Wall time includes strict type checking. Direct Node and Blood with Node use the same ordinary Bless build.'+
      (config.only.includes('build') ? '' : ' These are setup timings only.'),
    table(['Target','Stage','Samples','ms'],build.map(r=>[r.engine,r.phase,r.ms.n,range(r.ms)])))
  if (browser.length) lines.push('## Cold process and browser',
    'The first three times are milliseconds from spawn. Navigation starts at the client link click. Each cold start uses a fresh tab and checks a real button state change.',
    table(['Engine','Entry','Starts','Ready','HTML','Click','Navigation','JS gzip B'],
      browser.map(r=>[r.engine,r.slug,r.trials,range(r.ready),range(r.verified),range(r.interactive),range(r.navigation),med(r.js,0)])))
  if (processes.length) lines.push('## Process tree',
    table(['Engine','Startup MiB','Idle MiB','Idle CPU %','Idle FDs'],processes.map(r=>
      [r.engine,range(r.startupMiB),range(r.idleMiB),range(r.idleCPU),med(r.idleFds,0)])))
  if (http.length) lines.push('## Warm production HTTP',
    'Each latency cell shows p50 / p95 / p99 in milliseconds. RSS sums the production processes. CPU is microseconds per attempted request. Timeouts and disconnects are included in failures.',
    table(['Workload','Clients','Engine','First byte','Complete','OK/s','RSS MiB','CPU µs','Failures / total','Timeouts','Disconnects'],
      http.map(r=>[r.workload,r.concurrency,r.engine,quantiles(r.ttfb),quantiles(r.complete),range(r.throughput,0),med(r.rssMiB),
        med(r.cpuMicrosPerRequest),r.errors+' / '+r.count,r.timeouts,r.disconnects])))
  if (pairs.length) lines.push('## Matched rounds',
    'Each ratio divides the first engine by the second in the same round. Higher throughput and lower latency, CPU and RSS are favorable. Pairs with request errors are excluded.',
    table(['Pair','Workload','Clients','Rounds','Throughput','Completion p95','CPU','RSS'],pairs.map(r=>
      [r.pair,r.workload,r.concurrency,r.throughput?.n ?? 0,range(r.throughput),range(r.p95),range(r.cpu),range(r.rss)])))
  if (data.audit) lines.push(`Recomputed ${data.audit.requests} timed requests in ${data.audit.blocks} blocks with ${data.audit.errors} failures.`)
  return lines.join('\n\n')+'\n'
}
