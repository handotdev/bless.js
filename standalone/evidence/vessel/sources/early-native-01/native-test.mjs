// Compile the queue from the lab host itself. The shim in permit.test.c
// supplies a socket pair and deterministic return values at the write call.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdtempSync,rmSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {stage,receipt} from '../../vessel/native.mjs'
import {copy,digest,evidence,work,stamp,label,recording,save,json,print,replay} from '../../vessel/shared.mjs'
import {audit,local} from './build.mjs'

const target='darwin-arm64'
const cases=['address,undefined','thread']
const sources=['queue.c','engine.h','adapter.h','payload.h']
const flags=mode=>['-std=c11','-D_DARWIN_C_SOURCE','-O1','-g','-Wall','-Wextra','-Werror','-fno-omit-frame-pointer',
  '-fsanitize='+mode,'-fno-sanitize-recover=all','-pthread','permit.test.c','-o','probe']
const file=tag=>join(evidence,'early-write',label(tag)+'.json')
function inputs(host){
  const {source,log}=recording()
  const meta=audit(host,target)
  for(const f of [import.meta.filename,local('permit.test.c'),receipt(host,target)])log(f)
  const generated=Object.fromEntries(sources.map(f=>[f,meta.generated[f]]))
  return {host,source,generated}
}
function parse(out,err){
  const m=out.match(/^overlap 12000 sent (\d+) canceled (\d+)\nPASS\n$/)
  const info=err.match(/^Vessel writes: (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+)\n$/)
  assert(m&&info,out+'\n'+err)
  const [sent,canceled]=m.slice(1).map(Number)
  assert.equal(sent+canceled,12000)
  assert(Math.min(sent,canceled)>=4000)
  const [grants,skipped,complete,partial,deferred,failures,withdrawn,live]=info.slice(1).map(Number)
  assert(grants>12000&&skipped>0&&partial===1&&failures===1&&complete>=sent&&deferred>=canceled)
  assert.equal(grants,withdrawn)
  assert.equal(live,0)
  return {sent,canceled,grants,skipped,complete,partial,deferred,failures,withdrawn,live}
}
function run(tag,host){
  const body={tag,...inputs(host),started:stamp(),target,passed:false,runs:[]}
  const dir=mkdtempSync(join(work,'permit-'))
  try{
    assert.equal(process.platform+'-'+process.arch,target)
    const cwd={cwd:dir,timeout:60000,encoding:'utf8'}
    body.clang=execFileSync('/usr/bin/clang',['--version'],cwd).split('\n')[0]
    for(const name of sources){
      const path=copy(join(stage(host,target),name),join(dir,name))
      assert.equal(body.generated[name],digest(path))
    }
    copy(local('permit.test.c'),join(dir,'permit.test.c'))
    for(const mode of cases){
      const args=flags(mode)
      const row={mode,args}
      body.runs.push(row)
      execFileSync('/usr/bin/clang',args,cwd)
      const env={PATH:'/usr/bin:/bin',HOME:dir,TMPDIR:dir,VESSEL_EARLY_REPORT:'1'}
      // A runtime diagnostic or unexpected stderr output also fails the test.
      const cmd=execFileSync('/bin/sh',['-c','./probe 2> result.txt'],{...cwd,env})
      row.out=cmd
      row.err=execFileSync('/bin/cat',['result.txt'],cwd)
      row.stats=parse(row.out,row.err)
    }
    body.passed=true
  }catch(error){
    const commandError=String(error.message).replaceAll(dir,'<probe>')
    const stderr=existsSync(join(dir,'result.txt'))?execFileSync('/bin/cat',[join(dir,'result.txt')],{encoding:'utf8'}):''
    body.failure=(commandError+'\n'+stderr).replaceAll(dir,'<probe>').slice(0,2400)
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
  assert(r.tag===tag&&r.passed&&r.target===target&&r.ended>r.started)
  const {source,generated}=inputs(r.host)
  replay(r.source)
  assert.deepEqual(r.source,source)
  assert.deepEqual(r.generated,generated)
  assert.deepEqual(r.runs.map(row=>row.mode),cases)
  for(const row of r.runs){
    assert.deepEqual(row.args,flags(row.mode))
    assert.deepEqual(row.stats,parse(row.out,row.err))
    console.log('Checked',row.mode,row.stats.grants,'grants and',row.stats.withdrawn,'withdrawals')
  }
}
const [tag,host]=process.argv.slice(2)
if(host!=='--check'){
  assert(!existsSync(file(tag)))
  run(tag,label(host))
}
verify(tag)
