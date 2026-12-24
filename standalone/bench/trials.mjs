import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { Agent } from 'node:http'
import { cpus, loadavg } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { gzipSync } from 'node:zlib'
import { browserTrial, newPage, openBrowser } from '../../bench/browser.mjs'
import { request, round, trial, validate } from '../../bench/http.mjs'
import { order } from '../../bench/options.mjs'
import { processCost } from '../../bench/report.mjs'
import { prepareMeter, snapshot, identifyServer, sha } from '../../bench/system.mjs'
import { probeBody } from './apps.mjs'
import { withServer } from './processes.mjs'

const probePaths = {'pair-file':'/pair.html','pair-api':'/api/pair','pair-react':'/api/render'}
function verifyProbe({status,headers,body}, {engine}) {
  assert.equal(status,200)
  assert.equal(headers['x-bless-engine'],engine)
  assert.equal(headers['content-encoding'] ?? 'identity','identity')
  assert.match(headers['content-type'],/^text\/html/)
  assert.equal(body,probeBody)
  return null
}

export function extension(name,config) {
  if (name === 'delay') return {
    path:'/delay/blue-hour',verify(result,options) {
      assert.ok(result.total >= config.delayMs-2,'The delayed loader completed before the expected wait.')
      return validate(result,{...options,workload:'ssr',slug:'blue-hour'})
    }
  }
  if (Object.hasOwn(probePaths,name)) return {path:probePaths[name],verify:verifyProbe}
  return {}
}

export async function checkRoutes(server,config,seen) {
  const {engine,port} = server
  const agent = new Agent({keepAlive:true,maxSockets:1})
  let requests = 0
  const check = async (path,workload,slug,cached) => {
    const result = await request(port,path,agent,config.timeout)
    if (result.error) throw Error(`${path} · ${result.error}`)
    const verify = extension(workload,config).verify ?? validate
    const serial = verify(result,{engine,workload,slug,seen,cached})
    requests++
    return serial
  }
  try {
    await check('/','ssr','index')
    for (let n=0;n<2;n++) {
      await check('/records/blue-hour','ssr','blue-hour')
      await check('/api/pulse','json')
    }
    await check('/poster.svg','static')
    await check('/wave.svg','wave')
    const slug = randomUUID().slice(0,16)
    const first = await check('/archive/'+slug,'miss',slug)
    await check('/archive/'+slug,'hit',slug,first)
    await check('/archive/'+slug+'x','miss',slug+'x')
    for (let i=1;i<=config.pages-3;i++) {
      const name = 'r'+String(i).padStart(4,'0')
      await check('/sets/'+name,'ssr',name)
    }
    for (const name of config.workloads) {
      const {path} = extension(name,config)
      if (path) await check(path,name)
    }
    return {engine,pages:config.pages,requests,verified:true,port,argv:server.argv}
  } finally { agent.destroy() }
}

export async function preflight(work,data,seen,save) {
  const {config} = data
  if (config.only.every(s=>s==='build')) return
  for (const engine of config.engines) {
    const result = await withServer(work,engine,config,server=>checkRoutes(server,config,seen))
    data.checks.push(result)
    console.log(`${engine} · ${result.requests} verified responses`)
    save()
  }
  const rounds = config.only.includes('browser') ? config.rounds : config.only.includes('http') ? 1 : 0
  if (!rounds) return
  const browser = await openBrowser()
  const appearance = new Map()
  try {
    data.chrome = browser.version()
    for (let index=0;index<rounds;index++) for (const engine of order(config.engines,index)) {
      for (const detail of order([false,true],index)) {
        // Prepare the blank, isolated tab before spawn. Never warm the app
        // with a network readiness poll before the timed navigation.
        const prepared = await newPage(browser)
        let used = false
        try {
          await withServer(work,engine,config,async server=>{
            used = true
            const row = await browserTrial(browser,server,{detail,start:server.start,prepared})
            assert.match(row.button,/^Picks [1-9]/)
            assert.equal(seen.has(row.serial),false,'A cold browser response reused a UUID.')
            seen.add(row.serial)
            if (!appearance.has(row.slug)) appearance.set(row.slug,row.textAndStyle)
            else assert.deepEqual(row.textAndStyle,appearance.get(row.slug),'Mismatched visible output or CSS')
            data.browser.push({...row,index,engine,readyMs:server.readyMs,argv:server.argv})
            console.log(`${engine} ${row.slug} · ${server.readyMs} ms ready · ${row.verifiedMs} ms HTML · ${row.interactiveMs} ms click`)
            save()
          })
        } finally { if (!used) await prepared.context.close() }
      }
    }
  } finally { await browser.close() }
}

function ticks() {
  const samples = cpus().map(c=>c.times)
  return {
    idle:samples.reduce((sum,t)=>sum+t.idle,0),
    total:samples.reduce((sum,t)=>sum+Object.values(t).reduce((a,b)=>a+b,0),0)
  }
}
export function failures(samples) {
  let timeouts = 0, disconnects = 0
  for (const row of samples) if (row[9]) {
    if (/deadline|timeout|timed out/i.test(row[9])) timeouts++
    else if (/aborted|cancel|reset|socket hang up/i.test(row[9])) disconnects++
  }
  return {timeouts,disconnects}
}

export async function traffic(work,output,data,seen,save) {
  const {config} = data
  if (!config.only.includes('http')) return
  const meter = join(work,'meter')
  data.host.meter = prepareMeter(meter)
  for (let index=0;index<config.rounds;index++) for (const engine of order(config.engines,index)) {
    await withServer(work,engine,config,async server=>{
      const measure = ()=>snapshot(server.pid,meter)
      const startup = measure()
      const roles = identifyServer(server,meter)
      const before = measure()
      const start = performance.now()
      await delay(config.idleMs)
      const ms = round(performance.now()-start)
      const after = measure()
      data.servers.push({index,engine,pid:server.pid,port:server.port,argv:server.argv,roles,
        readyMs:server.readyMs,startup,idle:{ms,before,after,cost:processCost({before,after,ms})}})
      save()
      for (const concurrency of order(config.concurrency,index)) for (const workload of order(config.workloads,index)) {
        const initial = ticks()
        const started = new Date().toISOString()
        const result = await trial({engine,port:server.port,workload,concurrency,seen,
          count:config.samples,warmup:config.warmup,timeout:config.timeout,snapshot:measure,
          ...extension(workload,config)})
        const final = ticks()
        const busy = round(100*(1-(final.idle-initial.idle)/(final.total-initial.total)))
        const file = `samples/${index+1}-${engine}-${workload}-${concurrency}.json.gz`
        const {samples,...metrics} = result
        writeFileSync(join(output,file),gzipSync(JSON.stringify(samples),{level:1}),{flag:'wx'})
        data.http.push({...metrics,index,started,hostBusyPercentIncludingWarmup:busy,loadAverage:loadavg(),
          cost:processCost(result),...failures(samples),file,sha256:sha(join(output,file))})
        console.log(`${index+1}/${config.rounds} ${engine} ${workload} c${concurrency} · ${result.okPerSecond} ok/s · ${result.complete?.p95 ?? '—'} ms p95 full · ${result.failed} errors`)
        save()
      }
    })
  }
}
