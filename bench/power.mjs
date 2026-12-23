// A separate process observes the power source, keeping the benchmark,
// its workload sizes and the request clocks identical to earlier runs.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from './fixture.mjs'
import { sha } from './system.mjs'

const [label,action]=process.argv.slice(2)
assert.ok(label && /^[a-z0-9_-]+$/.test(label) && ['collect','audit'].includes(action),
  'Use node bench/power.mjs <label> collect|audit')
const dir=join(root,'evidence/bench',label)
const path=join(dir,'power.json')
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const periodMs=30000
const source=sha(join(root,'bench/power.mjs'))
const runFile=join(dir,'run.json')

if(action==='collect') {
  assert.equal(process.platform,'darwin','This sampler uses the macOS pmset utility')
  assert.ok(!existsSync(dir),'Choose a fresh benchmark label')
  const readings=[]
  function sample() {
    const line=execFileSync('/usr/bin/pmset',['-g','batt'],{encoding:'utf8',timeout:5000})
    const power=line.match(/drawing from '(.+?)'/)?.[1]
    assert.ok(power,'Unable to identify the power source')
    readings.push({at:new Date().toISOString(),power})
  }
  sample()
  let failure
  const timer=setInterval(()=>{
    try { sample() }
    catch(error) { failure=error;clearInterval(timer) }
  },periodMs)
  try {
    const child=spawn('npm',['run','bench','--','--samples=5000','--warmup=512','--label='+label],
      {cwd:root,stdio:'inherit'})
    const [code,signal]=await once(child,'close')
    assert.equal(signal,null)
    assert.equal(code,0)
  } finally {clearInterval(timer)}
  if(failure) throw failure
  sample()
  writeFileSync(path,JSON.stringify({source,periodMs,run:sha(runFile),readings},null,2)+'\n',{flag:'wx'})
}

const report=read(path)
const trial=read(runFile)
assert.equal(trial.label,label)
assert.equal(trial.status,'checked')
assert.equal(trial.host.hashes['bench/power.mjs'],source)
assert.equal(report.source,source)
assert.equal(report.run,sha(runFile))
assert.equal(report.periodMs,periodMs)
assert.ok(report.readings.length>=2)
const times=report.readings.map(r=>Date.parse(r.at))
assert.ok(times[0]<=Date.parse(trial.started))
assert.ok(times.at(-1)>=Date.parse(trial.finished))
const gaps=times.slice(1).map((time,i)=>time-times[i])
assert.ok(gaps.every(ms=>ms>0 && ms<periodMs*1.5),'Gap in the power samples')
const sources=new Set([trial.host.power,...report.readings.map(r=>r.power)])
assert.ok([...sources].every(value=>typeof value==='string' && value!=='unknown'))
console.log(label+' · '+times.length+' checks · longest gap '+(Math.max(...gaps)/1000).toFixed(1)+' s · '+[...sources].join(' / '))
