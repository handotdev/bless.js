// Build both Linux targets on each Linux development architecture. The
// only inputs to the disposable developer container are the real generator,
// lock-selected npm bytes, the shop source files and a three-file test.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {readFileSync,chmodSync,existsSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {root,current,work,here,artifacts,evidence,files,copy,save,label,json,print,stamp,digest,hash,text} from './shared.mjs'
import {bundles,inspectPack} from './pack.mjs'
import {published,proof,location} from './release.mjs'

const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const targets=['linux-arm64','linux-x64']
const tests=[import.meta.filename,join(here,'linux-client.mjs'),join(root,'tests/support.mjs'),join(root,'standalone/tests/service.mjs')]
const source=()=>Object.fromEntries(tests.map(f=>[f.slice(root.length+1),digest(f)]))
const record=tag=>join(evidence,'development',label(tag)+'.json')
// Both the archived release and the current installer provide an inventory
// against which an independently compiled output can be checked.
function inventory(run){
  if(run==='current'){
    const ref=join(here,'../production/release.json')
    const release=json(ref)
    const appFile=join(here,'../production/evidence/apps.json')
    const manifest=join(current,'manifest.json')
    assert.equal(digest(appFile),release.builds)
    assert.equal(digest(manifest),release.manifest)
    const {apps}=json(appFile)
    const pack=json(manifest)
    return {ref:digest(ref),dir:current,pack,app:name=>apps[name].source,
      build:(name,target)=>({...apps[name].outputs[target],host:pack.hosts[target].sha256})}
  }
  const local=run==='local'
  const tag=local?published().tag:label(run)
  const ref=join(proof(tag),'release.json')
  const release=json(ref)
  assert(release.passed)
  const dir=local?join(artifacts,'packages'):bundles(release.pack)
  const pack=inspectPack(release.pack,dir)
  assert.equal(pack.generator.sha256,release.generator)
  assert.equal(pack.framework.sha256,release.framework)
  const bin=local?artifacts:location(run)
  return {ref:digest(ref),dir,pack,app:name=>json(join(proof(tag),name+'-inputs.json')),
    build(name,target){
      const item=release.builds.find(e=>e.target===target && e.name===name)
      assert.equal(item.sha256,digest(join(bin,target,name)))
      return {...item,host:json(join(proof(tag),target+'-'+name+'.json')).hostSha256}
    }}
}
function inputs(run,target){
  assert(targets.includes(target))
  const arch=target.split('-')[1]
  const platform=arch==='x64'?'linux/amd64':'linux/arm64'
  const inventoryForRun=inventory(run)
  const {dir,pack}=inventoryForRun
  const archive=join(dir,pack.generator.name)
  assert.equal(digest(archive),pack.generator.sha256)
  const lock=JSON.parse(execFileSync('tar',['-xOzf',archive,'package/runtime/starter-lock.json'],{encoding:'utf8'}))
  const selected=Object.entries(lock.packages).filter(([f,v])=>f&&f!=='node_modules/vesseljs'&&
    (!v.os||v.os.includes('linux'))&&(!v.cpu||v.cpu.includes(arch)))
  const blobs=selected.map(([name,{version,integrity,resolved}])=>{
    assert.match(resolved,/^https:\/\/registry[.]npmjs[.]org\/[^?#]+[.]tgz$/)
    assert.match(integrity,/^sha512-[a-zA-Z0-9+/]{86}==$/)
    return {name,version,integrity,resolved}
  })
  const app=inventoryForRun.app('record-shop')
  const shop=Object.fromEntries(Object.entries(app.rows).filter(([f])=>/^(app\/|lib\/|public\/|tsconfig[.]json$)/.test(f)))
  return {...inventoryForRun,archive,platform,blobs,shop}
}
async function prepare(base,{shop,archive,blobs},fetch){
  for(const f of tests.slice(1))copy(f,join(base,f.split('/').at(-1)))
  copy(archive,join(base,'create-vessel.tgz'))
  for(const [f,sha] of Object.entries(shop)){
    assert(!f.includes('..'))
    const src=join(root,'examples/shop',f),dst=join(base,'shop',f)
    if(!/\.tsx?$/.test(f))copy(src,dst)
    else{
      let file=text(src).replaceAll(/(['"])blessjs(?=['"/])/g,'$1vesseljs')
      if(f==='lib/catalog.server.ts')file=file.replace('process.env.BLESS_SHOP_DB ??','process.env.VESSEL_SHOP_DB ?? process.env.BLESS_SHOP_DB ??')
      save(dst,file)
    }
    assert.equal(digest(dst),sha,f)
  }
  const seen=new Set()
  for(const {name,integrity,resolved} of blobs){
    if(seen.has(integrity))continue
    seen.add(integrity)
    const key=Buffer.from(integrity.slice(7),'base64').toString('hex')
    const part=join('_cacache/content-v2/sha512',key.slice(0,2),key.slice(2,4),key.slice(4))
    const cache=join(root,'.work/npm',part)
    const src=existsSync(cache)?cache:join(work,'builder-blobs',key)
    if(!existsSync(src)){
      assert(fetch,'Missing '+name+' public tarball. Pass --fetch to retrieve the exact lock entry.')
      const reply=await globalThis.fetch(resolved,{redirect:'error',signal:AbortSignal.timeout(90000)})
      assert.equal(reply.status,200)
      const data=Buffer.from(await reply.arrayBuffer())
      assert.equal(hash(data,'sha512'),key)
      save(src,data)
    }
    assert.equal(hash(readFileSync(src),'sha512'),key)
    chmodSync(copy(src,join(base,'cache',part)),0o644)
  }
  assert.equal(files(base).length,Object.keys(shop).length+seen.size+4)
}
const command=(platform,input)=>['run','--init','--rm','--pull=never','--platform',platform,'--network','none',
  '--cap-drop=ALL','--security-opt=no-new-privileges','--pids-limit','192','--user','65532:65532',
  '--mount','type=bind,source='+input+',target=/input,readonly',image,'node','/input/linux-client.mjs']
function review(d,{pack,app,build,ref,platform,blobs,shop}){
  assert.deepEqual(d.source,source())
  assert.equal(d.image,image)
  assert.equal(d.ref,ref)
  assert.equal(d.platform,platform)
  assert.equal(d.emulated,!d.docker.endsWith(platform))
  assert.deepEqual(d.command,['docker',...command(platform,'<inputs>')])
  assert.deepEqual(d.blobs,blobs)
  assert.deepEqual(d.shop,shop)
  const r=d.result
  assert.equal(r.target,d.target)
  assert.equal(r.generator,pack.generator.sha256)
  assert.equal(r.uid,65532)
  assert(!r.compilerInPath&&r.node==='v22.18.0')
  const unique=new Set()
  for(const row of r.builds){
    assert(targets.includes(row.target)&&['record-shop','starter'].includes(row.name))
    const b=build(row.name,row.target)
    assert.equal(row.ranInspector,row.target===d.target)
    assert.equal(row.lock,app(row.name).rows['package-lock.json'])
    assert.equal(row.sdk,pack.framework.sha256)
    assert.equal(row.host,b.host)
    assert.equal(row.bytes,b.bytes)
    assert.equal(row.sha256,b.sha256)
    assert.deepEqual(row.command,['npm','run','build','--','--standalone',...row.ranInspector?[]:['--target',row.target]])
    unique.add(row.target+'/'+row.name)
  }
  assert.equal(unique.size,4)
  assert.equal(r.builds.length,4)
  assert.deepEqual(r.watch,['blood','node'].flatMap(engine=>['cold','write','rename'].map(change=>({engine,change}))))
  assert.deepEqual(r.visits,['blood','standalone','node','blood'].map((engine,i)=>({
    engine,counts:i===0?[1,1]:[2,0],guestIsolated:true})))
}
async function exercise(tag,run,target,fetch){
  const out=record(tag)
  assert(!existsSync(out))
  const data=inputs(run,target)
  const {ref,platform,blobs,shop}=data
  mkdirSync(work,{recursive:true})
  const base=mkdtempSync(join(work,'developer-'))
  const d={tag,run,target,started:stamp(),source:source(),ref,platform,blobs,shop,image,
    command:['docker',...command(platform,'<inputs>')],passed:false}
  try{
    await prepare(base,data,fetch)
    chmodSync(base,0o755)
    d.docker=execFileSync('docker',['version','--format','{{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}'],{encoding:'utf8'}).trim()
    d.emulated=!d.docker.endsWith(platform)
    d.result=JSON.parse(execFileSync('docker',command(platform,base),{encoding:'utf8',timeout:900000,stdio:['ignore','pipe','inherit']}))
    review(d,data)
    d.passed=true
  }catch(e){d.failure=e.message.replaceAll(root,'<root>').slice(-1800);throw e}
  finally{
    d.finished=stamp()
    save(out,print(d))
    rmSync(base,{recursive:true,force:true})
  }
}
export function checkDeveloper(tag){
  const d=json(record(tag))
  assert(d.passed&&d.tag===tag)
  review(d,inputs(d.run,d.target))
  return {tag,target:d.target,run:d.run,emulated:d.emulated,started:d.started,finished:d.finished,
    builds:d.result.builds.length,blobs:d.blobs.length,receipt:digest(record(tag))}
}
if(process.argv[1]===import.meta.filename){
  const [tag,target,run='local',mode]=process.argv.slice(2)
  if(target!=='--check')await exercise(tag,run,target,mode==='--fetch')
  console.log(checkDeveloper(tag))
}
