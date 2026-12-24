// Compile the same queue and permit test against each target's headers.
// The Linux guest has the cached compiler from the native build. Use a
// hard timeout on the actual test process on both platforms.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {chmodSync,mkdtempSync,rmSync,existsSync} from 'node:fs'
import {execFileSync,spawnSync} from 'node:child_process'
import {stage,receipt} from '../../vessel/native.mjs'
import {copy,digest,evidence,work,stamp,label,recording,save,json,print,replay} from '../../vessel/shared.mjs'
import {audit,local} from './build.mjs'

const mac='darwin-arm64',linux='linux-arm64'
const cases=[[mac,'undefined'],[linux,'address,undefined'],[linux,'thread']]
const sources=['queue.c','engine.h','adapter.h','payload.h']
const image='bless-local-asan:0.1'
const sql='/build/.work/standalone/download/sqlite-amalgamation-3550000'
const flags=(target,mode)=>['-std=c11',...target===mac?['-D_DARWIN_C_SOURCE']:['-D_GNU_SOURCE','-isystem',sql],
  '-O1','-g','-Wall','-Wextra','-Werror','-fno-omit-frame-pointer',
  '-fsanitize='+mode,'-fno-sanitize-recover=all','-pthread','permit.test.c','-o','probe']
const file=tag=>join(evidence,'early-write',label(tag)+'.json')
const container=(dir,id)=>['run','--rm','--pull=never','--platform','linux/arm64','--network','none',
  '--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--pids-limit','64',
  '--user','65532:65532','--workdir','/tmp','--tmpfs','/tmp:rw,exec,nosuid,nodev,size=134217728,mode=1777',
  '--mount','type=bind,src='+dir+',dst=/src,readonly','--env','VESSEL_EARLY_REPORT=1',id]
const script='cp /src/* . && clang-19 "$@" && exec timeout -s KILL 35 ./probe'
function inputs(host){
  const {source,log}=recording(),generated={}
  for(const f of [import.meta.filename,local('permit.test.c')])log(f)
  for(const target of [mac,linux]){
    const meta=audit(host,target)
    log(receipt(host,target))
    generated[target]=Object.fromEntries(sources.map(f=>[f,meta.generated[f]]))
  }
  assert.deepEqual(generated[mac],generated[linux])
  return {host,source,generated}
}
function parse(out,err){
  const m=out.match(/^revocation during write guarded\noverlap 12000 sent (\d+) canceled (\d+)\nPASS\n$/)
  const info=err.match(/^Vessel writes: (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+)\n$/)
  assert(m&&info,out+'\n'+err)
  const [sent,canceled]=m.slice(1).map(Number)
  assert.equal(sent+canceled,12000)
  assert(Math.min(sent,canceled)>=4000)
  const [grants,skipped,complete,partial,deferred,failures,withdrawn,live]=info.slice(1).map(Number)
  assert(grants>12000&&skipped>=2&&partial===1&&failures===1&&complete>=sent&&deferred>=canceled)
  assert.equal(grants,withdrawn)
  assert.equal(live,0)
  return {sent,canceled,grants,skipped,complete,partial,deferred,failures,withdrawn,live}
}
function run(tag,host){
  const body={tag,...inputs(host),started:stamp(),passed:false,runs:[]}
  const dir=mkdtempSync(join(work,'permit-'))
  try{
    assert.equal(process.platform+'-'+process.arch,mac)
    const opts={cwd:dir,timeout:60000,encoding:'utf8',killSignal:'SIGKILL'}
    chmodSync(dir,0o755)
    const localCommand=(name,...args)=>execFileSync(name,args,opts).trim()
    body.image=localCommand('docker','image','inspect',image,'--format','{{.Id}}')
    assert.match(body.image,/^sha256:[a-f0-9]{64}$/)
    body.command=container('<input>',body.image)
    body.clang={
      [mac]:localCommand('/usr/bin/clang','--version').split('\n')[0],
      [linux]:localCommand('docker',...container(dir,body.image),'clang-19','--version').split('\n')[0]
    }
    for(const [target,mode] of cases){
      const args=flags(target,mode)
      const row={target,mode,args}
      body.runs.push(row)
      const base=mkdtempSync(join(dir,'input-'))
      chmodSync(base,0o755)
      for(const name of sources){
        const path=copy(join(stage(host,target),name),join(base,name))
        assert.equal(body.generated[target][name],digest(path))
        chmodSync(path,0o644)
      }
      chmodSync(copy(local('permit.test.c'),join(base,'permit.test.c')),0o644)
      if(target===mac)execFileSync('/usr/bin/clang',args,{...opts,cwd:base})
      const env={PATH:'/usr/bin:/bin',HOME:base,TMPDIR:base,VESSEL_EARLY_REPORT:'1'}
      const result=target===mac?spawnSync('./probe',[],{...opts,cwd:base,env}):
        spawnSync('docker',[...container(base,body.image),'sh','-ec',script,'probe',...args],opts)
      row.out=result.stdout
      row.err=result.stderr
      row.code=result.status
      row.signal=result.signal
      if(result.error)throw result.error
      assert.equal(row.code,0,row.err?.slice(-1200))
      row.stats=parse(row.out,row.err)
      console.log(target,mode,row.out.trim())
    }
    body.passed=true
  }catch(error){
    body.failure=String(error.message).replaceAll(dir,'<probe>').slice(0,2400)
    console.error(body.failure)
    throw error
  }finally{
    body.ended=stamp()
    save(file(tag),print(body))
    rmSync(dir,{recursive:true,force:true})
  }
}
function verify(tag){
  const r=json(file(tag))
  assert(r.tag===tag&&r.passed&&r.ended>r.started)
  const {source,generated}=inputs(r.host)
  replay(r.source)
  assert.deepEqual(r.source,source)
  assert.deepEqual(r.generated,generated)
  assert.deepEqual(r.runs.map(row=>[row.target,row.mode]),cases)
  assert.match(r.image,/^sha256:[a-f0-9]{64}$/)
  assert.match(r.clang[linux],/clang version 19[.]1[.]7/)
  assert.match(r.clang[mac],/Apple clang/)
  assert.deepEqual(r.command,container('<input>',r.image))
  for(const row of r.runs){
    assert.equal(row.code,0)
    assert.equal(row.signal,null)
    assert.deepEqual(row.args,flags(row.target,row.mode))
    assert.deepEqual(row.stats,parse(row.out,row.err))
    console.log('Checked',row.target,row.mode,row.stats.grants,'grants and',row.stats.withdrawn,'withdrawals')
  }
}
const [tag,host]=process.argv.slice(2)
if(host!=='--check'){
  assert(!existsSync(file(tag)))
  run(tag,label(host))
}
verify(tag)
