// Prepare the OS-only input to the Linux scratch tests on a developer
// machine. Release consumers only need their normal system libraries.
// Nothing in this script is packaged in an app or run on the server.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {chmodSync,existsSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {root,work,evidence,artifacts,label,files,copy,digest,hash,text,json,print,stamp,save} from './shared.mjs'
import {published,location,proof} from './release.mjs'
import {report} from './pack.mjs'
import {stage} from './native.mjs'

const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const compiler=join(root,'standalone/native/Dockerfile')
const recipe=()=>{
  // Reuse the pinned native tool layers to keep the linker and test image
  // on the same ABI. Only the six runtime libraries enter the clean image.
  const header=text(compiler).split('\nRUN apt-get update && apt-get install -y --no-install-recommends cmake=')[0]
  assert(header.includes('FROM '+image+' AS compiler')&&header.includes('strace=6.1-0.1')&&!header.includes('COPY'))
  return header+String.raw`
COPY shop /app
RUN --network=none set -eu; \
    mkdir -p /out/runtime /out/audit; \
    cp /usr/bin/strace /out/audit/strace; \
    for item in /app /usr/bin/strace; do \
      if [ "$item" = "/app" ]; then dir=runtime; else dir=audit; fi; \
      ldd "$item" > "/out/$dir.ldd"; \
      for lib in $(awk '/=> \// { print $3 } /^[[:blank:]]*\// { print $1 }' "/out/$dir.ldd"); do \
        cp --parents -L "$lib" "/out/$dir"; \
      done; \
    done; \
    readelf -WhldV /app > /out/elf.txt; \
    dpkg-query -W libc6 libgcc-s1 libstdc++6 zlib1g strace binutils > /out/packages.txt
FROM scratch AS inputs
COPY --from=compiler /out/ /
`
}
const base=tag=>join(evidence,'isolation',label(tag))
const os=target=>target==='linux-arm64'?'linux/arm64':'linux/amd64'
function inputs(run,target){
  assert(['linux-x64','linux-arm64'].includes(target))
  const local=run==='local',tag=local?published().tag:label(run)
  const release=json(join(proof(tag),'release.json'))
  const hosts=json(report(release.pack)).hosts
  const bin=join(local?artifacts:location(run),target,'record-shop')
  const sha=release.builds.find(r=>r.pass===1&&r.name==='record-shop'&&r.target===target).sha256
  assert.equal(digest(bin),sha)
  const abi=json(join(proof(tag),'abi.json')).machines[target]
  assert.equal(abi.hashes['record-shop'],sha)
  const folder=target==='linux-arm64'?'lib/aarch64-linux-gnu':'lib/x86_64-linux-gnu'
  const required=abi.linked.map(f=>f.startsWith('ld-linux-')?abi.loader.slice(1):join(folder,f)).sort()
  assert.equal(required.length,6)
  return {tag,hosts,bin,sha,abi,required}
}
function installSet(src,dest){
  const names=files(src)
  const present=existsSync(dest)
  if(present)assert.deepEqual(files(dest),names,dest)
  const checks={}
  for(const f of names){
    const from=join(src,f),to=join(dest,f)
    if(!present){
      copy(from,to)
      chmodSync(to,0o755)
    }
    checks[f]=digest(from)
    assert.equal(digest(to),checks[f],f+' differs in an existing developer environment')
  }
  return checks
}
function run(tag,target,run,allowNetwork){
  const {hosts,bin,sha,abi,required}=inputs(run,target)
  const out=base(tag)
  assert(!existsSync(out))
  mkdirSync(work,{recursive:true})
  const tmp=mkdtempSync(join(work,'system-libs-'))
  const ctx=join(tmp,'input'),result=join(tmp,'out')
  const r={tag,target,run,hosts,image,sha,allowNetwork,platform:os(target),source:digest(import.meta.filename),
    recipe:hash(recipe()),compiler:digest(compiler),started:stamp(),passed:false}
  try{
    save(join(ctx,'Dockerfile'),recipe())
    copy(bin,join(ctx,'shop'))
    const args=['build','--platform',os(target),'--progress=plain',...allowNetwork?[]:['--network=none'],
      '--output','type=local,dest='+result,ctx]
    r.command=['docker',...args.map(x=>x.replaceAll(tmp,'<tmp>'))]
    execFileSync('docker',args,{stdio:'inherit',timeout:600000})
    assert.deepEqual(files(join(result,'runtime')),required)
    const source=text(join(result,'elf.txt'))
    for(const name of abi.linked)assert(source.includes('Shared library: ['+name+']'))
    for(const item of Object.values(abi.requirements).flat())assert(source.includes('Name: '+item+' '))
    r.records={}
    for(const file of ['runtime.ldd','audit.ldd','packages.txt','elf.txt']){
      r.records[file]=digest(copy(join(result,file),join(out,file)))
    }
    r.runtime=installSet(join(result,'runtime'),join(stage(hosts,target),'linux/runtime'))
    r.audit=installSet(join(result,'audit'),join(work,target,'audit'))
    r.passed=true
  }catch(error){r.failure=error.message.replaceAll(root,'<root>').slice(-800);throw error}
  finally{
    r.ended=stamp()
    save(join(out,'run.json'),print(r))
    rmSync(tmp,{recursive:true,force:true})
  }
}
export function auditIsolation(tag){
  const out=base(tag),file=join(out,'run.json'),r=json(file)
  assert(r.passed&&r.tag===tag&&r.source===digest(import.meta.filename))
  assert.equal(r.compiler,digest(compiler))
  assert.equal(r.recipe,hash(recipe()))
  const {hosts,sha,abi,required}=inputs(r.run,r.target)
  assert.equal(r.platform,os(r.target))
  assert.equal(hosts,r.hosts)
  assert.equal(sha,r.sha)
  assert.equal(r.image,image)
  assert.deepEqual(Object.keys(r.runtime).sort(),required)
  assert(r.audit.strace)
  for(const [f,h] of Object.entries(r.records)){
    assert(['runtime.ldd','audit.ldd','packages.txt','elf.txt'].includes(f))
    assert.equal(digest(join(out,f)),h)
  }
  const elf=text(join(out,'elf.txt'))
  assert.deepEqual([...elf.matchAll(/Shared library: \[([^\]]+)\]/g)].map(m=>m[1]),abi.linked)
  const expected=Object.values(abi.requirements).flat().sort()
  assert.deepEqual([...elf.matchAll(/Name:\s+(\S+)\s+Flags:/g)].map(m=>m[1]).sort(),expected)
  return {tag,target:r.target,run:r.run,links:required.length,verifications:expected.length,receipt:digest(file)}
}
if(process.argv[1]===import.meta.filename){
  const [tag,target,build='local',flag]=process.argv.slice(2)
  if(target!=='--check')run(tag,target,build,flag==='--fetch')
  console.log(auditIsolation(tag))
}
