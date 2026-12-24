// Reproduce both npm archives using the shipped native inputs. For a
// from-source native rebuild use native.mjs and listeners.mjs instead.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {realpathSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {artifacts,evidence,label,save,print,stamp,digest,targets,files,json} from './shared.mjs'
import {bundles,inspectPack,pack,report} from './pack.mjs'

export function reproduce(run,from='local'){
  const start=stamp()
  const local=from==='local'
  const original=local?json(join(artifacts,'release.json')).pack:label(from)
  const dir=local?join(artifacts,'packages'):bundles(original)
  const receipt=json(report(original))
  const inv=inspectPack(original,dir)
  assert(receipt.listeners)
  assert.deepEqual(inv.platforms,targets)
  const tmp=realpathSync(mkdtempSync(join(tmpdir(),'vessel-native-')))
  try{
    execFileSync('tar',['-xzf',join(dir,inv.framework.name),'-C',tmp])
    const sdk=join(tmp,'package')
    assert.deepEqual(files(sdk),Object.keys(inv.framework.members).sort())
    for(const [f,sha] of Object.entries(inv.framework.members))assert.equal(digest(join(sdk,f)),sha,f)
    const rebuilt=pack(run,receipt.hosts,targets,receipt.listeners,sdk)
    assert.deepEqual(rebuilt,inv)
    const match={}
    for(const name of files(dir)){
      match[name]=digest(join(bundles(run),name))
      assert.equal(match[name],digest(join(dir,name)),name)
    }
    const r={run,from,original,started:start,ended:stamp(),driver:digest(import.meta.filename),match,
      initial:digest(report(original)),repack:digest(report(run)),passed:true}
    save(join(evidence,'repacks',label(run)+'.json'),print(r))
    console.log('Byte-identical npm archives and metadata in',bundles(run))
    for(const [f,sha] of Object.entries(match))console.log(sha,' ',f)
  }finally{rmSync(tmp,{recursive:true,force:true})}
}
if(process.argv[1]===import.meta.filename){
  const [run='repack-'+Date.now(),from]=process.argv.slice(2)
  reproduce(label(run),from)
}
