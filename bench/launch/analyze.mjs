// Reconstruct the Linux study from the compact, per-request traces. No dependencies.
import assert from 'node:assert/strict'
import {createReadStream,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

const sum=arr=>arr.reduce((a,b)=>a+b,0)
const sorted=arr=>arr.toSorted((a,b)=>a-b)
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const expectedIds=['standalone','next','router','vessel','pages','start']
const tags=['ssr32','ssr1','json32','svg32','vary32','paced']
const cfg=[[32,10000,1024],[1,2000,256],[32,5000,512],[32,5000,512],[32,undefined,1024],[32,1200,256]]
const metrics=['p50','p95','p99','rate','cpu','rss','first95']
export function median(values){
 assert(values.length&&values.every(Number.isFinite))
 const s=sorted(values),i=s.length>>1
 return (s[i]+s[s.length-1-i])/2
}
export function pair(a,b,higher=false){
 // 12 paired blocks. 1-2*P[Bin(12,.5)<=2] = 96.142578125%.
 assert.equal(a.length,12);assert.equal(b.length,12)
 if(b.some(v=>v<=0))return null
 const gain=(x,y)=>100*(higher?1:-1)*(x/y-1)
 const deltas=a.map((x,i)=>gain(x,b[i])),d=sorted(deltas)
 const omit=sorted(a.map((_,i)=>gain(median(a.toSpliced(i,1)),median(b.toSpliced(i,1)))))
 return {wins:d.filter(x=>x>0).length,ties:d.filter(x=>x===0).length,
  reduction:gain(median(a),median(b)),paired:median(d),interval:[d[2],d[9]],
  min:d[0],max:d.at(-1),omit:[omit[0],omit.at(-1)],halves:[median(deltas.slice(0,6)),median(deltas.slice(6))]}
}
function pct(xs,f){return xs[Math.ceil(f*xs.length)-1]/1000}
export function block(b,h,c){
 const {id,index,tag,clients,n,warm,ms,failed,before,after,at}=b
 assert.equal(failed,0)
 assert.equal(clients,c.clients)
 const pilot=h.mode==='pilot'
 assert.equal(warm,pilot?64:c.warm)
 if(c.seconds)assert(ms>=c.seconds*1000&&n>0)
 else assert.equal(n,pilot?128:c.count)
 assert(n>0&&ms>0&&Number.isFinite(ms))
 assert.deepEqual(before.map(p=>[p.pid,p.start]),after.map(p=>[p.pid,p.start]))
 assert.equal(before.length,id==='vessel'?3:1)
 const compressed=Buffer.from(b.samples,'base64')
 assert.equal(sha(compressed),b.digest,'Sample checksum mismatch')
 const data=gunzipSync(compressed)
 assert.equal(data.length,n*20)
 let bytes=0,reused=0,last=-1,miss5=0,miss20=0
 const latency=new Uint32Array(n),first=new Uint32Array(n),dispatch=new Uint32Array(n),lag=new Uint32Array(n)
 for(let i=0;i<n;i++){
  const off=i*20
  const start=data.readUInt32LE(off),ttfb=data.readUInt32LE(off+4),end=data.readUInt32LE(off+8)
  const size=data.readUInt32LE(off+12),conn=data.readUInt32LE(off+16)
  if(start<last||ttfb<=0||end<ttfb||start+end>ms*1000+3||!size||conn>1)
   throw Error('Invalid timing row '+[id,index,tag,i,start,ttfb,end,ms])
  last=start;bytes+=size;reused+=conn
  const late=c.rate?start-i*1e6/c.rate:0
  assert(late>=0)
  first[i]=ttfb+late;dispatch[i]=end;lag[i]=late;latency[i]=end+late
  if(latency[i]>5000)miss5++
  if(latency[i]>20000)miss20++
 }
 assert.equal(bytes,b.totalBytes);assert.equal(reused,b.reused)
 const rss=list=>sum(list.map(p=>p.pages))*h.page/1048576
 const cpuTicks=sum(after.map(p=>p.ticks))-sum(before.map(p=>p.ticks))
 assert(cpuTicks>=0)
 latency.sort();first.sort();dispatch.sort();lag.sort()
 return {index,id,tag,at,clients,n,warm,failed,ms,rate:n*1000/ms,
  p50:pct(latency,.5),p95:pct(latency,.95),p99:pct(latency,.99),max:pct(latency,1),
  first95:pct(first,.95),dispatch95:pct(dispatch,.95),lag95:pct(lag,.95),miss5,miss20,
  cpuTicks,cpu:cpuTicks*1e6/h.ticks/n,rss:Math.max(rss(before),rss(after)),bytes:bytes/n,reused,maxInflight:b.maxInflight}
}

export async function analyze(path,{pilot=false}={}){
 const lines=createInterface({input:createReadStream(path)})
 const hash=createHash('sha256')
 let h,done,current
 const blocks=[],starts=[]
 for await(const line of lines){
  hash.update(line+'\n')
  const r=JSON.parse(line)
  assert(!done,'Unexpected record after completion')
  if(!h){
   assert.equal(r.kind,'start')
   assert.equal(r.mode,pilot?'pilot':'study')
   assert.equal(r.rounds,pilot?1:12)
   assert.deepEqual(r.ids,expectedIds)
   assert.equal(r.node,'v26.15.1')
   assert.equal(r.worker,sha(readFileSync(new URL('./worker.mjs',import.meta.url))))
   assert.deepEqual(r.configs.map(c=>c.tag),tags)
   assert.deepEqual(r.configs.map(c=>[c.clients,c.count,c.warm]),cfg)
   assert.equal(r.configs[4].seconds,2);assert.equal(r.configs[5].rate,500)
   assert.equal(new Set(r.ids.map(id=>r.builds[id].loader)).size,1)
   for(const id of r.ids){
    const name={next:'next',pages:'next',router:'react-router',start:'@tanstack/react-start'}[id]||'vessel-react'
    const v={next:'16.5.3',pages:'16.5.3',router:'8.5.5',start:'1.170.3'}[id]||'0.2.0-alpha.6'
    assert.equal(r.builds[id].versions[name],v)
    assert.equal(r.builds[id].versions.react,'19.3.1')
   }
   h=r;continue
  }
  if(r.kind==='process'){
   assert.equal(blocks.length,starts.length*6)
   assert.equal(r.index,Math.floor(starts.length/6))
   assert(r.firstMs>0&&r.firstBytes>0)
   const key={standalone:'standalone',vessel:'blood'}[r.id]
   if(key)assert.equal(r.headers['x-bless-engine'],key)
   current=r;starts.push({index:r.index,id:r.id,position:starts.length%6,firstMs:r.firstMs,bytes:r.firstBytes})
  }else if(r.kind==='block'){
   assert.equal(r.index,current.index);assert.equal(r.id,current.id)
   assert.equal(r.before[0].pid,current.initial[0].pid)
   blocks.push(block(r,h,h.configs.find(c=>c.tag===r.tag)))
  }else{
   assert.equal(r.kind,'complete');done=r
  }
 }
 assert(h&&done,'Incomplete study')
 assert.equal(starts.length,h.rounds*6)
 assert.equal(blocks.length,h.rounds*36)
 assert.equal(new Set(blocks.map(b=>[b.index,b.id,b.tag].join('/'))).size,blocks.length)
 const total=sum(blocks.map(b=>b.n))
 const summary={},comparisons={}
 const tally=(items)=>items.map(k=>items.filter(v=>v===k).length)
 for(const id of h.ids){
  const sequence=starts.filter(p=>p.id===id)
  assert.deepEqual(sequence.map(p=>p.index),Array.from({length:h.rounds},(_,i)=>i))
  if(!pilot)assert(tally(sequence.map(p=>p.position)).every(n=>n===2))
 }
 for(let i=0;i<h.rounds;i++){
  const orders=h.ids.map(id=>blocks.filter(b=>b.index===i&&b.id===id).map(r=>r.tag).join('/'))
  assert.equal(new Set(orders).size,1)
 }
 for(const tag of tags){
  const entries=summary[tag]={},table=comparisons[tag]={}
  const rows=id=>blocks.filter(b=>b.id===id&&b.tag===tag)
  for(const id of h.ids){
   const subset=rows(id)
   assert.equal(subset.length,h.rounds)
   if(!pilot)assert(tally(subset.map(b=>blocks.indexOf(b)%6)).every(n=>n===2))
   const values={}
   for(const k of [...metrics,'ms','bytes','lag95','dispatch95','cpuTicks'])values[k]=median(subset.map(b=>b[k]))
   for(const k of ['n','miss5','miss20','failed','reused'])values[k]=sum(subset.map(b=>b[k]))
   values.worst=Math.max(...subset.map(b=>b.max))
   entries[id]=values
  }
  if(!pilot)for(const arm of ['standalone','vessel']){
   const peerTable=table[arm]={}
   for(const peer of h.ids.filter(s=>s!==arm)){
    const out=peerTable[peer]={}
    for(const k of metrics){
     if(k==='rate'&&tag==='paced')continue
     out[k]=pair(rows(arm).map(b=>b[k]),rows(peer).map(b=>b[k]),k==='rate')
    }
   }
  }
 }
 return {header:h,ended:done.ended,sha256:hash.digest('hex'),total,starts,blocks,summary,comparisons}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [file,folder]=process.argv.slice(2)
 const report=await analyze(file,{pilot:process.argv.includes('--pilot')})
 mkdirSync(folder,{recursive:true})
 const csv=(name,rows)=>{
  const keys=Object.keys(rows[0])
  writeFileSync(join(folder,name+'.csv'),[keys,...rows.map(row=>keys.map(k=>row[k]))].map(row=>row.join(',')).join('\n')+'\n')
 }
 csv('blocks',report.blocks);csv('processes',report.starts)
 writeFileSync(join(folder,'linux.json'),JSON.stringify(report,null,2)+'\n')
 console.log({blocks:report.blocks.length,requests:report.total,failed:sum(report.blocks.map(b=>b.failed)),sha256:report.sha256})
}
