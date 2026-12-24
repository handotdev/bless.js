// Verification for the extra study only. Its data must never be counted
// toward the product's pass states or the main benchmark totals.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {digest,root} from '../../../tests/support.mjs'
import {replay} from './compare.mjs'
import {auditSmoke} from './smoke.mjs'
import {auditClean} from './clean.mjs'
import {checkPage} from './report.mjs'

export function verifyHosts({read,receipt,performance,extra},labels){
  const key='bench/release-hosts/'
  const data=read(key+'run'),stats=read(key+'summary')
  assert(!stats.quick && data.passed)
  assert.deepEqual(stats,replay('release-hosts'))
  assert.deepEqual(stats.test.arms,['node','blood','quickjs','pool8',...Object.keys(labels.mac)])
  assert.equal(stats.requests,stats.test.arms.length*stats.test.rounds*3*10000)
  assert.equal(data.browser.length,stats.test.arms.length*stats.test.rounds*2)
  assert.equal(stats.errors+stats.timeouts+stats.disconnects,0)
  assert.equal(stats.original,performance.executables.primary.sha256)
  assert.equal(stats.server,performance.experiments.engines.info.application)
  assert.equal(data.installed.archive,performance.framework)
  assert.equal(stats.test.warmup,384)
  for(const row of [...Object.values(performance.suites),performance.experiments.engines,...extra]){
    assert(stats.started>=row.ended || stats.ended<=row.started,'Overlapping host study')
  }
  for(const r of data.http)receipt[key+r.file]=r.sha256
  assert.equal(stats.launches.find(s=>s.arm==='quickjs').executable.sha256,stats.original)
  assert.equal(stats.launches.find(s=>s.arm==='pool8').executable.sha256,stats.original)
  const result={forDistribution:false,arms:stats.test.arms,rounds:stats.test.rounds,requests:stats.requests,
    launches:data.browser.length,server:stats.server,macOS:{},linux:{}}
  for(const [engine,label] of Object.entries(labels.mac)){
    const build=auditSmoke(label,read)
    assert.equal(build.engine,engine)
    assert.deepEqual(build,data.variants.find(v=>v.engine===engine))
    assert.equal(build.worker===build.source['standalone/engine/worker.c'],engine!=='apple')
    assert.equal(build.apps['listening-room'].server,stats.server)
    result.macOS[engine]={label,template:build.host,checks:read('bench/'+label+'/cases').commands.length}
  }
  for(const [target,label] of Object.entries(labels.linux)){
    const {build,quick,cases}=auditClean(label,read,receipt)
    assert(!quick && cases===7)
    assert.equal(build.target,target)
    assert.equal(build.worker,build.source['standalone/engine/worker.c'])
    const match=data.variants.find(v=>v.engine===build.engine)
    for(const [file,id] of Object.entries(match.source))if(!file.startsWith('.work/'))
      assert.equal(build.source[file],id,file)
    assert.equal(build.defines.includes('-DBLESS_LAB_COALESCE'),match.engine==='v8-batch')
    const shop=read('bench/'+label+'/shop')
    result.linux[target]={label,template:build.host,engine:build.engine,cases,emulated:shop.emulation,
      executable:shop.binarySha256,libraries:build.libs}
  }
  checkPage(stats)
  const page=read('bench/'+labels.dashboard)
  const path=join(root,'standalone/evidence',key,'index.html')
  assert(page.passed && !page.problems.length)
  assert.equal(page.source,digest(join(import.meta.dirname,'check-page.mjs')))
  assert.equal(page.html,digest(path))
  assert.equal(page.data,receipt[key+'summary.json'])
  assert.equal(page.views.length,stats.matches.length*3)
  for(const width of [1360,390,320])assert.deepEqual(
    page.views.filter(v=>v.width===width),stats.test.lanes.flatMap(([workload,clients])=>stats.matches
      .filter(m=>m.workload===workload && m.clients===clients)
      .map(m=>({width,workload,clients,arm:m.arm,reference:m.control}))))
  receipt[key+'index.html']=page.html
  result.pages=page.views.length
  return result
}
