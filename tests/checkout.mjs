// Verify the Git distribution without using the optional local binaries,
// a compiler cache, the registry or the multi-gigabyte test archive.
import assert from 'node:assert/strict'
import {nativeInventory,nativeMembers} from '../tools/npm/stage-native.mjs'
import {frameworkFiles} from '../tools/npm/stage-framework.mjs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {artifacts,current,digest,files,json,root,sdkVersion} from '../standalone/vessel/shared.mjs'

const temp=mkdtempSync(join(tmpdir(),'vessel-checkout-'))
const {framework,generator}=json(join(current,'manifest.json'))
const recorded=json(join(artifacts,'packages/manifest.json'))
const publicRelease=json(join(root,'artifacts/manifest.json'))
const run=(script,folder)=>execFileSync('npm',['run',script,'--',join(temp,folder),'--no-install'],
  {cwd:root,env:{...process.env,npm_config_offline:'true'},encoding:'utf8',timeout:60000})
try{
  for(const item of [publicRelease.generator,publicRelease.framework]){
    assert.equal(digest(join(root,'artifacts',item.file)),item.sha256)
  }
  assert.equal(digest(join(root,'examples/docs/public',publicRelease.generator.file)),publicRelease.generator.sha256)
  assert.equal(digest(join(artifacts,'packages',recorded.generator.name)),recorded.generator.sha256)
  assert.equal(recorded.generator.members['runtime/vesseljs.tgz'],recorded.framework.sha256)
  assert.equal(digest(join(current,generator.name)),generator.sha256)
  assert.equal(generator.members['runtime/vesseljs.tgz'],framework.sha256)
  for(const [script,name] of [['create','workspace'],['create:vessel','vessel'],['create:legacy','public'],['create:shop','record-shop'],['create:library','reading-list']]){
    run(script,name)
    const app=join(temp,name), legacy=script==='create:legacy'
    const pkg=legacy?'blessjs':'vesseljs'
    const archive='vendor/'+pkg+'.tgz'
    const runtime=legacy?publicRelease.framework:framework
    const local=script==='create'||script==='create:vessel'
    if(!local)assert.equal(digest(join(app,archive)),runtime.sha256)
    assert.equal(json(join(app,'package.json')).dependencies[pkg],'file:'+archive)
    const lock=json(join(app,'package-lock.json')).packages['node_modules/'+pkg]
    assert.equal(lock.resolved,'file:'+archive)
    if(local){
      const sdk=join(app,'package')
      const file=join(app,archive)
      assert.equal(lock.integrity,'sha512-'+createHash('sha512').update(readFileSync(file)).digest('base64'))
      assert.equal(lock.version,sdkVersion)
      execFileSync('tar',['-xzf',file,'-C',app])
      const staged=frameworkFiles.map(file=>'src/'+file)
      assert.deepEqual(files(sdk),[...new Set([...Object.keys(runtime.members),'bin/terminal.mjs',...staged])].sort())
      const bootstrap=path=>readFileSync(join(path,'src/standalone/bundle.mjs'),'utf8')
        .match(/^function bootstrap\(root, manifest\) \{[\s\S]*?^\}/m)?.[0]
      assert.match(bootstrap(sdk),/runAction/)
      assert.equal(bootstrap(sdk),bootstrap(join(root,'packages/blessjs')))
      const hooks=new Set(['src/serve.mjs','src/compile-plugins.mjs','src/standalone/package.mjs',...staged])
      for (const file of ['export.mjs','routing-config.mjs','routes.mjs','match.mjs','split.mjs'])
        assert.equal(digest(join(sdk,'src',file)),digest(join(root,'packages/blessjs/src',file)),file)
      const native=nativeMembers(nativeInventory())
      for(const [path,sha] of Object.entries({...runtime.members,...native})){
        if(path==='bin/vessel.mjs'||hooks.has(path))continue
        if(path==='package.json') {
          // Verify both intentional changes, then reproduce the frozen
          // metadata byte for byte, including the original repository URL.
          const file=join(sdk,path)
          const metadata=json(file)
          const server=metadata.exports['./server']
          assert.deepEqual(Object.keys(server),['types','node','default'])
          assert.equal(server.node,'./src/server-node.mjs')
          assert(existsSync(join(sdk,server.node)))
          assert.deepEqual(metadata.repository,{type:'git',url:'git+https://github.com/handotdev/vessel.git'})
          const original=readFileSync(file,'utf8')
            .replace('      "node": "./src/server-node.mjs",\n','')
            .replace(metadata.repository.url,'git+https://github.com/handotdev/vessel.js.git')
          assert.equal(createHash('sha256').update(original).digest('hex'),sha,path)
          continue
        }
        assert.equal(digest(join(sdk,path)),sha,path)
      }
      for(const file of ['vessel.mjs','terminal.mjs'])
        assert.equal(digest(join(sdk,'bin',file)),digest(join(root,'tools/npm',file)))
      assert.match(execFileSync(process.execPath,[join(sdk,'bin/vessel.mjs'),'--help'],{encoding:'utf8'}),/--no-open/)
    }else if(!legacy){
      assert.equal(lock.integrity,runtime.integrity)
      assert.equal(lock.version,sdkVersion)
    }
    assert(!existsSync(join(app,'node_modules')))
    if(local||legacy){
      // Compare the legacy install with its own checksum-verified template.
      if(legacy)execFileSync('tar',['-xzf',join(root,'artifacts',publicRelease.generator.file),'-C',temp,'package/template'])
      const template=legacy?join(temp,'package/template'):join(root,'tools/npm/template')
      if(!legacy){
        assert.equal(json(join(app,'package.json')).scripts.export,'vessel export')
        assert(!existsSync(join(app,'vercel.json')))
        for(const file of ['Dockerfile.vercel','.dockerignore','.vercelignore'])
          assert.equal(digest(join(app,file)),digest(join(template,file)),file)
        assert(!existsSync(join(app,'scripts/export.mjs')))
      }
      for(const group of ['app','lib','public']){
        const source=join(template,group),out=join(app,group)
        assert.deepEqual(files(out),files(source))
        for(const file of files(source))assert.equal(digest(join(out,file)),digest(join(source,file)),file)
      }
    }
    console.log(script+' · '+pkg+' and project inputs verified')
    // Keep only one temporary install and expanded SDK on disk at a time.
    rmSync(app,{recursive:true,force:true})
  }
}finally{rmSync(temp,{recursive:true,force:true})}
