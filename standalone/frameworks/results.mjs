// Generate one portable, network-free results page from replayed studies.
// No timing values belong in the HTML template.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {root,label,text,json,digest} from '../vessel/shared.mjs'
import {evidence} from './collect.mjs'
import {spread} from '../../bench/report.mjs'
import {loadTails} from './tails.mjs'
import {attachRounds} from './rounds.mjs'

const page=join(import.meta.dirname,'results.html')
const manifest=join(import.meta.dirname,'studies.json')
const html=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const flatten=(name,row)=>Object.fromEntries([50,95,99].map(p=>[name+p,row['p'+p]]))
const workload={ssr:'Fresh React HTML',json:'JSON API',static:'Static file',wave:'Large static file',
  miss:'Cache miss',hit:'Cache hit',shop:'Adapter comparison',store:'Signed-in shoppers'}
const descriptions={
  main:'Six production configurations. The direct Node control runs the same Vessel app. Next.js uses the App Router.',
  pages:'A separate paired study compares Vessel to the Next.js Pages Router. getServerSideProps runs on every page request.',
  pool:'Four load drivers share 32 clients on this Mac. Vessel defaults to one worker. The two and four worker settings use the same executable with extra V8 isolates. Blood + Node includes every process in the adapter.',
  replicas:'Each of four independent drivers has eight clients. The group configurations send each driver to its own server process on a separate port. Vessel × 4 uses one port and four workers. No proxy is involved. RSS sums all participating processes and may count shared pages more than once.',
  stress:'Four drivers stress the dynamic paths, including Next.js App Router and TanStack Start. The two and four worker options are explicit tuning choices.',
  direct:'One driver compares the deployment options for the very same Vessel project. The adapter runs a separate Node renderer behind Blood.',
  large:'The catalog contains 1,000 page modules plus the API. The one-client test uses a single driver. Four drivers share the 32-client test.',
  cache:'This study isolates explicitly cacheable data. Hits reuse a primed value. Misses must return fresh data. Neither measures the uncached React page.',
  assets:'One driver reads the shared static assets and exercises the API with a single connection. Compression policy and file contents match across servers.',
  store:'All six apps render the same components with the same SQLite functions and API handlers. Every shopper has a session. Six of every ten requests render fresh HTML, two read JSON and two commit changes. Separate browser checks verify navigation and state.',
  shop:'A different app, the shipped record shop, mixes public traffic with real SQLite reads and writes. Clients maintain private sessions. The slow loader runs separately.',
  linux:'Linux arm64 guest on this Mac. The guest and load driver share a virtual network namespace. Compare within this run only. The x64 binary had separate correctness checks.'
}
const ids={main:'http'}
const sections={http:'Production',visit:'Browser',build:'Build',dev:'Development',load:'Load',arrival:'Fixed rate',data:'Data',shop:'Shop',linux:'Linux'}
const prefixes={pages:'Next Pages',pool:'4 drivers',replicas:'4 servers',stress:'Frameworks',direct:'Adapters',large:'1,000 pages',assets:'Assets'}
function arm(key,id){
  if((key==='store'||key==='arrival')&&id==='pages')return 'next-pages'
  return key==='pages'&&id==='next'?'next-pages':id
}
const title=(key,name)=>prefixes[key]?prefixes[key]+' · '+name:name
function measured(key,group,r){
  const panels=[]
  const lanes=r.test.lanes??r.test.clients.map(n=>[key,n])
  for(const [kind,n] of lanes){
    const rows=r.rows.filter(b=>b.workload===kind&&b.clients===n)
    assert.equal(rows.length,r.test.arms.length)
    const threads=n===1?1:r.test.drivers??1
    const data=rows.map(b=>{
      assert.equal(b.errors,0)
      return {id:arm(key,b.arm),rate:b.rate,...flatten('end',b.full),...flatten('first',b.ttfb),cpu:b.cpu,rss:b.rss}
    })
    const pairs=(r.matches??r.controls?.vessel??[]).filter(b=>b.workload===kind&&b.clients===n&&b.candidate==='vessel')
      .map(({control,wins,rounds,fasterTail,cheaper,lessRSS})=>({control:arm(key,control),wins,rounds,fasterTail,cheaper,lessRSS}))
    panels.push({roundData:{kind,clients:n},id:(ids[key]??key)+'-'+kind+'-'+n,group,tag:r.tag,
      name:title(key,(workload[kind]??kind)+' · '+n+(n===1?' client':' clients')),
      sample:r.test.rounds+' rounds × '+r.test.samples.toLocaleString('en-US')+' requests per configuration · '+threads+' load '+(threads===1?'driver':'drivers'),
      busy:r.busy,hostBusy:r.hostBusy,rows:data,pairs,description:descriptions[key]})
  }
  return panels
}
function arrivals(r){
  const tails=loadTails(r.tag)
  assert.equal(tails.checked,r.requests)
  return r.test.lanes.map(lane=>{
    const description=lane.batch===1?'One fresh page on each scheduled arrival.':'Twenty pages arrive together every 20 ms.'
    const data=r.rows.filter(b=>b.profile===lane.id)
    const key=id=>id==='pages'?'next-pages':id
    const timing=tails.lanes.find(x=>x.id===lane.id)
    const deadlines=Object.fromEntries(timing.series.map(v=>[key(v.id),v]))
    assert.deepEqual(Object.keys(deadlines).sort(),data.map(v=>key(v.id)).sort())
    return {deadlines,roundData:{kind:lane.id},group:'arrival',id:'arrival-'+lane.id,busy:r.busy,tag:r.tag,
      name:lane.rate.toLocaleString('en-US')+' requests/s · '+(lane.batch===1?'Even spacing':'Bursts of '+lane.batch),
      sample:r.test.rounds+' rounds × '+r.test.count.toLocaleString('en-US')+' scheduled requests per configuration · '+r.test.capacity+' connections maximum',
      description:description+' The driver keeps every deadline on the original schedule, even when all connections are busy. The latency clock includes any queue at the client. The two higher rates use smaller comparison groups.',
      rows:data.map(b=>({id:key(b.id),end95:b.completion.p95,...flatten('end',b.completion),...flatten('first',b.ttfb),
        sent95:b.response.p95,lag95:b.driver.p95,dispatch95:b.dispatch.p95,cpu:b.cpu,rss:b.rss})),
      pairs:data.filter(b=>b.id!=='vessel').map(b=>({control:key(b.id),rounds:b.rounds,fasterTail:b.vesselP95Wins,faster99:b.vesselP99Wins}))}
  })
}
function browser(key,r){
  return ['index','blue-hour'].map(slug=>({
    group:'visit',id:'visit-'+(key==='main'?'':key+'-')+slug,
    name:title(key,slug==='index'?'Home page':'Record detail'),busy:r.coldBusy,
    tag:r.tag,sample:r.test.coldRounds+' fresh launches per configuration · Chrome '+r.chrome.split('.')[0],
    description:'Chrome sends the first request to a new process. The first click must change a React counter while retaining the server-generated ID. Navigation then uses the hydrated app. Transfer sizes use the same gzip accounting for each client.',
    rows:r.cold.filter(b=>b.slug===slug).map(({id,click,html,navigation,jsGzip,gzip,inline,ready,payload})=>
      ({id:arm(key,id),click,html,navigation,ready,gzip,jsGzip,inline,payload}))
  }))
}
function launches(key,r){
  return {group:key==='linux'?'linux':'visit',id:'launch-'+key,name:title(key,'Startup and idle'),tag:r.tag,
    sample:r.test.rounds+' launches per configuration · '+r.test.idleMs+' ms idle window',
    description:'Each launch starts a fresh process tree. Memory counts resident pages across the server processes before warmup. CPU shows the share of one core during the idle window. Short windows and coarse timing can give a reading of zero.',
    rows:r.launches.map(({id,startupRSS,idleCPU,ready})=>({id:arm(key,id),startupRSS,idleCPU,ready}))}
}
function timers(r){
  return {group:'shop',id:'shop-timer',name:'API during a slow loader',tag:r.tag,
    sample:r.test.rounds+' pairs per configuration · '+r.test.timerMs+' ms loader delay',
    description:'A second connection issues an API request about '+r.test.backgroundMs+' ms after the delayed request starts. The API finished first in '+r.timers.reduce((a,b)=>a+b.overlap,0)+' of '+r.timers.reduce((a,b)=>a+b.rounds,0)+' pairs across all configurations.',
    rows:r.timers.map(({arm,load,api})=>({id:arm,api,load}))}
}
function dev(r,more){
  const rows=r.rows.map(b=>{
    const detail=more.rows.find(a=>a.arm===b.arm)
    return {id:b.arm,paint:b.timings,firstEdit:detail.first,later:detail.rest,click:b.click,html:b.html,ready:b.ready}
  })
  return {group:'dev',id:r.test.pages===100?'dev-edit':'dev-large',name:'Save a component · '+r.test.pages.toLocaleString('en-US')+' pages',tag:r.tag,
    sample:r.test.rounds+' rounds × '+r.test.edits+' edits per configuration · '+r.edits+' edits checked',busy:r.devBusy,
    description:'Each save changes a visible heading. The clock stops after two animation frames with the search, result and selected counter intact. No extra document request is allowed. This measures a paint opportunity. Vessel uses the standard Blood listener and Node renderer in development.',
    rows}
}
function build(r){
  return {group:'build',id:'build-production',name:'Production builds',tag:r.tag,busy:r.buildBusy,
    sample:r.builds[0].clean.n+' clean '+(r.builds[0].clean.n===1?'build':'builds')+' per framework · Dependencies already installed',
    description:'Wall time around each production build command. Vessel includes TypeScript, browser and server bundling, appending the payload to the reusable V8 host and ad hoc signing. Frameworks have different output formats. Installation and one-time native compilation are outside this clock.',
    rows:r.builds.map(({id,clean,repeat,edit,restore})=>({id,clean,repeat,edit,restore}))}
}
export function prepare(config=json(manifest)){
  const runs=[],studies={},sources=new Map()
  for(const [key,tag] of Object.entries(config)){
    if(key==='preview')continue
    const file=join(evidence(label(tag)),'summary.json')
    const r=json(file)
    assert.equal(r.tag,tag)
    const input=join(evidence(tag),'run.json')
    assert.equal(r.run??r.source,digest(input))
    if(r.requests)assert.equal(r.errors,0)
    const raw=json(input)
    r.coldBusy=spread((Array.isArray(raw.browser)?raw.browser:[]).map(b=>b.busy))
    r.buildBusy=spread((Array.isArray(raw.builds)?raw.builds:[]).map(b=>b.busy))
    if(r.edits){
      r.more=json(join(evidence(tag),'edits.json'))
      assert.equal(r.more.summary,digest(file))
      r.devBusy=spread(r.more.rows.flatMap(b=>b.blocks.flatMap(row=>row.times.map(t=>t.load))))
    }
    const started=key==='linux'?raw.prepared:raw.started
    const ended=key==='linux'?raw.finished:raw.ended
    assert(Date.parse(ended)>Date.parse(started),tag)
    sources.set(tag,{key,raw})
    runs.push({key,tag,started,ended,digest:digest(file),requests:r.requests,errors:r.errors,busy:r.busy,edits:r.edits,chrome:r.coldLoads})
    studies[key]=r
  }
  const {main:r,dev:d,devlarge,shop,linux,pages}=studies
  const panels=measured('main','http',r)
  if(pages)panels.push(...measured('pages','http',pages))
  for(const key of ['main','pages','direct','pool','large']){
    const data=studies[key]
    if(!data)continue
    if(data.test.coldRounds)panels.push(...browser(key,data))
    if(data.launches.length)panels.push(launches(key,data))
  }
  panels.push(build(studies.build??r))
  if(d)panels.push(dev(d,d.more))
  if(devlarge)panels.push(dev(devlarge,devlarge.more))
  for(const key of ['pool','stress','replicas','direct','large','cache','assets']){
    if(studies[key])panels.push(...measured(key,['assets','cache'].includes(key)?'data':'load',studies[key]))
  }
  if(studies.arrival)panels.push(...arrivals(studies.arrival))
  if(studies.store)panels.push(...measured('store','shop',studies.store))
  if(shop)panels.push(...measured('shop','shop',shop),timers(shop))
  if(linux)panels.push(...measured('linux','linux',linux),launches('linux',linux))
  assert.equal(new Set(panels.map(p=>p.id)).size,panels.length)
  const versions=r.versions
  const names={
    vessel:['Vessel',versions.vessel.vesseljs+' · Blood + V8'],
    next:['Next.js App',versions.next.next+' · App Router'],
    'next-pages':['Next.js Pages',versions.next.next+' · Pages Router'],
    router:['React Router',versions.router['react-router']+' · serve'],
    'router-node':['React Router',versions.router['react-router']+' · Node adapter'],
    start:['TanStack Start',versions.start['@tanstack/react-start']+' · Nitro'],
    node:['Direct Node','Vessel · Node '+r.machine.sdk.version],
    blood:['Blood + Node','Vessel · separate renderer'],
    prior:['Earlier dev server','Preserved local refresh changes'],
    'vessel-group':['Vessel · 4 servers','One V8 worker per process'],
    'node-group':['Direct Node · 4 servers','Vessel · Node '+r.machine.sdk.version],
    'next-group':['Next.js · 4 servers',versions.next.next+' · App Router'],
    'start-group':['Start · 4 servers',versions.start['@tanstack/react-start']+' · Nitro'],
    'router-group':['Router · 4 servers',versions.router['react-router']+' · Node adapter'],
    two:['Vessel × 2','Two V8 workers'],four:['Vessel × 4','Four V8 workers'],eight:['Vessel × 8','Eight V8 workers']
  }
  for(const panel of panels){
    panel.groupName=sections[panel.group]
    assert(panel.groupName&&panel.description)
    assert(panel.rows.length>=2&&panel.rows.some(x=>x.id==='vessel'))
    for(const row of panel.rows)assert(names[row.id],row.id)
    const list=Object.keys(panel.rows[0]).filter(k=>k!=='id'&&panel.rows.every(b=>b[k]&&Number.isFinite(b[k].median)))
    assert(list.length>0)
    panel.metrics=list
    if(panel.roundData){
      const {key,raw}=sources.get(panel.tag)
      attachRounds(panel,key,raw,arm)
    }
    for(const key of list)assert(panel.rows.every(b=>b[key].n>0))
  }
  const {nextReact,archive,generator,host,executable}=r
  const started=runs.map(v=>v.started).sort().at(0)
  const ended=runs.map(v=>v.ended).sort().at(-1)
  const {cpu,macOS,cores,sdk}=r.machine
  return {preview:config.preview,hasShop:!!shop||!!studies.store,hasStore:!!studies.store,hasLinux:!!linux,panels,runs,names,archive,generator,host,executable,started,ended,nextReact,
    css:r.test.pages,cpu,macOS,cores,node:sdk.version,react:versions.vessel.react,
    requests:runs.reduce((n,run)=>n+(run.requests??0),0),errors:runs.reduce((n,run)=>n+(run.errors??0),0),
    busy:r.busy,rounds:r.test.rounds,chrome:r.chrome,power:r.power.join(', ')}
}
export function render(data){
  const brand=join(root,'standalone/brand')
  const font=readFileSync(join(brand,'sora.woff2')).toString('base64')
  const license=html(text(join(brand,'sora-LICENSE.txt')))
  const mark=text(join(brand,'mark.svg')).trim()
  return text(join(import.meta.dirname,'results.html.in'))
    .replace('@@SORA@@',()=>font).replace('@@NOTICE@@',()=>license).replace('@@MARK@@',()=>mark)
    .replace('@@DATA@@',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
}
if(process.argv[1]===import.meta.filename){
  const data=prepare()
  const content=render(data)
  if(process.argv[2]!=='--check')writeFileSync(page,content)
  assert(text(page)===content,'Regenerate standalone/frameworks/results.html')
  console.log(data.panels.length,'views',data.requests,'requests',data.errors,'errors',digest(page))
}
