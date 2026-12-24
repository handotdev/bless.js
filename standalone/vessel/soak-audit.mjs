// Keep the existing raw request, VM, latency and SQLite assertions. The
// test drivers were adapted in memory for the new public protocol. Check
// both driver hashes against the regenerated sources, even without .work.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {root,text,replace,digest,hash,json} from './shared.mjs'

const source=join(root,'standalone/bench/check-soak.mjs')
export const original=digest(source)
async function checker(retained=false){
  let js=text(source).split('export function allSoaks(')[0]
  js=replace(js,"path,release='final'","path,bin,materialized")
  js=replace(js,",bin=join(root,'standalone/artifacts',release,r.target,'record-shop')","")
  for(const name of ['soak.mjs','shop-traffic.mjs'])
    js=replace(js,"digest(join(import.meta.dirname,'"+name+"'))","materialized['"+name+"']")
  js=js.replace(/from '([.][^']*)'/g,(_,p)=>"from '"+new URL(p,pathToFileURL(source)).href+"'")
  // The recorded run checks its executable directly. A checkout may only
  // have the independently verified release inventory and the raw streams.
  if(retained)js=replace(js,"assert.equal(r.sha256,digest(bin))","assert.equal(r.sha256,bin)")
  const {checkSoak}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
  return {checkSoak,recipe:hash(js.split(pathToFileURL(root).href).join('<root>'))}
}
const {checkSoak,recipe}=await checker()
const retained=await checker(true)
function verify(d,dir,bin,run){
  const file=d.target.startsWith('linux-')?'soak.soak.json':'soak.json'
  const path=join(dir,file)
  const soak=json(path)
  assert.equal(soak.seconds,d.seconds)
  assert.equal(soak.workers,d.workers)
  assert.equal(soak.target,d.target)
  const summary=run(path,bin,d.materialized)
  assert.equal(summary.sha256,d.files['record-shop'])
  return {raw:file,checker:original,recipe,...summary}
}
export function check(d,dir,exe){
  return verify(d,dir,join(exe,d.target,'record-shop'),checkSoak)
}
export function checkRetained(d,dir,expected){
  assert.match(expected,/^[a-f0-9]{64}$/)
  return verify(d,dir,expected,retained.checkSoak)
}
