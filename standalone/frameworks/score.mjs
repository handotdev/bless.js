// Produce the short report from the same trials as the interactive chart.
// Absolute medians describe a configuration. Ratios pair matching rounds.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {digest,json,text} from '../vessel/shared.mjs'
import {prepare} from './results.mjs'
import {evidence} from './collect.mjs'
import {selection} from './run.mjs'

const here=import.meta.dirname
const out=join(here,'SCORECARD.md')
const format=(n,places=0)=>{
  assert(Number.isFinite(n),String(n))
  return n.toLocaleString('en-US',{maximumFractionDigits:places,minimumFractionDigits:places})
}
const num=(metric,places=0)=>format(metric.median,places)
const ratio=n=>format(n,2)+'×'
const ms=n=>num(n,n.median<1?3:n.median<10?2:1)
const table=(headers,rows)=>[headers,headers.map(()=>'---'),...rows].map(row=>{
  assert.equal(row.length,headers.length)
  assert(!row.includes(undefined))
  return '| '+row.join(' | ')+' |'
}).join('\n')
const family={vessel:'Vessel',node:'Direct Node',blood:'Blood + Node',two:'Vessel × 2',four:'Vessel × 4',
  eight:'Vessel × 8',next:'Next.js App','next-pages':'Next.js Pages',pages:'Next.js Pages',router:'React Router Serve','router-node':'React Router Node',
  start:'TanStack Start','vessel-group':'Vessel · four servers','node-group':'Direct Node · four servers',
  'next-group':'Next App · four servers','router-group':'React Router Node · four servers','start-group':'Start · four servers',prior:'Earlier local server'}
const label=(key,arm)=>key==='pages'&&arm==='next'?family['next-pages']:family[arm]
const steady=(s,arm,w='ssr',n=32)=>{
  const row=s.rows.find(b=>b.workload===w&&b.clients===n&&b.arm===arm)
  assert(row,s.tag+' '+arm+' '+w+' '+n)
  return row
}
const pair=(s,control,w='ssr',n=32,id='vessel')=>{
  const p=(s.controls?.[id]??s.matches).find(m=>m.control===control&&m.candidate===id&&m.workload===w&&m.clients===n)
  assert(p,s.tag+' '+id+' vs '+control)
  return p
}
const counts=(p,k='wins')=>p[k]+'/'+p.rounds
const range=x=>num(x)+' ('+format(x.min)+'–'+format(x.max)+')'
const load=s=>num(s.busy,1)+'%'
const sort=(s,w,n)=>s.rows.filter(b=>b.workload===w&&b.clients===n).sort((a,b)=>b.rate.median-a.rate.median)
const raw=tag=>'../evidence/bench/'+tag+'/summary.json'
const link=(name,run)=>'['+name+']('+raw(run.tag)+')'
const visit=(r,id,slug='blue-hour')=>r.cold.find(x=>x.id===id&&x.slug===slug)
const body=(s,arm)=>visit(s,arm).click.median
const delta=n=>format(Math.abs(n-1)*100,1)+'% '+(n<1?'lower':n>1?'higher':'difference')
function workload(key,s,w='ssr',n=32){
  const rows=sort(s,w,n)
  assert.equal(rows.length,s.test.arms.length)
  return table(['Server','Requests/s (range)','p50 ms','p95 ms','p99 ms','CPU µs/req','RSS MiB','Vessel wins'],rows.map(b=>[
    label(key,b.arm),range(b.rate),ms(b.full.p50),ms(b.full.p95),ms(b.full.p99),num(b.cpu,1),num(b.rss,1),
    b.arm==='vessel'?'—':counts(pair(s,b.arm,w,n))]))
}
export function score(config=selection()){
  const d=prepare(config)
  const dataset=Object.fromEntries(d.runs.map(b=>[b.key,json(join(evidence(b.tag),'summary.json'))]))
  const {main,pages,build,dev,linux,direct,cache,stress,pool,replicas,arrival,large,catalog,shop,store,assets,devlarge}=dataset
  const r=main
  for(const s of [pages,build,assets])assert.equal(s.executable.sha256,r.executable.sha256)
  for(const s of [pool,stress,direct,cache])assert.equal(s.inventory.sha256,r.executable.sha256)
  assert.equal(replicas.inventory.vessel.sha256,r.executable.sha256)
  assert.equal(large.inventory.sha256,catalog.app)
  const ssr=pair(r,'node'),api=pair(r,'node','json'),one=pair(r,'node','ssr',1)
  const x=steady(r,'vessel'),click=body(r,'vessel')/body(r,'node')
  const bytes=visit(r,'vessel').jsGzip.median/visit(r,'node').jsGzip.median
  const visits=d.runs.reduce((a,b)=>a+(b.chrome??0),0)
  const edits=d.runs.reduce((a,b)=>a+(b.edits??0),0)
  const jsonDrivers=pair(pool,'node','json'),dual=pair(pool,'node','ssr',32,'two')
  const goals=[
    ['Higher fresh SSR at 32 clients',ratio(ssr.speed.median)+' in paired rounds',counts(ssr)+' wins'],
    ['30% less steady memory on that route',delta(ssr.rss.median),counts(ssr,'lessRSS')+' lower'],
    ['Halve the time to first working click',ratio(click)+' the time on record detail',ms(visit(r,'vessel').click)+' vs '+ms(visit(r,'node').click)+' ms'],
    ['2× throughput and p95 no worse in the same round','Fresh SSR '+counts(ssr,'double')+', JSON '+counts(api,'double'), '32 clients, one worker'],
    ['2× with four drivers, 32 clients','API with one worker '+counts(jsonDrivers,'double')+', SSR with two '+counts(dual,'double'),ratio(jsonDrivers.speed.median)+' and '+ratio(dual.speed.median)+' median paired throughput'],
    ['Preserve client weight',ratio(bytes)+' external JS gzip',num(visit(r,'vessel').jsGzip)+' bytes'],
    ['Keep saves fast and state intact',num(dev.rows.find(b=>b.arm==='vessel').timings,1)+' vs '+num(dev.rows.find(b=>b.arm==='prior').timings,1)+' ms',format(edits)+' edits verified across the two studies']
  ]
  const peers=[...r.test.arms.filter(a=>a!=='vessel').map(id=>[r,'main',id]),[pages,'pages','next']]
  const paired=table(['Compared with','SSR 1','SSR 32','Wins at 32','p95 at 32','CPU at 32','RSS at 32','JSON 32','Static 32'],peers.map(([report,k,arm])=>{
    const p=pair(report,arm)
    return [label(k,arm),ratio(pair(report,arm,'ssr',1).speed.median),ratio(p.speed.median),counts(p),ratio(p.p95.median),ratio(p.cpu.median),ratio(p.rss.median),
      ratio(pair(report,arm,'json').speed.median),ratio(pair(report,arm,'static').speed.median)]
  }))
  const browser=table(['Server','HTML ms','Click ms','Navigation ms','JS gzip B','All gzip B','Startup MiB','Idle CPU %'],[
    ...r.test.arms.map(a=>['main',r,a]),['pages',pages,'vessel'],['pages',pages,'next']
  ].map(([key,s,id])=>{
    const c=visit(s,id),launch=s.launches.find(b=>b.id===id)
    return [key==='pages'&&id==='vessel'?'Vessel (Pages run)':label(key,id),ms(c.html),ms(c.click),ms(c.navigation),num(c.jsGzip),num(c.gzip),
      num(launch.startupRSS,1),num(launch.idleCPU,3)]
  }))
  const development=table(['Server','Clean s','Repeat s','Changed s','Edit ms','Edit p95 ms','1,000-page edit ms'],
    [...build.builds,{id:'prior'},{id:'node'}].filter((b,i,all)=>all.findIndex(q=>q.id===b.id)===i).map(b=>{
      const details=s=>json(join(evidence(s.tag),'edits.json')).rows.find(x=>x.arm===b.id)
      const a=details(dev),z=details(devlarge)
      return [family[b.id],...['clean','repeat','edit'].map(k=>b[k]?format(b[k].median/1000,3):'—'),
        a?ms(a.paint):'—',a?format(a.paint.p95,1):'—',z?ms(z.paint):'—']
    }))
  const scenarios=[
    ['One driver, SSR',direct,'ssr',32],['Four drivers, SSR',pool,'ssr',32],['Four drivers, API',pool,'json',32],['1,000 pages',large,'ssr',32],
    ['1,000 pages, one client',large,'ssr',1],['One driver, API',direct,'json',32],['Cached data',cache,'hit',32],
    ['Cache miss',cache,'miss',32],['Mixed shop',shop,'shop',32],['Shop, one client',shop,'shop',1],['Linux arm64',linux,'ssr',32]
  ]
  const tuned=table(['Workload','Vessel','Direct Node','Blood + Node','Vessel × 2','Vessel × 4','Vs Node','p95 vs Node','CPU vs Node','2× + p95'],scenarios.map(([name,s,w,n])=>{
    const p=pair(s,'node',w,n)
    return [link(name,s),...['vessel','node','blood','two','four'].map(a=>s.test.arms.includes(a)?num(steady(s,a,w,n).rate):'—'),
      ratio(p.speed.median),ratio(p.p95.median),ratio(p.cpu.median),counts(p,'double')]
  }))
  const fourApp=pair(replicas,'node-group','ssr',32,'four')
  const fourPorts=pair(replicas,'node-group','ssr',32,'vessel-group')
  const scaleHTML=pair(replicas,'vessel','ssr',32,'four')
  const scaleJSON=pair(replicas,'vessel','json',32,'four')
  const distributed=table(['Server','SSR req/s','p95 ms','CPU µs/req','RSS MiB','JSON req/s','JSON p95 ms','4-worker wins, SSR'],sort(replicas,'ssr',32).map(b=>{
    const j=steady(replicas,b.arm,'json')
    return [family[b.arm],num(b.rate),ms(b.full.p95),num(b.cpu,1),num(b.rss,1),num(j.rate),ms(j.full.p95),
      b.arm==='four'?'—':counts(pair(replicas,b.arm,'ssr',32,'four'))]
  }))
  assert.equal(arrival.inventory.vessel.sha256,r.executable.sha256)
  const fixed=table(['Server','1k/s p95 ms','1k/s p99 ms','Burst p95 ms','Burst p99 ms','8k/s p95 ms','20k/s p95 ms'],arrival.test.arms.map(id=>{
    const find=(mode,q='p95')=>{
      const row=arrival.rows.find(x=>x.id===id&&x.profile===mode)
      return row?ms(row.completion[q]):'—'
    }
    return [id==='pages'?family['next-pages']:family[id],find('even'),find('even','p99'),find('burst'),find('burst','p99'),find('busy'),find('high')]
  }))
  const deadlines=profile=>d.panels.find(p=>p.id==='arrival-'+profile).deadlines
  const burst=deadlines('burst')
  const budget=(a,ms)=>a.misses.find(b=>b.ms===ms)
  const late=(arm,ms)=>format(budget(burst[arm],ms).late)
  const point=budget(deadlines('high').vessel,1)
  assert.equal(store.binary,shop.binary)
  const shopPages=table(['Server','1 client req/s','32 clients req/s','All p95 ms','Search p95','Catalog p95','Saved p95','Add p95','Remove p95','CPU µs/req','RSS MiB'],sort(store,'store',32).map(b=>{
    const kinds=['search','catalog','saved','add','remove']
    const results=kinds.map(kind=>ms(store.paths.find(p=>p.arm===b.arm&&p.kind===kind&&p.clients===32).full.p95))
    return [family[b.arm],num(steady(store,b.arm,'store',1).rate),num(b.rate),ms(b.full.p95),...results,num(b.cpu,1),num(b.rss,1)]
  }))
  const shopPair=pair(store,'node','store')
  const timer=shop.timers.find(b=>b.arm==='vessel')
  const others=table(['Test','Vessel req/s','Fastest other configuration','Other req/s','Vessel p95 ms','Other p95 ms'],[
    ['JSON, one client',assets,'json',1],['Small SVG, one client',assets,'static',1],['Large SVG',assets,'wave',32],
    ['Four drivers, SSR',stress,'ssr',32],['Four drivers, API',stress,'json',32],['Linux API',linux,'json',32],['Linux static',linux,'static',32]
  ].map(([name,s,w,n])=>{
    const a=steady(s,'vessel',w,n),b=sort(s,w,n).find(row=>!['vessel','two','four'].includes(row.arm))
    return [link(name,s),num(a.rate),family[b.arm],num(b.rate),ms(a.full.p95),ms(b.full.p95)]
  }))
  const loads=table(['Run','HTTP blocks','Median CPU busy','Requests','Cold visits','Checked edits'],d.runs.map(b=>{
    const s=dataset[b.key]
    return [link(b.key,s),s.blocks??(s.requests?s.requests/s.test.samples:'—'),s.busy?load(s):'—',format(b.requests??0),format(b.chrome??0),format(b.edits??0)]
  }))
  const pressure=d.runs.filter(b=>b.busy?.median>=85).map(b=>b.key)
  const s1000=steady(large,'vessel')
  return `# Vessel performance scorecard

[Interactive charts](results.html) · [Reproduce the tests](README.md) · [What changes with four load drivers?](../lab/drivers/results.html#mac/json/rate/vessel/four) · [Run the app](../START-HERE.md) · [Verification](../vessel/VERIFICATION.md)

**Local alpha, ${d.started.slice(0,10)}.** On a 100-page React app at 32 clients, the default Vessel executable served **${num(x.rate)} requests/s** with a ${ms(x.full.p95)} ms p95. It won ${counts(ssr)} paired rounds against the same app on direct Node. At one client its median paired throughput was ${ratio(one.speed.median)} direct Node. Server CPU per response at 32 clients was ${delta(ssr.cpu.median)}.

${format(d.requests)} timed HTTP requests, ${format(d.errors)} errors, ${format(visits)} fresh Chrome visits and ${format(edits)} state-preserving edits. Counts cover these completed studies. The [separate Linux write failure](../vessel/VERIFICATION.md#concurrent-saves) still matters.

${pressure.length?'**Load warning.** The following studies saw at least 85% median CPU utilization during HTTP blocks — '+pressure.join(', ')+'. Small differences can reverse on an idle machine.':'The load generator shares the host with the server. Small gaps can reverse on another machine.'} This is one ${d.cpu} with ${d.cores} cores running macOS ${d.macOS}. Linux used a VM on that Mac. These results establish no universal ranking.

## Fresh React HTML at 32 clients

[Primary study](${raw(r.tag)}) · ${r.test.rounds} rounds × ${format(r.test.samples)} timed requests per configuration for each workload. Each number is the median of block statistics. The range spans the slowest and fastest blocks. The last column counts rounds where Vessel served more requests per second.

${workload('main',r)}

[Separate Pages Router study](${raw(pages.tag)}) · The page uses per-request data. The Vessel executable has the same digest in both studies.

${workload('pages',pages)}

### Same-round comparisons

Ratios divide Vessel by the comparison server **within each round**, then take the median. Higher is better for requests/s in SSR, JSON and static columns. Lower is better for p95, CPU per request and resident memory. The [charts](results.html#http-ssr-32/rate/next) show ratios of the two medians instead. That distinction matters when runs vary.

${paired}

## Goals against direct Node

The reference is the same code with the direct Node adapter, except for saves, which use the preserved earlier development server. The memory row includes the complete warm process tree during uncached SSR. The cold goal measures launch through the first working click.

${table(['Goal','Observation','Detail'],goals)}

## Cold browser and development

Fresh process to verified record HTML and a working counter, then a client-side navigation. Sizes include the external JS column within the initial gzip total. Each project pins React ${d.react}. Next.js App Router includes React ${d.nextReact}. Node controls ran ${d.node}. Chrome ran ${d.chrome}.

${browser}

Vessel emits a standalone executable in the [build study](${raw(build.tag)}). The regular development server uses Blood and Node. Every measured save preserved the selected counter, search and current document through two animation frames. The browser measured a paint opportunity. A dash means the test was outside that configuration’s scope.

${development}

## Signed-in record shop

${link('Cross-framework shop',store)} · All six servers run the shop’s React UI, SQLite functions and API handlers. Every ten timed requests include six fresh HTML responses, two JSON reads and two committed changes. Clients use separate cookie jars. Each row includes all operations. The path columns show selected p95 times at 32 clients in milliseconds.

${shopPages}

${format(store.writes)} timed changes. Independent reads after shutdown checked ${format(store.sessions)} final private lists. Before timing, two real browser sessions on each configuration also checked the initial HTML, list view, navigation, saves and reloads. For this mix, Vessel’s median paired throughput was ${ratio(shopPair.speed.median)} direct Node at 32 clients, with ${ratio(shopPair.p95.median)} the p95. The [other shop workload](#scale-data-and-the-shop) includes cache hits and Vessel’s own navigation protocol. Use each comparison independently.

## Scale, data and the shop

Requests per second at 32 clients unless marked otherwise. Extra V8 workers are opt-in. Ratios use the single worker. The final column counts rounds with at least twice direct Node throughput and no worse p95. The 1,000-page app reached ${num(s1000.rate)} requests/s with a ${ms(s1000.full.p95)} ms p95 at 32 clients. [Build inventory](${raw(catalog.tag)}).

${tuned}

At 32 clients, the single-driver and four-driver tests use the same 100-page executable. With four drivers, one worker reached ${num(steady(pool,'vessel').rate)} fresh pages/s and ${num(steady(pool,'vessel','json').rate)} API responses/s. A second worker raised the median paired SSR ratio against direct Node to ${ratio(dual.speed.median)}, with ${ratio(dual.cpu.median)} the CPU per request and ${ratio(dual.rss.median)} the resident memory. Worker counts, scheduling and the load generator matter when comparing capacities.

The SQLite shop does actual per-session writes. The concurrent API call completed before the ${shop.test.timerMs} ms delayed response in ${timer.overlap} of ${timer.rounds} single-worker trials. Median API completion took ${ms(timer.api)} ms. The [chart](results.html#shop-shop-32/rate/node) includes eight workers.

${others}

## Four workers and four independent servers

[Matched replica study](${raw(replicas.tag)}) · [Compare four workers](results.html#replicas-ssr-32/rate/node-group/four) · [Compare four processes](results.html#replicas-ssr-32/rate/node-group/vessel-group) · Eight clients per driver, four drivers, 32 clients total. Single-process Vessel × 4 gives each worker a V8 isolate. The four-server groups use four separate ports with no load balancer. Each driver connects to one server in that group. Baselines with one JS worker take all 32 clients on a single port. The right column counts throughput wins for Vessel × 4 against each row, comparing the same round. Extra processes may count shared resident pages multiple times.

${distributed}

**Equal numbers of rendering workers.** With four JS workers on each side, the single Vessel listener served ${ratio(fourApp.speed.median)} as many fresh pages per second as the four direct Node processes. The p95 time was ${delta(fourApp.p95.median)} and CPU per request was ${delta(fourApp.cpu.median)}. It won ${counts(fourApp)} rounds on throughput and ${counts(fourApp,'fasterTail')} on p95. With [four listeners on both sides](results.html#replicas-ssr-32/rate/node-group/vessel-group), the paired throughput ratio was ${ratio(fourPorts.speed.median)}.

**Worker tradeoff.** Relative to the one-worker default in this same run, four workers delivered ${ratio(scaleHTML.speed.median)} the fresh HTML throughput at ${delta(scaleHTML.cpu.median)} CPU per response. For [JSON](results.html#replicas-json-32/rate/vessel/four), throughput was ${delta(scaleJSON.speed.median)} and CPU per response was ${delta(scaleJSON.cpu.median)}. Check a representative mix before changing the worker count.

## The same arrival schedule

${link('Fixed-rate study',arrival)} · These are milliseconds from the scheduled arrival to the end of an uncached HTML response. A slow request cannot push back the clock for the next one. The first two schedules offer the same 1,000 requests/s, either one every millisecond or twenty every 20 ms. Higher rates cover smaller groups, chosen in advance from the throughput studies. A dash means the configuration was outside that comparison.

${fixed}

How often did a page take more than 1 ms? Across ${format(burst.vessel.count)} requests **per server** in bursts, Vessel missed that example deadline ${late('vessel',1)} times, direct Node ${late('node',1)} and Next.js App ${late('next',1)}. At 20,000 arrivals/s, ${format(point.atSend)} of the ${format(point.late)} late Vessel requests were already over 1 ms when the load driver sent them. [Change the deadline](results.html#arrival-burst/end95/node) or [inspect the slowest 1%](ARRIVALS.md).

Any delay on the client counts, including a wait for one of 32 connections. Compare [driver delay](results.html#arrival-even/lag95/next) and [latency after dispatch](results.html#arrival-burst/sent95/next) when interpreting the tail. Each value is the median of ${arrival.test.rounds} block percentiles. The measurements cover a finite train of ${format(arrival.test.count)} arrivals per block.

## Linux arm64

One native guest on this Mac, offline and unprivileged. Host CPU averaged ${format(linux.hostBusy,1)}% across the study. The HTTP blocks recorded ${load(linux)} median guest CPU. Idle CPU is limited by the guest clock resolution. There is no native x64 timing claim.

${workload('linux',linux)}

The one-client Linux run gave Vessel ${num(steady(linux,'vessel','ssr',1).rate)} fresh pages/s and direct Node ${num(steady(linux,'node','ssr',1).rate)}. At 32 clients the preloaded static SVG reached ${num(steady(linux,'vessel','static').rate)} on Vessel, ${num(steady(linux,'node','static').rate)} on direct Node and ${num(steady(linux,'router-node','static').rate)} on React Router Node. The API comparison also changes across platforms. With one load driver, Start reached ${num(steady(r,'start','json').rate)} on the Mac versus Vessel’s ${num(steady(r,'vessel','json').rate)}. In the Linux guest, the same two servers delivered ${num(steady(linux,'start','json').rate)} and ${num(steady(linux,'vessel','json').rate)}, respectively.

## Evidence

${loads}

The main executable is ${format(r.executable.bytes)} bytes, ${format(r.executable.gzip)} bytes compressed. Its SHA-256 is ${r.executable.sha256}. SDK SHA-256 ${d.archive}. Each summary links by digest to the run record alongside it. See [protocol and limitations](README.md) for environment, warmups, caches, clocks, process accounting, raw samples and earlier experiments.

Regenerate with ${'`node standalone/frameworks/score.mjs`'}. Verify all release studies and this report with ${'`npm run bench:vessel -- --check`'}.
`
}
if(process.argv[1]===import.meta.filename){
  const content=score()
  if(!process.argv[2])writeFileSync(out,content)
  else assert.equal(process.argv[2],'--check')
  assert(text(out)===content,'Regenerate standalone/frameworks/SCORECARD.md')
  console.log('Verified scorecard',digest(out))
}
