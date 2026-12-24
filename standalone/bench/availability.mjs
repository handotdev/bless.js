// Finite, read-only sampling of aggregate host pressure before a comparison.
// No process names, no command lines, no changes to scheduling or power.
import assert from 'node:assert/strict'
import {cpus,loadavg} from 'node:os'
import {writeFileSync,statfsSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {root,digest} from '../../tests/support.mjs'

const [id,limit='120']=process.argv.slice(2)
assert(id && /^[a-z0-9-]+$/.test(id))
assert(Number.isInteger(+limit) && +limit>=6 && +limit<=360)
const path=join(root,'standalone/evidence/bench',id+'.json')
const report={started:new Date(),source:digest(import.meta.filename),node:process.version,cores:cpus().length,
  period:10000,maxSamples:+limit,rows:[],spareCapacity:false}
writeFileSync(path,JSON.stringify(report)+'\n',{flag:'wx'})
const ticks=()=>cpus().reduce(([idle,total],{times:t})=>[idle+t.idle,total+Object.values(t).reduce((n,k)=>n+k,0)],[0,0])
const summary=rows=>[Math.min(...rows),rows.reduce((a,b)=>a+b)/rows.length,Math.max(...rows)].map(Math.round)
let previous=ticks()
for(let i=0;i<+limit;i++){
  await wait(report.period)
  const current=ticks()
  const busy=100*(1-(current[0]-previous[0])/(current[1]-previous[1]))
  const fs=statfsSync(root)
  const row={at:new Date(),busy:+busy.toFixed(2),load:loadavg()[0],diskMiB:Math.floor(fs.bavail*fs.bsize/1048576)}
  report.rows.push(row)
  previous=current
  const latest=report.rows.slice(-6)
  const [min,mean,max]=summary(latest.map(s=>s.busy))
  report.spareCapacity=latest.length===6 && mean<=35 && max<=55 && row.load<=report.cores*1.25
  if(report.spareCapacity||i===+limit-1||row.diskMiB<1024)report.ended=new Date()
  if((i+1)%30===0||report.ended)console.log(row.at.toISOString(),i+1,'samples, last minute CPU %',min,mean,max,'1 min load',Math.round(row.load),'disk MiB',row.diskMiB)
  writeFileSync(path,JSON.stringify(report,null,2)+'\n')
  if(report.ended)break
}
console.log('Spare capacity observed:',report.spareCapacity,'mean busy %',summary(report.rows.map(r=>r.busy))[1])
