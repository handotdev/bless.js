// Independent reader for format 1. Reconcile every embedded public item
// with the compiler's manifest, including compressed alternatives.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {crc32,gunzipSync} from 'node:zlib'
import {publicOnly,marker,hash} from './helpers.mjs'

export function inspectPayload(bytes,name,dir,canary) {
  const at=bytes.indexOf('BLESS-SINGLE-EXECUTABLE!')
  assert(at>0)
  assert.equal(bytes.readUInt32LE(at+24),1)
  const count=bytes.readUInt32LE(at+28)
  const start=Number(bytes.readBigUInt64LE(at+32))
  const length=Number(bytes.readBigUInt64LE(at+40))
  assert(start>at && start+length<=bytes.length)
  const payload=bytes.subarray(start,start+length)
  assert.equal(crc32(payload),bytes.readUInt32LE(at+48))
  const items=[]
  for(let p=0;p<payload.length;) {
    const end=p+4+payload.readUInt32LE(p)
    assert(end<payload.length && payload[end]===0)
    items.push(payload.subarray(p+4,end))
    p=end+1
  }
  assert.equal(items.length,count)
  const info=JSON.parse(items[3])
  const manifest=JSON.parse(readFileSync(join(dir,'manifest.json')))
  assert.equal(info.build,manifest.id)
  const privateMarker=name==='record-shop'?'BLESS_SHOP_SERVER_ONLY_7f4219':name==='greetings-full'?marker:null
  if (privateMarker) assert(items[1].includes(privateMarker),'Expected a server-only marker in '+name)
  for (const phrase of ['QuickJS-NG','SQLite','Blood','react-dom','curl','Mbed TLS']) {
    assert(items[2].includes(phrase),'Missing notice for '+phrase)
  }
  const rows=items[0].toString().trimEnd().split('\n').map(x=>x.split('\t'))
  assert.deepEqual(rows.splice(0,manifest.routes.length),manifest.routes.map(r=>[String(r.id),r.kind,r.pattern]))
  assert.equal(rows.length,manifest.assets.length)
  let pos=4,compressed=0
  for(const [i,asset] of manifest.assets.entries()) {
    const [category,kind,path,index,type,cache,gzip]=rows[i]
    assert.equal(category,kind==='asset'?'__assets':'__public')
    assert.deepEqual([kind,path,type,cache],[asset.kind,asset.path,asset.type,asset.cache])
    assert.equal(+index,pos)
    const raw=items[pos++]
    assert(raw.equals(readFileSync(join(dir,asset.file))))
    publicOnly(raw,path)
    assert(!raw.includes(canary))
    if(asset.compressed) {
      assert.equal(+gzip,pos)
      const zipped=items[pos++]
      const staged=readFileSync(join(dir,asset.compressed))
      assert.equal(zipped[9],255,'Standalone must omit the build machine OS')
      assert(zipped.subarray(0,9).equals(staged.subarray(0,9)))
      assert(zipped.subarray(10).equals(staged.subarray(10)))
      assert(gunzipSync(zipped).equals(raw))
      compressed++
    } else assert.equal(gzip,undefined)
  }
  assert.equal(pos,count)
  return {publicFiles:rows.length,compressed,serverMarker:privateMarker?'present only on server':'not applicable',
    serverSha256:hash(items[1]),noticesSha256:hash(items[2]),contentSha256:hash(payload)}
}
