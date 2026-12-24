// Replay the entire recorded source tree. The active SDK, parser, shop
// and installer have moved on. Every artifact and evidence file is still
// verified from this checkout, independently of the archived sources.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {constants,copyFileSync,existsSync,mkdirSync,mkdtempSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {artifacts,root,digest,json,targets,version} from '../standalone/vessel/shared.mjs'

const [command,...args]=process.argv.slice(2)
assert(['check','review','repack'].includes(command))
const reference='1f370b82a142e079c89f22aed0281fefb34d31d5'
const dir=join(artifacts,'packages')
const {framework,generator}=json(join(dir,'manifest.json'))
const archive=join(dir,'create-vessel-'+version+'.tgz')
const sdk=join(dir,'vesseljs-'+version+'.tgz')
assert.equal(digest(archive),generator.sha256,'Installer differs from the local release')
const stage=mkdtempSync(join(tmpdir(),'vessel-recorded-'))
try{
  // Git contains one copy of the SDK inside the create-vessel archive.
  if(!existsSync(sdk)){
    const dest=join(stage,'runtime.tgz')
    const bytes=execFileSync('tar',['-xOzf',archive,'package/runtime/vesseljs.tgz'],{maxBuffer:96*1024*1024})
    writeFileSync(dest,bytes,{flag:'wx'})
    assert.equal(digest(dest),framework.sha256)
    copyFileSync(dest,sdk,constants.COPYFILE_EXCL)
  }
  assert.equal(digest(sdk),framework.sha256,'The recorded SDK has changed')
  if(command!=='repack'&&!existsSync(join(artifacts,'darwin-arm64/record-shop'))){
    throw Error('Full replay requires the separate executable and trace archive. See standalone/START-HERE.md. Use npm run test:checkout for a source checkout.')
  }
  console.log('Replaying Vessel '+version+' with source tree '+reference.slice(0,7))
  const tree=execFileSync('git',['archive','--format=tar',reference,'--','.',
    ':(exclude)artifacts',':(exclude)evidence',':(exclude)standalone/artifacts',':(exclude)standalone/evidence'],
    {cwd:root,maxBuffer:32*1024*1024})
  execFileSync('tar',['-xf','-','-C',stage],{input:tree})
  mkdirSync(join(root,'.work'),{recursive:true})
  for(const file of ['node_modules','.work','evidence','artifacts','standalone/artifacts','standalone/evidence',
      'packages/blessjs/bin/notices'])symlinkSync(join(root,file),join(stage,file),'dir')
  // The native build recorded component versions from the earlier compact
  // release. A fresh clone has its receipt but no compiled compact hosts.
  // Recreate missing metadata only inside this view. The verifier still
  // compares each file to its pinned digest before using the V8 host.
  const compact=json(join(root,'standalone/evidence/release-final/release.json'))
  assert(compact.passed)
  for(const target of targets){
    const host=compact.hosts.find(entry=>entry.target===target)
    assert(host,target)
    const dir=join(stage,'packages/blessjs/bin/standalone',target)
    const file=join(dir,'host.json')
    if(!existsSync(file)){
      mkdirSync(dir,{recursive:true})
      writeFileSync(file,JSON.stringify(host)+'\n',{flag:'wx'})
    }
  }
  execFileSync(process.execPath,['standalone/vessel/'+command+'.mjs',...args],{cwd:stage,stdio:'inherit'})
  if(command==='repack')console.log('Rebuilt packages live under',join(root,'.work/standalone/vessel/packs'))
}finally{rmSync(stage,{force:true,recursive:true})}
