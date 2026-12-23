// Recompute window, endpoint and aggregate figures from the raw samples.
import assert from 'node:assert/strict'
import { readFileSync,writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { join } from 'node:path'
import { json,digest } from '../tests/support.mjs'

const base='evidence/soak'
const tables={traffic:[],outliers:[],phase:[],batch:[],startupBatch:[],disk:[],retention:[]}
const fmt=n=>n.toFixed(2)
const count=n=>n.toLocaleString('en-US')
const row=(table,...values)=>tables[table].push('| '+values.join(' | ')+' |')
const names={alpha:'Early',release:'Candidate','release-final':'Review','alpha-1':'Profiled','alpha-1-r2':'Root watcher','alpha-1-r3':'Startup fix'}
const titles={'edit-baseline':'Before','edit-pruned':'With reference counting','edit-release':'Prior candidate',
  'edit-long':'Longer candidate','edit-undo':'Exact undo and redo','edit-final':'Unique revisions','edit-retained':'After collection',
  'edit-r2-undo':'Root watcher · undo','edit-r2-repeat':'Root watcher · collected',
  'edit-r3-undo':'Startup fix · undo','edit-r3-repeat':'Startup fix · collected'}
const firstSampler='8121dfcfa92e6ead832b6aa993a389b221299c857e060619f6db8f0df44d0520'
function stats(values) {
  const data=values.slice().sort((a,b)=>a-b)
  const n=data.length
  assert.ok(n>0 && data.every(v=>Number.isFinite(v)&&v>=0))
  const at=p=>data[Math.ceil(n*p/100)-1]
  return {n,min:data[0],p50:at(50),p95:at(95),p99:at(99),max:data[n-1],weakP95:n<200,weakP99:n<1000}
}
function processes(row) {
  const total=i=>row.processes.reduce((n,s)=>n+s[i],0)
  assert.ok(Math.abs(total(1)-row.cpuMs)<0.0001)
  assert.ok(Math.abs(total(2)/1048576-row.rssMiB)<0.0001)
  assert.equal(total(3),row.fds)
  return row.processes.map(p=>p[0]).sort((a,b)=>a-b)
}
function summary(rows) {
  const middle=fn=>stats(rows.map(fn)).p50
  return {rssMiB:middle(m=>m.rssMiB),fds:middle(m=>m.fds),p95Ms:middle(m=>m.complete.p95)}
}
function soak(label) {
  const dir=join(base,label)
  const details=[]
  const report=json(join(dir,'run.json'))
  assert.ok(report.passed)
  assert.deepEqual(report.engines,['blood','node'])
  if (label==='release') assert.equal(report.runtime,json('evidence/clean/candidate-cold.json').archives.blessjs)
  if (label==='release-final') assert.equal(report.runtime,json('evidence/clean/pre-greeting.json').framework.sha256)
  const profile=['alpha-1','alpha-1-r2','alpha-1-r3'].includes(label)
  if (profile) {
    const inventories={'alpha-1':'evidence/clean/distribution.json','alpha-1-r2':'evidence/clean/before-interrupt.json',
      'alpha-1-r3':'artifacts/manifest.json'}
    const {framework,generator}=json(inventories[label])
    assert.equal(report.runtime,framework.sha256)
    assert.equal(report.script,digest('tools/soak.mjs'))
    assert.equal(report.seconds,600)
    for(const item of [framework,generator]) assert.equal(report.host.hashes['artifacts/'+item.file],item.sha256)
  }
  for(const engine of report.engines) {
    const r=report.results[engine]
    assert.equal(r.status,'passed')
    assert.deepEqual(r.failures,[])
    const file=join(dir,engine+'.json.gz')
    assert.equal(digest(file),r.rawSHA256)
    const rows=JSON.parse(gunzipSync(readFileSync(file)))
    assert.equal(rows.length,r.checked)
    assert.equal(r.batches*8,r.checked)
    assert.equal(r.cancelled,Math.ceil(r.batches/50))
    assert.ok(r.elapsedSeconds>=report.seconds)
    const cases=r.cases.map(()=>[])
    const seen=new Set()
    for (const [batch,kind,elapsed,status,bytes,cache] of rows) {
      assert.ok(Number.isInteger(batch)&&batch>=0&&batch<r.batches)
      assert.ok(Number.isInteger(kind)&&kind>=0&&kind<8)
      seen.add(batch*8+kind)
      assert.ok(bytes>0)
      assert.equal(status,kind===7?404:200)
      if (kind===0) assert.equal(cache,'miss')
      if (kind===2) assert.equal(cache,'bypass')
      cases[kind].push(elapsed)
    }
    assert.equal(seen.size,rows.length)
    assert.deepEqual(r.caseMs,cases.map((times,k)=>({name:r.cases[k],...stats(times)})))
    assert.deepEqual(r.completionMs,stats(rows.map(row=>row[2])))
    if(profile){
      for(const row of rows) {
        assert.equal(row.length,9)
        assert.ok(Number.isFinite(row[6]) && row[6]>=0 && row[6]<r.elapsedSeconds*1000)
        for(const value of row.slice(7)) if(value!==null) assert.ok(Number.isFinite(value) && value>=0)
      }
      const phase=i=>rows.map(row=>row[i]).filter(v=>v!==null)
      assert.ok(phase(7).length>=r.batches*6)
      if(engine==='blood') assert.ok(phase(8).length>=r.batches*6)
      else assert.equal(phase(8).length,0)
      assert.deepEqual(r.profile,{
        handler:stats(phase(7)),ingress:phase(8).length?stats(phase(8)):null,
        slowBodies:rows.filter(row=>row[2]>100).length,
        slowest:rows.reduce((a,b)=>a[2]>b[2]?a:b)
      })
      for(const [offset,gap] of r.clientGaps) assert.ok(gap>=40 && offset>=gap && offset<=r.elapsedSeconds*1000)
    }
    const ids=processes(r.afterIdle)
    assert.equal(ids.length,engine==='blood'?3:1)
    let previous=0,offset=0
    for(const m of r.measurements) {
      assert.ok(m.seconds>previous)
      previous=m.seconds
      assert.deepEqual(processes(m),ids)
      assert.deepEqual(m.complete,stats(rows.slice(offset,offset+m.responses).map(row=>row[2])))
      offset+=m.responses
    }
    assert.equal(offset,rows.length)
    const windows=r.measurements.filter(m=>m.responses>=400)
    const n=Math.max(1,Math.min(6,Math.floor(windows.length/3)))
    assert.deepEqual(r.drift,{windows:n,first:summary(windows.slice(0,n)),last:summary(windows.slice(-n)),
      peakMiB:Math.max(...r.measurements.map(m=>m.rssMiB)),maxFds:Math.max(...r.measurements.map(m=>m.fds))})
    const {first,last,peakMiB}=r.drift
    const title=engine==='blood'?'Blood':'Node'
    const link=names[label]+' · ['+title+']('+label+'/'+engine+'.json.gz)'
    row('traffic',link,count(r.checked),r.cancelled,r.failures.length,fmt(first.rssMiB)+' → '+fmt(last.rssMiB),
      fmt(peakMiB),last.fds+' → '+r.afterIdle.fds,fmt(first.p95Ms)+' → '+fmt(last.p95Ms))
    if(label==='release-final'||profile){
      const slow=rows.filter(r=>r[2]>100)
      const worst=rows.reduce((a,b)=>a[2]>b[2]?a:b)
      const batch=rows.filter(r=>r[0]===worst[0])
      assert.equal(batch.length,8)
      if(label==='alpha-1-r2'||label==='alpha-1-r3') {
        const phase=x=>x===null?'—':x.toFixed(3)
        for(const [,index,elapsed,,,,,handler,ingress] of batch) {
          const name=r.cases[index]
          if(engine==='blood') details[index]=[name,phase(elapsed),phase(ingress),phase(handler)]
          else {
            assert.equal(details[index][0],name)
            details[index].push(phase(elapsed),phase(handler))
          }
        }
      }
      row('outliers',names[label]+' · '+title,fmt(r.completionMs.p95),fmt(r.completionMs.p99),slow.length,
        new Set(slow.map(r=>r[0])).size,worst[0],fmt(Math.min(...batch.map(r=>r[2])))+' – '+fmt(worst[2]))
    }
    if(profile){
      const phase=p=>p?fmt(p.p95)+' / '+fmt(p.max):'—'
      const longest=r.clientGaps.reduce((a,b)=>a[1]>b[1]?a:b,[0,0])
      const [end,gap]=longest
      const overlap=rows.filter(r=>r[6]<end && r[6]+r[2]>end-gap)
      row('phase',names[label]+' · '+title,count(r.profile.handler.n),phase(r.profile.handler),phase(r.profile.ingress),
        r.clientGaps.length,gap?fmt(gap):'—',gap?overlap.length:'—')
    }
    console.log('  ✓ '+label+' '+engine+' · '+rows.length+' bodies · '+r.cancelled+' cancellations · '+r.measurements.length+' windows')
  }
  for (const fields of details) {
    assert.equal(fields.length,6)
    row(label==='alpha-1-r2'?'batch':'startupBatch',...fields)
  }
}
function edits(label) {
  const report=json(join(base,label+'.json'))
  assert.ok(report.passed)
  assert.equal(report.elapsed.length,report.n)
  assert.deepEqual(report.editsMs,stats(report.elapsed))
  assert.deepEqual(report.first,stats(report.elapsed.slice(0,50)))
  assert.deepEqual(report.last,stats(report.elapsed.slice(-50)))
  const archived=label.startsWith('edit-r2')
  const updated=label.startsWith('edit-r3')
  if (['edit-final','edit-undo','edit-retained'].includes(label)||archived||updated) {
    const inventory=updated?'artifacts/manifest.json':archived?'evidence/clean/before-interrupt.json':'evidence/clean/distribution.json'
    const {framework}=json(inventory)
    assert.equal(report.host.hashes['artifacts/'+framework.file],framework.sha256)
    assert.equal(report.pattern,label.endsWith('-undo')?'alternate field and exact source':'unique edits')
  }
  assert.equal(report.samples[0].index,0)
  assert.equal(report.samples.at(-1).index,report.n)
  for(const sample of report.samples) processes(sample.tree)
  if (label==='edit-retained'||label==='edit-r2-repeat'||label==='edit-r3-repeat') {
    if(label==='edit-retained') assert.equal(report.source,firstSampler)
    else {
      assert.equal(report.source,digest('tools/edit-soak.mjs'))
      assert.equal(report.diskSampler,digest('tools/measure-files.mjs'))
      for (const info of [report.afterStop,...report.samples.map(s=>s.files)])
        assert.ok(Number.isInteger(info.retries) && info.retries>=0 && info.retries<5)
    }
    assert.equal(report.collect,true)
    assert.equal(report.n,4200)
    assert.equal(report.samples.length,1+report.n/25)
    for(const s of report.samples) assert.deepEqual(s.retained.browserDOM,{documents:1,nodes:34,jsEventListeners:176})
    assert.ok(report.afterReload.heap.usedSize < report.samples.at(-1).retained.heap.usedSize)
    for(const row of [...report.samples.map(s=>s.retained),report.afterReload]) {
      assert.ok(row.heap.usedSize>0 && row.heap.totalSize>=row.heap.usedSize)
      assert.ok(row.browserDOM.nodes>0 && row.browserDOM.documents>0)
    }
  }
  assert.equal(report.afterStop.files,3)
  if (label!=='edit-baseline') assert.ok(report.samples.at(-1).files.files<=report.samples[0].files.files+1)
  const a=report.samples[0], b=report.samples.at(-1)
  const link='['+titles[label]+']('+label+'.json)'
  const heap=s=>fmt((s.retained??s).heap.usedSize/1048576)
  if(label==='edit-baseline'||label==='edit-pruned'){
    row('disk',link,a.files.files+' → '+b.files.files,fmt(b.files.KiB)+' KiB',fmt(b.tree.rssMiB)+' MiB',report.afterStop.files+' metadata files')
  }else{
    row('retention',link,count(report.n),fmt(a.tree.rssMiB)+' → '+fmt(b.tree.rssMiB),
      heap(a)+' → '+heap(b),b.tree.fds,b.files.files,report.afterReload?heap(report.afterReload):'—')
  }
  console.log('  ✓ '+label+' · '+report.n+' edits · '+report.samples.at(-1).files.files+' files')
}
for(const label of Object.keys(names)) soak(label)
// The original release attempt observed edit 2,950 but failed on a trace
// rename in the test driver. Keep it separate from the complete repeat.
const interrupted=json(join(base,'edit-r2.json'))
assert.equal(interrupted.passed,false)
assert.equal(interrupted.source,firstSampler)
assert.equal(interrupted.elapsed.length,2950)
assert.equal(interrupted.samples.at(-1).index,2925)
assert.match(interrupted.failure,/ENOENT.*requests\.json\.\d+/)
for(const label of Object.keys(titles)) edits(label)

// Figures can only be updated after validating the underlying measurements.
const guide=join(base,'README.md')
let source=readFileSync(guide,'utf8')
for (const [name,lines] of Object.entries(tables)){
  const key='<!-- '+name+' -->'
  const end='<!-- /'+name+' -->'
  const from=source.indexOf(key),to=source.indexOf(end)
  assert.ok(from>=0 && to>from,name)
  const block=source.slice(from+key.length,to).trim().split('\n')
  const expected=[...block.slice(0,2),...lines].join('\n')
  if(process.argv.includes('--write')) source=source.slice(0,from)+key+'\n'+expected+'\n'+source.slice(to)
  else assert.equal(block.join('\n'),expected,'Sustained results changed · '+name)
}
if(process.argv.includes('--write')) writeFileSync(guide,source)
console.log('  ✓ '+Object.values(tables).flat().length+' rows checked against the observed samples')
