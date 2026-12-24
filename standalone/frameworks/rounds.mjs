// Compact per-round values for the performance viewer. Derive from the
// same raw block rows as the full verifier, then compare with its summary.
import assert from 'node:assert/strict'
import {round} from '../../bench/http.mjs'
import {spread} from '../../bench/report.mjs'

function values(r,b,key){
  const result=b.stats??b.results??b
  const count=result.count??r.test.count??r.test.samples
  const cpu=1000*b.cost.cpuMs/count
  const row={rss:b.cost.rssMiB,cpu:b.results||b.stats?round(cpu):cpu}
  if(!b.results)row.rate=b.stats?round(count*1000/b.ms):b.okPerSecond
  for(const q of [50,95,99]){
    row['end'+q]=(result.completion??result.complete)['p'+q]
    row['first'+q]=result.ttfb['p'+q]
  }
  if(key==='arrival')Object.assign(row,{
    sent95:result.response.p95,lag95:result.late.p95,dispatch95:result.dispatch.p95
  })
  return row
}

export function attachRounds(panel,key,source,rename){
  const {kind,clients}=panel.roundData
  delete panel.roundData
  const match=b=>key==='arrival'?b.profile===kind:(b.workload??key)===kind&&(b.concurrency??b.clients)===clients
  const blocks=(source.http??source.blocks).filter(match)
  const rounds=source.test.rounds
  assert.equal(blocks.length,rounds*panel.rows.length)
  const series={}
  for(const row of panel.rows){
    const list=[]
    for(let i=0;i<rounds;i++){
      const roundBlocks=blocks.filter(b=>(b.index??b.i)===i)
      assert.equal(roundBlocks.length,panel.rows.length)
      const order=roundBlocks.findIndex(b=>rename(key,b.id??b.arm)===row.id)
      assert(order>=0)
      const b=roundBlocks[order]
      const sample=values(source,b,key)
      list.push([order,...panel.metrics.map(m=>sample[m])])
    }
    for(const [i,m] of panel.metrics.entries()){
      const points=list.map(b=>b[i+1])
      assert(points.every(v=>v>=0&&Number.isFinite(v)),key+' '+m)
      const computed=spread(points)
      assert.equal(row[m].n,computed.n)
      for(const f of ['min','median','max'])assert(Math.abs(computed[f]-row[m][f])<.000011,
        [key,kind,row.id,m,f,computed[f],row[m][f]].join(' '))
    }
    series[row.id]=list
  }
  const measures={rate:'wins',end95:'fasterTail',end99:'faster99',rss:'lessRSS',cpu:'cheaper'}
  for(const p of panel.pairs){
    assert.equal(p.rounds,rounds)
    for(const [i,m] of panel.metrics.entries()){
      const stored=p[measures[m]]
      if(!Number.isFinite(stored))continue
      const observed=series.vessel.filter((a,n)=>{
        const b=series[p.control][n]
        return m==='rate'?a[i+1]>b[i+1]:a[i+1]<b[i+1]
      })
      assert.equal(observed.length,stored,[key,kind,p.control,m].join(' '))
    }
  }
  panel.rounds=series
}
