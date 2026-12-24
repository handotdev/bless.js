// Capture the queue timings in the isolated arm64 guest. Both listeners
// use byte-identical application data. The third arm is the direct adapter.
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,rmSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {receipt,runtime} from '../../vessel/native.mjs'
import {here,root,path,copy,save,hash,text,json,digest,label,replace,replay} from '../../vessel/shared.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {report} from '../../frameworks/trials.mjs'
import {target,verify as checkHost,snippet} from './build.mjs'
import {analyze} from './decode.mjs'

const local=import.meta.dirname
const original=join(root,'standalone/frameworks/linux.mjs')
const worker=join(dirname(original),'linux-worker.mjs')
const assemble=join(local,'../wake/binaries.mjs')
const baseline=join(evidence('vessel-linux-01'),'summary.json')
const production=receipt('release-01',target)
const deps=[import.meta.filename,join(local,'build.mjs'),join(local,'instrument.mjs'),join(local,'decode.mjs'),snippet,assemble,
  join(here,'executable.mjs'),baseline,production]
function settings(mode){
  assert(['test','study'].includes(mode))
  const test=mode==='test'
  return {mode,arms:['vessel','clocked','node'],rounds:test?1:18,samples:test?4096:10000,
    warmup:test?256:1024,idleMs:test?200:900,pages:100,coldRounds:0,
    lanes:[['ssr',1],['ssr',32],['json',1],['json',32]]}
}
export function guest(){
  let code="import {variants} from './binaries.mjs'\n"+text(worker)
  const patch=(a,b)=>{code=replace(code,a,b)}
  patch("const engine=id=>['vessel','two','four'].includes(id)","const engine=id=>['vessel','clocked'].includes(id)")
  patch('  return result\n}\nfunction command',
    '  assert.equal(id,"vessel")\n  result.variant=variants(dir,name,input,result.binary)\n  return result\n}\nfunction command')
  patch("  return ['./'+name,...address,...id==='vessel'?[]:['--workers',id==='two'?'2':'4']]",
    "  assert.equal(engine(id),'standalone')\n  return ['./'+name,...address]")
  patch("cwd:direct?join(dir,'dist'):rootOf(id)","cwd:direct?join(dir,id==='vessel'?'dist':id):rootOf(id)")
  patch('async function serve(id,fn){','let built\nasync function serve(id,fn,index){')
  patch("  await packet('build',prepare(id))","  built=prepare(id)\n  await packet('build',built)")
  patch('    await serve(id,async s=>{\n      const read=', '    const runBlock=async s=>{\n      const read=')
  patch("      }\n    })\n  }\n}\nawait packet('complete'",
        "      }\n    }\n    await serve(id,runBlock,index)\n  }\n}\nawait packet('complete'")
  patch('  const start=performance.now(),child=spawn(',`  if(direct){
    const expected=id==='vessel'?input.wake.reference.sha256:built.variant.entries.clocked.sha256
    assert.equal(digest(join(opts.cwd,name)),expected)
  }
  const trace=id==='clocked' && Number.isInteger(index)?join(home,'stage-'+index+'.bin'):null
  if(trace)opts.env.VESSEL_STAGE_FILE=trace
  const start=performance.now(),child=spawn(`)
  patch("    assert.notEqual(result.signal,'SIGKILL','forced termination')",`    assert.notEqual(result.signal,'SIGKILL','forced termination')
    if(trace){
      assert.equal(result.code,0)
      const bytes=readFileSync(trace)
      assert.equal(bytes.length,test.lanes.length*(test.samples+test.warmup)*64)
      const raw=gzipSync(bytes,{level:1})
      await packet('stages',{id,index,sha256:hash(raw),raw:raw.toString('base64')})
    }`)
  return code
}

function inventory(job){
  const file=receipt(label(job),target)
  const meta=json(file),base=json(production)
  assert.equal(meta.variant,'latency')
  assert.equal(meta.run,job)
  replay(meta.source)
  for(const f of [join(local,'build.mjs'),join(local,'instrument.mjs'),snippet])assert.equal(meta.source[path(f)],digest(f))
  assert.deepEqual(meta.bloodSource,base.bloodSource)
  assert.deepEqual(Object.keys(meta.generated).filter(f=>base.generated[f]!==meta.generated[f]),['queue.c'])
  for(const field of ['version','target','shared','licenseSha256','blood','js','sqlite','mbedtls','curl','components'])
    assert.deepEqual(meta.info[field],base.info[field],field)
  const reference=json(baseline).binary
  assert.equal(reference.host,base.info.sha256)
  return {job,worker:hash(guest()),reference,hosts:{clocked:{sha256:meta.info.sha256,locator:meta.info.locator}}}
}
function prepare(base,r,job){
  const lib=join(base,'standalone/frameworks')
  save(join(lib,'stage-worker.mjs'),guest())
  copy(assemble,join(lib,'binaries.mjs'))
  copy(join(here,'executable.mjs'),join(lib,'executable.mjs'))
  for(const f of [...deps,receipt(job,target)])r.source[path(f)]=digest(f)
  r.wake=inventory(job)
  const host=copy(join(runtime(job,target),'vessel'),join(base,'clocked.host'))
  assert.equal(digest(host),r.wake.hosts.clocked.sha256)
  assert.equal(checkHost(job).sha256,r.wake.hosts.clocked.sha256)
  return r.wake
}
function verify(r){
  const expected=inventory(r.wake.job)
  assert.deepEqual(r.wake,expected)
  assert.deepEqual(Object.keys(r.apps),['vessel'])
  assert.deepEqual(r.apps.vessel.binary,expected.reference)
  assert.equal(json(baseline).archive,r.identity.archive)
  for(const f of [...deps,receipt(r.wake.job,target)])assert.equal(r.source[path(f)],digest(f))
  const {entries,payload,count}=r.apps.vessel.variant
  assert.deepEqual(Object.keys(entries),['clocked'])
  assert.match(payload,/^[0-9a-f]{64}$/)
  assert(count>100)
  assert.equal(entries.clocked.host,expected.hosts.clocked.sha256)
  assert.match(entries.clocked.sha256,/^[0-9a-f]{64}$/)
  assert.notEqual(entries.clocked.sha256,expected.reference.sha256)
  return analyze(r)
}

function capture(r,dir,v){
  assert.equal(v.id,'clocked')
  const last=r.processes.at(-1)
  assert.equal(last.index,v.index)
  assert.equal(last.id,v.id)
  assert(!last.trace&&Number.isSafeInteger(v.index)&&v.index>=0&&v.index<r.test.rounds)
  const file='samples/'+v.index+'-queues.bin.gz'
  const b=Buffer.from(v.raw,'base64')
  assert.equal(hash(b),v.sha256)
  save(join(dir,file),b)
  last.trace={file,sha256:v.sha256}
}
async function harness(job){
  const tmp=mkdtempSync(join(tmpdir(),'vessel-latency-'))
  try{
    let src=text(original).replace(/from '([.][^']+)'/g,(_,f)=>"from '"+new URL(f,pathToFileURL(original)).href+"'")
      .replaceAll('import.meta.dirname',JSON.stringify(dirname(original)))
    const patch=(a,b)=>{src=replace(src,a,b)}
    patch(/function policy\(mode\)[^]*?(?=const command=mount)/,'const policy=mode=>hooks.settings(mode)\n')
    patch('/input/standalone/frameworks/linux-worker.mjs','/input/standalone/frameworks/stage-worker.mjs')
    patch('    const req={identity,test:r.test,','    const req={wake:hooks.prepare(base,r,hooks.job),identity,test:r.test,')
    patch("    }else if(type==='complete'){","    }else if(type==='stages'){hooks.capture(r,dir,v)\n    }else if(type==='complete'){")
    patch('  verifyMachine(r)','  verifyMachine(r)\n  const stages=hooks.verify(r)')
    patch('binary:r.apps.vessel.binary,...stats','binary:r.apps.vessel.binary,variant:r.apps.vessel.variant,stages,...stats')
    src+='\nlet hooks\nexport function delegate(api){hooks=api;return {collect,audit}}\n'
    const file=save(join(tmp,'host.mjs'),src)
    const mod=await import(pathToFileURL(file))
    return mod.delegate({settings,prepare,verify,capture,job})
  }finally{rmSync(tmp,{recursive:true,force:true})}
}
if(import.meta.filename===process.argv[1]){
  const [tag,mode,job]=process.argv.slice(2)
  const {collect,audit}=await harness(job)
  if(tag==='--source')console.log(hash(guest()))
  else{
    label(tag)
    if(mode!=='--check'&&mode!=='--score')await collect(tag,'local',mode)
    const s=audit(tag)
    report(s,mode==='--check')
    console.log(s.stages.measured,'timed requests with both queue crossings')
  }
}
