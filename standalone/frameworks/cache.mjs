// Each hit block has exactly one key and one expected ID. Use the single
// load generator for both hit and miss lanes. Parallel independent clients
// mint their own key prefixes, which would measure multiple distinct hits.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {json} from '../vessel/shared.mjs'
import {evidence} from './collect.mjs'
import {prepare,policy,auditBuilds} from './tune.mjs'
import {resources,exercise,score,report} from './trials.mjs'
function settings(arms){
  return {...policy('cache',arms),drivers:1,
    lanes:[['hit',1],['hit',32],['miss',1],['miss',32]]}
}
export function audit(tag){
  const r=json(join(evidence(tag),'run.json'))
  const {arms}=r.test
  const summary=score(tag,settings(arms),id=>({id,exe:id}),arms.at(-1))
  assert(r.http.every(t=>!t.lanes))
  auditBuilds(r)
  return {...summary,pack:r.pack,builds:r.builds}
}
if(process.argv[1]===import.meta.filename){
  const [tag,pack='local',variants='base,hex']=process.argv.slice(2)
  if(!pack.startsWith('--')){
    const ctx=resources(tag,settings(variants.split(',')),import.meta.filename)
    ctx.data.pack=pack
    await exercise(ctx,prepare)
  }
  report(audit(tag),pack==='--check')
}
