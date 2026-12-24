// Build to a new private location. No changes to the SDK or the release.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {apply,includeWithdraw} from './apply.mjs'
import {verifyHost,receipt,stage} from '../../vessel/native.mjs'
import {area,here,make,text,label,digest,save,json,path,replay,replace,hash,targets} from '../../vessel/shared.mjs'

export const local=name=>join(import.meta.dirname,name)
const body=local('permit.c'),hook=local('apply.mjs')
const files=['embedded.blood','transport.blood']
const bridge=['engine.h','queue.c']
const pick=(location,names)=>Object.fromEntries(names.map(f=>[f,text(join(location,f))]))
const changed=(a,b)=>{
  assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort())
  return Object.keys(a).filter(f=>a[f]!==b[f]).sort()
}

export function edit(target){
  const origin=stage('release-01',target)
  const src=pick(join(origin,'src'),files),native=pick(origin,bridge)
  const r=json(receipt('release-01',target))
  for(const f of files)assert.equal(hash(src[f]),r.bloodSource[f],f)
  for(const f of bridge)assert.equal(hash(native[f]),r.generated[f],f)
  apply(src,native,text(body))
  const definition=includeWithdraw(text(join(origin,'package.blood')))
  return {...src,...native,'package.blood':definition}
}
export function audit(tag,target){
  assert(targets.includes(target))
  const v=json(receipt(tag,target)),r=json(receipt('release-01',target))
  assert.equal(v.variant,'early-write')
  const symbols=v.definition.match(/symbols: \[([^\]]+)\]/)[1]
  assert.equal(symbols.split('"vessel_withdraw"').length,2)
  assert.equal(v.definition,includeWithdraw(v.definition.replace(', "vessel_withdraw"','')))
  assert.equal(r.variant,'wired')
  assert.equal(v.run,tag)
  assert.equal(v.target,target)
  assert.deepEqual(Object.keys(v.checks),target==='darwin-arm64'?['test','check','lint']:[])
  replay(v.source)
  for(const f of [import.meta.filename,body,hook])assert.equal(v.source[path(f)],digest(f))
  assert.deepEqual(changed(v.generated,r.generated),bridge)
  assert.deepEqual(changed(v.bloodSource,r.bloodSource),files)
  for(const k of ['target','framework','version','shared','licenseSha256','blood','sqlite','js','mbedtls','curl','components'])
    assert.deepEqual(v.info[k],r.info[k],k)
  assert.notEqual(v.info.sha256,r.info.sha256)
  return v
}
async function build(tag,target) {
  assert(targets.includes(target))
  const dir=make(join(area,'early-write',label(tag),target))
  const base=join(here,'native.mjs')
  const url=name=>pathToFileURL(name).href
  let program="import {apply,includeWithdraw} from '"+url(hook)+"'\n"+text(base).replace(/from '([.][^']+)'/g,
    (_,rel)=>"from '"+new URL(rel,url(base)).href+"'")
  const point="  save(join(study,'package.blood'),definition)"
  program=replace(program,point,[
    '  record('+JSON.stringify(import.meta.filename)+')',
    '  record('+JSON.stringify(hook)+')',
    '  apply(code,bridge,text(record('+JSON.stringify(body)+')))',
    "  const granted=includeWithdraw(definition)",
    "  save(join(study,'package.blood'),granted)"
  ].join('\n'))
  const step="  const output=make(runtime(run,target))"
  program=replace(program,step,[
    "  const checks={}",
    "  if(target==='darwin-arm64')for(const op of ['test','check','lint'])checks[op]=cmd(blood,op).replaceAll(study,'<src>').slice(-360)",
    step
  ].join('\n'))
  program=replace(program,'started,ended:stamp(),run,target,variant,source',
    "started,ended:stamp(),run,target,variant:'early-write',definition:granted,checks,source")
  const {buildHost}=await import(url(save(join(dir,'build.mjs'),program)))
  buildHost(tag,target,'wired')
  verifyHost(tag,target)
  verifyHost('release-01',target)
}
if(process.argv[1]===import.meta.filename){
  const [tag,target,mode]=process.argv.slice(2)
  if(tag==='--source'){
    const edited=edit(target)
    for(const [name,value] of Object.entries(edited))console.log(name,hash(value))
  }else{
    if(!mode)await build(tag,target)
    else assert.equal(mode,'--check')
    console.log(tag,target,audit(tag,target).info.sha256)
  }
}
