// Keep the published Linux experiment pinned. This comparison uses the
// same build, request generator, process meter, verifier and control, with
// an explicit extra executable directory per wake-up strategy.
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,rmSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {receipt,verifyHost,runtime} from '../../vessel/native.mjs'
import {here,root,path,copy,save,hash,text,json,digest,label,replace,print} from '../../vessel/shared.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {report} from '../../frameworks/trials.mjs'
import {kinds} from './changes.mjs'

const local=import.meta.dirname
const original=join(root,'standalone/frameworks/linux.mjs')
const worker=join(dirname(original),'linux-worker.mjs')
const target='linux-arm64'
const jobs={event:'wake-fd-01',idle:'wake-idle-01',combined:'wake-both-01'}
const anchor='vessel-linux-01'
const baseline=join(evidence(anchor),'summary.json')
const production=receipt('release-01',target)
const add=[join(local,'build.mjs'),join(local,'idle.c'),join(local,'changes.mjs'),join(local,'binaries.mjs'),
  import.meta.filename,join(here,'executable.mjs'),baseline,production]
const delta=kind=>kind==='event'?['queue.c']:['engine.h','queue.c','worker.c']
function settings(mode){
  assert(['test','study'].includes(mode))
  const test=mode==='test'
  return {mode,arms:['vessel','event','node','idle','combined'],rounds:test?1:20,samples:test?4096:10000,
    warmup:test?256:1024,idleMs:test?200:900,pages:100,coldRounds:0,
    lanes:[['ssr',1],['ssr',32],['json',1],['json',32],['static',1],['static',32]]}
}
function guest(){
  let body="import {variants} from './binaries.mjs'\n"+text(worker)
  body=replace(body,"const engine=id=>['vessel','two','four'].includes(id)",
    "const engine=id=>id==='vessel'||Object.hasOwn(input.wake.hosts,id)")
  body=replace(body,'  return result\n}\nfunction command',
    '  assert.equal(id,"vessel")\n  result.wake=variants(dir,name,input,result.binary)\n  return result\n}\nfunction command')
  body=replace(body,"  return ['./'+name,...address,...id==='vessel'?[]:['--workers',id==='two'?'2':'4']]",
    "  assert.equal(engine(id),'standalone')\n  return ['./'+name,...address]")
  body=replace(body,"cwd:direct?join(dir,'dist'):rootOf(id)","cwd:direct?join(dir,id==='vessel'?'dist':id):rootOf(id)")
  body=replace(body,"  const start=performance.now(),child=spawn(",
    `  if(direct){
    const expected=id==='vessel'?input.wake.reference.sha256:activeVariants[id].sha256
    assert.equal(digest(join(opts.cwd,name)),expected)
  }
  const start=performance.now(),child=spawn(`)
  body=replace(body,'const seen=new Set()','const seen=new Set()\nlet activeVariants')
  body=replace(body,"  await packet('build',prepare(id))","  const built=prepare(id)\n  activeVariants=built.wake.entries\n  await packet('build',built)")
  return body
}
function hostInfo(kind,archive){
  const job=jobs[kind]
  const meta=json(receipt(job,target))
  const base=json(production)
  assert.equal(meta.variant,'wake-'+kind)
  assert.equal(meta.run,job)
  assert.equal(base.info.sha256,archive.host)
  assert.deepEqual(meta.bloodSource,base.bloodSource)
  assert.deepEqual(Object.keys(meta.generated).filter(f=>base.generated[f]!==meta.generated[f]).sort(),delta(kind))
  for(const field of ['version','target','shared','licenseSha256','blood','js','sqlite','mbedtls','curl','components'])
    assert.deepEqual(meta.info[field],base.info[field],field)
  for(const f of [join(local,'build.mjs'),join(local,'changes.mjs'),...kind==='event'?[]:[join(local,'idle.c')]])
    assert.equal(meta.source[path(f)],digest(f))
  return meta.info
}
function prepare(base,r){
  const source=guest()
  const lib=join(base,'standalone/frameworks')
  save(join(lib,'wake-worker.mjs'),source)
  copy(join(local,'binaries.mjs'),join(lib,'binaries.mjs'))
  copy(join(here,'executable.mjs'),join(lib,'executable.mjs'))
  const reference=json(baseline).binary,hosts={}
  for(const f of add)r.source[path(f)]=digest(f)
  for(const kind of kinds){
    const job=jobs[kind]
    const info=hostInfo(kind,reference)
    assert.deepEqual(verifyHost(job,target).info,info)
    r.source[path(receipt(job,target))]=digest(receipt(job,target))
    const exe=copy(join(runtime(job,target),'vessel'),join(base,kind+'.host'))
    assert.equal(digest(exe),info.sha256)
    hosts[kind]={sha256:info.sha256,locator:info.locator}
  }
  r.wake={reference,hosts,worker:hash(source)}
  return r.wake
}
function verify(r){
  const anchor=json(baseline)
  assert.equal(anchor.archive,r.identity.archive)
  assert.deepEqual(r.apps.vessel.binary,anchor.binary)
  assert.deepEqual(r.wake.reference,anchor.binary)
  assert.equal(r.wake.worker,hash(guest()))
  assert.deepEqual(Object.keys(r.apps),['vessel'])
  const {entries,payload,count}=r.apps.vessel.wake
  assert.equal(Object.keys(entries).length,kinds.length)
  assert.match(payload,/^[0-9a-f]{64}$/)
  assert(count>100)
  for(const kind of kinds){
    const {sha256,locator}=hostInfo(kind,anchor.binary)
    assert.deepEqual(r.wake.hosts[kind],{sha256,locator})
    assert.equal(entries[kind].host,sha256)
    assert.match(entries[kind].sha256,/^[0-9a-f]{64}$/)
  }
  assert.equal(new Set([anchor.binary.sha256,...Object.values(entries).map(v=>v.sha256)]).size,4)
}
// Generate the small harness variation in a fresh temporary directory.
// The patched module delegates preparation and verification to this module.
async function harness(){
  const tmp=mkdtempSync(join(tmpdir(),'vessel-queue-'))
  try{
    let src=text(original).replace(/from '([.][^']+)'/g,(_,f)=>"from '"+new URL(f,pathToFileURL(original)).href+"'")
      .replaceAll('import.meta.dirname',JSON.stringify(dirname(original)))
    src=replace(src,/function policy\(mode\)[^]*?(?=const command=mount)/,'const policy=mode=>hooks.settings(mode)\n')
    src=replace(src,'/input/standalone/frameworks/linux-worker.mjs','/input/standalone/frameworks/wake-worker.mjs')
    src=replace(src,'    const req={identity,test:r.test,','    const req={wake:hooks.prepare(base,r),identity,test:r.test,')
    src=replace(src,'  verifyMachine(r)','  verifyMachine(r)\n  hooks.verify(r)')
    src=replace(src,'binary:r.apps.vessel.binary,...stats','binary:r.apps.vessel.binary,wake:r.apps.vessel.wake,...stats')
    src+='\nlet hooks\nexport function delegate(callbacks){hooks=callbacks;return {collect,audit}}\n'
    const file=save(join(tmp,'host.mjs'),src)
    const mod=await import(pathToFileURL(file))
    return mod.delegate({settings,prepare,verify})
  }finally{rmSync(tmp,{recursive:true,force:true})}
}
export async function study(tag,mode){
  label(tag)
  const {collect,audit}=await harness()
  if(mode!=='--check'&&mode!=='--score')await collect(tag,'local',mode)
  const result=audit(tag)
  report(result,mode==='--check')
}
if(import.meta.filename===process.argv[1]){
  const [tag,mode]=process.argv.slice(2)
  if(tag==='--source'){
    await harness()
    console.log(hash(guest()))
  }else await study(tag,mode)
}
