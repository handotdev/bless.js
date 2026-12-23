// A bounded mixed-traffic reliability test, independent of throughput trials.
import { mkdtempSync, mkdirSync, cpSync, rmSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { gzipSync } from 'node:zlib'
import { parseArgs } from 'node:util'
import assert from 'node:assert/strict'
import { root, execute, build, serve, json, digest, text } from '../tests/support.mjs'
import { snapshot, prepareMeter, provenance } from '../bench/system.mjs'
import { stats, round } from '../bench/http.mjs'

const {values} = parseArgs({options:{seconds:{type:'string',default:'600'},label:{type:'string',default:'mixed'},engine:{type:'string',default:'both'},profile:{type:'boolean',default:false}}})
const engines = values.engine==='both'?['blood','node']:[values.engine]
const seconds = Number(values.seconds)
assert.ok(Number.isSafeInteger(seconds)&&seconds>=10&&seconds<=7200)
assert.ok(/^[a-zA-Z0-9_-]+$/.test(values.label))
assert.ok(engines.every(e=>['blood','node'].includes(e)))
const dir = join(root,'evidence/soak',values.label)
assert.ok(!existsSync(dir),'Use a new label for a new run')
mkdirSync(dir,{recursive:true})
const scratch = mkdtempSync('/tmp/bless-soak-')
const app = join(scratch,'shop')
const bin = join(app,'node_modules/blessjs/bin/bless.mjs')
const env = {PATH:[dirname(process.execPath),'/usr/bin','/bin','/usr/sbin','/sbin','/usr/local/bin'].join(':'),
  HOME:scratch, LANG:'en_US.UTF-8',BLESS_TEST:'1',npm_config_cache:join(root,'.work/npm'),npm_config_userconfig:'/dev/null'}
const artifact = json('artifacts/manifest.json').framework
const report = {start:new Date(),seconds,engines,host:provenance(engines),meter:prepareMeter(),
  runtime:artifact.sha256,script:digest('tools/soak.mjs'),command:'node tools/soak.mjs '+process.argv.slice(2).join(' '),
  cadence:'8 simultaneous checked responses every 100 ms, extra cancellation every 5 s. Each engine runs separately.',
  fields:['batch','case','ms to complete body','status','decoded bytes','cache'],results:{},passed:false}
if(values.profile){
  report.fields.push('client start ms','handler ms','private ingress ms')
  report.lag='Each pair gives the offset and total callback gap in ms when a 20 ms timer in the client went over 40 ms. Includes the driver’s own measurement work.'
}
const save = () => writeFileSync(join(dir,'run.json'),JSON.stringify(report,null,2)+'\n')
const read = path => text(join(app,path))
const cases = ['filtered HTML','anonymous detail','cookie detail','data','user API','guest API','SVG','missing']
async function run(engine) {
  const server = await serve(app,{bin,engine,env:{...env,BLESS_SHOP_DB:join(scratch,engine+'.sqlite')}})
  const data = {cases,measurements:[],status:'running',failures:[],cancelled:0}
  report.results[engine]=data
  const samples = []
  let monitor
  try {
    const picks = await Promise.all(Array.from({length:8},async(_,i)=>{
      const slug = i%2 ? 'blue-hour' : 'melt-index'
      const res = await server.get('/api/records',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,saved:true})})
      assert.deepEqual((await res.json()).picks,[slug])
      return {slug,cookie:res.headers.get('set-cookie').split(';')[0]}
    }))
    assert.equal(new Set(picks.map(p=>p.cookie)).size,picks.length)
    const cover = read('public/sleeves/blue-hour.svg')
    async function exercise(i,k) {
      const {cookie,slug} = picks[i%8]
      const headers = k===2||k===4? {cookie}:k===3? {Accept:'application/vnd.bless+json'}:{}
      const url = ['/?q=Blue&turn='+i,'/records/blue-hour','/records/blue-hour','/records/blue-hour',
        '/api/records','/api/records','/sleeves/blue-hour.svg','/records/absent'][k]
      const requestStart = performance.now()
      const response = await server.get(url,{headers})
      const body = await response.text()
      const elapsed = round(performance.now()-requestStart)
      const decision = response.headers.get('x-bless-cache')
      assert.equal(response.headers.get('x-bless-engine'),engine)
      assert.equal(response.status,k===7?404:200)
      assert.ok(!body.includes('BLESS_SHOP_SERVER_ONLY_'))
      if (k===0) {
        assert.equal(decision,'miss')
        assert.equal((body.match(/data-slug="/g)||[]).length,1)
        assert.ok(body.includes('Blue Hour') && body.endsWith('</html>'))
      } else if (k===1||k===2) {
        assert.ok(body.includes('<h1>Blue Hour</h1>') && body.endsWith('</html>'))
        if (k===2) assert.equal(decision,'bypass')
      } else if (k===3) assert.equal(JSON.parse(body).data.title,'Blue Hour')
      else if (k===4||k===5) assert.deepEqual(JSON.parse(body).picks,k===4?[slug]:[])
      else if (k===6) assert.equal(body,cover)
      else assert.ok(body.includes('Page not found'))
      const entry=[i,k,elapsed,response.status,Buffer.byteLength(body),decision]
      if (values.profile) {
        const phases=response.headers.get('server-timing')??''
        const duration=key=>{
          const value=phases.split(', ').find(part=>part.startsWith(key+';dur='))
          return value ? Number(value.split('=')[1]) : null
        }
        entry.push(round(requestStart-start),duration('handler'),duration('ingress'))
      }
      samples.push(entry)
    }
    const abort = async () => {
      const pending = server.get('/slow',{signal:AbortSignal.timeout(32)})
      await assert.rejects(pending,e=>e.name==='TimeoutError')
      data.cancelled++
    }
    const start = performance.now()
    if(values.profile){
      data.clientGaps=[]
      let previous=start
      monitor=setInterval(()=>{
        const now=performance.now()
        const gap=now-previous
        if(gap>40) data.clientGaps.push([round(now-start),round(gap)])
        previous=now
      },20)
    }
    let tick = start, next = 10000, last = 0, batches = 0
    const measure = () => {
      const state = snapshot(server.pid)
      assert.ok(state.processes.length>=(engine==='blood'?3:1))
      const recent = samples.slice(last)
      data.measurements.push({seconds:round((performance.now()-start)/1000),...state,
        complete:stats(recent.map(row=>row[2])),responses:recent.length})
      last = samples.length
      save()
    }
    while (performance.now()-start < seconds*1000) {
      const tasks = cases.map((_,k)=>exercise(batches,k))
      if (batches%50===0) tasks.push(abort())
      const results = await Promise.allSettled(tasks)
      for (const [k,result] of results.entries()) if (result.status==='rejected')
        data.failures.push({batch:batches,k,reason:String(result.reason.message).slice(0,180)})
      assert.ok(data.failures.length<8,'Repeated failures')
      batches++
      if (performance.now()-start>=next) { measure(); next+=10000 }
      tick = Math.max(tick+100,performance.now())
      await wait(Math.max(0,tick-performance.now()))
    }
    if (last<samples.length) measure()
    clearInterval(monitor)
    data.elapsedSeconds = round((performance.now()-start)/1000)
    data.batches = batches
    data.checked = samples.length
    data.completionMs = stats(samples.map(r=>r[2]))
    data.caseMs = cases.map((name,k)=>({name,...stats(samples.filter(r=>r[1]===k).map(r=>r[2]))}))
    if(values.profile){
      const statsIfMeasured=i=>{
        const values=samples.map(row=>row[i]).filter(value=>value!==null)
        return values.length?stats(values):null
      }
      data.profile={handler:statsIfMeasured(7),ingress:statsIfMeasured(8),
        slowBodies:samples.filter(row=>row[2]>100).length,
        slowest:samples.reduce((a,b)=>a[2]>b[2]?a:b)}
    }
    const median = seq=>stats(seq).p50
    const stable = data.measurements.filter(m=>m.responses>=400)
    const count = Math.max(1,Math.min(6,Math.floor(stable.length/3)))
    const summarize = seq=>({rssMiB:median(seq.map(m=>m.rssMiB)),fds:median(seq.map(m=>m.fds)),p95Ms:median(seq.map(m=>m.complete.p95))})
    data.drift = {windows:count,first:summarize(stable.slice(0,count)),last:summarize(stable.slice(-count)),
      peakMiB:Math.max(...data.measurements.map(m=>m.rssMiB)),maxFds:Math.max(...data.measurements.map(m=>m.fds))}
    // Wait past the HTTP keep-alive timeout before counting remaining handles.
    await wait(6500)
    data.afterIdle = snapshot(server.pid)
    assert.equal(data.failures.length,0)
    assert.equal(data.checked,batches*cases.length)
    assert.ok(!server.logs().includes('Restarting'))
    assert.ok(data.measurements.every(m=>m.processes.map(p=>p[0]).sort().join()===data.afterIdle.processes.map(p=>p[0]).sort().join()))
    assert.ok(data.drift.last.fds<=data.drift.first.fds+10,'file descriptor growth')
    data.status='passed'
    console.log(engine,data.checked,'checked,',data.cancelled,'cancelled, drift',data.drift)
  } finally {
    clearInterval(monitor)
    await server.stop()
    const file = join(dir,engine+'.json.gz')
    writeFileSync(file,gzipSync(JSON.stringify(samples)))
    data.rawSHA256=digest(file)
    save()
  }
}
try {
  execute(process.execPath,[join(root,'tools/create.mjs'),app,'--offline'],scratch,env)
  assert.equal(digest(join(app,'vendor/blessjs.tgz')),report.runtime)
  rmSync(join(app,'app'),{recursive:true})
  for (const name of ['app','lib','public','tsconfig.json']) cpSync(join(root,'examples/shop',name),join(app,name),{recursive:true})
  build(app,env,bin)
  report.build=json(join(app,'.bless/build/manifest.json')).id
  save()
  for (const engine of engines) await run(engine)
  report.passed = true
} finally {
  report.finished = new Date()
  save()
  rmSync(scratch,{recursive:true,force:true})
}
