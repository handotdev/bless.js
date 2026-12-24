// This module is copied into the isolated guest with the regular packer.
// Reuse the exact verified payload, even the notices and gzip metadata.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,chmodSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {crc32} from 'node:zlib'
import {assemble} from './executable.mjs'

const hash=x=>createHash('sha256').update(x).digest('hex')
const digest=f=>hash(readFileSync(f))
function extract(file){
  const bytes=readFileSync(file)
  const marker='BLESS-SINGLE-EXECUTABLE!'
  const at=bytes.indexOf(marker)
  assert(at>=0&&bytes.lastIndexOf(marker)===at)
  assert.equal(bytes.readUInt32LE(at+24),1)
  const count=bytes.readUInt32LE(at+28)
  const start=Number(bytes.readBigUInt64LE(at+32))
  const size=Number(bytes.readBigUInt64LE(at+40))
  assert(count>=4&&start>=at+52&&start+size===bytes.length)
  const data=bytes.subarray(start)
  assert.equal(bytes.readUInt32LE(at+48),crc32(data))
  return {data,count}
}
export function variants(dir,name,input,release){
  assert.deepEqual(release,input.wake.reference)
  const payload=extract(join(dir,'dist',name))
  const entries={}
  for(const [kind,info] of Object.entries(input.wake.hosts)){
    const dest=join(dir,kind),host=join('/input',kind+'.host')
    assert.equal(digest(host),info.sha256)
    const file=join(dest,name)
    mkdirSync(dest)
    assemble(host,file,payload,false,info)
    chmodSync(file,0o555)
    const {data,count}=extract(file)
    assert(data.equals(payload.data)&&count===payload.count)
    entries[kind]={host:info.sha256,sha256:digest(file)}
  }
  return {payload:hash(payload.data),count:payload.count,entries}
}
