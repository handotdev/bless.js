// Keep the measured tables in the human report tied to raw release trials.
// Run the ordinary audit first. This step separately verifies release identity.
import assert from 'node:assert/strict'
import { readFileSync,writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from './fixture.mjs'
import { comparison } from './options.mjs'
import { spread,summarize } from './report.mjs'
import { sha } from './system.mjs'

const dir=join(root,'evidence/bench/release-final')
const read=name=>readFileSync(join(dir,name),'utf8')
const run=JSON.parse(read('run.json'))
assert.equal(run.status,'checked')
assert.ok(comparison(run.config))
assert.equal(run.audit.errors,0)
const verifyIdentity=trial=>{
  const manifest=JSON.parse(readFileSync(join(root,'artifacts/manifest.json'),'utf8'))
  for (const pkg of [manifest.framework,manifest.generator])
    assert.equal(trial.host.hashes['artifacts/'+pkg.file],pkg.sha256,'Recorded artifact differs · '+pkg.file)
  for (const [name,digest] of Object.entries(trial.host.hashes)) {
    if (/^(artifacts\/|packages\/blessjs\/|package-lock\.json|bench\/(shared\/|next\/|bless\/|fixture\.mjs|http\.mjs|browser\.mjs|run\.mjs))/.test(name))
      assert.equal(sha(join(root,name)),digest,'Release code changed since the benchmark · '+name)
  }
}
verifyIdentity(run)
const data=summarize(run)
assert.deepEqual(data,JSON.parse(read('summary.json')))
const n=x=>x.toLocaleString('en-US')
const ms=x=>x.toFixed(2)+' ms'
const parse=rows=>rows.map(row=>'| '+row.join(' | ')+' |').join('\n')
function table(head,rows) {
  return parse([head,head.map((_,i)=>i?'---:':'---'),...rows])
}
const pct=(x,y)=>{
  const v=100*(x/y-1)
  return (v>0?'+':'')+v.toFixed(1)+'%'
}
const engines=['blood','node','next']
const dev=e=>data.dev.find(r=>r.engine===e)
const build=(e,cold)=>data.build.find(r=>r.engine===(e==='next'?'next':'bless')&&r.cold===cold).ms.median
const browser=(e,slug='blue-hour')=>data.browser.find(r=>r.engine===e&&r.slug===slug)
const http=(e,key,c)=>data.http.find(r=>r.engine===e&&r.workload===key&&r.concurrency===c)
const metrics=[]
const metric=(title,fn,format)=>metrics.push([title,...engines.map(e=>format(fn(e)))])
metric('Cold dev to checked HTML',e=>dev(e).verified.median,ms)
metric('Cold dev to a working button',e=>dev(e).interactive.median,ms)
metric('Stateful save to repaint',e=>dev(e).edit.median,ms)
for(const cold of [true,false]) metric(cold?'100 pages, clean build':'Unchanged rebuild',e=>build(e,cold),v=>(v/1000).toFixed(3)+' s')
for(const c of [1,32]) for(const [name,key] of [['first byte','ttfb'],['complete','complete']])
  metric('Fresh HTML p95, '+name+' · '+c+(c===1?' client':' clients'),e=>http(e,'ssr',c)[key].p95.median,v=>v.toFixed(3)+' ms')
for(const [name,key] of [['External JS','js'],['Page-specific JS','exclusive'],['Route index','index'],['All captured initial resources','total']])
  metric(name+' · gzip',e=>browser(e)[key].median,v=>n(v)+' B')
metric('Blue Hour to home, all resources · gzip',e=>browser(e).navTotal.median,v=>n(v)+' B')
metric('Home to Blue Hour, all resources · gzip',e=>browser(e,'index').navTotal.median,v=>n(v)+' B')
metric('Direct visit to Blue Hour, usable',e=>browser(e).interactive.median,ms)
metric('Direct visit to home, usable',e=>browser(e,'index').interactive.median,ms)
metric('Blue Hour to home, usable',e=>browser(e).navigation.median,ms)
metric('Home to Blue Hour, usable',e=>browser(e,'index').navigation.median,ms)
const byCell=(e,w,c)=>run.http.filter(r=>r.engine===e&&r.workload===w&&r.concurrency===c).sort((a,b)=>a.index-b.index)
const server=[]
for (const w of ['ssr','json','static','wave','hit','miss']) for(const c of [1,32]) {
  const a=http('blood',w,c),b=http('node',w,c),d=http('next',w,c)
  const [blood,node]=[byCell('blood',w,c),byCell('node',w,c)]
  const lower=blood.filter((r,i)=>r.ttfb.p95<node[i].ttfb.p95).length
  const cpu=rows=>spread(rows.map(r=>1000*r.cost.cpuMs/r.count)).median.toFixed(1)
  const diff=metric=>pct(a[metric].p95.median,b[metric].p95.median)
  server.push([w+' · '+c,...[a,b,d].map(r=>r.ttfb.p95.median.toFixed(3)),diff('ttfb'),diff('complete'),
    lower+'/'+blood.length,cpu(blood)+' / '+cpu(node)])
}
const phases=[]
for(const c of [1,32]) {
  const h=http('blood','ssr',c)
  phases.push([String(c),...['routing','ingress','modules','load','render','handler'].map(key=>
    [h.phases[key].p50.median,h.phases[key].p95.median].map(v=>(1000*v).toFixed(0)).join(' / '))])
}
// The headline uses a ratio of medians. A paired comparison and a leave-one-
// round-out range expose rankings driven by just one noisy trial.
const sensitivity=[]
for (const key of ['ttfb','complete']) for (const c of [1,32]) for (const control of ['node','next']) {
  const primary=byCell('blood','ssr',c), baseline=byCell(control,'ssr',c)
  assert.deepEqual(primary.map(r=>r.index),baseline.map(r=>r.index))
  const median=(rows,drop)=>spread(rows.filter(r=>r.index!==drop).map(r=>r[key].p95)).median
  const ratio=drop=>median(primary,drop)/median(baseline,drop)
  const paired=spread(primary.map((row,i)=>row[key].p95/baseline[i][key].p95))
  const partial=spread(primary.map(row=>ratio(row.index)))
  sensitivity.push([key==='ttfb'?'First byte':'Complete',c,control==='node'?'Node':'Next',
    pct(ratio(),1),pct(paired.median,1),pct(ratio(primary.at(-1).index),1),
    pct(partial.min,1)+' to '+pct(partial.max,1)])
}
const repeat=JSON.parse(readFileSync(join(root,'evidence/bench/native-final/run.json'),'utf8'))
assert.equal(repeat.status,'checked')
assert.equal(repeat.audit.errors,0)
assert.equal(repeat.audit.requests,1280000)
assert.equal(repeat.config.trials,16)
assert.deepEqual(run.fixtures.bless,repeat.fixtures.bless)
verifyIdentity(repeat)
const native=[]
for(const w of ['ssr','static']) for(const c of [1,32]) {
  const blocks=engine=>repeat.http.filter(row=>row.engine===engine&&row.workload===w&&row.concurrency===c).sort((a,b)=>a.index-b.index)
  const blood=blocks('blood'),node=blocks('node')
  assert.equal(blood.length,repeat.config.trials)
  assert.deepEqual(blood.map(r=>r.index),node.map(r=>r.index))
  const med=(rows,key)=>spread(rows.map(r=>r[key].p95)).median
  const ratio=key=>pct(med(blood,key),med(node,key))
  const pairs=blood.map((r,i)=>r.ttfb.p95/node[i].ttfb.p95)
  const cpu=rows=>spread(rows.map(r=>1000*r.cost.cpuMs/r.count)).median.toFixed(1)
  native.push([w+' · '+c,med(blood,'ttfb').toFixed(3),med(node,'ttfb').toFixed(3),ratio('ttfb'),
    pct(spread(pairs).median,1),ratio('complete'),pairs.filter(v=>v<1).length+'/'+pairs.length,cpu(blood)+' / '+cpu(node)])
}
const probe=JSON.parse(readFileSync(join(root,'evidence/bench/hop-final/run.json'),'utf8'))
assert.ok(probe.passed)
assert.equal(probe.audit.checked,131072)
assert.equal(probe.audit.timedJoins,65536)
assert.equal(probe.binary.stock,sha(join(root,'packages/blessjs/bin/bless-darwin-arm64')))
assert.deepEqual(probe.fixture,run.fixtures.bless)
verifyIdentity(probe)
for (const [path,hash] of Object.entries(probe.sources)) assert.equal(sha(join(root,path)),hash,path)
const hops=probe.audit.summary.map(({concurrency,phases})=>[
  String(concurrency),...['route','dispatchToNode','nodeToEnd','endToNative','replyCheck','socketWrite','dispatchToWrite']
    .map(stage=>['p50','p95'].map(q=>phases[stage][q].median.toFixed(2)).join(' / '))
])
const parts={
  headline:table(['Measurement','Blood','Direct Node','Next.js'],metrics),
  server:table(['Work · clients','Blood','Node','Next','Δ first','Δ end','Lower p95','CPU µs B / N'],server),
  sensitivity:table(['Fresh SSR p95','Clients','Control','All five','Paired','First four','Drop any one'],sensitivity),
  native:table(['Work · clients','Blood','Node','Δ first','Δ paired','Δ end','Lower p95','CPU µs B / N'],native),
  hops:table(['Clients','Route','Into Node','Node to end','Back to Blood','Check reply','Browser socket','Dispatch to first send'],hops),
  phases:table(['Clients','Route','Ingress','Setup','Load','Render','Handler'],phases)
}
const path=join(root,'BENCHMARKS.md')
let document=readFileSync(path,'utf8')
for (const [key,contents] of Object.entries(parts)) {
  const open='<!-- '+key+' -->',close='<!-- /'+key+' -->'
  const [before,rest]=document.split(open)
  assert.ok(rest&&rest.includes(close),'Missing measured section '+key)
  const [existing,after]=rest.split(close)
  if (!process.argv.includes('--write')) assert.equal(existing.trim(),contents,'Stale table · '+key)
  document=before+open+'\n'+contents+'\n'+close+after
}
if (process.argv.includes('--write')) writeFileSync(path,document)
console.log('Checked both package identities, matching fixtures and '+(metrics.length+server.length+phases.length+sensitivity.length+native.length+hops.length)+' measured rows against the release runs and private socket probe.')
