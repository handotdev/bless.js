// The paper and the two Markdown reports consume the same numeric summaries.
// Only the display strings and bar widths enter the exported document.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { median, recordTables, tables } from '../delivery-summary.mjs'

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
  const {clicks,extended,eight,timing,pooled}=tables(rows)
  const main=read('delivery-main')
  const repeat=read('delivery-main-repeat')
  const writes=read('action-extended')
  const prior=read('delivery-100')
  const hash=main.reference.slice(0,7)
  const baseline='Main '+hash
  const {framework}=read('delivery-packages')
  for (const input of [main.candidate,repeat.candidate,study.sdk,writes.sdk,prior.candidate,
    read('action-traffic').sdk,read('action-eight').sdk]) assert.deepEqual(input,framework)
  const range=(numbers,d=0)=>fmt(Math.min(...numbers),d)+' to '+fmt(Math.max(...numbers),d)
  const visits=study.wire.length
  const count=study.http.reduce((sum,r)=>sum+r.n,0)
  const confirmed=writes.rounds.flat().flatMap(r=>r.traffic).reduce((sum,r)=>sum+r.n,0)
  function durations(label,summary,observations,measure) {
    const [,a,b,change,wins]=summary
    const samples=arm=>observations.filter(r=>r.arm===arm).sort((x,y)=>x.i-y.i).map(measure)
    const before=samples('previous'),after=samples('candidate')
    const mainWins=before.filter((v,i)=>v<after[i]).length+'/'+before.length
    return panel(label,
      `Lower is better. The median paired change was ${change}. Each preview run is compared with its neighbor before taking the median.`,
      [row('Vessel preview',b,wins,range(after,2),true),row(baseline,a,mainWins,range(before,2))])
  }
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
    chart('concurrent','Many saves at once',
      'Each writer has a separate shopping session. The server must return the right saved list after every change.',
      'Writes / sec','p95 in ms',
      [32,8,1].map(n=>{
        const block=extended.filter(r=>r[1]===n)
        const bytes=name=>numeric(block.find(r=>r[0]===name)[6])
        const detail=n===8 ?
          ` In a separate 12-pair repeat, action throughput changed by ${eight[0][3]} relative to the API. Actions were faster in ${eight[0][4]} pairs.` : ''
        return panel(n===1?'1 writer':n+' writers',
          `The page action returned fresh page and layout data (${bytes('Page action')} bytes per save). The JSON API returned just the saved list (${bytes('JSON API')} bytes).`+detail,
          block.map(([name,,rate,,p95])=>{
            const key={'Page action':'actions','JSON API':'api','Explicit redirect':'redirect'}[name]
            const rates=writes.rounds.map(round=>round.find(entry=>entry.name===key).traffic.find(t=>t.clients===n).perSecond)
            return row(name,rate,p95,range(rates),key==='actions')
          }))
      }),
      `Higher throughput is better. The chart shows the median and the range across all six blocks. The driver verified ${fmt(confirmed)} writes across six rounds with 1, 8 and 32 writers. Each writer alternated between saving and removing a record. A separate page read verified every final list. Each timing includes any redirect. The size counts decoded response bodies and excludes headers. No artificial latency was added.`),
    chart('edits','Waiting for a code change',
      'How long does it take to see an edit in Chrome? Compare a running dev server with starting one and clicking a button.',
      'Wait in ms','Pairs faster',
      [durations('After an edit',timing[2],main.edit,r=>median(r.samples.map(s=>s.elapsed))),
       durations('First click',timing[6],repeat.startup,r=>r.interactiveMs)],
      'The edit timer starts with a file save. It stops after the new heading appears in the page and Chrome has run two animation frame callbacks. That allows a paint between them. Search and button state must survive. Each of 12 pairs used the median of ten edits. First click uses 24 separate pairs from process start through a successful interaction. Both views use the same scale.'),
    chart('builds','Building 100 pages',
      'A fully interactive app with the same TypeScript source, React version and standalone host in both builds.',
      'Build in ms','Pairs faster',
      [durations('Clean',timing[0],main.build,r=>r.clean),
       durations('Unchanged',timing[1],main.build,r=>r.warm)],
      'Twelve pairs alternated which SDK ran first. The range below includes every run. Each clean build started without compiler output, executable or TypeScript build information. The unchanged build immediately followed. Both included CLI startup and packaging with a prepared runtime.'),
    chart('throughput','Serving an unchanged app',
      'The same interactive 100-page app under load. Both versions use Blood and four V8 workers.',
      'Pages / sec','p99 in ms',
      [32,1].map(n=>{
        const [, , ,a,b,change,wins]=pooled.find(r=>r[0]==='Main' && r[1]===n && r[2]==='requests/s')
        const [, , ,p,q,tail,,spread]=pooled.find(r=>r[0]==='Main' && r[1]===n && r[2]==='p99')
        return panel(n===1?'1 reader':'32 readers',
          `The table shows a median for each build. Comparing neighboring runs can reverse a small difference. The preview served more pages in ${wins} pairs. Median paired changes were ${change} for throughput and ${tail} for p99 latency. The middle half of the p99 changes ranged from ${spread}.`,
          [row('Vessel preview',b,q,'',true),row(baseline,a,p)])
      }),
      'Medians across 36 paired blocks per client count. The initial 12 pairs and the 24-pair repeat used 1,200,000 verified responses across both client counts. Higher throughput is better. Lower p99 means a shorter wait for the slowest requests. Small differences on a shared development machine can vary between runs.')
  ]
  return {version:framework.version,hash,cpu:study.cpu,chrome:study.chrome,node:study.node,next:study.versions.next,charts}
}
