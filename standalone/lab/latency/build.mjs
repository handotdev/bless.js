// Record times at both queues without changing the app, Blood, VM or
// payload. The checked transform runs only in a private host build.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {verifyHost} from '../../vessel/native.mjs'
import {area,here,label,replace,text,save,make} from '../../vessel/shared.mjs'

const transform=join(import.meta.dirname,'instrument.mjs')
export const target='linux-arm64'
export const snippet=join(import.meta.dirname,'stages.c')
export async function build(tag){
  const dir=make(join(area,'latency',label(tag)))
  const base=join(here,'native.mjs')
  let code=text(base).replace(/from '([.][^']+)'/g,(_,f)=>"from '"+new URL(f,pathToFileURL(base)).href+"'")
  code="import {instrument} from '"+pathToFileURL(transform).href+"'\n"+code
  const hook="  save(join(study,'package.blood'),definition)"
  code=replace(code,hook,"  record("+JSON.stringify(import.meta.filename)+")\n"+
    "  record("+JSON.stringify(transform)+")\n"+
    "  instrument(bridge,text(record("+JSON.stringify(snippet)+")))\n"+hook)
  code=replace(code,'started,ended:stamp(),run,target,variant,source',
    "started,ended:stamp(),run,target,variant:'latency',source")
  const {buildHost}=await import(pathToFileURL(save(join(dir,'compile.mjs'),code)))
  buildHost(tag,target,'wired')
}
export function verify(tag){
  const r=verifyHost(tag,target),base=verifyHost('release-01',target)
  assert.equal(r.variant,'latency')
  assert.deepEqual(r.bloodSource,base.bloodSource)
  assert.deepEqual(Object.keys(r.generated).filter(f=>r.generated[f]!==base.generated[f]),['queue.c'])
  assert.notEqual(r.info.sha256,base.info.sha256)
  return r.info
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode]=process.argv.slice(2)
  if(mode!=='--check')await build(tag)
  console.log(tag,verify(tag).sha256)
}
