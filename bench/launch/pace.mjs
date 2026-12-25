import {readFileSync,writeFileSync,createReadStream} from 'node:fs'
import {createInterface} from 'node:readline'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {median} from './analyze.mjs'
const target=process.argv[2]
const result=JSON.parse(readFileSync(join(target,'linux.json')))
const groups={}, q=(a,p)=>a.toSorted((x,y)=>x-y)[Math.ceil(p*a.length)-1]/1000
const rate=result.header.configs.find(c=>c.tag==='paced').rate
const input=createInterface({input:createReadStream(join(target,'linux.ndjson'))})
for await(const line of input){
 if(!line.startsWith('{"kind":"block"')||!line.slice(0,200).includes('"tag":"paced"'))continue
 const b=JSON.parse(line),bytes=Buffer.from(b.samples,'base64')
 assert.equal(createHash('sha256').update(bytes).digest('hex'),b.digest)
 const raw=gunzipSync(bytes)
 const late=[],response=[],done=[]
 for(let i=0;i<b.n;i++){
  const lag=raw.readUInt32LE(i*20)-i*1000000/rate
  const duration=raw.readUInt32LE(i*20+8)
  late.push(lag);response.push(duration);done.push(lag+duration)
 }
 const records=groups[b.id]??=[]
 const over=(a,n)=>a.filter(v=>v>n).length
 records.push({round:b.index+1,p99:q(done,.99),lag99:q(late,.99),sent99:q(response,.99),
  missed5:over(done,5000),late5:over(late,5000),missed20:over(done,20000),late20:over(late,20000),n:b.n})
}
const out={}
for(const [id,records] of Object.entries(groups)){
 assert.equal(records.length,12)
 const sum=k=>records.reduce((s,b)=>s+b[k],0)
 const stats={n:sum('n'),p99:median(records.map(r=>r.p99)),sent99:median(records.map(r=>r.sent99)),
  missed5:sum('missed5'),late5:sum('late5'),missed20:sum('missed20'),late20:sum('late20')}
 assert.equal(stats.missed5,result.summary.paced[id].miss5)
 assert.equal(stats.p99,result.summary.paced[id].p99)
 const worst=records.toSorted((x,y)=>y.missed20-x.missed20)[0]
 console.log(id,stats.missed5,stats.late5,stats.missed20,stats.late20,'sent p99',stats.sent99,'worst',worst.round,worst.missed20)
 out[id]={stats,records}
}
writeFileSync(join(target,'paced.json'),JSON.stringify(out,null,2)+'\n')
