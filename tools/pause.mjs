// Run a second, explicitly instrumented copy of the mixed workload. Keep the
// release collector unchanged. Both installers and all application bytes are
// identical. Only the server processes receive a diagnostic Node preload.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { digest, json, root, text } from '../tests/support.mjs'
import { round, stats } from '../bench/http.mjs'

const [label='renderer-pause',mode='audit']=process.argv.slice(2)
assert.match(label,/^[a-z0-9-]+$/)
assert.ok(['calibrate','audit','collect'].includes(mode))
const out=join(root,'evidence/soak',label)
const calibration=mode==='audit'?json(join(out,'run.json')).calibration:mode==='calibrate'
assert.equal(typeof calibration,'boolean')
const operation=calibration?'calibrate':'collect'
const seconds=calibration?12:600
const summary=join(out,'pause.json')
const observer='tools/pause-watch.mjs'
const source='tools/soak.mjs'
const changes=[
  ['const scratch =', "const preload='--import='+new URL('../tools/pause-watch.mjs',import.meta.url).href\nconst scratch ="],
  ['{...env,BLESS_SHOP_DB:',"{...env,NODE_OPTIONS:preload,BLESS_PROBE_CALIBRATE:'"+(calibration?'yes':'no')+"',BLESS_PROBE_ENGINE:engine,BLESS_PROBE_FILE:join(dir,engine+'-events.json.gz'),BLESS_SHOP_DB:"],
  ['const start = performance.now()',`const start = performance.now()
    data.zero = Number(process.hrtime.bigint())/1e6`],
  ['data.rawSHA256=digest(file)',`data.rawSHA256=digest(file)
    data.timeline=digest(join(dir,engine+'-events.json.gz'))`],
  ["script:digest('tools/soak.mjs')","script:digest(new URL(import.meta.url)), observer:digest('tools/pause-watch.mjs'),calibration:"+calibration],
  ["command:'node tools/soak.mjs '+process.argv.slice(2).join(' ')","command:'node tools/pause.mjs '+values.label+' "+operation+"'"]
]
let driver=text(source)
for(const [from,to] of changes) {
  assert.equal(driver.split(from).length,2,from)
  driver=driver.replace(from,to)
}
const sources=Object.fromEntries([source,observer,'tools/pause.mjs','packages/blessjs/src/trace.mjs']
  .map(path=>[path,digest(path)]))
const expected=createHash('sha256').update(driver).digest('hex')
function collect(){
  mkdirSync('.work',{recursive:true})
  assert.ok(!existsSync(out),'Choose a new label')
  // A sibling of tools/ preserves the original relative imports.
  const path=join(root,'.work','pause-'+process.pid+'.mjs')
  writeFileSync(path,driver,{flag:'wx'})
  try {
    execFileSync(process.execPath,[path,'--label='+label,'--seconds='+seconds,'--profile'],{
      cwd:root,timeout:(seconds*2+120)*1000,stdio:'inherit'
    })
  } finally {unlinkSync(path)}
}
const read=(name,hash)=>{
  const path=join(out,name+'.json.gz')
  assert.equal(digest(path),hash)
  return JSON.parse(gunzipSync(readFileSync(path)))
}
const kinds=['gaps','gc','stat','write','rename']
const measures='Times in ms relative to the client start. Gaps are full periods between 10 ms timer calls when the total exceeded 30 ms. Overlap is temporal only.'
function analyze(trial,engine){
  const data=trial.results[engine]
  assert.equal(data.status,'passed')
  assert.deepEqual(data.failures,[])
  assert.equal(data.cancelled,Math.ceil(data.batches/50))
  assert.ok(data.elapsedSeconds>=seconds)
  const events=read(engine+'-events',data.timeline)
  assert.equal(events.injected,calibration)
  assert.equal(events.role,engine==='node'?'bless.mjs':'renderer.mjs')
  assert.equal(events.engine,engine)
  assert.ok(data.afterIdle.processes.some(row=>row[0]===events.pid))
  assert.ok(data.measurements.every(m=>m.processes.some(row=>row[0]===events.pid)))
  assert.equal(events.period,10)
  assert.equal(events.threshold,30)
  assert.ok(events.zero<data.zero)
  const raw=read(engine,data.rawSHA256)
  assert.equal(raw.length,data.checked)
  assert.equal(raw.length,8*data.batches)
  const ids=new Set()
  for (const [i,k,elapsed,status,size,cache,at,handler,ingress] of raw) {
    ids.add(i*8+k)
    assert.ok(Number.isInteger(i)&&i>=0&&i<data.batches&&Number.isInteger(k)&&k>=0&&k<8)
    assert.ok(elapsed>0&&size>0&&at>=0&&at<data.elapsedSeconds*1000)
    assert.equal(status,k===7?404:200)
    if (k===0) assert.equal(cache,'miss')
    if (k===2) assert.equal(cache,'bypass')
    if (k!==6) assert.ok(Number.isFinite(handler)&&handler>=0)
    if (engine==='node') assert.equal(ingress,null)
    else if(k!==6) assert.ok(Number.isFinite(ingress)&&ingress>=0)
  }
  assert.equal(ids.size,raw.length)
  assert.deepEqual(data.completionMs,stats(raw.map(r=>r[2])))
  assert.deepEqual(data.profile.slowest,raw.reduce((a,b)=>a[2]>b[2]?a:b))
  const phase=i=>stats(raw.map(r=>r[i]).filter(n=>n!==null))
  assert.deepEqual(phase(7),data.profile.handler)
  assert.deepEqual(phase(8),data.profile.ingress)
  const grouped={}
  for (const key of kinds) {
    assert.ok(events[key].every(e=>e.every(Number.isFinite)&&e[1]>=0))
    grouped[key]=events[key].map(([at,d,...rest])=>[round(at+events.zero-data.zero),d,...rest])
      .filter(([at,d])=>at+d>=0&&at<data.elapsedSeconds*1000)
    if (key==='gaps') assert.ok(grouped[key].every(r=>r[1]>=30))
    if (key==='gc') assert.ok(grouped[key].length>0)
    if (['stat','write','rename'].includes(key)) assert.ok(grouped[key].length>data.batches*0.8)
  }
  const slow=raw.filter(r=>r[2]>100)
  assert.equal(slow.length,data.profile.slowBodies)
  const overlap=(row,[at,d])=>Math.max(0,Math.min(row[6]+row[2],at+d)-Math.max(row[6],at))
  const eventsFor=rows=>Object.fromEntries(kinds.map(k=>[k,grouped[k].filter(s=>rows.some(r=>overlap(r,s)>0))]))
  const peak=entries=>entries.length?entries.reduce((a,b)=>a[1]>b[1]?a:b):null
  const batches=new Set([data.profile.slowest[0],...slow.map(r=>r[0])])
  const outliers=Array.from(batches,batch=>{
    const rows=raw.filter(r=>r[0]===batch)
    const longest=rows.reduce((a,b)=>a[2]>b[2]?a:b)
    const spans=eventsFor(rows)
    const longestOverlap=Object.fromEntries(kinds.map(k=>[k,round(Math.max(0,...spans[k].map(s=>overlap(longest,s))))]))
    return {batch,late:rows.filter(r=>r[2]>100).length,kind:data.cases[longest[1]],
      at:longest[6],elapsed:longest[2],handler:longest[7],ingress:longest[8],longestOverlap,spans}
  })
  const clocks=Object.fromEntries(kinds.map(k=>[k,{durations:stats(grouped[k].map(r=>r[1])),
    longest:peak(grouped[k]),over30:grouped[k].filter(r=>r[1]>30).length}]))
  if(calibration){
    assert.ok(clocks.write.durations.max>=200 && clocks.gaps.durations.max>=200)
    assert.ok(outliers.some(r=>r.late>0 && r.longestOverlap.write>70 && r.longestOverlap.gaps>70))
  }
  return {responses:data.checked,cancellations:data.cancelled,slow:slow.length,completion:data.completionMs,clocks,outliers}
}
if(calibration) console.log('Calibration only · injected a 210 ms pause inside one write per renderer')
if(mode!=='audit') collect()
const trial=json(join(out,'run.json'))
assert.ok(trial.passed)
assert.equal(trial.seconds,seconds)
assert.equal(trial.command,'node tools/pause.mjs '+label+' '+operation)
assert.equal(trial.script,expected)
assert.equal(trial.observer,sources[observer])
assert.deepEqual(trial.engines,['blood','node'])
const beforeStop=label==='renderer-pause' || label==='pause-calibration'
if (beforeStop) {
  assert.equal(mode,'audit')
  // The original audit at 3646fb1 is pinned independently of the current
  // launcher. The observer, instrumented driver and trace hashes still match.
  sources['tools/pause.mjs']='da139a5efe6ffc879cf02635e849e77ee86e8d9fa015d2f260e96a16a9bce3d4'
}
const manifest=json(beforeStop?'evidence/clean/before-interrupt.json':'artifacts/manifest.json')
for (const pkg of [manifest.framework,manifest.generator])
  assert.equal(trial.host.hashes['artifacts/'+pkg.file],pkg.sha256)
assert.equal(trial.runtime,manifest.framework.sha256)
const result={calibration,measures,sources}
for (const engine of trial.engines){
  const row=result[engine]=analyze(trial,engine)
  const format=key=>row.clocks[key].durations?.max??0
  console.log(engine,row.responses,'checked,',row.slow,'over 100 ms · max callback, GC, write, rename',
    ...['gaps','gc','write','rename'].map(format))
}
if(mode==='audit') assert.deepEqual(result,json(summary))
else writeFileSync(summary,JSON.stringify(result,null,2)+'\n')
