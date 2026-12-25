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

test('every browser visit renders the same record and confirms both native POSTs',()=>{
  const {wire,options}=recorded
  assert.equal(options.visits,3)
  assert.equal(wire.length,options.visits*2*2*list.length)
  for (const variant of ['form','control']) {
    const rows=wire.filter(row=>row.variant===variant)
    assert.equal(new Set(rows.map(row=>row.markup)).size,1)
    for (const engine of list) {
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
})

test('the read study is balanced and all measured blocks are present',()=>{
  assert.deepEqual(recorded.options,{visits:3,rounds:8,warmup:192,count:1536,workers:1})
  const blocks=[]
  for (let i=0;i<8;i++)
    for (const offset of [0,1,3,2])
      for (const clients of i<4?[1,16]:[16,1]) blocks.push([i,list[(offset+i)%4],clients])
  assert.deepEqual(recorded.http.map(r=>[r.i,r.engine,r.clients]),blocks)
  for (const r of recorded.http) {
    assert.equal(r.n,recorded.options.count)
    assert(0<r.p50 && r.p50<=r.p95 && r.p95<=r.p99)
    assert.equal(r.perSecond,r.n*1000/r.ms)
  }
  const doc=text(join(bench,'RECORD.md'))
  for(const [name,table] of Object.entries(recordTables(recorded)))
    assert(doc.includes('<!-- '+name+' -->\n'+table+'\n<!-- /'+name+' -->'))
})
