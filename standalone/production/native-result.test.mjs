import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import test from 'node:test'
import {join} from 'node:path'
import {json,digest,hash,print} from '../vessel/shared.mjs'
import {checkResult} from './native-result.mjs'

const read=name=>json(join(import.meta.dirname,'evidence',name+'.json'))
const shipped=read('linux-x64-kit')
const replay=read('linux-x64-rehearsal')

test('the kit inventory binds each shipped executable and all operator files to this release',()=>{
  const {architectures,version,manifest}=read('abi')
  const target='linux-x64'
  const {host,abi,apps}=architectures[target]
  const release={schema:1,version,manifest,target,host,abi,apps:{}}
  const sums={}
  for(const file of ['README.md','verify.py','verify.sh'])sums[file]=digest(join(import.meta.dirname,'native-x64',file))
  for(const app of ['stress','portable','record-shop','faults']){
    release.apps[app]=apps[app]
    sums['bin/'+app]=apps[app].sha256
    assert.equal(shipped.apps[app],apps[app].sha256)
  }
  sums['release.json']=hash(print(release))
  assert.equal(hash(Object.keys(sums).sort().map(f=>sums[f]+'  '+f+'\n').join('')),shipped.inventory)
  assert.equal(replay.archive,shipped.archive.sha256)
  assert.equal(shipped.manifest,manifest)
  assert.equal(shipped.host,host)
  assert.equal(replay.rejectedChangedInput,true)
})

test('a completed rehearsal never qualifies as a native run',()=>{
  assert.equal(checkResult(replay.report,shipped,'rehearsal').nativeVerified,false)
  assert.throws(()=>checkResult(replay.report,shipped),/Wrong verification mode/)
  const relabeled={...replay.report,mode:'native',nativeVerified:true,nativeAttested:true}
  assert.throws(()=>checkResult(relabeled,shipped))
  assert.throws(()=>checkResult({...relabeled,system:{...relabeled.system,translationMarkers:[]}},shipped))
})

test('the native verification command accepts only one report and pins its own release inventory',t=>{
  const dir=mkdtempSync(join(tmpdir(),'vessel-report-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'result.json')
  const verify=(reason,...args)=>{
    const run=spawnSync(process.execPath,[join(import.meta.dirname,'native-result.mjs'),...args],{encoding:'utf8'})
    assert.equal(run.status,1)
    assert.equal(run.stdout,'')
    assert.match(run.stderr,reason)
    assert.doesNotMatch(run.stderr,/PRIVATE_/)
  }
  verify(/Usage/)
  writeFileSync(file,'PRIVATE_INPUT')
  verify(/as JSON/,file)
  writeFileSync(file,JSON.stringify(replay.report))
  verify(/confirm-native-x64/,file)
  const relabeled={...replay.report,mode:'native',nativeVerified:true,nativeAttested:true}
  writeFileSync(file,JSON.stringify(relabeled))
  verify(/translation/,file)
  writeFileSync(file,JSON.stringify({...relabeled,system:{...relabeled.system,translationMarkers:[]},host:'PRIVATE_ID'}))
  verify(/does not match/,file)
  verify(/Usage/,file,join(dir,'other-inventory.json'))
})

// Exercise the acceptance branch with entirely synthetic identifiers and
// counters. These fixtures exist only in memory and never become evidence.
function synthetic(){
  const fake='f'.repeat(64)
  const reference={...shipped,inventory:fake,host:fake,manifest:fake,archive:{...shipped.archive,sha256:fake},
    apps:Object.fromEntries(Object.keys(shipped.apps).map(k=>[k,fake]))}
  const report={schema:2,mode:'native',nativeVerified:true,nativeAttested:true,passed:true,
    release:reference.release,apps:reference.apps,inventory:fake,host:fake,manifest:fake,
    started:'2000-01-01T00:00:00Z',ended:'2000-01-01T01:04:00Z',
    system:{arch:'x86_64',kernel:'1.0-test',python:'3.11.0',sqlite:'3.0',glibc:'glibc 2.36',translationMarkers:[]},
    transport:{streamBytes:25165824,packageIds:32,events:7,faults:9,healthyAfterDeadline:true},
    cold:{rounds:100,reads:9600,saves:3200,forcedRestarts:10},
    soaks:[1,8].map(workers=>({workers,passed:true,seconds:1830,busySeconds:1.5,checked:72000,writes:16000,
      restartReads:32,memoryMiB:Array(31).fill(70),fds:Array(31).fill(32)}))}
  return {report,reference}
}

test('a full-duration local rehearsal has native workload requirements and no attestation',()=>{
  const {report,reference}=synthetic()
  const mode='extended-rehearsal'
  Object.assign(report,{mode,nativeVerified:false,nativeAttested:false})
  report.system.translationMarkers=['rosetta']
  const result=checkResult(report,reference,mode)
  assert.equal(result.nativeVerified,false)
  assert.equal(result.checked,144000)
  assert.throws(()=>checkResult(report,reference),/Wrong verification mode/)
  assert.throws(()=>checkResult({...report,nativeAttested:true},reference,mode))
  assert.throws(()=>checkResult({...report,cold:replay.report.cold},reference,mode))
  assert.throws(()=>checkResult({...report,soaks:replay.report.soaks},reference,mode))
  report.soaks[0].seconds=1829
  assert.throws(()=>checkResult(report,reference,mode),/Too short/)
})

test('native result validation requires both workloads, attestation, duration, data and resource bounds',()=>{
  const {report,reference}=synthetic()
  assert.equal(checkResult(report,reference).checked,144000)
  for(const change of [
    r=>r.nativeAttested=false, r=>r.nativeVerified=false, r=>r.passed=false,
    r=>r.mode='preflight',r=>r.error='interrupted',r=>r.inventory='0'.repeat(64),
    r=>r.host='0'.repeat(64),r=>r.apps.stress='0'.repeat(64),
    r=>r.system.arch='arm64',r=>r.system.translationMarkers=['rosetta'],
    r=>r.transport.faults=8,r=>r.transport.streamBytes--,r=>r.cold.forcedRestarts=9,
    r=>r.soaks.pop(),r=>r.soaks[1].workers=1,r=>r.soaks[0].seconds=1829,
    r=>r.soaks[0].checked=3600,r=>r.soaks[1].writes=0,r=>r.soaks[1].restartReads=0,
    r=>r.soaks[0].busySeconds=0,r=>r.soaks[1].memoryMiB.length=2,
    r=>r.soaks[1].memoryMiB.fill(140,26),r=>r.soaks[0].fds.fill(49,26),r=>r.ended=r.started
  ]){
    const copy=structuredClone(report)
    change(copy)
    assert.throws(()=>checkResult(copy,reference),String(change))
  }
})

test('the archived release completed both full workloads under CPU translation and cannot qualify as native',()=>{
  const full=read('linux-x64-extended')
  assert.equal(full.archive,shipped.archive.sha256)
  assert.equal(full.image,replay.image)
  assert.equal(full.client,digest(join(import.meta.dirname,'rehearse-long.py')))
  assert.equal(full.translationDetected,true)
  assert.equal(full.rejectedChangedInput,true)
  const {report}=full
  assert.deepEqual(report.system.translationMarkers,['virtualapple','rosetta'])
  const result=checkResult(report,shipped,'extended-rehearsal')
  assert.equal(result.nativeVerified,false)
  assert.equal(result.rounds,100)
  assert.deepEqual(report.soaks.map(r=>r.checked),[261252,259560])
  assert.deepEqual(report.soaks.map(r=>r.writes),[58056,57680])
  assert.throws(()=>checkResult(report,shipped),/Wrong verification mode/)
  const changed={...report,mode:'native',nativeVerified:true,nativeAttested:true}
  assert.throws(()=>checkResult(changed,shipped),/translation detected/)
})
