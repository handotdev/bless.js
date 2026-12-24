import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {verifyHost,runtime} from '../../vessel/native.mjs'
import {copy,digest,hash,here,json,label,path,replace,root,save,text} from '../../vessel/shared.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {report} from '../../frameworks/trials.mjs'
import {design,inputs} from './design.mjs'
import {local} from './build.mjs'

const target='linux-arm64'
const collector=join(root,'standalone/frameworks/linux.mjs')
const folder=dirname(collector)
const worker=join(folder,'linux-worker.mjs')
const clients=join(folder,'clients.mjs')
const variants=local('../wake/binaries.mjs')
const baseline=join(evidence('vessel-linux-01'),'summary.json')
function guest(){
  let body="import {variants} from './binaries.mjs'\nimport {concurrent} from './clients.mjs'\n"+text(worker)
  const edit=(p,s)=>{body=replace(body,p,s)}
  edit("const engine=id=>['vessel','two','four'].includes(id)","const engine=id=>['vessel','early'].includes(id)")
  edit('  return result\n}\nfunction command',[
    '  assert.equal(id,"vessel")',
    '  result.variant=variants(dir,name,input,result.binary)',
    '  return result','}','function command'
  ].join('\n'))
  edit("  return ['./'+name,...address,...id==='vessel'?[]:['--workers',id==='two'?'2':'4']]",
    "  assert.equal(engine(id),'standalone')\n  return ['./'+name,...address]")
  edit("cwd:direct?join(dir,'dist'):rootOf(id)","cwd:direct?join(dir,id==='vessel'?'dist':id):rootOf(id)")
  edit('const seen=new Set()','const seen=new Set()\nlet built')
  edit("  await packet('build',prepare(id))","  built=prepare(id)\n  await packet('build',built)")
  edit('  const start=performance.now(),child=spawn(',`  if(direct){
    const expected=id==='vessel'?input.wake.reference.sha256:built.variant.entries.early.sha256
    assert.equal(digest(join(opts.cwd,name)),expected)
  }
  const start=performance.now(),child=spawn(`)
  edit('        const result=await trial({engine:s.engine,',`        const measure=concurrency===1?trial:concurrent
        const result=await measure({engine:s.engine,`)
  return body
}
function identity(proof){
  const {host,info,source}=inputs(proof,target,[import.meta.filename,worker,collector,variants,clients,baseline])
  const ref=json(baseline)
  const wake={proof,host,reference:ref.binary,worker:hash(guest()),hosts:{early:{sha256:info.sha256,locator:info.locator}}}
  return {source,wake}
}
function prepare(base,r,proof){
  const {source,wake}=identity(label(proof))
  Object.assign(r.source,source)
  const lib=join(base,'standalone/frameworks')
  save(join(lib,'write-worker.mjs'),guest())
  copy(clients,join(lib,'clients.mjs'))
  copy(variants,join(lib,'binaries.mjs'))
  copy(join(here,'executable.mjs'),join(lib,'executable.mjs'))
  assert.equal(verifyHost(wake.host,target).info.sha256,wake.hosts.early.sha256)
  const bin=copy(join(runtime(wake.host,target),'vessel'),join(base,'early.host'))
  assert.equal(digest(bin),wake.hosts.early.sha256)
  return r.wake=wake
}
// The unchanged common auditor checks all requests, roles, identifiers,
// statuses and timestamps. Also validate the independent load generators.
function split(tag,b) {
  if(b.concurrency===1){
    assert.equal(b.lanes,undefined)
    assert.equal(b.columns.length,11)
    return
  }
  assert.equal(b.lanes.length,4)
  assert.equal(new Set(b.lanes.map(x=>x.prefix)).size,4)
  assert.deepEqual(b.columns.slice(11),['driver','localIndex'])
  const bytes=readFileSync(join(evidence(tag),b.file))
  assert.equal(hash(bytes),b.sha256)
  const rows=JSON.parse(gunzipSync(bytes))
  assert.equal(rows.length,b.count)
  for(const [n,stream] of b.lanes.entries()){
    assert.equal(stream.driver,n)
    assert.equal(stream.clients,8)
    assert.equal(stream.failures,0)
    const subset=rows.filter(s=>s[11]===n)
    assert.equal(subset.length,b.count/4)
    assert.equal(subset.length,stream.count)
    assert.equal(stream.reused,subset.filter(s=>s[7]).length)
    assert(stream.start>=0&&stream.end<=b.ms+.001&&stream.duration>0)
    assert(stream.end-stream.start+.001>=stream.duration)
    for(const [i,s] of subset.entries()){
      assert.equal(s[12],i+b.warmup/4)
      assert(s[1]>=stream.start&&s[1]+s[4]<=stream.end+.001)
    }
  }
}
function verify(r){
  const {source,wake}=identity(r.wake.proof)
  assert.deepEqual(r.wake,wake)
  for(const [f,v] of Object.entries(source))assert.equal(r.source[f],v,f)
  assert.deepEqual(Object.keys(r.apps),['vessel'])
  assert.deepEqual(r.apps.vessel.binary,wake.reference)
  assert.equal(json(baseline).archive,r.identity.archive)
  const {payload,count,entries}=r.apps.vessel.variant
  assert.deepEqual(Object.keys(entries),['early'])
  assert.equal(entries.early.host,wake.hosts.early.sha256)
  assert.notEqual(entries.early.sha256,wake.reference.sha256)
  assert.match(entries.early.sha256,/^[a-f0-9]{64}$/)
  assert.match(payload,/^[a-f0-9]{64}$/)
  assert(count>100)
  for(const block of r.http)split(r.tag,block)
}
async function harness(proof){
  const dir=mkdtempSync(join(tmpdir(),'vessel-write-'))
  try{
    let s=text(collector).replace(/from '([.][^']+)'/g,(_,f)=>"from '"+new URL(f,pathToFileURL(collector)).href+"'")
      .replaceAll('import.meta.dirname',JSON.stringify(folder))
    s=replace(s,/function policy\(mode\)[^]*?(?=const command=mount)/,'const policy=mode=>hooks.design(mode)\n')
    s=replace(s,'/input/standalone/frameworks/linux-worker.mjs','/input/standalone/frameworks/write-worker.mjs')
    s=replace(s,'    const req={identity,test:r.test,','    const req={wake:hooks.prepare(base,r,hooks.proof),identity,test:r.test,')
    s=replace(s,'  verifyMachine(r)','  verifyMachine(r)\n  hooks.verify(r)')
    s=replace(s,'binary:r.apps.vessel.binary,...stats',
      'binary:r.apps.vessel.binary,variant:r.apps.vessel.variant,proof:r.wake.proof,...stats')
    s+='\nlet hooks\nexport function delegate(e){hooks=e;return {collect,audit}}\n'
    const m=await import(pathToFileURL(save(join(dir,'host.mjs'),s)))
    return m.delegate({prepare,verify,proof,design})
  }finally{rmSync(dir,{recursive:true,force:true})}
}
if(import.meta.filename===process.argv[1]){
  const [tag,mode,proof]=process.argv.slice(2)
  const {collect,audit}=await harness(proof)
  if(tag==='--source')console.log(hash(guest()))
  else{
    label(tag)
    if(!['--check','--score'].includes(mode))await collect(tag,'local',mode)
    const s=audit(tag)
    assert.equal(s.errors,0)
    report(s,mode==='--check')
  }
}
