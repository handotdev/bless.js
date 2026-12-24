// Only this preparation step may fetch public bytes. The Linux benchmark
// itself runs offline, with an empty temporary directory and no project mount.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {readFileSync,existsSync,mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {artifacts,root,hash,digest,copy,files,json,path} from '../vessel/shared.mjs'
import {bundles,inspectPack} from '../vessel/pack.mjs'
import {area,lock,validate} from './setup.mjs'

export const isolated=join(area,'linux-arm64')
export const platform='linux/arm64'
export const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
export const toolchain={version:'26.15.1',archive:'node-v26.15.1-linux-arm64.tar.gz',
  sha256:'445cbe20f8dd106dabd470c81bcb0f7758684dac81dc2b68dffcb8af6de927b5'}

// Node 26 for arm64 requires libatomic. The slim control image lacks it.
// Extract from the exact compiler layer used for the other native tests.
// It is available only to Node, never on the executable's library path.
export const atomic={name:'libatomic.so.1',package:'libatomic1:arm64\t12.2.0-14+deb12u1',
  sha256:'c90c21008853899dfa102eeaa43b703c2bf41553dd56b13aac6da2803d5884b7'}
function prepareAtomic(allow){
  const out=join(isolated,'atomic'),lib=join(out,atomic.name)
  if(!existsSync(lib)){
    assert(allow,'Prepare Node arm64 inputs with --fetch first')
    const base=readFileSync(join(root,'standalone/native/Dockerfile'),'utf8')
      .split('\nRUN apt-get update && apt-get install -y --no-install-recommends cmake=')[0]
    assert(base.includes('FROM '+image+' AS compiler'))
    const src=mkdtempSync(join(isolated,'atomic-'))
    writeFileSync(join(src,'Dockerfile'),base+
      '\nRUN --network=none mkdir /libout && cp -L /usr/lib/aarch64-linux-gnu/libatomic.so.1 /libout/libatomic.so.1 && dpkg-query -W libatomic1 > /libout/package.txt\nFROM scratch AS files\nCOPY --from=compiler /libout/ /\n')
    execFileSync('docker',['build','--platform',platform,'--output','type=local,dest='+out,src],{stdio:'inherit'})
  }
  assert.equal(readFileSync(join(out,'package.txt'),'utf8').trim(),atomic.package)
  assert.equal(digest(lib),atomic.sha256)
  return lib
}
const allowed=(selection,tag)=>!selection||(!selection.includes('!'+tag)&&
  (selection.includes(tag)||selection.every(x=>x.startsWith('!'))))
function collect(pack){
  const folder=pack==='local'?join(artifacts,'packages'):bundles(pack)
  const inv=pack==='local'?json(join(folder,'manifest.json')):inspectPack(pack)
  const archive=join(folder,inv.generator.name)
  assert.equal(digest(archive),inv.generator.sha256)
  const starter=JSON.parse(execFileSync('tar',['-xOzf',archive,'package/runtime/starter-lock.json'],{encoding:'utf8'}))
  const sources=new Map(),peers=['next','router','start']
  const locks={}
  for(const id of ['vessel',...peers]){
    const own=id==='vessel'
    const data=own?starter:json(lock(id))
    if(!own)validate(id,data)
    locks[id]=own?hash(JSON.stringify(starter)):digest(lock(id))
    for(const [name,p] of Object.entries(data.packages)){
      if(!name||own&&name==='node_modules/vesseljs')continue
      if(!allowed(p.os,'linux')||!allowed(p.cpu,'arm64')||!allowed(p.libc,'glibc'))continue
      assert.match(p.resolved,/^https:\/\/registry\.npmjs\.org\/[^?#\\]+\.tgz$/)
      assert.match(p.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/)
      const key=Buffer.from(p.integrity.slice(7),'base64').toString('hex')
      const rel=join('_cacache/content-v2/sha512',key.slice(0,2),key.slice(2,4),key.slice(4))
      sources.set(key,{name,rel,resolved:p.resolved,key})
    }
  }
  const identity={generator:inv.generator.sha256,archive:inv.framework.sha256,
    host:inv.hosts['linux-arm64'].sha256,locks,blobs:sources.size,keys:hash([...sources.keys()].sort().join('\n'))}
  return {archive,identity,sources,peers}
}
async function cache(file,url,algo,expected,allow){
  if(existsSync(file)){
    assert.equal(hash(readFileSync(file),algo),expected,file)
    return 0
  }
  assert(allow,'No prepared bytes for '+url+'. Run linux-inputs.mjs with --fetch.')
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(180000)})
  assert.equal(res.status,200,url)
  const data=Buffer.from(await res.arrayBuffer())
  assert.equal(hash(data,algo),expected,url)
  mkdirSync(join(file,'..'),{recursive:true})
  writeFileSync(file,data,{flag:'wx'})
  return data.length
}
export async function inputs(pack,dir,allow=false){
  const {archive,identity,sources,peers}=collect(pack)
  const node=join(isolated,toolchain.archive)
  let bytes=await cache(node,'https://nodejs.org/dist/v'+toolchain.version+'/'+toolchain.archive,'sha256',toolchain.sha256,allow)
  const lib=prepareAtomic(allow)
  identity.atomic=atomic
  const roots=[join(root,'.work/npm'),join(area,'npm'),join(isolated,'npm')]
  const todo=[...sources.values()]
  let missing=0
  async function worker(){
    while(todo.length){
      const {rel,resolved,key}=todo.shift()
      const src=roots.map(f=>join(f,rel)).find(existsSync)??join(roots.at(-1),rel)
      const n=await cache(src,resolved,'sha512',key,allow)
      bytes+=n
      if(n)missing++
      if(dir)copy(src,join(dir,'cache',rel))
    }
  }
  await Promise.all(Array.from({length:4},worker))
  if(dir){
    copy(node,join(dir,toolchain.archive))
    copy(lib,join(dir,atomic.name))
    copy(archive,join(dir,'create-vessel.tgz'))
    for(const dep of peers){
      copy(lock(dep),join(dir,path(lock(dep))))
    }
    const included=['bench/http.mjs','bench/fixture.mjs','bench/options.mjs','bench/report.mjs','bench/bless/tsconfig.json',
      ...['tsconfig.json','next.config.mjs','package.json'].map(f=>'bench/next/'+f),
      ...files(join(root,'bench/shared')).map(f=>'bench/shared/'+f),
      ...['fixture','linux-worker','router-node'].map(f=>'standalone/frameworks/'+f+'.mjs')]
    identity.included={}
    for(const f of included){
      const file=copy(join(root,f),join(dir,f))
      identity.included[f]=digest(file)
    }
  }
  return {identity,downloaded:{packages:missing,bytes}}
}
if(process.argv[1]===import.meta.filename){
  const [pack='local',flag]=process.argv.slice(2)
  console.log(await inputs(pack,null,flag==='--fetch'))
}
