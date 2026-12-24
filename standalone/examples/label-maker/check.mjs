// An independent, optional application example. Always install the local
// generator and the exact real npm dependency outside the framework tree.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {gzipSync,gunzipSync} from 'node:zlib'
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,writeFileSync,existsSync,copyFileSync,
  realpathSync,chmodSync,rmSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {root,json,digest,serve} from '../../../tests/support.mjs'
import {launch} from '../../tests/service.mjs'
import {hash} from '../../tests/helpers.mjs'
import {checkHTTP} from './http.mjs'
import {checkBrowser} from './browser.mjs'
import {checkContainers} from './containers.mjs'

const [label,...flags]=process.argv.slice(2)
assert(label && /^[a-z0-9-]+$/.test(label))
assert(flags.every(s=>['--fetch','--linux'].includes(s)))
const version='4.6.0'
const integrity='sha512-iIvwyDnebKYpww2ta0DjaNOL8RnVLmPMhgWyOzlW9y0EIIxv5gl+H6Y0ONpt83HqjGqkk78uWp6xWtpxzZdPbw=='
const here=import.meta.dirname,id='label-'+label
const out=join(root,'standalone/artifacts',id),evidence=join(root,'standalone/evidence',id+'.json')
const inventory=json(join(root,'standalone/artifacts/packages/manifest.json'))
const local='darwin-arm64'
const targets=[local,...flags.includes('--linux')?['linux-arm64','linux-x64']:[]]
const shots=join(root,'.work',id)
const sources=['app/page.tsx','app/style.css','app/api/label/route.ts','lib/label.server.ts']
const source=Object.fromEntries([...sources,'check.mjs','containers.mjs','http.mjs','browser.mjs'].map(p=>[p,digest(join(here,p))]))
const report={id,started:new Date(),node:process.version,command:process.argv.slice(2),source,
  framework:inventory.framework.sha256,generator:inventory.generator.sha256,
  dependency:{name:'zod',version,integrity},builds:[],adapters:{},passed:false}
assert(!existsSync(out)&&!existsSync(evidence)&&!existsSync(shots),'Choose a fresh label')
mkdirSync(shots)
mkdirSync(out)
const save=()=>writeFileSync(evidence,JSON.stringify(report,null,2)+'\n')
save()
const tmp=realpathSync(mkdtempSync(join(tmpdir(),'bless-label-')))
const home=join(tmp,'home'),app=join(tmp,'label-maker'),runtime=join(tmp,'empty')
const env={HOME:home,PATH:process.env.PATH,LANG:'en_US.UTF-8',npm_config_userconfig:'/dev/null',
  npm_config_cache:join(root,'.work/npm'),npm_config_update_notifier:'false',npm_config_audit:'false'}
const offline=flags.includes('--fetch')?[]:['--offline']
const exec=(cwd,cmd,...args)=>execFileSync(cmd,args,{cwd,env,timeout:120000,encoding:'utf8',maxBuffer:4*1024**2})
const marker='A printed title cannot be blank.'
const inspectClient=()=>{
  const client=join(app,'.bless/build/client')
  const graph=readdirSync(client).sort().map(name=>{
    const bytes=readFileSync(join(client,name))
    const raw=name.endsWith('.bless-gzip')?gunzipSync(bytes):bytes
    for(const phrase of [marker,'node_modules/zod','ZodError','label.server'])assert(!raw.includes(phrase),name)
    return [name,bytes.length,hash(bytes)]
  })
  assert(graph.length>0)
  const current={files:graph.length,bytes:graph.reduce((s,f)=>s+f[1],0),sha256:hash(JSON.stringify(graph))}
  report.client??=current
  assert.deepEqual(current,report.client,'Server-only change leaked into browser files')
}
try {
  for(const dir of [home,runtime])mkdirSync(dir)
  for(let path=tmp;path!==dirname(path);path=dirname(path))assert(!existsSync(join(path,'node_modules')))
  exec(root,'npm','run','create:standalone','--',app,...offline)
  assert.equal(digest(join(app,'vendor/blessjs.tgz')),report.framework)
  exec(app,'npm','install','--ignore-scripts','--no-audit','--no-fund','--save-exact','zod@'+version,...offline)
  const library=json(join(app,'package-lock.json')).packages['node_modules/zod']
  assert.equal(library.integrity,integrity)
  assert.equal(library.version,version)
  assert.equal(library.license,'MIT')
  for(const file of sources){
    const dest=join(app,file)
    mkdirSync(dirname(dest),{recursive:true})
    copyFileSync(join(here,file),dest)
    assert.equal(digest(dest),source[file])
  }
  const build=(...args)=>exec(app,'npm','run','build','--',...args)
  build()
  inspectClient()
  const bin=join(app,'node_modules/blessjs/bin/bless.mjs')
  for(const engine of ['node','blood']){
    const server=await serve(app,{engine,bin,env})
    try{report.adapters[engine]=await checkHTTP(server.url,engine)}finally{await server.stop()}
    console.log('Passed',engine)
    save()
  }
  const inspect=()=>json(join(app,'.bless/build/standalone.json'))
  const binary=join(app,'dist/label-maker')
  for(const target of targets){
    build('--standalone','--target',target)
    inspectClient()
    const meta=inspect()
    assert.equal(meta.target,target)
    assert.equal(meta.hostSha256,inventory.hosts.find(h=>h.target===target).sha256)
    assert.equal(meta.sha256,digest(binary))
    const bytes=readFileSync(binary)
    assert(bytes.includes(marker))
    assert.deepEqual(meta.packages.find(p=>p.name==='zod'),{name:'zod',version,license:'MIT'})
    const contributions=meta.inputs.filter(r=>r.path.startsWith('node_modules/zod/'))
    assert(contributions.length>0)
    const dest=join(out,target,'label-maker')
    mkdirSync(dirname(dest))
    copyFileSync(binary,dest)
    chmodSync(dest,0o555)
    assert.equal(digest(dest),meta.sha256)
    report.builds.push({target,sha256:meta.sha256,host:meta.hostSha256,bytes:bytes.length,gzip6:gzipSync(bytes,{level:6}).length,
      server:meta.sizes.server,estimatedZodBytes:contributions.reduce((n,r)=>n+r.bytes,0),zodModules:contributions.length})
    console.log('Built',target,meta.sha256)
    save()
  }
  // Changing an observable server-only input must change only the program.
  const schema=join(app,'lib/label.server.ts'),original=readFileSync(schema,'utf8')
  const secondMarker='Label print title missing.'
  writeFileSync(schema,original.replace(marker,secondMarker))
  build('--standalone')
  const changed=readFileSync(binary)
  assert(changed.includes(secondMarker)&&!changed.includes(marker))
  assert.notEqual(hash(changed),report.builds[0].sha256)
  inspectClient()
  report.privateVariant=hash(changed)
  writeFileSync(schema,original)
  build('--standalone')
  assert.equal(digest(binary),report.builds[0].sha256)
  inspectClient()
  report.repeat=digest(binary)
  writeFileSync(join(out,'SHA256SUMS'),report.builds.map(r=>r.sha256+'  '+r.target+'/label-maker\n').join(''))
  const copy=join(tmp,'Record labels 雨')
  copyFileSync(join(out,local,'label-maker'),copy)
  assert.match(exec(runtime,copy,'--licenses'),/zod.+4\.6\.0/i)
  // Remove only this disposable build tree before serving the renamed copy.
  rmSync(app,{recursive:true,force:true})
  const service=await launch(copy,{cwd:runtime,workers:4})
  try{
    report.adapters.standalone=await checkHTTP(service.url,'standalone')
    report.browser=await checkBrowser(service,shots)
  }finally{await service.stop()}
  assert.deepEqual(readdirSync(runtime),[])
  for(const mode of ['node','blood'])assert.deepEqual(report.adapters[mode],report.adapters.standalone)
  save()
  if(flags.includes('--linux'))report.linux=await checkContainers(join(tmp,'context'),out,report.adapters.standalone)
  report.passed=true
  console.log('Verified',targets,'and unchanged browser files',report.client)
}catch(error){
  report.failure=error.message.replaceAll(tmp,'<temp>').replaceAll(root,'<repo>/').slice(0,540)
  throw error
}finally{
  report.finished=new Date()
  save()
  rmSync(tmp,{recursive:true,force:true})
}
