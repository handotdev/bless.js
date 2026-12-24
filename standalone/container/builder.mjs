// Independent Linux development machine. No repository, compiler or network in
// the builder. Only the create-bless archive, public dependency blobs selected
// by its lock, a test script and the unchanged shop sources are readable.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {chmodSync,copyFileSync,cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'

const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const parts=['app','lib','public','tsconfig.json']
const hash=(file,alg='sha256')=>createHash(alg).update(readFileSync(file)).digest('hex')
const json=file=>JSON.parse(readFileSync(file,'utf8'))

function inside(){
  const base=mkdtempSync('/tmp/Developer Ω ')
  const arch=process.arch
  const env={HOME:base,PATH:process.env.PATH,LANG:'C.UTF-8',npm_config_cache:join(base,'cache'),
    npm_config_update_notifier:'false',npm_config_offline:'true',npm_config_userconfig:'/dev/null'}
  const run=(cwd,command,...args)=>execFileSync(command,args,{encoding:'utf8',cwd,timeout:120000,env}).trim()
  assert.equal(process.platform,'linux')
  assert.equal(process.getuid(),65532)
  assert.equal(process.version,'v22.18.0')
  assert(!existsSync('/node_modules')&&!existsSync('/tmp/node_modules'))
  const tools=run(base,'sh','-c','for t in blood bloodc cc gcc clang ld make cargo; do command -v "$t" || :; done')
  assert.equal(tools,'')
  const result={node:process.version,npm:run(base,'npm','--version'),uid:process.getuid(),arch,compilerInPath:false,
    generator:hash('/input/create-bless.tgz'),builds:[]}
  cpSync('/input/cache',env.npm_config_cache,{recursive:true})
  run(base,'tar','-xzf','/input/create-bless.tgz')
  for(const name of ['starter','record-shop']){
    const app=join(base,name)
    run(base,'node','package/bin/create-bless.mjs',name,'--offline')
    const framework=hash(join(app,'vendor/blessjs.tgz'))
    const lock=hash(join(app,'package-lock.json'))
    if(name==='record-shop')for(const part of parts) {
      const dest=join(app,part),source=join('/input/shop',part)
      rmSync(dest,{recursive:true,force:true})
      if(existsSync(source))cpSync(source,dest,{recursive:true})
    }
    for(const target of ['linux-arm64','linux-x64']){
      const flags=target==='linux-'+arch?[]:['--target',target]
      const output=run(app,'npm','run','build','--','--standalone',...flags)
      assert(output.includes(target)&&output.includes('./dist/'+name))
      assert.deepEqual(readdirSync(join(app,'dist')),[name])
      const exe=join(app,'dist',name),report=json(join(app,'.bless/build/standalone.json'))
      assert.equal(hash(exe),report.sha256)
      assert.equal(target,report.target)
      assert.equal(lock,hash(join(app,'package-lock.json')))
      const build={name,target,lock,framework,sha256:report.sha256,bytes:report.bytes,sizes:report.sizes,
        host:report.hostSha256,command:['npm','run','build','--','--standalone',...flags]}
      if(!flags.length){
        const info=JSON.parse(run(base,exe,'--inspect'))
        assert.equal(info.name,name)
        assert.equal(info.target,target)
        build.ranInspector=true
      }
      result.builds.push(build)
    }
  }
  process.stdout.write(JSON.stringify(result))
}

async function main(){
  const [label='linux-builder-'+Date.now(),mode]=process.argv.slice(2)
  assert.match(label,/^[a-z0-9-]+$/)
  assert(mode===undefined||mode==='--fetch')
  const root=resolve(import.meta.dirname,'../..')
  const evidence=join(root,'standalone/evidence')
  const release=json(join(evidence,'release-final/release.json'))
  const packages=join(root,'standalone/artifacts/packages')
  const {generator}=json(join(packages,'manifest.json'))
  assert.equal(release.generator,generator.sha256)
  const ledger=join(evidence,label+'.json')
  writeFileSync(ledger,'',{flag:'wx'})
  const record={started:new Date(),image,platform:'linux/arm64',network:'none',source:hash(import.meta.filename),blobs:[],passed:false}
  const archive=join(packages,generator.file)
  const local=join(root,'.work/standalone/builder-blobs')
  mkdirSync(local,{recursive:true})
  const tmp=mkdtempSync(join(root,'.work/standalone/dev-'))
  const input=join(tmp,'input')
  mkdirSync(input)
  const present=file=>existsSync(file)
  try{
    assert.equal(hash(archive),generator.sha256)
    const lock=JSON.parse(execFileSync('tar',['-xOzf',archive,'package/runtime/starter-lock.json'],{encoding:'utf8'}))
    // Copy only content-addressed, public bytes. Never mount a developer's
    // home, npm metadata, Docker socket, registry settings or cache index.
    for(const [name,item] of Object.entries(lock.packages)){
      if(!name||item.resolved==='file:vendor/blessjs.tgz')continue
      if((item.os&&!item.os.includes('linux'))||(item.cpu&&!item.cpu.includes('arm64')))continue
      const address=new URL(item.resolved)
      assert.equal(address.origin,'https://registry.npmjs.org')
      assert(!address.username&&!address.password&&!address.search&&!address.hash)
      assert.match(address.pathname,/\.tgz$/)
      assert.match(item.integrity,/^sha512-[a-zA-Z0-9+/]{86}==$/)
      const key=Buffer.from(item.integrity.slice(7),'base64').toString('hex')
      const part=join('_cacache/content-v2/sha512',key.slice(0,2),key.slice(2,4),key.slice(4))
      const out=join(input,'cache',part)
      const cached=join(root,'.work/npm',part)
      const blob=present(cached)?cached:join(local,key)
      if(!present(blob)){
        assert.equal(mode,'--fetch','Missing public development dependency '+name+'. Use --fetch for pinned public tarballs.')
        console.log('Fetching locked '+name)
        const response=await fetch(address,{redirect:'error',signal:AbortSignal.timeout(90000)})
        assert.equal(response.status,200)
        const bytes=Buffer.from(await response.arrayBuffer())
        assert.equal(createHash('sha512').update(bytes).digest('hex'),key)
        writeFileSync(blob,bytes,{flag:'wx'})
      }
      assert.equal(hash(blob,'sha512'),key)
      mkdirSync(dirname(out),{recursive:true})
      copyFileSync(blob,out)
      chmodSync(out,0o644)
      record.blobs.push({name,version:item.version,integrity:item.integrity})
    }
    copyFileSync(archive,join(input,'create-bless.tgz'))
    copyFileSync(import.meta.filename,join(input,'check.mjs'))
    mkdirSync(join(input,'shop'))
    for(const part of parts){
      const path=join(root,'examples/shop',part)
      if(present(path))cpSync(path,join(input,'shop',part),{recursive:true})
    }
    const args=['run','--pull=never','--rm','--platform',record.platform,'--network','none','--cap-drop=ALL',
      '--security-opt=no-new-privileges','--user','65532:65532','--mount','type=bind,source='+input+',target=/input,readonly',
      image,'node','/input/check.mjs','--inside']
    record.command=['docker',...args.map(arg=>arg.replace(input,'<prepared inputs>'))]
    const result=JSON.parse(execFileSync('docker',args,{encoding:'utf8',timeout:270000}))
    record.result=result
    assert.equal(result.generator,release.generator)
    assert.equal(result.arch,'arm64')
    assert.equal(result.builds.length,4)
    for(const build of result.builds) {
      assert.equal(build.framework,release.framework)
      const other=release.builds.find(r=>r.target===build.target&&r.name===build.name)
      assert.equal(build.host,other.host)
      assert.deepEqual(build.sizes,other.sizes)
      assert.equal(build.sha256,other.sha256,'Linux and Mac output differ for '+build.name+' on '+build.target)
      assert.equal(build.sha256,hash(join(root,'standalone/artifacts/final',build.target,build.name)))
      console.log(build.name,build.target,'reproduced',build.sha256)
    }
    record.passed=true
  }catch(e){
    record.error=(e.cause?.message??e.message).replaceAll(tmp,'<work>').replaceAll(root,'<repo>').slice(0,1200)
    throw e
  }finally{
    record.finished=new Date()
    writeFileSync(ledger,JSON.stringify(record,null,2)+'\n')
    rmSync(tmp,{recursive:true,force:true})
  }
}
if(process.argv[2]==='--inside'){assert.equal(import.meta.filename,'/input/check.mjs');inside()}
else await main()
