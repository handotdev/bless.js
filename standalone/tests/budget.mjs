// Force an OS pause in a disposable stress process. A long wall-clock
// interval should not consume a worker's CPU allowance. A real spin still
// needs to time out and the same worker must serve the next request.
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {parseArgs} from 'node:util'
import {writeFileSync} from 'node:fs'
import {digest} from '../../tests/support.mjs'
import {launch} from './service.mjs'
const {values:{binary,out}}=parseArgs({options:{binary:{type:'string'},out:{type:'string'}}})
const report={started:new Date(),target:process.platform+'-'+process.arch,sha256:digest(binary),
  source:digest(import.meta.filename),passed:false,turns:[]}
const s=await launch(binary)
try {
  const health=async()=>assert.equal((await (await s.get('/health')).json()).ok,true)
  await health()
  for (const paused of [true,false]){
    const start=performance.now()
    const pending=s.get('/health?spin')
    if(paused) {
      await wait(160)
      const before=performance.now()
      assert(s.child.kill('SIGSTOP'))
      try {await wait(2450)} finally {assert(s.child.kill('SIGCONT'))}
      report.pausedMs=Math.round(performance.now()-before)
    }
    const r=await pending
    const ms=Math.round(performance.now()-start)
    const text=await r.text()
    report.turns.push({paused,status:r.status,ms,completedLoop:text==='missed deadline'})
    await health()
  }
  const [paused,uninterrupted]=report.turns
  assert.equal(uninterrupted.status,504)
  assert(uninterrupted.ms>=1400 && uninterrupted.ms<3000)
  assert.equal(paused.status,200,'Wall-clock pause exhausted application CPU allowance')
  assert(paused.completedLoop && paused.ms>=3450)
  report.passed=true
} finally {
  await s.stop()
  report.finished=new Date()
  writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  console.log(report.turns)
}
