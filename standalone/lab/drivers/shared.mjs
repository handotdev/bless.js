// Split the interleaved experiment by driver count. Pair the adjacent
// one- and four-driver runs of each application for the change estimate.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {rates,throughput} from '../../bench/compare.mjs'
import {paired} from '../../frameworks/replay.mjs'
import {order} from '../../../bench/options.mjs'
import {spread} from '../../../bench/report.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {digest,json,label} from '../../vessel/shared.mjs'

// One member of each consecutive pair uses the original driver, the other
// uses four equal parts. Reverse the order halfway, including lane order.
export function count(i,rounds){return (i%2)^Number(i>=Math.max(2,rounds/2))?4:1}

function inspect(d,b){
  const {before,after,drivers,count,warmup}=b
  const cpu=(after.driver.user+after.driver.system-before.driver.user-before.driver.system)
  assert(cpu>0&&Number.isFinite(cpu))
  if(drivers===1){
    assert.equal(b.lanes,undefined)
    assert.equal(b.columns.length,11)
  }else{
    assert.equal(drivers,4)
    assert.deepEqual(b.columns.slice(11),['driver','localIndex'])
    const rows=JSON.parse(gunzipSync(readFileSync(join(d,b.file))))
    assert.equal(rows.length,count)
    assert.equal(b.lanes.length,drivers)
    const positions=b.lanes.map((lane,i)=>{
      assert.equal(lane.driver,i)
      assert(lane.start>=0&&lane.end<=b.ms+.001&&lane.end-lane.start+.001>=lane.duration&&lane.duration>0)
      assert.equal(lane.failures,0)
      assert.equal(lane.count,count/drivers)
      assert.equal(lane.clients,8)
      return {total:0,reused:0}
    })
    for(const row of rows){
      const lane=b.lanes[row[11]],part=positions[row[11]]
      assert(lane&&row[1]>=lane.start&&row[1]+row[4]<=lane.end+.001)
      assert.equal(row[12],warmup/drivers+part.total++)
      part.reused+=Number(!!row[7])
    }
    for(const [i,v] of positions.entries()){
      assert.equal(v.total,count/drivers)
      assert.equal(v.reused,b.lanes[i].reused)
    }
  }
  return {clientCPU:cpu/count,clientCores:cpu/1000/b.ms}
}
export function compare(summary){
  const {tag,test:t,run}=summary
  const {arms}=t
  const d=evidence(label(tag)),r=json(join(d,'run.json'))
  assert.equal(run,digest(join(d,'run.json')))
  assert.equal(summary.errors,0)
  assert.equal(summary.requests,t.rounds*t.samples*t.arms.length*t.lanes.length)
  const rounds=t.rounds/2
  const series=[1,4].map(drivers=>{
    const eligible=Array.from({length:t.rounds},(_,i)=>i).filter(i=>count(i,t.rounds)===drivers)
    assert.equal(eligible.length,rounds)
    if(t.mode==='study')for(const id of arms)for(let pos=0;pos<arms.length;pos++){
      assert.equal(eligible.filter(i=>order(arms,i)[pos]===id).length,2)
    }
    const blocks=r.http.filter(b=>eligible.includes(b.index))
    for(const b of blocks)assert.equal(b.drivers,drivers)
    const data=rates('comparisons',{http:blocks.map(b=>({...b,engine:b.id,index:Math.floor(b.index/2)}))})
    for(const [i,row] of data.entries())Object.assign(row,inspect(d,blocks[i]))
    const {rows}=throughput(data)
    for(const row of rows){
      const items=data.filter(b=>row.arm===b.arm&&row.workload===b.workload)
      assert.equal(items.length,rounds)
      for(const f of ['clientCPU','clientCores'])row[f]=spread(items.map(x=>x[f]))
    }
    const matches=paired(data,t.arms,t.lanes,'vessel')
    for(const m of matches){
      // paired() sees compressed indices. Derive the ordering split from
      // the full schedule, including the reversed second half.
      const doses=eligible.map((index,i)=>{
        const schedule=order(arms,index)
        const rate=arm=>data.find(d=>d.arm===arm&&d.index===i&&d.workload===m.workload).rate
        return {before:schedule.indexOf(m.candidate)<schedule.indexOf(m.control),speed:rate(m.candidate)/rate(m.control)}
      })
      m.before=spread(doses.filter(d=>d.before).map(d=>d.speed))
      m.after=spread(doses.filter(d=>!d.before).map(d=>d.speed))
      assert.deepEqual(m.speed,spread(doses.map(d=>d.speed)))
    }
    return {drivers,eligible,rows,data,matches}
  })
  const changes=series[0].rows.map(({arm,workload})=>{
    const [a,b]=series.map(k=>k.data.filter(t=>t.arm===arm&&t.workload===workload))
    const rel=fn=>b.map((x,i)=>{
      assert.equal(x.index,a[i].index)
      return fn(x)/fn(a[i])
    })
    const rate=rel(x=>x.rate)
    const highTail=rel(x=>x.full.p95)
    return {arm,workload,rate:spread(rate),p95:spread(highTail),wins:rate.filter(v=>v>1).length,
      fasterTail:highTail.filter(v=>v<1).length,cpu:spread(rel(x=>x.cpu)),clientCPU:spread(rel(x=>x.clientCPU))}
  })
  const {rows,matches,...meta}=summary
  return {...meta,series:series.map(({data,...s})=>s),changes}
}
