// Reconstruct deadlines from individual responses. The samples are the same
// requests as the latency panel. They do not add to the experiment count.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {digest,json,label,print,text} from '../vessel/shared.mjs'
import {round} from '../../bench/http.mjs'
import {evidence} from './collect.mjs'

const names={vessel:'Vessel',next:'Next.js App',pages:'Next.js Pages',blood:'Blood + Node',node:'Direct Node',
  'router-node':'React Router on Node',router:'React Router Serve',start:'TanStack Start'}
const limits=[.5,1,2,5,10,20]
const columns=['id','due','sent','ttfb','total','status','bytes','reused','uuid','error','admitted']
const release='vessel-arrival-01'
const out=join(import.meta.dirname,'tails.json')
const table=join(import.meta.dirname,'ARRIVALS.md')

function block(dir,b,test,lane){
  const file=join(dir,b.file)
  assert.equal(b.file,'samples/'+[b.i,b.id,lane.id].join('-')+'.json.gz')
  assert.equal(digest(file),b.sha)
  const data=JSON.parse(gunzipSync(readFileSync(file)))
  assert.equal(data.length,test.count)
  assert.equal(b.results.errors,0)
  const late=limits.map(()=>0),atSend=late.slice(),atAdmit=late.slice()
  const times=data.map((row,i)=>{
    const [idx,due,sent,first,total,status,bytes,reused,uuid,error,admitted]=row
    assert.equal(row.length,columns.length)
    assert.equal(idx,i)
    assert.equal(due,round(Math.floor(i/lane.batch)*lane.batch*1000/lane.rate))
    assert(due<=admitted&&admitted<=sent&&total>=first&&first>0)
    assert(status===200&&bytes>0&&[0,1].includes(reused)&&uuid&&error===null)
    const noticed=round(admitted-due),issued=round(sent-due),end=round(sent-due+total)
    for(let k=0;k<limits.length;k++){
      if(noticed>limits[k])atAdmit[k]++
      if(issued>limits[k])atSend[k]++
      if(end>limits[k])late[k]++
    }
    return {i,end,phases:[noticed,round(sent-admitted),first,round(total-first)]}
  })
  for(const k of [1,5,20])assert.equal(late[limits.indexOf(k)],b.results['over'+k])
  times.sort((a,b)=>b.end-a.end||a.i-b.i)
  const take=times.length/100
  assert(Number.isInteger(take)&&take>0)
  return {late,atAdmit,atSend,worst:times[0].end,slow:times.slice(0,take)}
}
export function analyze(tag){
  const dir=evidence(label(tag)),file=join(dir,'summary.json'),s=json(file),raw=join(dir,'run.json')
  assert.equal(s.tag,tag)
  assert.equal(s.run,digest(raw))
  assert.equal(s.errors,0)
  const r=json(raw),t=r.test
  assert.deepEqual(t,s.test)
  assert.deepEqual(t.format,columns)
  assert.equal(t.capacity,32)
  let checked=0
  const lanes=t.lanes.map(lane=>{
    const series=lane.arms.map(id=>{
      const a=s.rows.filter(x=>x.profile===lane.id&&x.id===id)
      assert.equal(a.length,1)
      const [entry]=a
      const list=r.http.filter(x=>x.profile===lane.id&&x.id===id)
      assert.deepEqual(list.map(x=>x.i),Array.from({length:t.rounds},(_,i)=>i))
      assert.equal(entry.requests,t.rounds*t.count)
      assert.equal(entry.errors,0)
      const trials=list.map(b=>block(dir,b,t,lane))
      const sum=fn=>trials.reduce((n,v)=>n+fn(v),0)
      const misses=limits.map((ms,i)=>{
        const late=sum(x=>x.late[i]),atSend=sum(x=>x.atSend[i]),atAdmit=sum(x=>x.atAdmit[i])
        assert(0<=atAdmit&&atAdmit<=atSend&&atSend<=late&&late<=entry.requests)
        if([1,5,20].includes(ms))assert.equal(late,entry['over'+ms])
        const all=trials.map(x=>x.late[i])
        return {ms,late,atSend,atAdmit,min:Math.min(...all),max:Math.max(...all)}
      })
      const slow=trials.flatMap(x=>x.slow)
      const mean=f=>round(slow.reduce((n,x)=>n+f(x),0)/slow.length)
      const phases=slow[0].phases.map((_,i)=>mean(x=>x.phases[i]))
      const end=mean(x=>x.end)
      assert(Math.abs(phases.reduce((a,b)=>a+b)-end)<.00003)
      checked+=t.count*trials.length
      return {id,count:entry.requests,misses,tail:{n:slow.length,phases,end},worst:Math.max(...trials.map(x=>x.worst))}
    })
    return {id:lane.id,rate:lane.rate,batch:lane.batch,series}
  })
  assert.equal(checked,s.requests)
  assert.equal(r.http.length,lanes.reduce((acc,x)=>acc+x.series.length*t.rounds,0))
  return {tag,summary:digest(file),source:digest(import.meta.filename),limits,checked,rounds:t.rounds,count:t.count,lanes}
}
export function loadTails(tag){
  if(tag!==release)return analyze(tag)
  const r=json(out)
  assert.equal(r.tag,tag)
  assert.equal(r.source,digest(import.meta.filename))
  assert.equal(r.summary,digest(join(evidence(tag),'summary.json')))
  return r
}

function writeReport(r){
  const n=x=>x.toLocaleString('en-US'),ms=x=>x.toFixed(3)
  const views=['# How often did a fresh page miss its deadline?','',
    'These are the same '+n(r.checked)+' local requests as the [fixed-rate comparison](results.html#arrival-even/end95/node). Every response completed with the expected fresh HTML. The thresholds below are examples for this machine. They exclude internet latency and browser rendering.','',
    'For each configuration we replayed '+n(r.rounds)+' rounds of '+n(r.count)+' requests. Time starts at the scheduled arrival. An entry of 15 means 15 responses finished strictly later than the column heading across all rounds. The same late response can appear in several columns.','',
    'The second table follows the slowest 1% of each round. All four columns use the same requests. Their means add to the mean completion time, allowing for rounding. The last column is the single worst completion across all requests.','',
    '- **Notice** covers the driver’s delay in recognizing the scheduled arrival.',
    '- **Dispatch** covers local scheduling, including issuing earlier requests in a burst and waiting for one of the 32 slots.',
    '- **First byte** starts when the client calls the request function. It includes client, transport and server time.',
    '- **Finish** runs from the first socket data event until the client observes completion.','']
  for(const lane of r.lanes){
    const heading=n(lane.rate)+' requests/s '+(lane.batch===1?'with even spacing':'in groups of '+lane.batch)
    const per=lane.series[0].count
    const order=lane.series.slice().sort((a,b)=>a.tail.end-b.tail.end)
    views.push('## '+heading,'',n(per)+' requests per row. The columns count misses.','',
      '| Configuration | '+r.limits.map(k=>k+' ms').join(' | ')+' |','| --- |'+' ---: |'.repeat(r.limits.length))
    for(const row of order)views.push('| '+names[row.id]+' | '+row.misses.map(m=>n(m.late)).join(' | ')+' |')
    views.push('','Slowest '+n(order[0].tail.n)+' requests per row, measured in milliseconds.','',
      '| Configuration | Notice | Dispatch | First byte | Finish | Mean total | Worst total |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: |')
    for(const row of order)views.push('| '+names[row.id]+' | '+[...row.tail.phases,row.tail.end,row.worst].map(ms).join(' | ')+' |')
    views.push('')
  }
  views.push('## Reproduce','',
    'The [deadline data](tails.json) also gives the range of misses per round and how many requests were already late at notice and dispatch. Each line in a compressed sample records one request. Sorted ties in the top 1% use the earlier request index. Keep this subset distinct from a percentile and from the worst 1% pooled across rounds.','',
    'The [run manifest](../evidence/bench/'+r.tag+'/run.json) gives the column order, schedules, versions and compressed sample digests. Check all raw responses before checking these tables.','',
    '```sh','node standalone/frameworks/arrival.mjs '+r.tag+' --check','node standalone/frameworks/tails.mjs --check','```','')
  return views.join('\n')
}
if(process.argv[1]===import.meta.filename){
  const mode=process.argv[2]
  assert(['--pilot','--check',undefined].includes(mode))
  const r=analyze(mode==='--pilot'?'arrival-test-01':release)
  const report=writeReport(r)
  if(mode==='--pilot')console.log(report.split('\n').slice(14,20).join('\n'))
  else{
    if(!mode){
      writeFileSync(out,print(r))
      writeFileSync(table,report)
    }
    assert.deepEqual(loadTails(r.tag),r)
    assert.equal(text(table),report)
    console.log(digest(table))
  }
  console.log(r.checked,'responses,',r.lanes.length,'schedules,',r.limits.length,'deadlines verified')
}
