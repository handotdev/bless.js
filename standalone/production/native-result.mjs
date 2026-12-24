// Compare a returned JSON report with our own release inventory. The
// operator attests to the machine. No guest-only test proves its provenance.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {digest,json,sdkVersion} from '../vessel/shared.mjs'

function median(values) {
  return values.slice().sort((a,b)=>a-b)[2]
}
export function checkResult(report,reference,mode='native'){
  const native = mode==='native'
  const long = native || mode==='extended-rehearsal'
  assert(long || mode==='rehearsal')
  assert.equal(report.schema,2)
  assert.equal(report.mode,mode,'Wrong verification mode')
  assert.equal(report.nativeAttested,native)
  assert.equal(report.nativeVerified,native)
  assert.equal(report.passed,true)
  assert(!('error' in report))
  assert.equal(reference.release,sdkVersion)
  assert.equal(reference.archive.name,'vessel-'+sdkVersion+'-linux-x64.tar.gz')
  assert.deepEqual(Object.keys(reference.apps).sort(),['faults','portable','record-shop','stress'])
  for(const key of ['release','host','manifest','inventory','apps'])assert.deepEqual(report[key],reference[key],key)
  for(const hash of [reference.host,reference.manifest,reference.inventory,reference.archive.sha256,...Object.values(reference.apps)])
    assert.match(hash,/^[a-f0-9]{64}$/)
  const system=report.system
  assert.equal(system.arch,'x86_64')
  assert(Array.isArray(system.translationMarkers))
  if(native)assert.deepEqual(system.translationMarkers,[],'CPU translation detected')
  assert.match(system.glibc,/^glibc [0-9]+\.[0-9]+/)
  for(const key of ['kernel','sqlite','python'])assert.match(system[key],/^\d+\.\d+/)
  const [major,minor]=system.python.split('.').map(Number)
  assert(major>3 || major===3 && minor>=9)
  assert.deepEqual(report.transport,{streamBytes:24*1024*1024,packageIds:32,events:7,faults:9,healthyAfterDeadline:true})
  const rounds=long?100:2
  assert.deepEqual(report.cold,{rounds,reads:rounds*96,saves:rounds*32,forcedRestarts:Math.ceil(rounds/10)})
  assert.deepEqual(report.soaks.map(row=>row.workers),[1,8])
  let seconds=0
  for(const r of report.soaks){
    assert.equal(r.passed,true)
    assert.equal(r.restartReads,32)
    assert(Number.isFinite(r.busySeconds)&&r.busySeconds>=1.2&&r.busySeconds<4)
    assert(Number.isFinite(r.seconds)&&r.seconds>=(long?1830:4),'Too short')
    seconds+=r.seconds
    assert(Number.isSafeInteger(r.checked)&&r.checked>=(long?70000:36)&&r.checked%36===0)
    assert(r.checked<=36*Math.ceil(r.seconds*4+1),'Impossible batch count')
    assert.equal(r.writes,r.checked/36*8)
    for(const [key,max,growth] of [['memoryMiB',512,64],['fds',1024,16]]){
      const values=r[key]
      assert(Array.isArray(values)&&values.length>=(long?30:1))
      assert.equal(values.length,r.fds.length)
      assert(values.length<=Math.ceil(r.seconds/60)+1)
      assert(values.every(n=>Number.isFinite(n)&&n>0&&n<max))
      if(key==='fds')assert(values.every(Number.isInteger))
      if(long)assert(median(values.slice(-5))-median(values.slice(5,10))<=growth,key+' grew')
    }
  }
  const elapsed=(Date.parse(report.ended)-Date.parse(report.started))/1000
  assert(elapsed>=seconds,'Elapsed wall time cannot contain both endurance runs')
  return {version:reference.release,mode,archive:reference.archive.sha256,rounds,
    checked:report.soaks.reduce((n,r)=>n+r.checked,0),seconds,nativeVerified:native}
}

if(import.meta.filename===process.argv[1]){
  const [file,local]=process.argv.slice(2)
  assert(file,'Provide a JSON report from the native x86-64 machine.')
  const reference=local??join(import.meta.dirname,'evidence/linux-x64-kit.json')
  const summary=checkResult(json(file),json(reference))
  console.log(JSON.stringify({...summary,report:digest(file)}))
}
