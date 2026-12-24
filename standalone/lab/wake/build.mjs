// Reuse the release compiler with a checked hook just before source output.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {verifyHost} from '../../vessel/native.mjs'
import {area,here,label,replace,text,save,make} from '../../vessel/shared.mjs'
import {kinds} from './changes.mjs'

export async function build(tag,target,kind){
  assert(kinds.includes(kind))
  assert(target==='linux-arm64'||target==='darwin-arm64'&&kind==='idle')
  const dir=make(join(area,'wake',label(tag),target))
  const base=join(here,'native.mjs')
  const file=join(import.meta.dirname,'changes.mjs')
  const snippet=join(import.meta.dirname,'idle.c')
  let body=text(base).replace(/from '([.][^']+)'/g,(_,f)=>"from '"+new URL(f,pathToFileURL(base)).href+"'")
  body="import {transform} from '"+pathToFileURL(file).href+"'\n"+body
  const hook="  save(join(study,'package.blood'),definition)"
  body=replace(body,hook,
    "  record("+JSON.stringify(import.meta.filename)+")\n"+
    "  record("+JSON.stringify(file)+")\n"+
    "  transform(bridge,"+JSON.stringify(kind)+",target,()=>text(record("+JSON.stringify(snippet)+")))\n"+hook)
  body=replace(body,'started,ended:stamp(),run,target,variant,source',
    'started,ended:stamp(),run,target,variant:'+JSON.stringify('wake-'+kind)+',source')
  const script=save(join(dir,'build.mjs'),body)
  const {buildHost}=await import(pathToFileURL(script))
  buildHost(tag,target,'wired')
  const r=verifyHost(tag,target),baseHost=verifyHost('release-01',target)
  assert.equal(r.variant,'wake-'+kind)
  assert.deepEqual(r.bloodSource,baseHost.bloodSource)
  const changed=Object.keys(r.generated).filter(f=>r.generated[f]!==baseHost.generated[f]).sort()
  assert.deepEqual(changed,kind==='event'?['queue.c']:['engine.h','queue.c','worker.c'])
  assert.notEqual(r.info.sha256,baseHost.info.sha256)
  console.log(kind,target,changed,r.info.sha256)
}
if(process.argv[1]===import.meta.filename){
  const [tag,target,kind]=process.argv.slice(2)
  if(kind==='--check')verifyHost(tag,target)
  else await build(tag,target,kind)
}
