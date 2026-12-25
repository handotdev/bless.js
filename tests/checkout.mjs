// Verify the Git distribution without using the optional local binaries,
// a compiler cache, the registry or the multi-gigabyte test archive.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {artifacts,digest,files,json,root} from '../standalone/vessel/shared.mjs'

const temp=mkdtempSync(join(tmpdir(),'vessel-checkout-'))
const {framework,generator}=json(join(artifacts,'packages/manifest.json'))
const publicRelease=json(join(root,'artifacts/manifest.json'))
const run=(script,folder)=>execFileSync('npm',['run',script,'--',join(temp,folder),'--no-install'],
  {cwd:root,env:{...process.env,npm_config_offline:'true'},encoding:'utf8',timeout:60000})
try{
  for(const item of [publicRelease.generator,publicRelease.framework]){
    assert.equal(digest(join(root,'artifacts',item.file)),item.sha256)
  }
  assert.equal(digest(join(root,'examples/docs/public',publicRelease.generator.file)),publicRelease.generator.sha256)
  assert.equal(digest(join(artifacts,'packages',generator.name)),generator.sha256)
  assert.equal(generator.members['runtime/vesseljs.tgz'],framework.sha256)
  for(const [script,name] of [['create','workspace'],['create:legacy','public'],['create:shop','record-shop'],['create:library','reading-list']]){
    run(script,name)
    const app=join(temp,name), legacy=script==='create:legacy'
    const pkg=legacy?'blessjs':'vesseljs'
    const archive='vendor/'+pkg+'.tgz'
    const runtime=legacy?publicRelease.framework:framework
    assert.equal(digest(join(app,archive)),runtime.sha256)
    assert.equal(json(join(app,'package.json')).dependencies[pkg],'file:'+archive)
    const lock=json(join(app,'package-lock.json')).packages['node_modules/'+pkg]
    assert.equal(lock.resolved,'file:'+archive)
    if(!legacy)assert.equal(lock.integrity,runtime.integrity)
    assert(!existsSync(join(app,'node_modules')))
    if(script==='create'||legacy){
      // Compare the legacy install with its own checksum-verified template.
      if(legacy)execFileSync('tar',['-xzf',join(root,'artifacts',publicRelease.generator.file),'-C',temp,'package/template'])
      const template=legacy?join(temp,'package/template'):join(root,'packages/create-bless/template')
      for(const group of ['app','lib','public']){
        const source=join(template,group),out=join(app,group)
        assert.deepEqual(files(out),files(source))
        for(const file of files(source))assert.equal(digest(join(out,file)),digest(join(source,file)),file)
      }
    }
    console.log(script+' · '+pkg+' and project inputs verified')
  }
}finally{rmSync(temp,{recursive:true,force:true})}
