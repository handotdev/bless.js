// Rebuild the app that passed the Drizzle checks. Publish only exact
// copies of the previously executed files to a separate local directory.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {chmodSync,existsSync,rmSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {artifacts,copy,digest,evidence,json,print,save,stamp,targets,text,recording,replay} from '../../vessel/shared.mjs'
import {packageEnv} from '../../vessel/pack.mjs'
import {fresh} from '../reading-list/install.mjs'
import {scaffold} from './create.mjs'

const app='reading-list',dir=join(artifacts,'../drizzle')
const proofs=join(evidence,'examples')
const proof=join(proofs,'drizzle-binaries.json')
const original=join(proofs,'drizzle-final-02/receipt.json')
const file=target=>join(dir,target,app)
const manifest=join(dir,'SHA256SUMS')
function sources(){
  const {source,log}=recording()
  const r=json(log(original))
  assert(r.all&&r.passed)
  replay(r.source)
  for(const x of [import.meta.filename,join(proofs,'drizzle-pack.json'),join(artifacts,'packages/manifest.json')])log(x)
  const p=json(join(proofs,'drizzle-pack.json'))
  assert.equal(digest(log(join(dir,p.result.filename))),r.adapter)
  return {source,r,adapter:p.result.filename}
}
function sums(){
  const {r,adapter}=sources()
  return [r.adapter+'  '+adapter,...targets.map(t=>r.apps[t].sha+'  '+t+'/'+app)].join('\n')+'\n'
}
function build(write){
  const {source,r}=sources()
  const base=fresh(),binaries={},started=stamp()
  if(write)for(const f of [manifest,proof,...targets.map(file)])assert(!existsSync(f),f)
  try{
    const cwd=scaffold(base,app,true)
    assert.equal(digest(join(cwd,'package-lock.json')),r.lock)
    for(const target of targets){
      execFileSync('npm',['run','build','--','--standalone','--target',target],
        {cwd,env:packageEnv(base),stdio:'inherit',timeout:240000})
      const output=join(cwd,'dist',app)
      const sha=digest(output),bytes=statSync(output).size
      assert.equal(sha,r.apps[target].sha)
      assert.equal(json(join(cwd,'.vessel/build/standalone.json')).sha256,sha)
      binaries[target]={sha,bytes}
      if(write)chmodSync(copy(output,file(target)),0o755)
    }
    assert(!existsSync(join(cwd,'library.sqlite')))
    if(write){
      save(manifest,sums())
      save(proof,print({started,ended:stamp(),binaries,source,sums:digest(manifest),passed:true}))
    }
  }finally{rmSync(base,{recursive:true,force:true})}
}
export function verify(){
  const b=json(proof),{source,r}=sources()
  assert(b.passed&&b.ended>b.started)
  assert.deepEqual(b.source,source)
  replay(b.source)
  assert.equal(text(manifest),sums())
  assert.equal(digest(manifest),b.sums)
  for(const t of targets){
    const stat=statSync(file(t))
    assert(stat.isFile()&&(stat.mode&0o111)!==0)
    assert.deepEqual(b.binaries[t],{sha:digest(file(t)),bytes:stat.size})
    assert.equal(b.binaries[t].sha,r.apps[t].sha)
    assert.equal(stat.size,json(join(proofs,'drizzle-final-02',t+'.json')).bytes)
  }
  return b.sums
}
if(process.argv[1]===import.meta.filename){
  const mode=process.argv[2]
  assert(['--create','--rebuild','--check'].includes(mode))
  if(mode!=='--check')build(mode==='--create')
  console.log('Verified three independent Drizzle builds',verify())
}
