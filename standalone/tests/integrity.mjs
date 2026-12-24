// Damage copies of a locally built test executable. On macOS finalize and
// sign each intentionally malformed test input so the OS can launch it and
// the application's own parser is actually exercised. Never change the input.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, readFileSync, writeFileSync, mkdtempSync, rmSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { crc32 } from 'node:zlib'
import { hash } from './stress.mjs'

export function malformed(binary,kind) {
  const at=binary.indexOf('BLESS-SINGLE-EXECUTABLE!')
  assert(at>0)
  const start=Number(binary.readBigUInt64LE(at+32))
  const length=Number(binary.readBigUInt64LE(at+40))
  assert(start+length<=binary.length)
  assert.equal(binary.readUInt32LE(at+24),1)
  const crc=()=>crc32(binary.subarray(start,start+length))
  assert.equal(binary.readUInt32LE(at+48),crc())
  if(kind==='version') binary.writeUInt32LE(999,at+24)
  else if(kind==='checksum') binary[start+10]^=1
  else if(kind==='dimensions') binary.writeBigUInt64LE(1n<<34n,at+40)
  else if(kind==='item') {
    binary.writeUInt32LE(0xffffffff,start)
    binary.writeUInt32LE(crc(),at+48)
  } else if(kind==='truncated') {
    binary=binary.subarray(0,start+Math.floor(length/2))
    if(binary.readUInt32LE(0)===0xfeedfacf) {
      for(let pos=32;pos<32+binary.readUInt32LE(20);pos+=binary.readUInt32LE(pos+4)) {
        if(binary.readUInt32LE(pos)!==25||binary.toString('ascii',pos+8,pos+18)!=='__LINKEDIT')continue
        const n=binary.length-Number(binary.readBigUInt64LE(pos+40))
        binary.writeBigUInt64LE(BigInt(n),pos+48)
        binary.writeBigUInt64LE(BigInt(Math.ceil(n/16384)*16384),pos+32)
        break
      }
    }
  } else throw Error('Unknown input '+kind)
  return binary
}

export const cases = {version:'format version', checksum:'checksum mismatch',dimensions:'payload dimensions',item:'item length',truncated:'truncated executable'}

if(import.meta.filename===resolve(process.argv[1])) {
  const [input,out]=process.argv.slice(2)
  const file=resolve(input)
  const work=mkdtempSync(join(tmpdir(),'bless-package-'))
  const mac=process.platform==='darwin'
  const sign=(...args)=>execFileSync('/usr/bin/codesign',args,{stdio:'pipe'})
  const checks={at:new Date(),sha256:hash(file),platform:process.platform,arch:process.arch,cases:{}}
  try {
    const inspect=JSON.parse(execFileSync(file,['--inspect'],{cwd:work,env:{PATH:''}}))
    const licenses=execFileSync(file,['--licenses'],{cwd:work,env:{PATH:''},encoding:'utf8'})
    for(const fragment of ['QuickJS-NG','SQLite','Blood','react-dom','react ','Permission is hereby granted'])assert(licenses.includes(fragment),fragment)
    assert.equal(inspect.target,process.platform+'-'+process.arch)
    if(mac)sign('--verify','--strict',file)
    for(const [kind,diagnostic] of Object.entries(cases)) {
      const path=join(work,'test app Ω '+kind)
      copyFileSync(file,path)
      chmodSync(path,0o755)
      if(mac)sign('--remove-signature',path)
      const bytes=malformed(readFileSync(path),kind)
      writeFileSync(path,bytes)
      if(mac) {
        sign('-s','-','--timestamp=none','--identifier','org.bless.test',path)
        sign('--verify','--strict',path)
      }
      const r=spawnSync(path,['--port','0'],{cwd:work,env:{PATH:''},timeout:3000,encoding:'utf8'})
      assert.ifError(r.error)
      assert.equal(r.status,1,kind+' '+r.stderr)
      assert(r.stderr.includes(diagnostic),kind+' '+r.stderr)
      assert(!r.stdout.includes('READY'))
      checks.cases[kind]={code:r.status,diagnostic:r.stderr.trim()}
      console.log('✓',kind,r.stderr.trim())
    }
    assert.equal(checks.sha256,hash(file))
    checks.passed=true
    if(out)writeFileSync(out,JSON.stringify(checks,null,2)+'\n',{flag:'wx'})
  } finally { rmSync(work,{recursive:true,force:true}) }
}
