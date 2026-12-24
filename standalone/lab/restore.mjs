// Some native experiments compare their generated sources with the
// original host. Recover those three templates from the local SDK on a
// clean checkout. Never overwrite an existing host or a partial install.
import assert from 'node:assert/strict'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,realpathSync,rmSync,renameSync,lstatSync,writeFileSync,readFileSync} from 'node:fs'
import {artifacts,digest,files,json,root,targets} from '../vessel/shared.mjs'
import {inspectPack,report} from '../vessel/pack.mjs'
import {runtime,verifyHost} from '../vessel/native.mjs'

const stat=f=>lstatSync(f,{throwIfNoEntry:false})
const source=json(join(artifacts,'release.json')).pack
const tag=json(report(source)).hosts
assert.equal(tag,'release-01')
function restore(project){
  const dir=join(artifacts,'packages')
  const {framework,hosts,platforms}=inspectPack(source,dir)
  assert.deepEqual(platforms,targets)
  const names=['host.json','licenses.txt','vessel']
  const check=(target,folder)=>{
    assert.equal(realpathSync(folder),folder)
    assert.deepEqual(files(folder),names)
    for(const name of names){
      const file=join(folder,name)
      assert(stat(file).isFile())
      assert.equal(digest(file),framework.members['bin/standalone/'+target+'/'+name])
    }
    assert.deepEqual(verifyHost(tag,target,folder).info,hosts[target])
  }
  for(const target of targets){
    const dest=join(project,'.work','standalone','vessel','hosts',tag,target,'runtime')
    if(project===root)assert.equal(dest,runtime(tag,target))
    const parent=dirname(dest)
    let base=project
    for(const piece of parent.slice(project.length+1).split('/')){
      base=join(base,piece)
      if(!stat(base))mkdirSync(base)
      assert(stat(base).isDirectory()&&realpathSync(base)===base)
    }
    if(!stat(dest)){
      const stage=mkdtempSync(join(parent,'.restore-'))
      try{
        const member='package/bin/standalone/'+target
        execFileSync('tar',['-xzf',join(dir,framework.name),'-C',stage,...names.map(n=>member+'/'+n)])
        const folder=join(stage,member)
        check(target,folder)
        assert(!stat(dest),'Concurrent host install')
        renameSync(folder,dest)
      }finally{rmSync(stage,{recursive:true,force:true})}
    }
    check(target,dest)
    console.log(target,hosts[target].sha256)
  }
}
if(process.argv[1]===import.meta.filename){
  assert(process.argv.length===2||process.argv.length===3&&process.argv[2]==='--test')
  if(process.argv[2]){
    const demo=realpathSync(mkdtempSync(join(tmpdir(),'vessel-restore-')))
    try{
      restore(demo)
      restore(demo)
      const damaged=join(demo,'.work','standalone','vessel','hosts',tag,targets[0],'runtime','host.json')
      const saved=readFileSync(damaged)
      writeFileSync(damaged,saved.subarray(0,23))
      assert.throws(()=>restore(demo),e=>e.code==='ERR_ASSERTION'&&e.operator==='strictEqual')
      assert.deepEqual(readFileSync(damaged),saved.subarray(0,23))
      console.log('Restored and rechecked three hosts, then refused to overwrite a damaged test copy.')
    }finally{rmSync(demo,{recursive:true,force:true})}
  }else restore(root)
}
