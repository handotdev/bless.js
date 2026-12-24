// Populate the generator's cache, which is independent of the three peers.
// A fresh-cache test uses a disposable tree and never changes the old cache.
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,realpathSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {artifacts,root,digest,json} from '../vessel/shared.mjs'
import {create} from '../vessel/create.mjs'
import {environment,node} from './setup.mjs'

export function starter(mode){
  assert(['--fetch','--test-clean','--check'].includes(mode))
  const limited=mode==='--check'
  const dir=realpathSync(mkdtempSync(join(tmpdir(),'vessel-benchmark-starter-')))
  const cache=mode==='--test-clean'?join(dir,'npm'):join(root,'.work/npm')
  const input=join(artifacts,'packages'),manifest=json(join(input,'manifest.json'))
  try{
    const options={cwd:dir,cache,node,bin:environment(dir).PATH}
    let expected
    for(const [name,offline,tool] of [
      ...limited?[]:[['warm',false,options]],
      ['http',true,options],['shop',true,{cwd:dir,cache}]
    ]){
      // The application basename is embedded in both lockfile name fields.
      const project=join(name,'listening-room')
      assert.equal(create(input,[project,...offline?['--offline']:[]],tool),0,'Starter preparation failed on '+name)
      const folder=join(dir,project),lock=digest(join(folder,'package-lock.json'))
      if(expected)assert.equal(lock,expected)
      expected=lock
      assert.equal(digest(join(folder,'vendor/vesseljs.tgz')),manifest.framework.sha256)
      const sdk=join(folder,'node_modules/vesseljs')
      assert.equal(realpathSync(sdk),sdk)
      for(const [file,hash] of Object.entries(manifest.framework.members))assert.equal(digest(join(sdk,file)),hash,file)
    }
    console.log('Verified starter',manifest.generator.sha256,'lock',expected,'both offline installs passed')
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
}
if(import.meta.filename===process.argv[1])starter(process.argv[2]??'--check')
