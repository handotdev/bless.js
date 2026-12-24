// Source the small interactive table and the larger report from the same
// verified observations, including the comparisons Vessel lost.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {root,artifacts,evidence,digest,json,text} from '../../vessel/shared.mjs'
import {prepare,render} from '../../frameworks/results.mjs'

const at=join(root,'standalone/frameworks')
export const report=join(at,'results.html')
const arms=['vessel','start','next']
const measures=[
  ['ssr','Fresh HTML','32 clients','http-ssr-32','rate'],
  ['api','JSON API','32 clients','http-json-32','rate'],
  ['static','Small SVG','32 clients','http-static-32','rate'],
  ['single','Single client','Fresh HTML','http-ssr-1','rate'],
  ['store','Record shop','32 clients · SQLite','store-store-32','rate'],
  ['build','Clean build','100 pages · type checked','build-production','clean','s',3],
  ['startup','First click','Cold server · Chrome','visit-blue-hour','click','ms',1],
  ['edit','Edit to paint','Dev · state preserved','dev-edit','paint','ms',1],
  ['p95','HTML p95','32 clients · full response','http-ssr-32','end95','ms',2],
  ['cpu','CPU per page','Fresh HTML · 32 clients','http-ssr-32','cpu','µs',1]
]
export function readings(log=f=>f){
  for(const file of [import.meta.filename,join(at,'studies.json'),join(at,'results.mjs'),join(at,'results.html.in'),report])log(file)
  const checked=json(log(join(evidence,'charts/framework-page-final-03.json')))
  assert(checked.passed&&checked.html===digest(report))
  const data=prepare()
  assert.equal(render(data),text(report))
  assert(!data.preview&&data.errors===0&&data.runs.length===17)
  const {framework,generator}=json(log(join(artifacts,'packages/manifest.json')))
  assert.equal(data.archive,framework.sha256)
  assert.equal(data.generator,generator.sha256)
  const versions=arms.map(id=>data.names[id])
  assert.deepEqual(versions.map(v=>v[0]),['Vessel','TanStack Start','Next.js App'])
  const metrics=measures.map(([key,label,detail,test,metric,unit='',places=0])=>{
    const panel=data.panels.find(p=>p.id===test)
    assert(panel&&panel.metrics.includes(metric),test)
    const rate=metric==='rate'
    const samples=arms.map(id=>panel.rows.find(r=>r.id===id)[metric])
    const n=metric==='clean'?8:metric==='paint'?120:12
    for(const s of samples)assert(s.n===n&&s.min>0&&s.min<=s.median&&s.median<=s.max)
    const divisor=unit==='s'?1000:1
    const numbers=samples.map(s=>s.median/divisor)
    const link='/results.html#'+test+'/'+metric+'/next'
    const ranges=samples.map(s=>[s.min/divisor,s.max/divisor])
    const source=panel.tag
    const sha256=digest(log(join(root,'standalone/evidence/bench',source,'summary.json')))
    return {key,label,detail,rate,numbers,unit,places,link,n,ranges,source,sha256}
  })
  assert.equal(Math.max(...metrics[1].numbers),metrics[1].numbers[1])
  return {
    columns:versions,metrics,cpu:data.cpu,macOS:data.macOS,release:framework.sha256,
    unitForRate:'requests/second',report:{sha256:checked.html,studies:data.runs.length,
      timedHTTP:data.requests,errors:data.errors},node:data.node,react:data.react,nextReact:data.nextReact,
    conditions:[
      'The load driver and servers shared a machine. Times are local.',
      'Rate and HTTP percentiles use medians of per-round measurements.',
      'Edit to paint uses the median of 120 state-preserving saves across 12 rounds.',
      'Vessel used a single V8 worker in production and the ordinary Blood and Node development server.'
    ]
  }
}
export function guide(data){
  const metric=key=>data.metrics.find(m=>m.key===key)
  const numbers=key=>metric(key).numbers
  const rate=(key,index)=>Math.round(numbers(key)[index]).toLocaleString('en-US')
  const figures={
    rows:['ssr','api','static','single','store'].map(key=>{
      const m=metric(key)
      return [m.label+' · '+(key==='single'?'1':'32'),...m.numbers.map((_,i)=>rate(key,i))]
    }),
    note:'Requests per second. The number after the workload counts concurrent clients. The record shop was a separate study with SQLite writes.'
  }
  const sections=[
    {title:'What ran',text:[
      'We built the same 100-page record catalog with Vessel, TanStack Start and the Next.js App Router. They share the view, records and interaction. Each server had to render a fresh ID and return the right data before any request counted.',
      'Vessel used one embedded V8 worker behind the Blood HTTP listener. All three apps ran locally on one '+data.cpu+'. Production and development have separate tests.'
    ]},
    {title:'Where the result changes',text:[
      'With 32 active clients, Vessel served '+rate('ssr',0)+' fresh pages per second. TanStack Start led the JSON test at '+rate('api',1)+' responses per second, ahead of Vessel at '+rate('api',0)+'. Switching from a rendered page to an API changes the order.',
      'A separate shop test mixed browsing with saving and removing records. After each server exited, a separate SQLite reader verified every visitor’s saved list.'
    ]},
    {title:'How to read the clocks',text:[
      'Throughput counts completed requests per second. Each workload ran for 12 rounds. The table shows the median of those rounds. The p95 time is the point by which 95% of responses in a round finished.',
      'Build timing includes the full command with dependencies already installed. First click runs from process launch to a working control in Chrome. Edit to paint measures a save through two animation frames with the search, record and counter still in place.'
    ]},
    {title:'Check the saved measurements',text:[
      'From the Vessel repository with the local evidence and workspace dependencies installed, run the command below. It checks the primary study against its saved request samples. Omit `main` to verify all 17 studies.',
      'See `standalone/frameworks/README.md` for instructions to collect new measurements. The production fixture used Vessel '+data.columns[0][1].split(' ')[0]+', TanStack Start '+data.columns[1][1].split(' ')[0]+' and Next.js '+data.columns[2][1].split(' ')[0]+'.'
    ],examples:[{file:'Terminal',source:'npm run bench:vessel -- --check main',terminal:true}]},
    {title:'Which limits matter',text:[
      'One local computer ran both the app and the driver. A busy driver can set the limit. These measurements cannot predict internet latency or a different database.',
      'The detailed report separates Pages Router, React Router, additional workers and Linux. It also shows the arrival times of scheduled requests so pauses on the client are visible.'
    ]}
  ]
  return {figures,sections}
}
