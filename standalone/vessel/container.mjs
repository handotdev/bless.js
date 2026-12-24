// Produce a minimal portable build context, then verify real Docker images
// locally. Server and external test client share only a network namespace.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {chmodSync,mkdirSync,mkdtempSync,rmSync,existsSync} from 'node:fs'
import {join,resolve,basename} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import {artifacts,evidence,root,here,label,stamp,json,text,files,copy,digest,hash,print,save,recording,replay} from './shared.mjs'

const recipe=join(here,'container')
const manifest=join(artifacts,'packages/manifest.json')
const release=join(evidence,'releases/candidate-02/release.json')
const abi=join(evidence,'releases/candidate-02/abi.json')
const client=join(recipe,'verify.mjs')
const testImage='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const matrix=[['arm64','linux-arm64','8080'],['amd64','linux-x64','8123']]
const restrictions=['--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user','65532:65532']
const output=tag=>join(evidence,'containers',label(tag)+'.json')
function identity(app){
  assert(['dynamic-hello','starter','landing'].includes(app),'Use dynamic-hello, starter or landing')
  const r=json(release),m=json(manifest)
  assert(r.passed&&r.manifest===digest(manifest))
  const results=matrix.map(([arch,target,port])=>{
    const file=join(artifacts,target,app)
    const sha256=digest(file)
    const pair=r.builds.filter(b=>b.target===target&&b.name===app)
    assert(pair.length===2&&pair.every(b=>b.sha256===sha256))
    return {file,arch,target,port,sha256,platform:'linux/'+arch}
  })
  assert.equal(r.generator,m.generator.sha256)
  return {app,results,starter:m.generator}
}
export function prepare(context,app='dynamic-hello'){
  const {results}=identity(app)
  mkdirSync(context)
  for(const file of ['Dockerfile','.dockerignore'])copy(join(recipe,file),join(context,file))
  for(const {arch,file,sha256} of results){
    const target=copy(file,join(context,arch,'app'))
    chmodSync(target,0o555)
    assert.equal(digest(target),sha256)
  }
  assert.deepEqual(files(context),['.dockerignore','Dockerfile','amd64/app','arm64/app'])
}
const opts={maxBuffer:256*1024*1024,timeout:240000}
const docker=(...args)=>execFileSync('docker',args,opts)
const cli=(...args)=>docker(...args).toString().trim()
function inventory(target,names){
  const info=json(abi).machines[target]
  const expected=new Set(info.linked)
  const infrastructure=new Set(['.dockerenv','dev/console','etc/hosts','etc/hostname','etc/mtab','etc/resolv.conf'])
  const libs=[]
  assert.equal(names.filter(n=>n==='app').length,1)
  assert(names.includes(info.loader.slice(1)))
  for(const name of names){
    if(infrastructure.has(name)||name==='app')continue
    assert(/^(lib|lib64)\/([a-z0-9_-]+\/)?[^/]+$/.test(name),name)
    const lib=basename(name)
    assert(expected.delete(lib),name)
    libs.push(lib)
  }
  assert.equal(expected.size,0,[...expected].join(', '))
  return libs.sort()
}
function match(app,result,starter){
  if(app==='dynamic-hello')assert.deepEqual(result,{html:2,navigation:1,fresh:3})
  else if(app==='starter')assert.deepEqual(result,{html:1,svg:1})
  else assert.deepEqual(result,{html:2,bytes:starter.bytes,starter:starter.sha256})
}
async function exercise(context,app,info,starter){
  const {platform,port,arch,target,sha256}=info
  const unique='vessel-local-'+randomUUID()
  let id,image
  try{
    image=cli('build','--network=none','--platform',platform,'-q','-t',unique,context)
    assert.match(image,/^sha256:[0-9a-f]{64}$/)
    const config=JSON.parse(cli('image','inspect','-f','{{json .Config}}',image))
    assert.equal(config.User,'65532:65532')
    assert.deepEqual(config.Entrypoint,['/app','--host','0.0.0.0'])
    assert(config.Env.includes('PORT=8080'))
    id=cli('run','--platform',platform,...restrictions,'--network','none','-d',
      ...arch==='arm64'?[]:['-e','PORT='+port],image)
    assert.match(id,/^[0-9a-f]{64}$/)
    for(let i=0;!cli('logs',id).includes('READY '+port);i++){
      assert(i<60,'Listener did not start')
      await pause(100)
    }
    const runtime=JSON.parse(cli('inspect','-f','{{json .HostConfig}}',id))
    assert(runtime.ReadonlyRootfs&&runtime.NetworkMode==='none'&&!runtime.Privileged&&!runtime.Binds?.length)
    const key=app==='dynamic-hello'?'new-'+randomUUID():starter.name
    const result=JSON.parse(cli('run','--rm','--pull=never',...restrictions,'--network','container:'+id,
      testImage,'node','--input-type=module','-e',text(client),port,app,key,starter.sha256))
    match(app,result,starter)
    const tar=docker('export',id)
    const read=(...args)=>execFileSync('tar',args,{...opts,input:tar})
    assert.equal(hash(read('-xOf','-','app')),sha256)
    const names=read('-tf','-').toString().trim().split('\n').filter(f=>!f.endsWith('/')).sort()
    const libs=inventory(target,names)
    cli('stop','-t','6',id)
    const exit=Number(cli('inspect','-f','{{.State.ExitCode}}',id))
    assert.equal(exit,0)
    assert.equal(cli('diff',id),'')
    return {platform,port,target,sha256,image,user:config.User,entry:config.Entrypoint,
      network:runtime.NetworkMode,readonly:runtime.ReadonlyRootfs,names,libs,result,exit}
  }finally{
    if(id&&/^[0-9a-f]{64}$/.test(id)){
      cli('stop','-t','6',id)
      cli('rm',id)
    }
    if(image)cli('image','rm',unique)
  }
}
async function test(tag,app){
  assert(['dynamic-hello','starter','landing'].includes(app))
  const file=output(tag)
  assert(!existsSync(file))
  const {starter,results}=identity(app)
  const {source,log}=recording()
  for(const path of [import.meta.filename,join(here,'shared.mjs'),release,abi,manifest,
    join(recipe,'Dockerfile'),join(recipe,'.dockerignore'),client,...results.map(b=>b.file)])log(path)
  const parent=join(root,'.work')
  mkdirSync(parent,{recursive:true})
  const dir=mkdtempSync(join(parent,'vessel-container-'))
  const context=join(dir,'build')
  const r={tag,app,started:stamp(),source,client:testImage,restrictions,targets:[],passed:false}
  try{
    prepare(context,app)
    for(const info of results){
      const row=await exercise(context,app,info,starter)
      r.targets.push(row)
      console.log(app,row.target,row.port,row.libs.length,'system libraries, exit',row.exit)
    }
    r.passed=true
  }catch(e){
    r.failure=String(e.stack).replaceAll(dir,'<work>').slice(-2300)
    throw e
  }finally{
    rmSync(dir,{recursive:true,force:true})
    r.ended=stamp()
    save(file,print(r))
  }
}
export function audit(tag){
  const f=output(tag),r=json(f)
  assert(r.passed&&r.started<r.ended&&r.tag===tag)
  const {results,starter}=identity(r.app)
  replay(r.source)
  assert.equal(r.client,testImage)
  assert.deepEqual(r.restrictions,restrictions)
  assert.equal(r.targets.length,results.length)
  for(const [i,row] of r.targets.entries()){
    const {platform,target,port,sha256}=results[i]
    assert.deepEqual([row.platform,row.target,row.port,row.sha256],[platform,target,port,sha256])
    assert.equal(row.user,'65532:65532')
    assert.deepEqual(row.entry,['/app','--host','0.0.0.0'])
    assert(row.readonly&&row.network==='none'&&row.exit===0)
    assert.match(row.image,/^sha256:[0-9a-f]{64}$/)
    assert.deepEqual(row.libs,inventory(target,row.names))
    match(r.app,row.result,starter)
  }
  return {tag,app:r.app,receipt:digest(f)}
}
if(import.meta.filename===process.argv[1]){
  const [arg,name,app='dynamic-hello']=process.argv.slice(2)
  if(arg==='--prepare'){
    assert(name,'Supply a new directory name')
    prepare(resolve(name),app)
    console.log('Prepared',app,resolve(name))
  }else{
    if(arg==='--test')await test(name,app)
    else assert.equal(arg,'--check','Use --prepare DIR [APP], --test TAG [APP] or --check TAG')
    console.log(audit(name))
  }
}
