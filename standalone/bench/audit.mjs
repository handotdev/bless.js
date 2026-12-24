import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { checkSamples } from '../../bench/audit.mjs'
import { processCost } from '../../bench/report.mjs'
import { order } from '../../bench/options.mjs'
import { root } from '../../bench/fixture.mjs'
import { sha } from '../../bench/system.mjs'
import { probes } from './config.mjs'
import { probeBody } from './apps.mjs'
import { installedCli } from './refresh-input.mjs'
import { failures, extension } from './trials.mjs'
import { summary, markdown } from './report.mjs'

const hash = /^[\da-f]{64}$/
const one = (list,select,label)=>{
  const found = list.filter(select)
  assert.equal(found.length,1,'Expected one '+label)
  return found[0]
}

function builds(data) {
  const {config} = data
  const timed = config.only.includes('build')
  const stages = timed ? ['clean','repeat','edit'] : ['clean']
  const rounds = timed ? config.rounds : 1
  const restore = timed && config.only.some(s=>s!=='build')
  assert.equal(data.builds.length,config.targets.length*(stages.length*rounds+Number(restore)))
  for (const target of config.targets) {
    const fixture = data.fixtures[target]
    assert.equal(fixture.pages,config.pages)
    assert.match(fixture.sha256,hash)
    assert.match(fixture.app.sha256,hash)
    const release = data.artifacts[target]
    assert.match(release.browser.sha256,hash)
    if (target === 'standalone') {
      const binary = release.executable
      assert.match(binary.sha256,hash)
      assert.match(binary.hostSha256,hash)
      assert.equal(binary.engine,'standalone')
      assert.equal(binary.build,release.buildId)
      assert.ok(binary.bytes>binary.hostBytes && binary.gzip6>0)
      if (data.host.standalone) assert.equal(binary.hostSha256,data.host.standalone.sha256)
    }
    for (let index=0;index<rounds;index++) {
      const rows = data.builds.filter(r=>r.index===index && r.engine===target)
      const phases = restore && index===rounds-1 ? [...stages,'restore'] : stages
      assert.deepEqual(rows.map(r=>r.phase),phases)
      for (const row of rows) {
        assert.ok(row.code===0 && row.ms>0)
        assert.match(row.viewSha256,hash)
        assert.equal(row.argv.includes('--standalone'),target==='standalone')
        assert.equal(row.viewSha256===rows[0].viewSha256,row.phase!=='edit')
        if (target==='standalone' && timed) {
          assert.match(row.sha256,hash)
          assert.ok(row.bytes>0)
          if (row.phase==='edit') assert.notEqual(row.sha256,rows[0].sha256)
        }
      }
    }
  }
  if (data.fixtures.bless && data.fixtures.standalone) {
    assert.deepEqual(data.fixtures.standalone,data.fixtures.bless,'App sources differ')
    assert.deepEqual(data.artifacts.standalone.browser,data.artifacts.bless.browser,'Browser graph differs')
  }
}

function checkBrowser(row,seen,appearance) {
  assert.ok(row.readyMs>0 && row.verifiedMs>=row.readyMs && row.interactiveMs>=row.readyMs)
  assert.ok(row.initial.jsGzip>0 && row.navMs>0)
  assert.match(row.button,/^Picks [1-9]/)
  assert.equal(seen.has(row.serial),false,'Repeated browser UUID')
  seen.add(row.serial)
  if (!appearance.has(row.slug)) appearance.set(row.slug,row.textAndStyle)
  else assert.deepEqual(row.textAndStyle,appearance.get(row.slug),'Mismatched app appearance')
  for (const capture of [row.initial,row.navigation]) {
    const scripts = capture.resources.filter(r=>r.script)
    assert.equal(scripts.reduce((n,r)=>n+r.gzip,0),capture.jsGzip)
    assert.ok(capture.resources.every(r=>r.encoding==='identity'))
  }
}

export function audit(data,output) {
  const {config} = data
  builds(data)
  if(data.format===4){
    const cli=installedCli(data.workspace)
    assert.match(data.workspace,/^\.work\/paired-[\w-]+\/release\/bench$/)
    assert.match(data.installed.archive,hash)
    for(const b of data.builds)if(b.engine!=='next')assert.deepEqual(b.argv.slice(0,3),['node',cli,'build'])
    for(const trial of [...data.checks,...data.browser,...data.servers]){
      if(trial.engine==='standalone'){
        assert.equal(trial.argv[0],join(data.workspace,'service/listening-room'))
      }else if(trial.engine!=='next'){
        assert.deepEqual(trial.argv.slice(0,5),['node',cli,'start','--engine',trial.engine])
      }
    }
  }
  if (data.savedExecutable) {
    assert.equal(data.savedExecutable,join('standalone/artifacts/bench',config.label,'listening-room'))
    assert.equal(sha(join(root,data.savedExecutable)),data.artifacts.standalone.executable.sha256)
  }
  const preflight = config.only.some(s=>s!=='build')
  const traffic = config.only.includes('http')
  const starts = config.only.includes('browser') ? config.rounds : Number(traffic)
  const engines = config.engines.length
  assert.equal(data.checks.length,engines*Number(preflight))
  assert.equal(data.browser.length,engines*starts*2)
  assert.equal(data.servers.length,engines*config.rounds*Number(traffic))
  assert.equal(new Set(data.http.map(row=>row.file)).size,data.http.length,'Duplicate raw sample path')
  assert.equal(data.http.length,data.servers.length*config.concurrency.length*config.workloads.length)
  const seen = new Set(), appearance = new Map()
  let requests = 0, errors = 0, timeouts = 0, disconnects = 0
  for (const engine of config.engines) {
    if (preflight) {
      const check = one(data.checks,r=>r.engine===engine,'preflight '+engine)
      const extras = config.workloads.filter(w=>extension(w,config).path).length
      assert.ok(check.verified && check.pages===config.pages && check.requests===config.pages+7+extras)
    }
    for (let index=0;index<config.rounds;index++) {
      const same = row=>row.engine===engine && row.index===index
      if (index<starts) for (const slug of ['index','blue-hour'])
        checkBrowser(one(data.browser,r=>same(r) && r.slug===slug,'cold browser launch'),seen,appearance)
      if (!traffic) continue
      const server = one(data.servers,same,'production process tree')
      assert.deepEqual(server.idle.cost,processCost(server.idle))
      assert.ok(server.startup.rssMiB>0 && server.idle.cost.stable)
      const roles = new Set(Object.values(server.roles))
      assert.ok(roles.has(server.pid))
      if (engine==='blood') assert.equal(roles.size,3)
      if (engine==='standalone') assert.equal(server.startup.processes.length,1)
      for (const concurrency of config.concurrency) for (const workload of config.workloads) {
        const row = one(data.http,r=>same(r) && r.concurrency===concurrency && r.workload===workload,'HTTP block')
        assert.equal(row.count,config.samples)
        assert.equal(row.warmup,config.warmup)
        for (const sample of [row.before,row.after]) {
          if (engine==='standalone') assert.equal(sample.processes.length,1)
          for (const pid of roles) assert.ok(sample.processes.some(p=>p[0]===pid),'Missing process in '+row.file)
        }
        // Tiny probes have no UUID. Reuse the static body branch for their
        // ordinal, timing, checksum, size, cost and process-tree checks.
        const probe = probes.includes(workload)
        checkSamples(probe ? {...row,workload:'static'} : row,output,seen)
        if (probe && row.bytes) assert.equal(row.bytes.min===row.bytes.max && row.bytes.min===Buffer.byteLength(probeBody),true)
        if (workload==='delay' && row.complete) assert.ok(row.complete.min>=config.delayMs-2)
        if (row.failed) {
          const counts = failures(JSON.parse(gunzipSync(readFileSync(join(output,row.file)))))
          assert.deepEqual({timeouts:row.timeouts,disconnects:row.disconnects},counts)
        } else assert.equal(row.timeouts+row.disconnects,0)
        requests += row.count
        errors += row.failed
        timeouts += row.timeouts
        disconnects += row.disconnects
      }
    }
  }
  if (traffic) for (let i=0;i<config.rounds;i++)
    assert.deepEqual(data.servers.filter(s=>s.index===i).map(s=>s.engine),order(config.engines,i))
  return {requests,errors,timeouts,disconnects,blocks:data.http.length,browserLoads:data.browser.length,freshUUIDs:seen.size}
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw Error('Pass the path to a completed evidence directory.')
  const output = resolve(process.argv[2])
  const read = file=>readFileSync(join(output,file),'utf8')
  const data = JSON.parse(read('run.json'))
  const result = audit(data,output)
  assert.deepEqual(result,data.audit)
  const stats = summary(data)
  assert.deepEqual(stats,JSON.parse(read('summary.json')))
  assert.equal(markdown(data,stats),read('SUMMARY.md'))
  console.log('Recomputed HTTP samples, production checks, medians and tables.',result)
  if (result.errors) process.exitCode = 1
}
