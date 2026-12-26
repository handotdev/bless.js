import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { digest, json, root, text } from './support.mjs'
import { recordTables } from '../tools/npm/benchmarks/delivery-summary.mjs'
import { recordSource } from '../tools/npm/benchmarks/record-source.mjs'

const bench=join(root,'tools/npm/benchmarks')
const read=name=>json(join(bench,'results',name+'.json'))
const recorded=read('record-comparison')
const delivery=read('delivery-main')
const list=['next','node','blood','standalone']

test('the App Router comparison matches the pinned SDK, dependencies, template and endpoint',t=>{
  assert.deepEqual(recorded.sdk,delivery.candidate)
  assert.deepEqual(recorded.runtime,delivery.runtime)
  assert.equal(recorded.lock,digest(join(root,'bench/next/package-lock.json')))
  assert.equal(recorded.versions.next,json(join(root,'bench/next/package.json')).dependencies.next)
  for(const name of ['react','react-dom','typescript'])
    assert.equal(recorded.versions[name],delivery.dependencies[name])
  const temp=mkdtempSync(join(tmpdir(),'compare-record-'))
  t.after(()=>rmSync(temp,{recursive:true,force:true}))
  for(const variant of ['form','control']) {
    const {vessel,next,shared,exe}=recorded.apps[variant]
    assert.match(exe,/^[a-f0-9]{64}$/)
    assert.equal(vessel,delivery.wire[variant].candidate.source)
    const a=join(temp,variant),b=a+'-next'
    assert.deepEqual(recordSource(a,variant),{source:vessel,shared})
    assert.deepEqual(recordSource(b,variant,true),{source:next,shared})
    for (const path of ['app/pick/route.ts','lib/seed.server.ts','lib/catalog.server.ts'])
      assert.equal(digest(join(a,path)),digest(join(b,path)))
  }
})

const current=json(join(root,'examples/docs/public/delivery.json'))
const archived=read('release-13')
const history=[
  ['0.2.0-alpha.12',56782081],['0.2.0-alpha.13',908085],
  ['0.2.0-alpha.14',909546],['0.2.0-alpha.15',912391]
]
for (const [release,study,count,integrity] of [
  [13,archived,2,'sha512-ZSoN1h6eWdJOwSYNkdfgUqmh1WLMzKhx2AUSrYukqxrXbKDah2ul1qwLgWrik4qWymWellK8hBkMEpazbhHa3w=='],
  [15,current,4,'sha512-BYi1uYaOXlSz8GZgSmk13f5JkG5owG6t28v32o4p8tc8LVYmB0YPtvD1AIThLyxUZF4lE0O+ziY8RZYRxpShFw==']
]) test('alpha.'+release+' uses the published npm tarball and identical applications for both runs',()=>{
  assert.equal(study.runs.length,2)
  assert.notDeepEqual(study.runs[0].http,study.runs[1].http)
  assert.deepEqual(study.packages.map(p=>[p.version,p.compressed]),history.slice(0,count))
  const pkg=study.packages.at(-1)
  assert.equal(pkg.integrity,integrity)
  const doc=text(join(bench,'ALPHA'+release+'.md'))
  for (const run of study.runs) {
    assert.ok(doc.includes(recordTables(run).server))
    const {name,version,integrity,size}=run.sdk
    assert.deepEqual([name,version,integrity,size],[pkg.name,pkg.version,pkg.integrity,pkg.compressed])
    for (const key of ['lock','versions','target']) assert.deepEqual(run[key],recorded[key])
    if (release===13) assert.deepEqual(run.runtime,recorded.runtime)
    else assert.ok(!('runtime' in run))
    for (const variant of ['form','control']) {
      for (const key of ['vessel','shared','next']) assert.equal(run.apps[variant][key],recorded.apps[variant][key])
      if (release===13) assert.match(run.apps[variant].exe,/^[a-f0-9]{64}$/)
      else assert.ok(!('exe' in run.apps[variant]))
    }
    assert.deepEqual(run.apps,study.runs[0].apps)
    for(const row of run.wire.filter(v=>v.javaScriptEnabled)) {
      const expected=row.variant==='form'?[0,136735]:[70447,137040]
      assert.equal(row.jsBytes,expected[Number(row.engine==='next')])
    }
  }
})

function checkBrowser({wire,options},engines) {
  assert.equal(options.visits,3)
  assert.equal(wire.length,options.visits*2*2*engines.length)
  for (const variant of ['form','control']) {
    const rows=wire.filter(row=>row.variant===variant)
    assert.equal(new Set(rows.map(row=>row.markup)).size,1)
    for (const engine of engines) {
      const visits=rows.filter(row=>row.engine===engine)
      assert.deepEqual(visits.map(row=>[row.i,row.javaScriptEnabled]),
        Array.from({length:options.visits},(_,i)=>[[i,true],[i,false]]).flat())
      for (const row of visits) {
        assert.deepEqual(row.visits,['GET 200','POST 303','GET 200','POST 303','GET 200'])
        assert(row.htmlBytes>0)
        if(!row.javaScriptEnabled) {
          assert.equal(row.jsBytes,null)
          assert.equal(row.js,null)
          assert.equal(row.encodedHTML,null)
        }
        if(engine!=='next' && variant==='form') {
          assert.deepEqual(row.requested,[])
          if (row.javaScriptEnabled) assert.deepEqual(row.js,[])
          assert.deepEqual(row.inline,[])
        }
        if (row.javaScriptEnabled) {
          assert(row.encodedHTML>0)
          assert.equal(row.jsBytes,row.js.reduce((n,r)=>n+r.bytes,0))
          assert(row.js.every(r=>r.bytes>0 && r.decoded>0))
          assert.deepEqual(row.js,visits[0].js)
          if (variant==='control' || engine==='next') assert(row.jsBytes>0)
        }
      }
    }
  }
}

function checkReads(recorded,engines) {
  assert.deepEqual(recorded.options,{visits:3,rounds:8,warmup:192,count:1536,workers:1})
  const blocks=[]
  for (let i=0;i<8;i++)
    for (const offset of [0,1,3,2])
      for (const clients of i<4?[1,16]:[16,1]) blocks.push([i,list[(offset+i)%4],clients])
  assert.deepEqual(recorded.http.map(r=>[r.i,r.engine,r.clients]),blocks.filter(([,id])=>engines.includes(id)))
  for (const r of recorded.http) {
    assert.equal(r.n,recorded.options.count)
    assert(0<r.p50 && r.p50<=r.p95 && r.p95<=r.p99)
    assert.equal(r.perSecond,r.n*1000/r.ms)
  }
}

for (const [index,run] of [recorded,...archived.runs,...current.runs].entries()) {
  const engines=index>2?['next','blood']:list
  const label=index===0?'Preview':'Alpha.'+(index<3?'13':'15')+' run '+(1+(index-1)%2)
  test(label+' - every visit renders the same record and confirms both native POSTs',()=>checkBrowser(run,engines))
  test(label+' - the read study is balanced and all measured blocks are present',()=>checkReads(run,engines))
}

test('the historical preview tables reproduce the saved measurements',()=>{
  const doc=text(join(bench,'RECORD.md'))
  for(const [name,table] of Object.entries(recordTables(recorded)))
    assert(doc.includes('<!-- '+name+' -->\n'+table+'\n<!-- /'+name+' -->'))
})
