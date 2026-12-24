// Preserve and account for failed control attempts. No result from a
// failed control enters the release comparison, even on unaffected routes.
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {root,json,digest} from '../../tests/support.mjs'
import {checkSamples} from '../../bench/audit.mjs'
import {trialArgs} from '../bench/plan.mjs'

const dir=join(root,'standalone/evidence/bench')
const nowLabel='release-control'
const reference=json(join(dir,'release-tuned/run.json'))
const archive=join(root,'standalone/artifacts/bench')
const expected=reference.artifacts.standalone.executable.sha256
function analyze(label){
  const path=join(dir,label),host=json(join(path,'host.json')),run=json(join(path,'run.json'))
  assert.equal(run.config.label,nowLabel)
  assert.deepEqual(host.command,['node',...trialArgs(nowLabel,'control')])
  assert(host.code!==0 && run.status!=='checked' && run.finished>run.started)
  assert.equal(run.installed.archive,reference.installed.archive)
  assert.deepEqual(run.fixtures,reference.fixtures)
  assert.equal(run.artifacts.standalone.executable.sha256,expected)
  assert.equal(digest(join(archive,label,'listening-room')),expected)
  const errors=[],seen=new Set()
  let count=0,bad=0
  for(const r of run.http){
    checkSamples(r,path,seen)
    count+=r.count
    if(!r.failed)continue
    const samples=JSON.parse(gunzipSync(readFileSync(join(path,r.file))))
    const rejected=samples.filter(s=>s[9])
    assert.equal(rejected.length,r.failed)
    bad+=r.failed
    const changed=rejected.filter(s=>s[5]===200 && s[9]==='expected data-cache hit')
    const first=samples.findIndex(s=>s[9])
    errors.push({engine:r.engine,workload:r.workload,clients:r.concurrency,round:r.index+1,
      totalMs:r.ms,hostBusy:r.hostBusyPercentIncludingWarmup,count:r.count,errors:r.failed,
      all200:samples.every(s=>s[5]===200),changedIDs:changed.length,firstRejectedMs:rejected[0][1],
      allLaterRejected:samples.slice(first).every(s=>s[9]),reasons:r.errors,samples:r.file,sha256:r.sha256})
  }
  if(run.audit){
    assert.equal(run.audit.requests,count)
    assert.equal(run.audit.errors,bad)
    assert(bad>0)
  }else assert(run.failure)
  return {label,started:run.started,ended:run.finished,status:run.status,command:host.command,
    raw:digest(join(path,'run.json')),file:expected,blocks:run.http.length,requests:count,rejected:bad,errors}
}
export function summarize(){
  const attempts=readdirSync(dir).filter(label=>/^attempt-control-\d+$/.test(label)).sort().map(analyze)
  assert(attempts.length)
  return {driver:digest(import.meta.filename),attempts}
}
if(import.meta.filename===process.argv[1]){
  const result=summarize()
  const file=join(dir,'expired-control.json')
  if(process.argv.includes('--check'))assert.deepEqual(result,json(file))
  else writeFileSync(file,JSON.stringify(result,null,2)+'\n')
  for(const row of result.attempts){
    console.log(row.label,row.status,row.requests,'requests',row.rejected,'rejected')
    for(const r of row.errors)console.log(r.round,r.engine,r.workload,r.clients,r.firstRejectedMs,r.changedIDs,r.all200,r.allLaterRejected,r.reasons)
  }
}
