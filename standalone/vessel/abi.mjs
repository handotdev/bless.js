// Read actual load commands and versioned import records for each shipped
// file. No execution, compiler or third-party object file dependency.
// Layout references: Apple's mach-o/loader.h and glibc elf/elf.h.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {basename,join} from 'node:path'
import {artifacts,json,targets,digest,save,print,evidence,hash} from './shared.mjs'
import {location,proof,published} from './release.mjs'
import {report} from './pack.mjs'
import {receipt} from './native.mjs'

function string(buf,pos,end){
  const nul=buf.indexOf(0,pos)
  assert(nul>=pos&&nul<end)
  return buf.toString('utf8',pos,nul)
}
export function parseApple(b){
  assert.equal(b.readUInt32LE(0),0xfeedfacf)
  assert.equal(b.readUInt32LE(4),0x0100000c)
  assert.equal(b.readUInt32LE(12),2)
  const count=b.readUInt32LE(16),end=32+b.readUInt32LE(20)
  let cursor=32,minimum,sdk,signature
  const linked=[]
  const version=i=>[i>>>16,(i>>>8)&255,i&255].join('.')
  for(let j=0;j<count;j++){
    const op=b.readUInt32LE(cursor)&0x7fffffff
    const n=b.readUInt32LE(cursor+4)
    assert(n>=8&&cursor+n<=end)
    if([0xc,0x18,0x1f,0x20,0x23].includes(op)){
      const name=string(b,cursor+b.readUInt32LE(cursor+8),cursor+n)
      assert(/^\/(usr\/lib|System\/Library\/Frameworks)\//.test(name))
      linked.push(name)
    }
    assert(![0x1c,0x27].includes(op),'Unexpected loader search path or environment')
    if(op===0x32){
      assert.equal(b.readUInt32LE(cursor+8),1)
      minimum=version(b.readUInt32LE(cursor+12))
      sdk=version(b.readUInt32LE(cursor+16))
    }
    if(op===0x1d){
      const offset=b.readUInt32LE(cursor+8),bytes=b.readUInt32LE(cursor+12)
      assert.equal(b.readUInt32BE(offset),0xfade0cc0)
      assert.equal(offset+bytes,b.length)
      signature='embedded'
    }
    cursor+=n
  }
  assert.equal(end,cursor)
  assert(signature&&minimum&&sdk)
  return {format:'Mach-O 64-bit',arch:'arm64',minimum,sdk,signature,linked}
}
export function parseLinux(b,target){
  assert.deepEqual([...b.subarray(0,7)],[127,69,76,70,2,1,1])
  const x64=target==='linux-x64'
  assert.equal(b.readUInt16LE(18),x64?62:183)
  const u16=p=>b.readUInt16LE(p)
  const u32=p=>b.readUInt32LE(p)
  const u64=p=>{
    const n=Number(b.readBigUInt64LE(p))
    assert(Number.isSafeInteger(n))
    return n
  }
  let loader
  const ph=u64(32),sh=u64(40)
  assert.equal(u16(54),56)
  assert.equal(u16(58),64)
  for(let i=0;i<u16(56);i++){
    const off=ph+56*i
    if(u32(off)===3){
      const p=u64(off+8)
      loader=string(b,p,p+u64(off+32))
    }
  }
  assert.equal(loader,x64?'/lib64/ld-linux-x86-64.so.2':'/lib/ld-linux-aarch64.so.1')
  const table=Array.from({length:u16(60)},(_,i)=>{
    const p=sh+i*64
    return {type:u32(p+4),at:u64(p+24),size:u64(p+32),link:u32(p+40),count:u32(p+44)}
  })
  const get=type=>{
    const rows=table.filter(s=>s.type===type)
    assert.equal(rows.length,1)
    return rows[0]
  }
  const dynamic=get(6),needs=get(0x6ffffffe),strings=table[dynamic.link]
  assert.equal(needs.link,dynamic.link)
  const name=offset=>string(b,strings.at+offset,strings.at+strings.size)
  const linked=[]
  for(let p=dynamic.at;p<dynamic.at+dynamic.size;p+=16){
    const tag=u64(p)
    if(tag===0)break
    if(tag===1)linked.push(name(u64(p+8)))
    assert(![15,29].includes(tag),'Unexpected RPATH or RUNPATH')
  }
  const requirements={}
  let p=needs.at
  assert(needs.count>0&&needs.count<=linked.length)
  for(let j=0;j<needs.count;j++){
    assert.equal(u16(p),1)
    const key=name(u32(p+4))
    assert(linked.includes(key)&&!requirements[key])
    let q=p+u32(p+8)
    const versions=[]
    for(let k=0;k<u16(p+2);k++){
      assert(q+16<=needs.at+needs.size)
      versions.push(name(u32(q+8)))
      q+=u32(q+12)
    }
    requirements[key]=versions.sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
    p+=u32(p+12)
  }
  const versions=Object.values(requirements).flat()
  const highest=Object.fromEntries(['GLIBC','GLIBCXX','GCC','ZLIB'].map(ns=>{
    const items=versions.filter(v=>v.startsWith(ns+'_'))
    assert(items.length)
    return [ns,items.sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).at(-1)]
  }))
  return {format:'ELF64 little endian',arch:x64?'x86_64':'aarch64',loader,linked,highest,requirements}
}

export function abi(run='local'){
  const local=run==='local'
  const tag=local?published().tag:run
  const dir=local?artifacts:location(run)
  const file=join(proof(tag),'release.json')
  const release=json(file)
  assert(release.passed)
  assert.deepEqual(release.targets,targets)
  const sdk=json(report(release.pack))
  const output={tag,driver:digest(import.meta.filename),release:digest(file),machines:{}}
  for(const target of targets){
    const link=receipt(sdk.hosts,target)
    const host=json(link),mac=target==='darwin-arm64'
    const libs=host.build.linkInputs.map(l=>mac?l.name:basename(l.split('  ')[1]))
    for(const key of ['libv8.a','libtemporal.a','libcurl.a','libmbedtls.a','libmbedx509.a','libtfpsacrypto.a',
      ...mac?['libvm.a','libbridge.a']:['sqlite3.o','link.map']])assert(libs.includes(key),key)
    assert(!libs.some(s=>/node|quickjs/i.test(s)))
    const hashes={}
    let initial
    for(const r of release.builds.filter(b=>b.target===target&&b.pass===1)){
      const bytes=readFileSync(join(dir,target,r.name))
      assert.equal(hash(bytes),r.sha256)
      const info=mac?parseApple(bytes):parseLinux(bytes,target)
      assert.deepEqual(info.linked,host.info.shared.map(s=>s.split(' (')[0]))
      if(mac)assert.equal(info.minimum,host.build.minOS+'.0')
      assert(!info.linked.some(s=>/node|quickjs/i.test(s)))
      if(!initial)initial=info
      else assert.deepEqual(info,initial)
      hashes[r.name]=r.sha256
    }
    assert.equal(Object.keys(hashes).length,release.apps.length)
    output.machines[target]={...initial,link:digest(link),inputs:libs,hashes}
  }
  return output
}
if(process.argv[1]===import.meta.filename){
  const [run='local',flag]=process.argv.slice(2)
  const result=abi(run)
  const output=join(evidence,'releases',result.tag,'abi.json')
  if(flag==='--check')assert.deepEqual(result,json(output))
  else if(flag!=='--print')save(output,print(result))
  for(const [target,m] of Object.entries(result.machines))
    console.log(target,Object.keys(m.hashes).length,m.format,m.minimum??Object.values(m.highest).join(' '))
}
