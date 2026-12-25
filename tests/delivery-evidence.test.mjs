// Validate the evidence and reproduce the tables without timing a CI machine.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { join } from 'node:path'
import { json, root, text } from './support.mjs'
import { sample } from '../tools/npm/benchmarks/action-traffic.mjs'
import { parsePage, splitPage } from '../packages/blessjs/src/split.mjs'
import { staticView } from '../packages/blessjs/src/static-view.mjs'
import { getReport } from '../tools/npm/benchmarks/report/data.mjs'
import { tables } from '../tools/npm/benchmarks/delivery-summary.mjs'

const dir=join(root,'tools/npm/benchmarks')
const result=name=>json(join(dir,'results',name+'.json'))
const previous=result('matched-packages')
const candidate=result('delivery-packages')
const reference=result('delivery-reference')
const writes=result('action-traffic')
const platforms=result('delivery-platforms')
const hash=/^[a-f0-9]{64}$/
const numeric=n=>Number.isFinite(n) && n>0

function checkOrder(rows,rounds) {
  const expected=Array.from({length:rounds},(_,i)=>
    (i%2?['candidate','previous']:['previous','candidate']).map(arm=>[i,arm])).flat()
  assert.deepEqual(rows.map(({i,arm})=>[i,arm]),expected)
}

function checkScripts(info) {
  assert.equal(new Set(info.js.map(s=>s.path)).size,info.js.length)
  assert.equal(info.jsBytes,info.js.reduce((n,s)=>n+s.bytes,0))
  for (const file of info.js) {
    assert.match(file.path,/^\/[^?]+\.js$/)
    assert(numeric(file.bytes) && numeric(file.decoded))
  }
}

for (const [label,first,follow,prior] of [
  ['alpha 6','delivery-100','delivery-repeat',previous],
  ['main','delivery-main','delivery-main-repeat',reference]
]) {
  const study=result(first), repeat=result(follow)
  test(label+' measurements use matched apps, packages, hosts and every paired sample',()=>{
    assert.equal(previous.version,'0.2.0-alpha.6')
    assert.equal(candidate.version,'0.2.0-alpha.7')
    assert.deepEqual(previous.runtimes,candidate.runtimes)
    assert.deepEqual(study.apps.previous.fixture,study.apps.candidate.fixture)
    assert.equal(study.apps.previous.fixture.pages,100)
    assert.match(study.apps.previous.fixture.sha256,hash)
    assert.deepEqual(study.options,{pages:100,workers:4,rounds:12,requests:5000,warmup:800,edits:10})
    assert.deepEqual(repeat.options,{pages:100,workers:4,rounds:24,requests:10000,warmup:1500,edits:0})
    for (const field of ['target','cpu','os','node','chrome','runtime']) {
      assert.deepEqual(study[field],repeat[field])
      assert.deepEqual(study[field],writes[field])
    }
    for (const field of ['dependencies','apps','previous','candidate']) assert.deepEqual(study[field],repeat[field])
    assert.deepEqual(study.runtime,candidate.runtimes[study.target])
    assert.equal(study.reference,prior.revision ?? prior.version)
    assert.deepEqual(study.previous,prior.framework)
    assert.deepEqual(study.candidate,candidate.framework)
    for (const app of Object.values(study.apps)) {
      assert.equal(app.mode,'full')
      assert.match(app.exe,hash)
      assert.equal(app.host,json(join(root,'standalone/production/packages/manifest.json')).hosts[study.target].sha256)
      checkScripts(app)
    }
    for (const report of [study,repeat]) {
      const {rounds,requests}=report.options
      assert.equal(report.http.length,rounds*4)
      for (const concurrency of [1,32]) checkOrder(report.http.filter(r=>r.concurrency===concurrency),rounds)
      for (const [index,row] of report.http.entries()) {
        const {n,min,p50,p95,p99,max}=row.complete
        const order = Math.floor(row.i/2)%2 ? [32,1] : [1,32]
        assert.equal(row.concurrency,order[index%2])
        assert.equal(n,requests)
        assert.equal(row.failed,0)
        assert(numeric(row.okPerSecond))
        assert(0<min && min<=p50 && p50<=p95 && p95<=p99 && p99<=max)
      }
    }
    for (const block of [study.build,study.edit]) checkOrder(block,study.options.rounds)
    for (const r of study.build) assert([r.clean,r.warm,r.cleanCompiler,r.warmCompiler].every(numeric))
    for (const r of study.edit) {
      assert(numeric(r.verifiedMs) && numeric(r.interactiveMs))
      assert(r.rebuilds.length>=study.options.edits)
      assert.equal(r.samples.length,study.options.edits)
      for(const s of r.samples) assert(0<=s.lower && s.lower<=s.upper && s.upper<=s.elapsed+.11)
    }
    checkOrder(repeat.startup,repeat.options.rounds)
    for (const r of repeat.startup) assert(r.readyMs>0 && r.readyMs<=Math.min(r.verifiedMs,r.interactiveMs))
  })

  test(label+' direct visits use identical sources and visible markup for each delivery comparison',()=>{
    for (const [variant,mode] of [['form','html'],['control','islands']]) {
      const {previous:a,candidate:b}=study.wire[variant]
      for (const key of ['source','markup']) {
        assert.match(a[key],hash)
        assert.equal(a[key],b[key])
      }
      for (const item of [a,b]) {
        checkScripts(item)
        assert(numeric(item.htmlBytes))
      }
      assert.equal(a.mode,'full')
      assert.equal(b.mode,mode)
      assert(b.jsBytes<a.jsBytes)
      if (mode==='html') assert.deepEqual(b.js,[])
      else assert(b.jsBytes>0)
    }
  })
}

test('both controls face one identical preview with the same React and native inputs',()=>{
  const main=result('delivery-main'), before=result('delivery-100')
  assert.equal(reference.version,candidate.version)
  assert.match(reference.revision,/^[0-9a-f]{40}$/)
  assert.deepEqual(main.apps.candidate,before.apps.candidate)
  assert.deepEqual(main.dependencies,before.dependencies)
  for (const variant of ['form','control'])
    assert.deepEqual(main.wire[variant].candidate,before.wire[variant].candidate)
})

test('save timing includes all orders, isolated sessions, first writes and redirects',()=>{
  assert.deepEqual(writes.sdk,candidate.framework)
  assert.equal(writes.workers,4)
  assert.equal(writes.apps.actions.js,writes.apps.redirect.js)
  for (const app of Object.values(writes.apps)) assert.match(app.hash,hash)
  assert.equal(new Set(Object.values(writes.apps).map(app=>app.hash)).size,3)
  assert.equal(writes.rounds.length,6)
  assert.equal(new Set(writes.rounds.map(round=>round.map(r=>r.name).join(','))).size,6)
  for (const round of writes.rounds) {
    assert.deepEqual(round.map(r=>r.name).sort(),['actions','api','redirect'])
    for (const {name,clicks,traffic} of round) {
      assert.deepEqual(clicks.map(r=>r.rtt),[0,80])
      const redirect='POST 303 + GET 200'
      for (const row of clicks) {
        assert(row.first.initial && numeric(row.first.ms))
        assert.equal(row.first.requests,name==='api'?'POST 200':redirect)
        assert.equal(row.steady.length,10)
        assert.deepEqual(row.sample,sample(row.steady.map(s=>s.ms)))
        for (const click of row.steady) {
          assert(!click.initial && numeric(click.ms))
          assert.equal(click.requests,name==='redirect'?redirect:'POST 200')
        }
      }
      assert.deepEqual(traffic.map(r=>r.clients),[1,8,32])
      for (const row of traffic) {
        assert.equal(row.distinctShelves,row.clients)
        assert.equal(row.n,Math.max(256,32*row.clients))
        assert.equal(row.redirects,name==='redirect'?row.n:0)
        assert(0<row.p50 && row.p50<=row.p95 && row.p95<=row.p99)
        assert(row.decoded>0 && Math.abs(row.n*1000/row.perSecond-row.ms)<.01)
      }
    }
  }
})

test('longer write blocks use the same binaries and independently read back every shelf',()=>{
  const longer=result('action-extended')
  for (const k of ['sdk','runtime','workers','apps','target','cpu','os','node'])
    assert.deepEqual(longer[k],writes[k],k)
  assert.deepEqual(longer.extended,{totals:{1:4096,8:8192,32:16384},warmupFraction:1/8})
  const order=round=>round.map(entry=>entry.name)
  assert.deepEqual(longer.rounds.map(order),writes.rounds.map(order))
  const loads=new Set()
  let total=0,read=0
  for (const round of longer.rounds) {
    const counts=round[0].traffic.map(r=>r.clients)
    assert.deepEqual([...counts].sort((a,b)=>a-b),[1,8,32])
    loads.add(counts.join(','))
    for (const {name,traffic} of round) {
      assert.deepEqual(traffic.map(r=>r.clients),counts)
      for (const block of traffic) {
        const {n,clients,readBack,distinctShelves,redirects,ms,perSecond,p50,p95,p99,decoded}=block
        assert.equal(n,longer.extended.totals[clients])
        assert.equal(distinctShelves,clients)
        assert.equal(readBack,clients)
        assert.equal(redirects,name==='redirect'?n:0)
        assert(decoded>0 && ms>0 && Math.abs(n*1000/perSecond-ms)<.01)
        assert(0<p50 && p50<=p95 && p95<=p99)
        total+=n
        read+=readBack
      }
    }
  }
  assert.equal(loads.size,6)
  assert.equal(total,516096)
  assert.equal(read,738)
})

test('the focused eight-writer repeat alternates the same two executables across twelve pairs',()=>{
  const focused=result('action-eight')
  for (const key of ['target','cpu','os','node','workers','sdk','runtime']) assert.deepEqual(focused[key],writes[key])
  assert.deepEqual(focused.extended,{totals:{8:8192},warmupFraction:1/8})
  assert.equal(focused.rounds.length,12)
  for (const [i,round] of focused.rounds.entries()) {
    assert.deepEqual(round.map(r=>r.name),i%2?['actions','api']:['api','actions'])
    for (const {name,traffic} of round) {
      assert.deepEqual(focused.apps[name],writes.apps[name])
      assert.equal(traffic.length,1)
      const {clients,readBack,distinctShelves,n,redirects,p50,p95,p99,perSecond,ms}=traffic[0]
      assert.deepEqual([clients,readBack,distinctShelves,n,redirects],[8,8,8,8192,0])
      assert(0<p50 && p50<=p95 && p95<=p99)
      assert(ms>0 && Math.abs(n*1000/perSecond-ms)<.01)
    }
  }
})

test('demo checks cover both browser sizes, both script settings, all architectures and restart',()=>{
  const [mac]=platforms.servers
  assert.deepEqual(platforms.servers.map(r=>r.target),['darwin-arm64','linux-arm64','linux-x64'])
  assert.match(platforms.servers[2].execution,/translated/)
  for (const r of platforms.servers) {
    assert.match(r.sha256,hash)
    assert.equal(r.version,candidate.version)
    assert.equal(r.workers,4)
    assert.equal(r.sessions,16)
    assert.equal(r.requests,132)
    assert.equal(r.restarted,true)
    assert.deepEqual(r.bytes,mac.bytes)
  }
  assert.equal(mac.bytes['/'],0)
  assert(0<mac.bytes['/tempo'] && mac.bytes['/tempo']<mac.bytes['/search'])
  assert.deepEqual(platforms.browser.map(r=>[r.width,r.javaScriptEnabled]),[[1344,true],[1344,false],[390,true],[390,false]])
  for (const r of platforms.browser) {
    assert.equal(r.wire['/'],0)
    assert.equal(r.scriptRequests['/'],0)
    if (r.javaScriptEnabled) assert.deepEqual(r.wire,mac.bytes)
    else for (const url of ['/tempo','/search']) assert.equal(r.wire[url],null)
  }
})

test('the offline report qualifies for HTML and uses a shared zero-based scale per comparison',()=>{
  const file='app/page.tsx'
  const page=splitPage(text(join(dir,'report/page.tsx')),file)
  assert(page.exports.includes('prerender') && page.exports.includes('load'))
  assert(staticView(parsePage(page.code,file),false,{loader:true}))
  const data=getReport()
  assert.equal(data.hash,reference.revision.slice(0,7))
  assert.equal(data.version,candidate.version)
  assert.deepEqual(data.charts.map(c=>c.id),['browser','reads','writes','concurrent','edits','builds','throughput'])
  for(const chart of data.charts) {
    assert.equal(chart.panels.length,chart.id==='concurrent'?3:2)
    const rows=chart.panels.flatMap(p=>p.rows)
    const size=row=>Number(String(row.primary).replaceAll(',',''))
    const scale=Math.max(...rows.map(size))
    for(const row of rows)
      assert(Math.abs(parseFloat(row.bar.width)/100-size(row)/scale)<.000001)
  }
  const {extended,timing}=tables((_,rows)=>rows)
  const {concurrent,edits,builds}=Object.fromEntries(data.charts.map(c=>[c.id,c.panels]))
  for (const [i,n] of [32,8,1].entries()) {
    assert.equal(concurrent[i].label,n===1?'1 writer':n+' writers')
    const group=extended.filter(row=>row[1]===n)
    assert.deepEqual(concurrent[i].rows.map(r=>[r.name,r.primary,r.extra]),group.map(r=>[r[0],r[2],r[4]]))
  }
  for (const [panel,index] of [[edits[0],2],[edits[1],6],[builds[0],0],[builds[1],1]]) {
    const [,a,b,change,wins]=timing[index]
    assert.deepEqual(panel.rows.map(r=>r.primary),[b,a])
    assert.equal(panel.rows[0].extra,wins)
    assert(panel.note.includes(change))
  }
  const [form,control]=data.charts[0].panels
  assert.equal(form.rows[0].primary,'0')
  assert(Number(control.rows[0].primary.replaceAll(',',''))>0)
})

test('every delivery report table is reproducible',()=>{
  const guide=text(join(dir,'DELIVERY.md'))
  for (const [key,table] of Object.entries(tables()))
    assert(guide.includes('<!-- '+key+' -->\n'+table+'\n<!-- /'+key+' -->'),key)
})
