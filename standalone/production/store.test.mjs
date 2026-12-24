import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {gzipSync,gunzipSync} from 'node:zlib'
import {copy,files,hash,json} from '../vessel/shared.mjs'
import {evidence} from './release.mjs'
import {auditStore} from './store-check.mjs'
import {analyzeOperations,summarizeOperations} from './store-operations.mjs'

function record(name,expected){
  const dir=join(evidence,'store',name)
  const bytes=readFileSync(join(dir,'run.json.gz'))
  assert.equal(hash(bytes),expected)
  const r=JSON.parse(gunzipSync(bytes))
  const logs=Object.keys(r.controls).map(id=>id+'.txt')
  const data=name.endsWith('smoke')?r.blocks.map(b=>b.file):['operations.json.gz','summary.json']
  assert.deepEqual(files(dir),['run.json.gz',...logs,...data].sort())
  return {dir,r,logs}
}

const smoke=record('smoke','b1a50c87e2463b5880d0dce0fdaf3ed384e8b8525410ee38245144f13fe9bc1e')

test('the full short run reproduces each shop block from the original responses',()=>{
  const {r,dir}=smoke
  assert.equal(r.mode,'test')
  const data=auditStore(r,dir,{raw:true,archived:true})
  assert.equal(data.timed,8960)
  assert.equal(data.writes,1792)
  assert.deepEqual(data,auditStore(r,dir,{archived:true}))
})

test('a changed response, even with a new digest and identical latency, fails the private list check',t=>{
  const r=structuredClone(smoke.r)
  const dir=mkdtempSync(join(tmpdir(),'vessel-private-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for(const file of smoke.logs)copy(join(smoke.dir,file),join(dir,file))
  const first=r.blocks[0]
  const rows=JSON.parse(gunzipSync(readFileSync(join(smoke.dir,first.file))))
  rows.find(row=>row[1]==='saved')[12]=['another-customer']
  const changed=gzipSync(JSON.stringify(rows))
  writeFileSync(join(dir,first.file),changed)
  first.sample=hash(changed)
  assert.throws(()=>auditStore(r,dir,{raw:true,archived:true}),/another-customer/)
})

test('the comparison requires complete input, browser, process, session and workload records',()=>{
  for(const change of [
    r=>r.passed=false, r=>r.mode='study', r=>r.binary='0'.repeat(64),
    r=>delete r.source['standalone/production/store-requests.mjs'],
    r=>r.source['standalone/production/store-benchmark.mjs']='0'.repeat(64),
    r=>delete r.source['bench/http.mjs'], r=>r.source['standalone/vessel/create.mjs']='0'.repeat(64),
    r=>r.machine.sdk.version='20', r=>r.controls.start.versions.react='17',
    r=>r.browser.next.guest.push('blue-hour'), r=>r.browser.pages.posts--,
    r=>r.servers.at(-1).argv.pop(), r=>r.servers[1].sessions--,
    r=>r.blocks.pop(), r=>r.blocks[1].clients++, r=>r.blocks[2].rate++,
    r=>r.blocks[3].traffic.counts.remove--, r=>r.blocks[4].cost.cpuMs--,
    r=>r.blocks[2].after.processes[0][1]++, r=>r.blocks[5].before.processes[0][2]+=1048576,
    r=>r.blocks[3].before.fds++,
    r=>r.blocks[5].traffic.completion.p95=0, r=>r.blocks[6].begin.at=r.ended
  ]){
    const copy=structuredClone(smoke.r)
    change(copy)
    assert.throws(()=>auditStore(copy,smoke.dir,{archived:true}),assert.AssertionError,String(change))
  }
})

const linux=record('arm-smoke','3910a676a12dde1445df358c6f4f6ea1c4540813794a99c9a26119a3d33750f4')
test('split HTML, list and mutation latency on both pilots without dropping, moving or double counting rows',()=>{
  for(const {r,dir} of [smoke,linux]){
    const {rows,series,study}=analyzeOperations(r,dir,{archived:true})
    assert.deepEqual(study,auditStore(r,dir,{archived:true}))
    for(const b of r.blocks){
      const raw=JSON.parse(gunzipSync(readFileSync(join(dir,b.file))))
      const item=rows.find(row=>row.id===b.id&&row.clients===b.clients)
      const expected={html:[],read:[],write:[]}
      for(const line of raw){
        const type=line[1]==='list'?'read':['remove','add'].includes(line[1])?'write':'html'
        expected[type].push(line)
      }
      for(const [name,group] of Object.entries(expected)){
        const times=group.map(line=>line[5]).sort((a,b)=>a-b)
        const n=name==='html'?384:128
        const bodyBytes=Number((group.reduce((total,line)=>total+line[6],0)/n).toFixed(5))
        assert.deepEqual(item[name],{n,bodyBytes,p50:times[n/2-1],p95:times[Math.ceil(n*.95)-1],p99:times[Math.ceil(n*.99)-1]})
      }
    }
    for(const change of [
      s=>s.pop(),s=>s.reverse(),s=>s[0].write.n--,s=>s[0].read.bytes=0,
      s=>s[0].html.p95=-1,s=>s[0].write.max=Number.MAX_SAFE_INTEGER,s=>s[0].read.weakP99=false
    ]){
      const corrupt=structuredClone(series)
      change(corrupt)
      assert.throws(()=>summarizeOperations(r,corrupt),assert.AssertionError,String(change))
    }
  }
})

function sameApplications(r){
  assert.equal(r.inputs,smoke.r.inputs)
  assert.equal(r.manifest,smoke.r.manifest)
  for(const [id,control] of Object.entries(smoke.r.controls)){
    for(const k of ['inputs','transfer','versions','originalFiles']){
      assert.deepEqual(r.controls[id][k],control[k],id+' '+k)
    }
  }
}

test('the Linux store used the Mac app inputs and reproduced each private response offline',()=>{
  const {r,dir}=linux
  assert.equal(r.mode,'test')
  assert.equal(r.target,'linux-arm64')
  const shared='standalone/production/store-requests.mjs'
  assert.equal(smoke.r.source[shared],r.source[shared])
  sameApplications(r)
  const data=auditStore(r,dir,{raw:true,archived:true})
  assert.equal(data.timed,8960)
  assert.equal(data.writes,1792)
  assert.deepEqual(data,auditStore(r,dir,{archived:true}))
})

test('the Linux check rejects unexpected network access, toolchain, inputs and process measurements',()=>{
  for(const change of [
    r=>r.blocks[1].after.processes[0][2]++,r=>r.blocks[0].before.processes[0][5]='node',
    r=>r.machine.uid=0,r=>r.command.push('--publish'),r=>r.identity.blobs--,
    r=>r.machine.network.push('eth0'),r=>r.checks.node.steps--,
    r=>delete r.identity.included['bench/http.mjs'],r=>r.toolchain.version='22',
    r=>r.docker='linux/amd64 14 8321150976',r=>r.request='changed'
  ]){
    const r=structuredClone(linux.r)
    change(r)
    assert.throws(()=>auditStore(r,linux.dir,{archived:true}),assert.AssertionError,String(change))
  }
})

const studies={
  overlap:['p0-store-overlap-01','e067a5ad08f11c3c0de5eb195df446af4f9ff23a04d717ac40ff152b9d375063','b931701ab24d4e3d518d633b806fd6c63711701276cf8932fa1927532cf1429f'],
  repeat:['p0-store-repeat-01','e397bd276cbdce2f8669ddb9afe04b4d08eaf3a71a5c831aaa9697089f74feb7','9a0fa9b1ed58bb4fd252cdd7d6bfb091bcb700556984f0b6275a7e9862746720'],
  'linux-arm64':['p0-store-linux-01','bc53c2fb2dfc8f31b4463ff14f102cf159e497fb3315e6cca1c1b93cff44af20','c2b36c3e0e4afece02ce2b1c26219d949628008379e8b91592b071b08b9c9084']
}
for(const [name,[tag,sum,ops]] of Object.entries(studies)){
  test(name+' study retained every configuration, paired block and state check',()=>{
    const {dir,r}=record(name,sum)
    assert.equal(r.tag,tag)
    assert.equal(r.mode,'study')
    sameApplications(r)
    const result=auditStore(r,dir,{archived:true})
    assert.equal(result.blocks,196)
    assert.equal(result.timed,2007040)
    assert.equal(result.writes,401408)
    assert.equal(result.rows.length,14)
    assert.deepEqual(result,json(join(dir,'summary.json')))
    const bytes=readFileSync(join(dir,'operations.json.gz'))
    assert.equal(hash(bytes),ops)
    const {rows,series}=JSON.parse(gunzipSync(bytes))
    assert.deepEqual(summarizeOperations(r,series),rows)
    assert.equal(rows.length,14)
    for(const {html,read,write} of rows)assert.deepEqual([html.n,read.n,write.n],[86016,28672,28672])
  })
}

test('the two Mac studies use the same release and driver on either side of rehearsal completion',()=>{
  const a=record('overlap',studies.overlap[1]).r
  const b=record('repeat',studies.repeat[1]).r
  const kit=json(join(evidence,'linux-x64-extended.json')).report
  const driver='standalone/production/store-benchmark.mjs'
  assert.notEqual(a.source[driver],smoke.r.source[driver])
  assert(!a.source['standalone/production/store-requests.mjs'])
  assert(Date.parse(kit.started)<Date.parse(a.started))
  assert(Date.parse(a.ended)<Date.parse(kit.ended))
  assert(Date.parse(kit.ended)<Date.parse(b.started))
  for(const k of ['source','config','manifest','inputs','binary','chrome'])assert.deepEqual(a[k],b[k])
  const {power:first,...machine}=a.machine
  const {power:second,...repeat}=b.machine
  assert.deepEqual(machine,repeat)
  // Power was observed only at launch. Keep this difference visible.
  assert.deepEqual([first,second],['AC Power','Battery Power'])
  assert.equal(new Set([...a.blocks,...b.blocks].map(r=>r.sample)).size,392)
})
