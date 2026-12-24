// Validate the new hosts with the released stress payload before comparing
// speed. The benchmark client and these tests have Node. The host does not.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdtempSync,chmodSync,rmSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {drivers,directory} from '../../vessel/drivers.mjs'
import {runtime,receipt,verifyHost} from '../../vessel/native.mjs'
import {assemble} from '../../vessel/executable.mjs'
import {extract} from '../../frameworks/io.mjs'
import {evidence,work,artifacts,here,make,copy,label,hash,digest,print,stamp,save,recording,json,replay} from '../../vessel/shared.mjs'
import {kinds} from './changes.mjs'

const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const target='linux-arm64'
const baseline=join(evidence,'verify/arm-final-02/cases.json')
const expected=join(evidence,'verify/arm-final-02/regression.json')
const current=join(artifacts,target,'stress')
const jobs={event:'wake-fd-01',idle:'wake-idle-01',combined:'wake-both-01'}
const tests=['lifecycle','cache','transport']
const file=tag=>join(evidence,'wake',label(tag)+'.json')
const command=(dir,kind)=>['run','--rm','--init','--pull=never','--network','none','--read-only',
  '--platform','linux/arm64','--user','65532:65532','--cap-drop=ALL','--security-opt=no-new-privileges',
  '--pids-limit','128','--tmpfs','/tmp:rw,nosuid,nodev,size=128m,mode=1777','--memory','768m',
  '--mount','type=bind,src='+dir+',dst=/app,readonly','--workdir','/tmp',image,
  'sh','-ec',[
    'mkdir -p t/tests && cp /app/*.mjs t/tests/',
    ...tests.map(id=>'node t/tests/'+id+'.mjs --binary=/app/'+kind+' --out='+id+'.json >&2'),
    'node t/tests/shutdown-client.mjs /app/'+kind+' all 2 > stop.json',
    'node -e "console.log(JSON.stringify([require(\'./lifecycle.json\'),require(\'./cache.json\'),require(\'./transport.json\'),require(\'./stop.json\')]))"'
  ].join('\n')]
function test(tag){
  const driver='wake-'+label(tag)
  const proof=json(baseline)
  const copyFrom=directory(driver)
  const prepared=drivers(driver,proof.hosts,true)
  const {source,log}=recording()
  for(const path of [baseline,expected,import.meta.filename,current,join(here,'shutdown-client.mjs'),
    join(here,'executable.mjs'),join(here,'../frameworks/io.mjs')])log(path)
  const dir=mkdtempSync(join(work,'wake-check-'))
  const r={tag,started:stamp(),target,source,groups:[],passed:false}
  try{
    assert(proof.passed)
    assert.deepEqual(prepared.materialized,proof.materialized)
    chmodSync(dir,0o755)
    for(const id of [...tests,'stress','service']){
      const f=id+'.mjs'
      assert.equal(digest(copy(join(copyFrom,f),join(dir,f))),proof.materialized[f])
    }
    copy(join(here,'shutdown-client.mjs'),join(dir,'shutdown-client.mjs'))
    const payload=extract(current)
    r.payload=hash(payload.data)
    for(const kind of kinds){
      const tag=jobs[kind]
      const {info,variant}=verifyHost(tag,target)
      assert.equal(variant,'wake-'+kind)
      log(receipt(tag,target))
      const app=join(dir,kind)
      const result=assemble(join(runtime(tag,target),'vessel'),app,payload,false,info)
      assert(extract(app).data.equals(payload.data))
      const cmd=command(dir,kind)
      const run=execFileSync('docker',cmd,{encoding:'utf8',stdio:['ignore','pipe','inherit'],timeout:180000})
      const rows=JSON.parse(run)
      const stop=rows.pop()
      assert.equal(result.sha256,digest(app))
      r.groups.push({kind,job:tag,command:command('<input>',kind),sha256:result.sha256,host:info.sha256,rows,stop})
    }
    r.passed=true
  }catch(error){
    r.error=String(error.stack).replaceAll(dir,'<input>').slice(-1400)
    throw error
  }finally{
    r.ended=stamp()
    save(file(tag),print(r))
    rmSync(dir,{recursive:true,force:true})
    rmSync(copyFrom,{recursive:true,force:true})
  }
}
function audit(tag){
  const f=file(tag)
  const r=json(f)
  assert.equal(r.tag,tag)
  assert(r.passed&&r.started<r.ended)
  assert.equal(r.target,target)
  replay(r.source)
  const proof=json(baseline)
  assert.deepEqual(drivers('wake-'+tag,proof.hosts).materialized,proof.materialized)
  assert.equal(r.payload,hash(extract(current).data))
  assert.deepEqual(r.groups.map(v=>v.kind),kinds)
  const result=[]
  for(const {kind,job,command:cmd,sha256,host,rows,stop} of r.groups){
    assert.equal(job,jobs[kind])
    const hostEntry=json(receipt(job,target))
    assert.equal(host,hostEntry.info.sha256)
    assert.equal(hostEntry.variant,'wake-'+kind)
    assert.deepEqual(cmd,command('<input>',kind))
    assert.equal(rows.length,tests.length)
    const verified=json(expected).checks
    for(const [i,row] of rows.entries()){
      const test=verified.find(x=>x.name===tests[i])
      assert(test.passed&&test.code===0)
      assert.equal(row.sha256,sha256)
      assert.deepEqual(row.cases,test.result.cases)
      assert(Date.parse(row.at)>0)
    }
    assert(stop.passed&&stop.target===target&&stop.sha256===sha256)
    assert.equal(stop.trials.length,12)
    assert(stop.trials.every(t=>t.passed))
    result.push({kind,checks:rows.reduce((a,b)=>a+b.cases.length,0),drains:stop.trials.length})
  }
  return {tag,result,receipt:digest(f)}
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode]=process.argv.slice(2)
  if(!mode)test(tag)
  else assert.equal(mode,'--check')
  console.log(audit(tag))
}
