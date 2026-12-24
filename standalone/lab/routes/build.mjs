// Build a second runtime template with the release compiler. Only the
// dispatch rule selection in routes.blood may differ.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {here,area,make,label,replace,text,digest,json,replay,save} from '../../vessel/shared.mjs'
import {verifyHost,receipt} from '../../vessel/native.mjs'
import {local,indexCode} from './transform.mjs'

function compare(r,base){
  assert.equal(r.variant,'route-index')
  assert.equal(base.variant,'wired')
  assert.deepEqual(r.generated,base.generated)
  assert.deepEqual(Object.keys(r.bloodSource),Object.keys(base.bloodSource))
  assert.deepEqual(Object.keys(r.bloodSource).filter(f=>r.bloodSource[f]!==base.bloodSource[f]),['routes.blood'])
  assert.notEqual(r.info.sha256,base.info.sha256)
  assert.equal(r.info.licenseSha256,base.info.licenseSha256)
  assert.equal(r.info.js,base.info.js)
  assert.equal(r.info.target,base.info.target)
}
export function audit(tag,target){
  const r=json(receipt(tag,target))
  assert.equal(r.run,tag)
  assert.equal(r.target,target)
  replay(r.source)
  assert.equal(r.source['standalone/lab/routes/index.blood'],digest(indexCode))
  compare(r,json(receipt('release-01',target)))
  return r
}
export async function build(tag,target){
  assert(['linux-arm64','darwin-arm64','linux-x64'].includes(target))
  const dir=make(join(area,'index',label(tag),target))
  const input=join(here,'native.mjs'),hook=local('transform.mjs')
  const url=f=>pathToFileURL(f).href
  let code="import {indexed} from '"+url(hook)+"'\n"+text(input).replace(/from '([.][^']+)'/g,(_,f)=>
    "from '"+new URL(f,url(input)).href+"'")
  const anchor="  save(join(study,'package.blood'),definition)"
  code=replace(code,anchor,[
    '  record('+JSON.stringify(import.meta.filename)+')','  record('+JSON.stringify(hook)+')',
    "  code['routes.blood']=indexed(code['routes.blood'],text(record("+JSON.stringify(indexCode)+")))",anchor
  ].join('\n'))
  code=replace(code,'started,ended:stamp(),run,target,variant,source',
    "started,ended:stamp(),run,target,variant:'route-index',source")
  const {buildHost}=await import(url(save(join(dir,'build.mjs'),code)))
  buildHost(tag,target,'wired')
  compare(verifyHost(tag,target),verifyHost('release-01',target))
}
if(process.argv[1]===import.meta.filename){
  const [tag,target,mode]=process.argv.slice(2)
  if(!mode)await build(tag,target)
  else assert.equal(mode,'--check')
  console.log(tag,target,'only routes.blood changed',audit(tag,target).info.sha256)
}
