// Split the existing mixed workload without changing its request order.
// Each percentile is calculated within a single block before combining rounds.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {round,stats} from '../../bench/http.mjs'
import {spread} from '../../bench/report.mjs'
import {json,label,print,root} from '../vessel/shared.mjs'
import {auditStore} from './store-check.mjs'

const operations={
  html:['catalog','search','detail','saved'],
  read:['list'],
  write:['add','remove']
}
function classify(block,rows){
  const result={sample:block.sample}
  for(const [name,kinds] of Object.entries(operations)){
    const group=rows.filter(row=>kinds.includes(row[1]))
    const bytes=group.reduce((total,row)=>total+row[6],0)
    result[name]={bytes,...stats(group.map(row=>row[5]))}
  }
  return result
}

export function summarizeOperations(run,series){
  assert.equal(series.length,run.blocks.length)
  const names=Object.keys(operations)
  const fields=['min','p50','p95','p99','max']
  for(const [i,b] of run.blocks.entries()){
    const entry=series[i]
    assert.equal(entry.sample,b.sample)
    const all=b.traffic.completion
    let total=0
    for(const name of names){
      const part=entry[name]
      const count=operations[name].reduce((n,key)=>n+b.traffic.counts[key],0)
      assert.equal(part.n,count)
      assert.equal(part.weakP95,count<200)
      assert.equal(part.weakP99,count<1000)
      assert(Number.isSafeInteger(part.bytes)&&part.bytes>=count*b.bytes.min&&part.bytes<=count*b.bytes.max)
      assert(part.min>0&&part.min<=part.p50&&part.p50<=part.p95&&part.p95<=part.p99&&part.p99<=part.max)
      total+=count
    }
    assert.equal(total,all.n)
    // The full block's nearest-rank percentile has to fall within the
    // three subsets' extremes at the same rank.
    for(const key of fields){
      const values=names.map(name=>entry[name][key])
      assert(Math.min(...values)<=all[key]&&all[key]<=Math.max(...values))
    }
    assert.equal(Math.min(...names.map(n=>entry[n].min)),all.min)
    assert.equal(Math.max(...names.map(n=>entry[n].max)),all.max)
  }
  const rows=[]
  for(const clients of run.config.clients)for(const id of run.config.arms){
    const group=series.filter((_,i)=>run.blocks[i].clients===clients&&run.blocks[i].id===id)
    assert.equal(group.length,run.config.rounds)
    const row={id,clients}
    for(const name of names){
      const median=fn=>spread(group.map(data=>fn(data[name]))).median
      const n=group.reduce((s,data)=>s+data[name].n,0)
      row[name]={n,bodyBytes:median(c=>round(c.bytes/c.n)),p50:median(c=>c.p50),p95:median(c=>c.p95),p99:median(c=>c.p99)}
    }
    rows.push(row)
  }
  return rows
}

export function analyzeOperations(run,dir,{archived=false}={}){
  const series=[]
  const study=auditStore(run,dir,{raw:true,archived,onRows:(b,rows)=>series.push(classify(b,rows))})
  return {study,rows:summarizeOperations(run,series),series}
}

if(import.meta.filename===process.argv[1]){
  const tag=label(process.argv[2])
  const dir=join(root,'.work/p0/stores',tag)
  const run=json(join(dir,'run.json'))
  assert.equal(run.tag,tag)
  process.stdout.write(print(analyzeOperations(run,dir)))
}
