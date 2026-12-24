// A link can put absolute directory names in debug sections. The linker
// includes these in LC_UUID even though strip removes the sections later.
// Assign a content ID to the *stripped* host before its final ad hoc signing.
// Verify the finished executables separately, including their signatures.
import assert from 'node:assert/strict'
import {readFileSync,openSync,writeSync,closeSync} from 'node:fs'
import {hash} from './shared.mjs'

export function setHostId(file){
  const raw=readFileSync(file)
  assert.equal(raw.readUInt32LE(),0xfeedfacf)
  const end=32+raw.readUInt32LE(20)
  let field,bound=raw.length
  for(let p=32;p<end;){
    const n=raw.readUInt32LE(p+4)
    assert(n>=8&&p+n<=end)
    const tag=raw.readUInt32LE(p)
    if(tag===0x1b){
      assert.equal(n,24)
      assert.equal(field,undefined)
      field=p+8
    }
    if(tag===0x1d){
      assert.equal(n,16)
      bound=raw.readUInt32LE(p+8)
      assert.equal(bound+raw.readUInt32LE(p+12),raw.length)
    }
    p+=n
  }
  assert(field&&field+16<=end&&end<bound)
  raw.fill(0,field,field+16)
  const uuid=Buffer.from(hash(raw.subarray(0,bound)).slice(0,32),'hex')
  uuid[6]=(uuid[6]&15)|0x80
  uuid[8]=(uuid[8]&63)|0x80
  const fd=openSync(file,'r+')
  try{assert.equal(writeSync(fd,uuid,0,16,field),16)}
  finally{closeSync(fd)}
  return uuid.toString('hex')
}
