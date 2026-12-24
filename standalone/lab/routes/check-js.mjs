// Compare both the returned route object identity and the complete
// parameter object, not just the selected route ID.
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {root,print,label,text,hash,save,json,replay,recording,stamp,evidence} from '../../vessel/shared.mjs'
import {suites,vectors} from './vectors.mjs'
import {local} from './transform.mjs'
import {pathname,router} from '../../../packages/blessjs/src/match.mjs'
import {router as compiled} from './compiled.mjs'

export const before=join(root,'packages/blessjs/src/match.mjs')
export const after=local('compiled.mjs')
export function replacement(){
  const source=text(before),start=source.indexOf('export function router(routes) {')
  assert(start>0&&source.lastIndexOf('export function')===start)
  return source.slice(0,start)+text(after)
}
export function inspect(tag){
  let total=0,hits=0,values=0
  const records=[]
  for(const spec of suites){
    const {manifest,queries,proof}=vectors(spec)
    const routes=manifest.trim().split('\n').map(row=>{
      const [id,kind,pattern]=row.split('\t')
      return Object.freeze({id,kind,pattern})
    })
    const old=router(routes),next=compiled(routes)
    const compare=target=>{
      const path=pathname(target)
      if(!path)return
      const actual=next(path),expected=old(path)
      assert.equal(actual?.route,expected?.route)
      assert.deepEqual(actual,expected)
      total++
      if(actual){
        hits++
        values+=Object.keys(actual.params).length
      }
    }
    for(const line of queries.trim().split('\n'))compare(line.split('\t')[0])
    records.push(proof)
  }
  const {source,log}=recording()
  for(const f of [import.meta.filename,local('vectors.mjs'),before,after])log(f)
  return {tag,source,records,total,hits,values,installed:hash(replacement())}
}
export function receipt(tag){
  return join(evidence,'routes',label(tag)+'.json')
}
export function audit(tag){
  const {finished,node,...input}=json(receipt(tag))
  replay(input.source)
  assert.deepEqual(input,inspect(tag))
  assert(input.hits>0&&input.values>0&&input.total>input.hits)
  assert(Date.parse(finished)>0&&node)
  console.log('Verified',input.total,'normalized paths,',input.hits,'matches and',input.values,'parameter values.')
  return input
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode]=process.argv.slice(2)
  if(!mode)save(receipt(tag),print({...inspect(tag),node:process.version,finished:stamp()}))
  else assert.equal(mode,'--check')
  audit(tag)
}
