// Repack the final stress application without touching its data, then run
// unmodified release checks and a direct comparison with the original.
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {rmSync,mkdtempSync,chmodSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {verifyHost,receipt,runtime} from '../../vessel/native.mjs'
import {drivers,directory} from '../../vessel/drivers.mjs'
import {assemble} from '../../vessel/executable.mjs'
import {extract} from '../../frameworks/io.mjs'
import {local,audit} from './build.mjs'
import {artifacts,evidence,work,here,stamp,label,make,copy,save,print,json,digest,hash,recording,replay} from '../../vessel/shared.mjs'

const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const gates={'darwin-arm64':'darwin-final-01','linux-arm64':'arm-final-02'}
const testNames=['lifecycle','cache','transport']
const scripts=[local('guest.mjs'),local('flow.mjs'),join(here,'shutdown-client.mjs')]
const suite=target=>join(evidence,'verify',gates[target])
const file=(tag,target)=>join(evidence,'early-write',label(tag),target+'.json')
const input=target=>join(artifacts,target,'stress')
const command=(dir,target)=>target==='darwin-arm64'?['node',join(dir,'run/tests/guest.mjs'),dir]:
  ['docker','run','--rm','--init','--pull=never','--network','none','--read-only','--user','65532:65532',
    '--platform','linux/arm64','--cap-drop=ALL','--security-opt=no-new-privileges','--pids-limit','128','--memory','768m',
    '--tmpfs','/tmp:rw,nosuid,nodev,noexec,size=134217728,mode=1777',
    '--mount','type=bind,src='+dir+',dst=/app,readonly','--workdir','/tmp',image,
    'sh','-ec','mkdir -p run/tests && cp /app/*.mjs run/tests/ && node run/tests/guest.mjs /app']

function expected(target){
  const dir=suite(target)
  if(target==='darwin-arm64')return Object.fromEntries(testNames.map(n=>[n,json(join(dir,n+'.json')).cases]))
  const tests=json(join(dir,'regression.json')).checks
  return Object.fromEntries(testNames.map(n=>{
    const test=tests.find(x=>x.name===n)
    assert(test.passed&&test.code===0)
    return [n,test.result.cases]
  }))
}
function origin(tag,host,target,materialize=false){
  assert(Object.hasOwn(gates,target))
  const proof=join(suite(target),'cases.json')
  const base=json(proof),meta=audit(host,target)
  assert(base.passed)
  const {source,log}=recording()
  for(const f of [import.meta.filename,proof,input(target),receipt(host,target),local('build.mjs'),
    join(here,'executable.mjs'),join(here,'../frameworks/io.mjs'),...scripts])log(f)
  for(const f of target==='darwin-arm64'?testNames:['regression'])log(join(suite(target),f+'.json'))
  const driver=drivers('ew-'+tag,base.hosts,materialize)
  assert.deepEqual(driver.materialized,base.materialized)
  return {source,driver,template:meta.info.sha256,command:command('<input>',target)}
}
function test(tag,job,target) {
  assert(!existsSync(file(tag,target)))
  const scratch=mkdtempSync(join(work,'early-check-'))
  const source=directory('ew-'+tag)
  assert(!existsSync(source))
  const r={tag,job,target,started:stamp(),passed:false}
  try{
    r.origin=origin(tag,job,target,true)
    const mac=target==='darwin-arm64'
    chmodSync(scratch,0o755)
    const dir=mac?make(join(scratch,'run/tests')):scratch
    for(const name of [...testNames,'service','stress']){
      const f=name+'.mjs'
      assert.equal(digest(copy(join(source,f),join(dir,f))),r.origin.driver.materialized[f])
    }
    for(const f of scripts)copy(f,join(dir,f.split('/').at(-1)))
    const original=copy(input(target),join(scratch,'release')),app=join(scratch,'early')
    assert.equal(digest(original),digest(input(target)))
    const payload=extract(original),info=verifyHost(job,target).info
    r.payload=hash(payload.data)
    const built=assemble(join(runtime(job,target),'vessel'),app,payload,mac,info)
    assert(extract(app).data.equals(payload.data))
    r.sha=digest(app)
    assert.equal(r.sha,built.sha256)
    for(const f of [original,app])chmodSync(f,0o555)
    const [cmd,...args]=command(scratch,target)
    const env=mac?{PATH:dirname(process.execPath)+':/usr/bin:/bin',TMPDIR:scratch,HOME:scratch}:process.env
    const res=execFileSync(mac?process.execPath:cmd,args,{cwd:scratch,env,encoding:'utf8',timeout:300000,
      stdio:['ignore','pipe','inherit']})
    r.results=JSON.parse(res)
    assert.equal(digest(app),r.sha)
    assert.equal(digest(original),digest(input(target)))
    r.passed=true
  }catch(error){
    r.error=String(error.stack).replaceAll(scratch,'<input>').slice(-900)
    throw error
  }finally{
    r.ended=stamp()
    save(file(tag,target),print(r))
    rmSync(scratch,{recursive:true,force:true})
    rmSync(source,{recursive:true,force:true})
  }
}
export function verify(tag,target) {
  const r=json(file(tag,target))
  assert(r.tag===tag&&r.passed&&r.target===target&&r.ended>r.started)
  const info=origin(tag,r.job,target)
  assert.deepEqual(r.origin,info)
  replay(info.source)
  assert.equal(r.payload,hash(extract(input(target)).data))
  const tests=expected(target)
  const {flow,checks,stop}=r.results
  assert.match(r.sha,/^[a-f0-9]{64}$/)
  assert.notEqual(r.sha,digest(input(target)))
  for(const version of ['release','early']){
    const data=flow[version]
    assert.equal(data.target,target)
    assert.equal(data.version,version)
    assert.equal(data.sha256,version==='early'?r.sha:digest(input(target)))
    assert.deepEqual(data.rounds.map(v=>v.workers),[1,8])
    for(const {workers,counts,...v} of data.rounds){
      assert.deepEqual(v,{pipes:1024,replies:8192,disconnects:1024,sizes:[1,32768,65536,262144,1048576],checks:33,unique:8225})
      if(version==='early'){
        assert.equal(counts.length,8)
        assert(counts.every(n=>Number.isSafeInteger(n)&&n>=0))
        const [grants,skipped,complete,part,deferred,failed,withdrawn,live]=counts
        assert(grants+skipped>=v.replies+v.checks+v.sizes.length)
        assert(complete>=v.replies*.9,'Early writes rarely exercised')
        assert(complete+part+failed<=grants)
        assert.equal(grants,withdrawn)
        assert.equal(live,0)
        console.log(target,workers,'workers',complete,'complete',part,'partial',deferred,'deferred',failed,'closed',live,'live')
      }else assert.equal(counts,undefined)
    }
  }
  assert.deepEqual(Object.keys(checks),testNames)
  for(const name of testNames){
    assert.equal(checks[name].sha256,r.sha)
    assert.deepEqual(checks[name].cases,tests[name])
  }
  assert(stop.passed&&stop.target===target&&stop.sha256===r.sha)
  assert.equal(stop.trials.length,12)
  assert(stop.trials.every(t=>t.passed))
  return {host:r.job,receipt:digest(file(tag,target)),checks:testNames.reduce((n,k)=>n+tests[k].length,0)}
}
if(import.meta.filename===process.argv[1]){
  const [tag,target,mode]=process.argv.slice(2)
  assert(Object.hasOwn(gates,target))
  if(mode!=='--check')test(label(tag),label(mode),target)
  console.log(verify(tag,target))
}
