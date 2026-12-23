// Keep the measured tables in the human report tied to raw release trials.
// Run the ordinary audit first. This step separately verifies release identity.
import assert from 'node:assert/strict'
import { readFileSync,writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from './fixture.mjs'
import { comparison } from './options.mjs'
import { spread,summarize } from './report.mjs'
import { sha } from './system.mjs'

const dir=join(root,'evidence/bench/alpha-1-r3-repeat')
const loadRun=label=>JSON.parse(readFileSync(join(root,'evidence/bench',label,'run.json'),'utf8'))
const read=name=>readFileSync(join(dir,name),'utf8')
const run=JSON.parse(read('run.json'))
assert.equal(run.status,'checked')
assert.ok(comparison(run.config))
assert.equal(run.audit.errors,0)
// Keep historical results tied to their own package inventories. Compare
// every unchanged runtime file with the checkout, and check the exact list
// of changed files between adjacent revisions before using prior hashes.
const previous=loadRun('alpha-1')
const watcher=loadRun('alpha-1-r2')
const firstPass=loadRun('alpha-1-r3')
function changed(from,to) {
  const files=new Set([...Object.keys(from.host.hashes),...Object.keys(to.host.hashes)])
  return [...files].filter(name=>name.startsWith('packages/blessjs/') &&
    from.host.hashes[name]!==to.host.hashes[name]).sort()
}
const revised=changed(previous,watcher)
assert.deepEqual(revised,['packages/blessjs/bin/bless.mjs','packages/blessjs/src/dev-outputs.mjs','packages/blessjs/src/dev.mjs'])
const startup=changed(watcher,run)
assert.deepEqual(startup,['packages/blessjs/src/serve.mjs'])
assert.deepEqual(changed(firstPass,run),[])
const watcherInventory='evidence/clean/before-interrupt.json'
const verifyIdentity=(trial,source='artifacts/manifest.json')=>{
  const prior=source!=='artifacts/manifest.json'
  const manifest=JSON.parse(readFileSync(join(root,source),'utf8'))
  assert.equal(trial.host.hashes['artifacts/manifest.json'],sha(join(root,source)))
  for (const pkg of [manifest.framework,manifest.generator])
    assert.equal(trial.host.hashes['artifacts/'+pkg.file],pkg.sha256,'Recorded artifact differs · '+pkg.file)
  for (const [name,digest] of Object.entries(trial.host.hashes)) {
    // An older package has its own inventory. Its recorded tarball hashes
    // were checked above, before validating the corresponding source graph.
    if(prior && name.startsWith('artifacts/')) continue
    if(prior && startup.includes(name)) {
      assert.equal(digest,watcher.host.hashes[name],name)
      continue
    }
    if(prior && source!==watcherInventory && revised.includes(name)) {
      assert.equal(digest,previous.host.hashes[name],name)
      continue
    }
    if (/^(artifacts\/|packages\/blessjs\/|package-lock\.json|bench\/(shared\/|next\/|bless\/|fixture\.mjs|http\.mjs|browser\.mjs|run\.mjs))/.test(name))
      assert.equal(sha(join(root,name)),digest,'Release code changed since the benchmark · '+name)
  }
}
verifyIdentity(run)
verifyIdentity(firstPass)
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
const repeat=loadRun('native-r3')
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
const probe=loadRun('hop-r3')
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
// Keep all four revisions and the first timing run, including reversals.
const old=loadRun('release-final'),oldNative=loadRun('native-final'),oldProbe=loadRun('hop-final')
const previousNative=loadRun('native-a1'),previousProbe=loadRun('hop-a1')
const watcherNative=loadRun('native-r2'),watcherProbe=loadRun('hop-r2')
for(const trial of [watcher,watcherNative,watcherProbe]) verifyIdentity(trial,watcherInventory)
for(const trial of [old,oldNative,oldProbe]) verifyIdentity(trial,'evidence/clean/pre-greeting.json')
for(const trial of [previous,previousNative,previousProbe]) verifyIdentity(trial,'evidence/clean/distribution.json')
for (const earlier of [oldProbe,previousProbe,watcherProbe]) {
  assert.deepEqual(probe.fixture,earlier.fixture)
  assert.deepEqual(probe.sources,earlier.sources)
  assert.equal(earlier.audit.timedJoins,probe.audit.timedJoins)
}
for (const [a,b] of [[run,old],[repeat,oldNative],[run,previous],[repeat,previousNative],
  [run,watcher],[repeat,watcherNative],[run,firstPass]]) {
  assert.deepEqual(a.fixtures,b.fixtures)
  for (const key of ['trials','samples','warmup','workloads','engines','concurrency']) assert.deepEqual(a.config[key],b.config[key])
  assert.equal(b.status,'checked')
  assert.equal(b.audit.errors,0)
  assert.equal(a.audit.requests,b.audit.requests)
}
const prior=summarize(old)
const byEngine=(summary,engine,key,concurrency)=>summary.http.find(row=>
  row.engine===engine&&row.workload===key&&row.concurrency===concurrency).ttfb.p95.median
const prevFocused=summarize(oldNative),nowFocused=summarize(repeat)
const verdict=ok=>ok?'Met':'Missed'
const goalRows=[]
const bloodDev=dev('blood'),nextDev=dev('next')
const fasterHTML=bloodDev.verified.median<nextDev.verified.median
const fasterClick=bloodDev.interactive.median<nextDev.interactive.median
goalRows.push(['Earlier cold HTML and interaction',verdict(fasterHTML&&fasterClick),
  ms(bloodDev.verified.median)+' to HTML, '+ms(bloodDev.interactive.median)+' to interaction'])
goalRows.push(['Median save below 100 ms',verdict(bloodDev.edit.median<100),
  ms(bloodDev.edit.median)+' on Blood, '+ms(nextDev.edit.median)+' on Next.js'])
const cleanRatio=build('blood',true)/build('next',true)
goalRows.push(['At most half the clean build time',verdict(cleanRatio<=0.5),
  (100*cleanRatio).toFixed(1)+'% of Next.js time, with type checks'])
const clients=[1,32]
const ssrRatios=clients.map(c=>byEngine(data,'blood','ssr',c)/byEngine(data,'next','ssr',c))
const completed=clients.every(c=>http('blood','ssr',c).complete.p95.median<=http('next','ssr',c).complete.p95.median)
goalRows.push(['20% lower fresh HTML p95, no slower finish',verdict(completed&&ssrRatios.every(r=>r<=0.8)),
  ssrRatios.map(r=>pct(r,1)).join(' / ')+' first byte, '+(completed?'both finish targets met':'completion target missed')])
const overhead=s=>clients.map(c=>byEngine(s,'blood','ssr',c)/byEngine(s,'node','ssr',c))
const bestStatic=clients.some(c=>byEngine(nowFocused,'blood','static',c)<byEngine(nowFocused,'node','static',c))
const nativeTarget=[...overhead(data),...overhead(nowFocused)].every(r=>r<1.05)&&bestStatic
const nativeVerdict=nativeTarget?'Met':bestStatic&&overhead(nowFocused).every(r=>r<1.05)?'Mixed':'Missed'
goalRows.push(['Native SSR below 5% extra and a workload benefit',nativeVerdict,
  overhead(data).map(r=>pct(r,1)).join(' / ')+' in five rounds, '+overhead(nowFocused).map(r=>pct(r,1)).join(' / ')+' in 16, '+(bestStatic?'static benefit observed':'no static benefit')])
const slugs=['blue-hour','index']
const wins=key=>slugs.filter(path=>browser('blood',path)[key].median<browser('next',path)[key].median).length
const results=['js','exclusive','navigation'].map(wins)
goalRows.push(['Fewer initial and page-specific JS bytes, quicker navigation',
  results.every(n=>n===2)?'Met':results.some(Boolean)?'Mixed':'Missed',
  results[0]+'/2 initial, '+results[1]+'/2 page-specific, '+results[2]+'/2 navigation medians'])
const replication=[],power=[]
const initial=summarize(firstPass)
function replicate(title,row,fn,digits=2) {
  const format=s=>row.engines.map(engine=>fn(s,engine).toFixed(digits)).join(' / ')
  replication.push([title,...row.results.map(format)])
  if(row===three) power.push([title,format(initial),format(data)])
}
const three={results:[prior,summarize(previous),summarize(watcher),data],engines}
const duo={results:[prevFocused,summarize(previousNative),summarize(watcherNative),nowFocused],engines:['blood','node']}
replicate('Dev interactive · ms',three,(d,e)=>d.dev.find(r=>r.engine===e).interactive.median)
replicate('Edit · ms',three,(d,e)=>d.dev.find(r=>r.engine===e).edit.median)
replicate('Clean · s',three,(d,e)=>d.build.find(r=>r.engine===(e==='next'?'next':'bless')&&r.cold).ms.median/1000,3)
for(const c of [1,32]) replicate('SSR · '+c,three,(d,e)=>byEngine(d,e,'ssr',c),3)
for(const w of ['ssr','static']) for(const c of [1,32]) replicate('16 rounds · '+w+' · '+c,duo,(d,e)=>byEngine(d,e,w,c),3)
// The paired collector audits package bytes, schedule and the raw clocks.
// An editor save can trigger more than one compilation. Keep every event,
// check the browser sample counts separately, and show both denominators.
const change=value=>(value>0?'+':'')+value.toFixed(2)
function pairedEdits(label,tag='') {
  const pairs=loadRun(label)
  assert.ok(pairs.passed)
  assert.equal(pairs.audit.saves,320)
  const counts=new Map()
  for (const row of pairs.rows) {
    assert.equal(row.editsMs.length,pairs.config.saves)
    const events=[...row.log.matchAll(/Updated in (\d+) ms/g)]
    assert.ok(events.length>=row.editsMs.length,'Missing compiler observation in '+label)
    if(label==='edit-pairs') assert.equal(events.length,row.editsMs.length)
    const key=row.engine+'/'+row.side
    counts.set(key,(counts.get(key)??0)+events.length)
  }
  return pairs.audit.summary.map(({engine,previous,release,pairedMs,lower,rebuild})=>{
    assert.equal(previous.n,80)
    assert.equal(release.n,80)
    assert.equal(pairedMs.n,16)
    const beforeAfter=(a,b)=>a.median.toFixed(2)+' → '+b.median.toFixed(2)
    assert.equal(rebuild.previous.n,counts.get(engine+'/previous'))
    assert.equal(rebuild.release.n,counts.get(engine+'/release'))
    return [(engine==='blood'?'Blood':'Direct Node')+tag,beforeAfter(previous,release),
      change(pairedMs.median),change(pairedMs.min)+' to '+change(pairedMs.max),lower+'/'+pairedMs.n,
      rebuild.previous.n+' → '+rebuild.release.n,beforeAfter(rebuild.previous,rebuild.release)]
  })
}
const editHeaders=['Engine','Repaint','Paired change','Paired range','Faster pairs','CLI updates','ms per update']
const activity=[['First pass',firstPass],['Repeat',run],['16 rounds',repeat]].map(([name,trial])=>{
  const values=trial.http.map(r=>r.hostBusyPercentIncludingWarmup)
  assert.ok(values.every(x=>Number.isFinite(x)&&x>=0&&x<=100))
  const {min,median,max}=spread(values)
  return [name,String(values.length),...[min,median,max].map(x=>x.toFixed(1)+'%'),
    String(values.filter(x=>x>80).length)]
})
const parts={
  goals:parse([['Hypothesis','Result','Evidence'],['---','---','---'],...goalRows]),
  replication:table(['Measurement','First collection','Before root edits','Root watcher','Startup fix'],replication),
  power:table(['Measurement','First pass','Repeat with power samples'],power),
  edits:table(editHeaders,pairedEdits('edit-pairs')),
  startupEdits:table(editHeaders,[...pairedEdits('startup-edits',' · first'),...pairedEdits('startup-edits-repeat',' · repeat')]),
  activity:table(['Collection','Blocks','Min busy','Median','Max busy','Above 80%'],activity),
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
const rowCount=Object.values(parts).reduce((total,part)=>total+part.split('\n').length-2,0)
console.log('Checked release identities, matching fixtures and '+rowCount+' rows across four revisions, a repeat with power observations, socket probes and paired edits.')
