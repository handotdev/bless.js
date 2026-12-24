// Read format 1 independently of both native and installed JS runtimes.
// Verify the appended data against the compiler output and build inputs.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {crc32,gunzipSync} from 'node:zlib'
import {marker,publicOnly} from '../tests/helpers.mjs'
import {json,hash,engine,version} from './shared.mjs'
export function inspect(bytes,report){
  const at=bytes.indexOf('BLESS-SINGLE-EXECUTABLE!')
  assert(at>0)
  assert.equal(bytes.readUInt32LE(at+24),1)
  const count=bytes.readUInt32LE(at+28)
  const start=Number(bytes.readBigUInt64LE(at+32))
  const length=Number(bytes.readBigUInt64LE(at+40))
  assert(start>at && start+length<=bytes.length)
  assert.equal(start,report.hostBytes)
  const raw=bytes.subarray(start,start+length)
  assert.equal(crc32(raw),bytes.readUInt32LE(at+48))
  assert.equal(crc32(raw),report.payload)
  const items=[]
  for(let pos=0;pos<raw.length;){
    const end=pos+4+raw.readUInt32LE(pos)
    assert(end<raw.length&&raw[end]===0)
    items.push(raw.subarray(pos+4,end))
    pos=end+1
  }
  assert.equal(items.length,count)
  const [table,server,licenses,meta]=items
  const info=JSON.parse(meta)
  for(const key of Object.keys(info))assert.deepEqual(info[key],report[key],key)
  assert.equal(info.framework,'Vessel')
  assert.equal(info.version,version)
  assert.equal(info.js,engine)
  const needle=info.name==='record-shop'?'BLESS_SHOP_SERVER_ONLY_7f4219':info.name==='greetings-full'?marker:null
  if(needle)assert(server.includes(needle))
  for(const word of ['Blood','V8','Temporal','Rust','SQLite','react-dom','curl','Mbed TLS'])
    assert(licenses.includes(word),'Missing notice for '+word)
  for(const entry of info.packages)assert(licenses.includes(entry.name+' '+entry.version+' ('+entry.license+')'),entry.name)
  const rows=table.toString().trimEnd().split('\n').map(r=>r.split('\t'))
  const routes=rows.splice(0,info.routes)
  assert.equal(rows.length,info.files)
  const sizes={routes:table.length,server:server.length,licenses:licenses.length,assets:0,compressed:0}
  const assets=[]
  let pos=4
  for(const [category,kind,path,index,type,cache,gzip] of rows){
    assert.equal(category,kind==='asset'?'__assets':'__public')
    assert.equal(Number(index),pos)
    const plain=items[pos++]
    publicOnly(plain,path)
    if(info.name==='label-maker')for(const key of ['node_modules/zod','ZodError','label.server'])assert(!plain.includes(key))
    sizes.assets+=plain.length
    let compressed
    if(gzip!==undefined){
      assert.equal(Number(gzip),pos)
      compressed=items[pos++]
      assert.equal(compressed[9],255)
      assert(gunzipSync(compressed).equals(plain))
      sizes.compressed+=compressed.length
    }
    assets.push({kind,path,type,cache,plain,compressed})
  }
  assert.equal(pos,count)
  assert.deepEqual(sizes,info.sizes)
  const proof={assets:rows.length,gzip:assets.filter(a=>a.compressed).length,
    serverOnly:needle?'verified':'n/a',server:hash(server),notices:hash(licenses),content:hash(raw)}
  return {proof,info,routes,assets,licenses}
}
export function compare(bytes,report,dir){
  const found=inspect(bytes,report)
  const manifest=json(join(dir,'manifest.json'))
  assert.equal(manifest.id,report.build)
  assert.equal(found.assets.length,manifest.assets.length)
  assert.deepEqual(found.routes,manifest.routes.map(r=>[String(r.id),r.kind,r.pattern]))
  for(const [i,a] of manifest.assets.entries()){
    const {kind,path,type,cache,plain,compressed}=found.assets[i]
    assert.deepEqual([kind,path,type,cache],[a.kind,a.path,a.type,a.cache])
    assert(plain.equals(readFileSync(join(dir,a.file))))
    assert.equal(Boolean(compressed),Boolean(a.compressed))
    if(compressed){
      const staged=readFileSync(join(dir,a.compressed))
      staged[9]=255
      assert(compressed.equals(staged))
    }
  }
  return found
}
