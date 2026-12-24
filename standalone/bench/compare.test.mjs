// Synthetic arithmetic checks only. No fabricated values enter release data.
import test from 'node:test'
import assert from 'node:assert/strict'
import {throughput,objectives} from './compare.mjs'
import {representative} from './plan.mjs'

const graph={bytes:1,files:1,sha256:'fixture'}
function sample(index,arm,rate,p95=1,p99=2){
  return {job:'primary',arm,index,workload:'ssr',clients:32,rate,errors:0,disconnects:0,timeouts:0,
    count:10000,cpu:100/rate,rss:10,cores:1,processes:1,ttfb:{p50:.2,p95:.4,p99:1},full:{p50:.5,p95,p99}}
}
test('pair the observations before computing the median',()=>{
  const input=[1,4,20].flatMap((v,i)=>[sample(i,'node',v),sample(i,'standalone',[4,1,25][i])])
  const {rows,ratios}=throughput(input)
  assert.equal(ratios[0].speed.median,1.25)
  assert.equal(ratios[0].higher,2)
  assert.equal(rows[0].requests,30000)
  assert.equal(rows[0].rate.median,rows[1].rate.median)
  input.at(-1).errors=1
  assert.throws(()=>throughput(input))
})
test('missing and reordered samples cannot improve the paired ratios',()=>{
  const input=[sample(0,'node',5),sample(1,'node',5),sample(0,'standalone',10)]
  assert.throws(()=>throughput(input))
  input[2].index=2
  assert.throws(()=>throughput(input))
})
function example(){
  const ratios=[],cold=[]
  for(const [arm,job] of [['standalone','primary'],['pool8','tuned']]){
    for(const workload of representative)for(const clients of [1,32]){
      ratios.push({arm,job:workload==='shop'?'shop':job,workload,clients,control:'node',
        speed:{median:1.5},p95:{median:1},p99:{median:1},rss:{median:.7},higher:10,doubled:0,rounds:10})
    }
    for(const slug of ['index','blue-hour'])cold.push({job,arm,slug,vsNode:{interactiveMs:{median:.5}}})
  }
  return {ratios,cold,edits:[],graphs:{before:graph,after:graph}}
}
test('twofold speed needs eight paired wins, comparable p95 and p99 and a full workload',()=>{
  const f=example(),copy=structuredClone(f.ratios[0])
  copy.workload='pair-api'
  copy.speed.median=6
  copy.doubled=10
  f.ratios.push(copy)
  const score=()=>objectives(f).standalone.doubleDynamic.met
  assert.equal(score(),false)
  const focus=f.ratios.find(r=>r.workload==='shop')
  focus.speed.median=2
  focus.doubled=7
  assert.equal(score(),false)
  focus.doubled=8
  assert.equal(score(),true)
  assert.equal(objectives(f).pool8.doubleDynamic.met,false)
  focus.p99.median=1.11
  assert.equal(score(),false)
  focus.p99.median=1.10
  focus.p95.median=1.11
  assert.equal(score(),false)
})
test('both cold entries matter and the memory threshold belongs to the 32-client SSR block',()=>{
  const f=example(),current=()=>objectives(f).standalone
  assert.equal(current().halfClick.met,true)
  assert.equal(current().steady32.met,true)
  f.cold[1].vsNode.interactiveMs.median=.51
  assert.equal(current().halfClick.met,false)
  f.ratios.find(r=>r.workload==='ssr'&&r.clients===32).rss.median=.71
  assert.equal(current().steady32.met,false)
  f.graphs.after={...graph,bytes:4}
  assert.throws(current)
})
