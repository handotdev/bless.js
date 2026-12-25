import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {block,median,pair} from './analyze.mjs'

function trace(){
 const h={mode:'test',ticks:100,page:4096}
 const cfg={clients:32,count:4,warm:1,rate:500}
 const packed=Buffer.alloc(80)
 for(let i=0;i<4;i++){
  const fields=[2000*i+500,200,400+i*200,2108,1]
  fields.forEach((n,j)=>packed.writeUInt32LE(n,i*20+4*j))
 }
 const bytes=gzipSync(packed)
 const b={index:0,id:'standalone',tag:'paced',n:4,ms:8,clients:32,warm:1,
  reused:4,totalBytes:8432,failed:0,samples:bytes.toString('base64'),
  digest:createHash('sha256').update(bytes).digest('hex'),
  before:[{pid:4,start:11,pages:512,ticks:1}],after:[{pid:4,start:11,pages:256,ticks:2}]}
 return {b,h,cfg}
}
test('median of blocks differs from nearest-rank percentile within a block',()=>{
 assert.equal(median([3,1,4,2]),2.5)
 const {b,h,cfg}=trace(),r=block(b,h,cfg)
 assert.equal(r.p50,1.1)
 assert.equal(r.p95,1.5)
 assert.equal(r.lag95,.5)
 assert.equal(r.dispatch95,1)
 assert.equal(r.first95,.7)
 assert.equal(r.rss,2)
 assert.equal(r.cpu,2500)
})
test('reject data loss, unrecorded errors, replacement process, corrupted samples and mismatched byte totals',()=>{
 for(const patch of [{failed:1},{digest:'0'},{samples:''},{n:5},{ms:1},{totalBytes:8431},{reused:3},{after:[{pid:4,start:47,pages:512,ticks:5}]}]){
  const {b,h,cfg}=trace()
  assert.throws(()=>block({...b,...patch},h,cfg))
 }
})
test('paired sign interval uses rounds, handles reversals and measures order sensitivity',()=>{
 const a=Array.from({length:12},(_,i)=>i+1),b=Array(12).fill(10)
 const value=pair(a,b)
 assert.equal(value.wins,9)
 assert.equal(value.ties,1)
 assert.deepEqual(value.interval.map(n=>n+0),[0,70])
 assert.equal(pair(a,b,true).wins,2)
 assert.equal(pair(a,Array(12).fill(0)),null)
 assert.throws(()=>pair(a.slice(0,11),b))
})
test('a single outlier cannot turn eight equal blocks into a win',()=>{
 const x=Array(12).fill(1), y=x.with(7,200)
 const r=pair(x,y)
 assert.deepEqual([r.wins,r.ties],[1,11])
 assert(r.paired===0&&r.interval[0]===0&&r.interval[1]===0)
})
