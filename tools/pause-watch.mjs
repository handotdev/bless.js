// Diagnostic preload used only by tools/pause.mjs. Observe the renderer, not
// the Blood supervisor. Never record a file name, a header or a trace body.
import fs from 'node:fs'
import { basename } from 'node:path'
import { syncBuiltinESMExports } from 'node:module'
import { PerformanceObserver } from 'node:perf_hooks'
import { gzipSync } from 'node:zlib'

const engine=process.env.BLESS_PROBE_ENGINE
const output=process.env.BLESS_PROBE_FILE
const role=basename(process.argv[1]??'')
if (output && ((engine==='blood' && role==='renderer.mjs') || (engine==='node' && role==='bless.mjs'))) {
  const write=fs.writeFileSync
  const clock=()=>Number(process.hrtime.bigint())/1e6
  const zero=clock()
  const skew=clock()-zero-performance.now()
  const events={pid:process.pid,engine,role,zero,injected:false,
    spans:'Start offset and duration in ms. Gaps also give user and system CPU ms over the interval.',
    period:10,threshold:30,gaps:[],gc:[],stat:[],write:[],rename:[]}
  const ms=x=>Math.round(x*1e5)/1e5
  const gc=new PerformanceObserver(list=>{
    for (const item of list.getEntries()) events.gc.push([ms(item.startTime+skew),ms(item.duration),item.detail.kind])
  })
  gc.observe({entryTypes:['gc']})
  let last=clock(),cpu=process.cpuUsage()
  const timer=setInterval(()=>{
    const now=clock()
    const next=process.cpuUsage()
    if(now-last>events.threshold) events.gaps.push([ms(last-zero),ms(now-last),
      (next.user-cpu.user)/1000,(next.system-cpu.system)/1000])
    cpu=next
    last=now
  },events.period)
  timer.unref()
  for (const [key,pattern] of [['stat',/\/manifest\.json$/],['write',/\/requests\.json\.\d+$/],['rename',/\/requests\.json\.\d+$/]]) {
    const name=key+(key==='write'?'File':'')+'Sync'
    const call=fs[name]
    fs[name]=function(path,...args) {
      if (typeof path!=='string' || !pattern.test(path)) return call(path,...args)
      const start=clock()
      try {
        // A different, explicitly tagged calibration run tests the clocks.
        // The ordinary collection never enables this branch.
        if (key==='write' && events.write.length===43 && process.env.BLESS_PROBE_CALIBRATE==='yes') {
          events.injected=true
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,210)
        }
        return call(path,...args)
      }
      finally {events[key].push([ms(start-zero),ms(clock()-start)])}
    }
  }
  syncBuiltinESMExports()
  process.once('exit',()=>{
    clearInterval(timer)
    gc.disconnect()
    write(output,gzipSync(JSON.stringify(events)),{flag:'wx'})
  })
}
