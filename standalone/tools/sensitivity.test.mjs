// Synthetic statistics tests only. The release analysis reads measured data.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sensitivity,analyze,memoryOrder,probeCosts} from './sensitivity.mjs'
import {rates,throughput} from '../bench/compare.mjs'
import {order} from '../../bench/options.mjs'

const observations=f=>Array.from({length:10},(_,i)=>({index:i,first:i%2===0,ratio:f(i)}))
test('subtract equal-size responses by round, retaining signs and rejecting missing pairs',()=>{
  const blocks=[]
  for(const [index,values] of [[0,[1,7,8]],[1,[5,17,12]],[2,[10,11,9]]])
    for(const arm of ['node','blood','standalone'])for(const clients of [1,32])
      for(const [i,workload] of ['pair-file','pair-api','pair-react'].entries())
        blocks.push({index,arm,clients,workload,cpu:values[i],count:10000,errors:0,timeouts:0,disconnects:0})
  for(const p of probeCosts(blocks.reverse(),3)){
    assert.equal(p.render.positive,1)
    assert.equal(p.render.median,-2)
    assert.equal(p.dispatch.median,6)
  }
  blocks[0].workload=blocks[1].workload
  assert.throws(()=>probeCosts(blocks,3))
})
test('track memory before and after a miss block without inferring a leak',()=>{
  const row=(index,workload,before,after)=>({index,engine:'standalone',workload,concurrency:32,
    before:{rssMiB:before},after:{rssMiB:after},cost:{stable:true,rssMiB:Math.max(before,after)}})
  const run={status:'checked',config:{rounds:2,engines:['standalone'],workers:8},http:[
    row(0,'miss',30,42),row(0,'ssr',41,40),row(1,'ssr',19,23),row(1,'miss',35,30)]}
  const [result]=memoryOrder('tuned',run)
  assert.equal(result.arm,'pool8')
  assert.equal(result.delta.median,3.5)
  assert.equal(result.early.median,23)
  assert.equal(result.late.median,41)
  run.http[0].cost.rssMiB=30
  assert.throws(()=>memoryOrder('tuned',run))
  run.http.shift()
  assert.throws(()=>memoryOrder('tuned',run))
})
test('separate the effects of order and time without dropping any round',()=>{
  const steady=sensitivity(observations(i=>1.1+i*.05))
  assert.deepEqual(steady.flags,[])
  assert.equal(steady.omitted.n,10)
  assert.equal(steady.runsBefore,5)
  assert.equal(steady.runsAfter,5)
  const ordered=sensitivity(observations(i=>i%2?1.3:.85))
  assert(ordered.flags.includes('order'))
  assert(ordered.flags.includes('one round'))
  assert.equal(ordered.all,1.075)
  const drifting=sensitivity(observations(i=>i<5?.9:1.15))
  assert(drifting.flags.includes('time'))
  const tied=sensitivity(observations(()=>1))
  assert.deepEqual(tied.flags,['order','time','one round'])
})
test('zero, invalid, missing and out-of-order observations fail',()=>{
  const list=observations(()=>1)
  assert.throws(()=>sensitivity(list.slice(0,9)))
  assert.throws(()=>sensitivity([...list].reverse()))
  assert.throws(()=>sensitivity(list.map(r=>({...r,first:false}))))
  for(const value of [NaN,Infinity,0,-1]){
    assert.throws(()=>sensitivity(observations(i=>i===2?value:1)))
  }
})
test('verify the observed block order and reproduce score medians',()=>{
  const engines=['node','blood','standalone','next']
  const run={config:{engines,workers:8},status:'checked',http:[]}
  for(let index=0;index<10;index++)for(const engine of order(engines,index)){
    const all={p50:1,p95:2,p99:3}
    run.http.push({index,engine,count:10,workload:'ssr',concurrency:32,failed:0,timeouts:0,disconnects:0,
      okPerSecond:10+index+engines.indexOf(engine),cost:{cpuMs:1+index,stable:true,rssMiB:32,cpuPercent:50,processes:1},
      complete:all,ttfb:all})
  }
  const rows=analyze('tuned',run)
  assert.equal(rows.length,3)
  const {ratios}=throughput(rates('tuned',run))
  for(const row of rows){
    assert.equal(row.arm,'pool8')
    const r=ratios.find(r=>r.arm===row.arm&&r.control===row.control)
    assert.equal(row.speed.all,r.speed.median)
    assert.equal(row.cpu.all,r.cpu.median)
  }
  const first=run.http.shift()
  run.http.splice(1,0,first)
  assert.throws(()=>analyze('tuned',run))
})
