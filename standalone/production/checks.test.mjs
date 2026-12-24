// Keep the negative control and successful release runs reviewable on a
// fresh checkout. A passing summary alone is insufficient.
import assert from 'node:assert/strict'
import test from 'node:test'
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {digest,files,hash,json,replay,root,targets} from '../vessel/shared.mjs'
import {evidence,releasePath} from './release.mjs'

const release=json(releasePath)
const {apps}=json(join(evidence,'apps.json'))
const frozen=json(join(root,'standalone/evidence/vessel/releases/candidate-02/release.json'))
const counts={'darwin-arm64':[250,500],'linux-arm64':[1000,2500],'linux-x64':[100,200]}
// Shared rollouts, cold starts, forced stops, acknowledged second writes,
// and committed second writes seen on disk before the client retried.
const extended={
  'darwin-arm64':[300,500,120,1310,1374],
  'linux-arm64':[1500,5000,180,3165,3335],
  'linux-x64':[50,100,30,426,473]
}
const appByTest={capacity:'stress',http:'stress',faults:'faults','packages-test':'portable',
  'library-test':'library',recovery:'record-shop',storage:'record-shop','db-client':'record-shop',upgrade:'record-shop'}

function recovery(report,rounds,acks,writes){
  const {operations,cycles}=report
  assert.equal(operations.recovered,true)
  assert.equal(operations.secureCookie,true)
  assert.equal(operations.unsupportedSchemas,34)
  assert.deepEqual(operations.open,{cause:'sqlite',operation:'open',code:14,status:500,delivery:'complete'})
  assert.deepEqual(operations.lock,{cause:'sqlite_busy',operation:'run',code:5,status:503,delivery:'overload'})
  assert.deepEqual(operations.signals,{http:40,faults:36,statuses:{200:4,500:35,503:1},
    outcomes:{complete:39,overload:1},causes:{sqlite:1,exception:34,sqlite_busy:1},
    sqlite:{5:1,14:1},invalid:{log:0}})
  assert.equal(cycles.length,rounds)
  let confirmed=0,committed=0,retries=0
  for(const [index,row] of cycles.entries()){
    const workers=[1,8,16][index%3],threshold=4+index%13
    const {acknowledged,durable}=row
    assert(Number.isInteger(acknowledged) && Number.isInteger(durable))
    assert(threshold<=acknowledged && acknowledged<=durable && durable<=32)
    assert.deepEqual(row,{index,workers,restartedWith:workers===1?8:1,threshold,
      acknowledged,durable,retried:32-acknowledged,final:64})
    confirmed+=acknowledged
    committed+=durable
    retries+=row.retried
  }
  assert.equal(confirmed,acks)
  assert.equal(committed,writes)
  assert.equal(retries,rounds*32-acks)
  assert(committed>confirmed,'Exercise an uncertain response after a successful commit')
}

function cold(report,total,probe=false){
  assert.equal(report.passed,true)
  assert.equal(report.trials.length,total)
  for(const [index,r] of report.trials.entries()){
    assert.equal(r.index,index)
    assert.equal(r.passed,true)
    assert.deepEqual(r.failures,[])
    if(!probe)assert.deepEqual(r.probes,[])
    for(const k of ['posts','reads','sessions','picks'])assert.equal(r[k],32,k)
    assert.equal(r.restored,index%10===0?32:0)
    assert(r.files.includes('catalog.sqlite'))
    assert(r.files.every(f=>/^catalog\.sqlite(?:-shm|-wal)?$/.test(f)))
  }
}

test('the original diagnostic binary passed one-listener starts but failed shared rollouts',()=>{
  const read=(name,expected)=>{
    const bytes=readFileSync(join(evidence,'history',name+'.json.gz'))
    assert.equal(hash(bytes),expected)
    return JSON.parse(gunzipSync(bytes))
  }
  const original=json(join(root,'standalone/evidence/vessel/database/lock-wait-01.json'))
  const single=read('baseline-dbcold-01','60df7122945fdface353949726440d4c7d350c5261ac423a5d887ee84d8abba9')
  const dual=read('storage-original-01','3eda182652c921b0befeac691b55725444640d260ca7a745809350ca28c0052e')
  for(const r of [single,dual]){
    assert.equal(r.sha256,original.executable)
    assert.equal(r.target,'linux-arm64')
  }
  cold(single,2000,true)
  assert.equal(dual.mode,'observe')
  assert.equal(dual.passed,false)
  for(const r of dual.cases){
    assert.deepEqual(r.countsAfterAbort,[2,1])
    assert.equal(r.busyStatus,500)
  }
  assert.equal(dual.rolling.length,125)
  const failures=dual.rolling.filter(r=>r.errors.length)
  assert.equal(failures.length,42)
  for(const r of failures){
    assert.deepEqual(r.errors,[500])
    assert(r.probes.some(p=>p.includes('op=exec status=5 extended=5 setup=1')))
  }
})

for(const current of [false,true])for(const target of targets)
test(target+(current?' extended':' initial')+' production checks match the release and all expected rounds',()=>{
  const mac=target==='darwin-arm64'
  const dir=join(evidence,current?'checks-extended':'checks',target)
  const index=json(join(dir,'results.json'))
  assert.equal(index.passed,true)
  assert.equal(index.manifest,release.manifest)
  assert.equal(index.build,release.tag)
  assert.equal(index.version,release.version)
  assert.equal(index.target,target)
  assert.equal(index.host,'darwin-arm64')
  if(!mac){
    assert.match(index.image,/^node:22\.18\.0-bookworm-slim@sha256:[a-f0-9]{64}$/)
    assert.equal(index.engine,'linux/arm64')
    assert.equal(index.translated,target==='linux-x64')
  }
  assert.equal(index.driver,digest(current?join(import.meta.dirname,'run.mjs'):join(evidence,'history/run-02.mjs.txt')))
  replay(index.sources)
  const plan={...appByTest}
  if(!current)delete plan.recovery
  if(mac)plan.browser='portable'
  assert.deepEqual(index.cases.map(c=>c.id),Object.keys(plan))
  const results={}
  const entries=['results.json']
  for(const row of index.cases){
    const {app,id}=row
    assert.equal(app,plan[id])
    assert(row.passed && row.started<=row.ended)
    assert.equal(row.sha256,apps[app].outputs[target].sha256)
    const path=id==='db-client'?'standalone/vessel/db-client.mjs':'standalone/production/'+id+'.mjs'
    assert.equal(index.sources[path],digest(join(root,path)))
    const name=id+'.json'+(['db-client','storage'].includes(id)?'.gz':'')
    entries.push(name)
    const saved=readFileSync(join(dir,name))
    const bytes=name.endsWith('.gz')?gunzipSync(saved):saved
    assert.equal(hash(bytes),row.output,id)
    const r=results[id]=JSON.parse(bytes)
    assert.equal(r.passed,true,id)
    if(id!=='browser')assert.equal(r.target,target)
    assert.equal(r.sha256??r.current,row.sha256)
  }
  assert.deepEqual(files(dir),entries.sort())
  const [rounds,starts,...crashCounts]=current?extended[target]:counts[target]
  const {storage,upgrade,http,faults,capacity,browser}=results
  cold(results['db-client'],starts)
  if(current)recovery(results.recovery,...crashCounts)
  assert.equal(storage.mode,'verify')
  assert.deepEqual(storage.cases.map(r=>r.workers),[1,8])
  for(const r of storage.cases){
    assert.deepEqual(r.countsAfterAbort,[1,1])
    assert.deepEqual(r.final,[2,2])
    assert.equal(r.busyStatus,503)
    assert.equal(r.retryAfter,'1')
    for(const ms of [r.waitMs,r.existingWaitMs])assert(ms>=1200 && ms<4000)
  }
  assert.equal(storage.rolling.length,rounds)
  for(const [n,r] of storage.rolling.entries())assert.deepEqual(r,{n,writes:32,errors:[],probes:[],counts:[32,32]})
  const prior=frozen.builds.find(r=>r.target===target && r.name==='record-shop' && r.pass===1)
  assert.equal(upgrade.prior,prior.sha256)
  for(const k of ['upgraded','crossVersion','customTitle','expiry','restart'])assert.equal(upgrade[k],true,k)
  assert.equal(upgrade.concurrentReads,32)
  assert.equal(upgrade.duplicates,32)

  assert.deepEqual([capacity.cancellations,capacity.refusals,capacity.successful,capacity.retainedBytes],[192,6,19,0])
  assert.deepEqual([http.exchanges,http.errors,http.traces,http.workers,http.quota],[288,4,142,4,true])
  assert.equal(Object.keys(faults.checks).length,27)
  assert.equal(faults.legacy,true)
  assert.deepEqual(faults.checks.conflict.error,{phase:'api',cause:'sqlite',sqlite:2067,operation:'run'})
  assert.equal(faults.checks.deadline.status,504)
  for(const k of ['hold','cancel'])assert.deepEqual(faults.checks[k].blocked,true)
  for(const k of ['active','queue','timers','fetches','droppedEvents','uploadBytes','inputBytes','responseBytes'])
    assert.equal(faults.metrics[k],0,k)
  const {aborted,timeouts,dbRollbacks,dbReuses}=faults.metrics
  assert.deepEqual([aborted,timeouts,dbRollbacks,faults.metrics.faults],[1,1,6,19])
  assert(dbReuses>=80)

  const packages=results['packages-test']
  assert.equal(packages.version,release.version)
  assert.equal(packages.uniqueIds,129)
  assert.equal(Object.keys(apps.portable.dependencies).length,14)
  for(const [pkg,version] of Object.entries(apps.portable.dependencies))assert.equal(packages.packages[pkg],version,pkg)
  const library=results['library-test']
  assert.equal(library.packages['drizzle-orm'],'0.45.4')
  assert.deepEqual([library.reads,library.blobs,library.restarts,library.escaped],[12,4,2,true])
  assert.deepEqual(library.invalid,[415,400,422,422,422,422,422,422])
  if(!mac)return
  assert.deepEqual(browser.engines.node,browser.engines.standalone)
  assert.deepEqual(browser.engines.standalone.data,packages.output)
  assert.equal(browser.engines.standalone.button,'Plays 2')
  assert.equal(browser.chrome,library.chrome)
  assert.deepEqual(library.renders.map(r=>r.width),[375,1280])
  for(const r of library.renders)assert.deepEqual([r.errors,r.issues,r.overflow,r.jsDisabled],[[],[],0,3])
})
