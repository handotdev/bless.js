// The paper and the two Markdown reports consume the same numeric summaries.
// Only the display strings and bar widths enter the exported document.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { recordTables, tables } from '../delivery-summary.mjs'

const read = name => JSON.parse(readFileSync(join(import.meta.dirname,'../results',name+'.json'),'utf8'))
const rows = (_,items) => items
const numeric = value => Number(String(value).replaceAll(',',''))
const fmt = (n, digits=0) => n.toLocaleString('en-US',{maximumFractionDigits:digits,minimumFractionDigits:digits})
function row(name,primary,extra,range='',accent=false) {
  return {name,primary,extra,range,accent}
}
function panel(label,note,rows) {
  return {label,note,rows}
}

// Lock the scale across each pair of alternatives. The chart and accessible
// table labels use the same rounded medians. The zero-width bar stays empty.
function chart(id,title,description,measure,secondary,panels,method) {
  const all=panels.flatMap(p=>p.rows)
  const max=Math.max(...all.map(r=>numeric(r.primary)))
  assert(max>0 && Number.isFinite(max))
  for (const item of all) {
    const fraction=numeric(item.primary)/max
    assert(fraction>=0 && fraction<=1)
    item.bar={width:(fraction*100).toFixed(4)+'%'}
  }
  return {id,title,description,measure,secondary,panels,method}
}

export function getReport() {
  const study=read('record-comparison')
  const {browser,server}=recordTables(study,rows)
  const {clicks,timing,pooled}=tables(rows)
  const main=read('delivery-main')
  const writes=read('action-traffic')
  const prior=read('delivery-100')
  const hash=main.reference.slice(0,7)
  const baseline='Main '+hash
  const {framework}=read('delivery-packages')
  for (const input of [main.candidate,study.sdk,writes.sdk,prior.candidate]) assert.deepEqual(input,framework)
  const range=(numbers,d=0)=>fmt(Math.min(...numbers),d)+' to '+fmt(Math.max(...numbers),d)
  const visits=study.wire.length
  const count=study.http.reduce((sum,r)=>sum+r.n,0)
  const charts=[
    chart('browser','JavaScript on the first visit',
      'Both apps showed the same record and saved count. Both accepted saves with scripting disabled.',
      'Script bytes','HTML bytes',
      ['Form','Counter'].map((name,i)=>{
        const matches=browser.filter(r=>r[0]===name)
        const [next,...vessel]=matches
        for (const info of vessel) assert.deepEqual(info.slice(2),vessel[0].slice(2))
        const percent=100*(1-numeric(vessel[0][3])/numeric(next[3]))
        return panel(i?'With counter':'Form only',
          i?`The counter still needs React. Vessel sent ${fmt(percent,1)}% fewer external script bytes on this page.`:
            'The Vessel form used native HTML. It sent no scripts, module preloads or inline page state.',
          [row('Vessel',vessel[0][3],vessel[0][6],'',true),row('Next.js',next[3],next[6])])
      }),
      `Median encoded body sizes on first visit, measured in Chrome. HTML includes inline data. Headers and later navigation are excluded. Each server saw three visits per variant with scripting enabled and three with scripting disabled, ${visits} visits in all. Every visit saved and removed a record. The byte counts use enabled visits.`),
    chart('reads','Reading a personal page',
      'The form page alternated between an empty shelf and a saved record. Every response had to show the right state.',
      'Pages / sec','p95 in ms',
      [16,1].map(n=>panel(n===1?'1 reader':'16 readers',
        'Higher throughput is better. In a typical block, 95% of requests finished within the time shown under p95.',
        server.filter(r=>r[0]===n).reverse().map(([,name,value,,p95])=>{
          const key=['next','node','blood','standalone'][['Next.js','Vessel Node','Vessel Blood + Node','Vessel Blood + V8'].indexOf(name)]
          assert(key)
          const values=study.http.filter(r=>r.engine===key && r.clients===n).map(r=>r.perSecond)
          assert.equal(values.length,study.options.rounds)
          return row(name,value,p95,range(values),key==='standalone')
        }))),
      `Medians of eight blocks. The range below shows the slowest and fastest block for each server. All ${fmt(count)} reads were verified. Each configuration ran alone on loopback, with warm SQLite and uncompressed responses. The standalone server used one worker. The Next.js documents were larger. These timings include rendering, serving and reading each page.`),
    chart('writes','Saving a record',
      'Three ways to save in the same Vessel shop. The timer stops when both the button and the saved count reflect the change.',
      'Repeat in ms','First in ms',
      [80,0].map(delay=>panel(delay?'+80 ms RTT':'Local',
        'A first save sets a session cookie. Later page actions can update the view in one request. An explicit redirect always needs another request.',
        clicks.filter(r=>r[1]===delay).map(([name,,first,repeat])=>row(name,repeat,first,'',name==='Page action')))),
      'Lower is better. RTT is the added round-trip time for each request, including redirects. First saves are medians of six sessions. Repeat saves are medians of 60 clicks after warmup. Focus and the updated count were checked after two animation frames. This comparison uses only Vessel.'),
    chart('builds','Building 100 pages',
      'A fully interactive app with the same TypeScript source, React version and standalone host in both builds.',
      'Build in ms','Pairs faster',
      [0,1].map(i=>{
        const [,a,b,change,wins]=timing[i]
        const key=i?'warm':'clean'
        const samples=arm=>main.build.filter(r=>r.arm===arm).map(r=>r[key])
        const before=samples('previous'),after=samples('candidate')
        return panel(i?'Unchanged':'Clean',
          `Lower is better. The median paired change was ${change}. This compares each preview run with its neighbor before taking the median.`,
          [row('Vessel preview',b,wins,range(after,2),true),row(baseline,a,before.filter((v,i)=>v<after[i]).length+'/'+before.length,range(before,2))])
      }),
      'Twelve pairs alternated which SDK ran first. The range below includes every run. Each clean build started without compiler output, executable or TypeScript build information. The unchanged build immediately followed. Both included CLI startup and packaging with a prepared runtime.'),
    chart('throughput','Serving an unchanged app',
      'The same interactive 100-page app under load. Both versions use Blood and four V8 workers.',
      'Pages / sec','p99 in ms',
      [32,1].map(n=>{
        const [, , ,a,b,change,wins]=pooled.find(r=>r[0]==='Main' && r[1]===n && r[2]==='requests/s')
        const [, , ,p,q,tail]=pooled.find(r=>r[0]==='Main' && r[1]===n && r[2]==='p99')
        return panel(n===1?'1 reader':'32 readers',
          `The preview served more pages per second in ${wins} pairs. The paired change was ${change} in throughput and ${tail} in p99 latency.`,
          [row('Vessel preview',b,q,'',true),row(baseline,a,p)])
      }),
      'Medians across 36 paired blocks per client count. The initial 12 pairs and the 24-pair repeat used 1,200,000 verified responses across both client counts. Higher throughput is better. Lower p99 means a shorter wait for the slowest requests. Small differences on a shared development machine can vary between runs.')
  ]
  return {version:framework.version,hash,cpu:study.cpu,chrome:study.chrome,node:study.node,next:study.versions.next,charts}
}
