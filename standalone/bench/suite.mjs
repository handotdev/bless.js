// Serialize trials. Sample the host in the outer process so power checks
// never interrupt the driver's stopwatch or its local HTTP client.
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {existsSync,mkdirSync,readFileSync,writeFileSync,statfsSync} from 'node:fs'
import {loadavg,freemem,platform,cpus} from 'node:os'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {root} from '../../bench/fixture.mjs'
import {sha} from '../../bench/system.mjs'

import {jobs,trialArgs} from './plan.mjs'

const [prefix,...list]=process.argv.slice(2)
if (!prefix || !list.length || prefix==='--help') {
  console.log('node standalone/bench/suite.mjs <fresh-prefix> <jobs...>\n'+Object.keys(jobs).join(' '))
  process.exit(prefix==='--help'?0:1)
}
assert(/^[a-z0-9-]+$/.test(prefix))
assert.equal(new Set(list).size,list.length)
const parent=join(root,'standalone/evidence/bench')
mkdirSync(parent,{recursive:true})
for (const job of list) {
  assert(Object.hasOwn(jobs,job),job)
  assert(!existsSync(join(parent,prefix+'-'+job.toLowerCase())),'Choose a new label')
}
const periodMs=30000
function sample(){
  const fs=statfsSync(root)
  const reading={at:new Date(),loadAverage:loadavg(),freeMemory:freemem(),freeDisk:fs.bavail*fs.bsize,
    cpuTotals:cpus().reduce((sum,core)=>{
      for (const [key,t] of Object.entries(core.times))sum[key]=(sum[key]??0)+t
      return sum
    },{})}
  if(platform()==='darwin'){
    try {
      const text=execFileSync('/usr/bin/pmset',['-g','batt'],{encoding:'utf8',timeout:5000})
      reading.power=text.match(/drawing from '(.+?)'/)?.[1]??'unknown'
      reading.charge=text.match(/\d+%;\s+([^;]+)/)?.[0]
    } catch {reading.power='unknown'}
  }
  return reading
}
for (const job of list) {
  const [script]=jobs[job]
  const label=prefix+'-'+job.toLowerCase(),output=join(parent,label)
  const args=trialArgs(label,job)
  const host={command:['node',...args],source:sha(import.meta.filename),periodMs,readings:[sample()]}
  assert(host.readings[0].freeDisk>=350*1024**2,'Less than 350 MiB available for the next local build')
  const timer=setInterval(()=>host.readings.push(sample()),periodMs)
  console.log(host.readings[0].at.toISOString(),label,host.command.join(' '))
  try {
    const child=spawn(process.execPath,args,{cwd:root,stdio:'inherit'})
    const [code,signal]=await once(child,'close')
    Object.assign(host,{code,signal})
    assert.equal(code,0,'Trial failed, see '+output)
    const run=JSON.parse(readFileSync(join(output,script==='profile'?'profile.json':'run.json')))
    assert(script==='run'?run.status==='checked':run.passed)
  } finally {
    clearInterval(timer)
    host.readings.push(sample())
    if(existsSync(output))writeFileSync(join(output,'host.json'),JSON.stringify(host,null,2)+'\n',{flag:'wx'})
  }
}
