// Recompute window, endpoint and aggregate figures from the raw samples.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { join } from 'node:path'
import { json,digest } from '../tests/support.mjs'

const base='evidence/soak'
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
  const report=json(join(dir,'run.json'))
  assert.ok(report.passed)
  assert.deepEqual(report.engines,['blood','node'])
  if (label==='release') assert.equal(report.runtime,json('evidence/clean/candidate-cold.json').archives.blessjs)
  if (label==='release-final'||label==='alpha-1') assert.equal(report.runtime,json('artifacts/manifest.json').framework.sha256)
  if (label==='alpha-1') {
    const {framework,generator}=json('artifacts/manifest.json')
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
    if(label==='alpha-1'){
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
    console.log('  ✓ '+label+' '+engine+' · '+rows.length+' bodies · '+r.cancelled+' cancellations · '+r.measurements.length+' windows')
  }
}
function edits(label) {
  const report=json(join(base,label+'.json'))
  assert.ok(report.passed)
  assert.equal(report.elapsed.length,report.n)
  assert.deepEqual(report.editsMs,stats(report.elapsed))
  assert.deepEqual(report.first,stats(report.elapsed.slice(0,50)))
  assert.deepEqual(report.last,stats(report.elapsed.slice(-50)))
  if (['edit-final','edit-undo','edit-retained'].includes(label)) {
    const {framework}=json('artifacts/manifest.json')
    assert.equal(report.host.hashes['artifacts/'+framework.file],framework.sha256)
    assert.equal(report.pattern,label==='edit-undo'?'alternate field and exact source':'unique edits')
  }
  assert.equal(report.samples[0].index,0)
  assert.equal(report.samples.at(-1).index,report.n)
  for(const sample of report.samples) processes(sample.tree)
  if (label==='edit-retained') {
    assert.equal(report.source,digest('tools/edit-soak.mjs'))
    assert.equal(report.collect,true)
    assert.equal(report.n,4200)
    assert.equal(report.samples.length,1+report.n/25)
    for(const row of [...report.samples.map(s=>s.retained),report.afterReload]) {
      assert.ok(row.heap.usedSize>0 && row.heap.totalSize>=row.heap.usedSize)
      assert.ok(row.browserDOM.nodes>0 && row.browserDOM.documents>0)
    }
  }
  assert.equal(report.afterStop.files,3)
  if (label!=='edit-baseline') assert.ok(report.samples.at(-1).files.files<=report.samples[0].files.files+1)
  console.log('  ✓ '+label+' · '+report.n+' edits · '+report.samples.at(-1).files.files+' files')
}
soak('alpha')
soak('release')
soak('release-final')
soak('alpha-1')
for(const label of ['edit-baseline','edit-pruned','edit-release','edit-long','edit-final','edit-undo','edit-retained']) edits(label)
