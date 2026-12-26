// Keep aggregate measurements without the machine-specific logs, port
// numbers or per-request traces. Capture only after replaying every sample.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { load, median } from './report.mjs'

const engines=['blood','node','next']
const labels=['Vessel','Direct Node','Next.js']
const workloads={ssr:'Live HTML',json:'JSON handler',static:'283 B SVG',wave:'10,121 B SVG',
  hit:'HTML with cached data',miss:'HTML with a new key'}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')

const snapshots = {
  archive:{ revision:'5fed83bb4d169e6aee8badcaf663f0e1abc7afb3', sha:'10b3dbed09fa67233aedb52544b4aeb213a0badc77257d22499deb4c949d9784' },
  reads:{ revision:'c16a1cd98545c2d1d6a2fd3c9032f94c5148b8e8', sha:'b9c8527afab7ed8469a563f28748718a9b9093a40d1d2bd78ef5a52ae943db53' }
}

async function capture(dir, edition) {
  const {audit}=await import('../../../bench/audit.mjs')
  const {summarize}=await import('../../../bench/report.mjs')
  const raw=readFileSync(join(dir,'run.json'))
  const run=JSON.parse(raw)
  assert.equal(run.status,'checked')
  assert.equal(run.comparison,true)
  assert.deepEqual(audit(run,dir),run.audit)
  const summary=JSON.parse(readFileSync(join(dir,'summary.json')))
  assert.deepEqual(summarize(run),summary)
  const {config,host,chrome,started,finished}=run
  const selected={config,host,chrome,started,finished,runSHA256:hash(raw),audit:run.audit,summary}
  if (edition==='reads') {
    selected.live=run.http.filter(r=>r.workload==='ssr').map(r=>({
      engine:r.engine,clients:r.concurrency,round:r.index+1,count:r.count,
      p50:r.complete.p50,p95:r.complete.p95,cpuMs:r.cost.cpuMs
    }))
  }
  catalogReport(selected,edition)
  const text=JSON.stringify(selected)
  assert(!text.includes('/Users/') && !text.includes('/private/'))
  return gzipSync(text,{level:9})
}

export function catalogReport(data,edition='archive') {
  assert.ok(Object.hasOwn(snapshots,edition))
  const snapshot=snapshots[edition]
  data ??= load(edition+'/catalog')
  const {config,host,chrome,audit,summary}=data
  assert.equal(host.hashes['packages/blessjs/bin/bless-darwin-arm64'],
    edition==='reads'?'754aa14fc99ac4ec85999b751e0cde619992610266e394d5dcec624aadd8c625':
      'd91cb36de8cd99540969521ec1348b82d60bb1c14b588b50bd31f28345c65f11')
  assert.deepEqual([host.os,host.arch,host.node,host.versions.next],['darwin','arm64','v22.18.0','16.5.3'])
  assert.deepEqual([config.pages,config.trials,config.samples,config.warmup,config.edits],[100,6,2048,256,5])
  assert.deepEqual(config.engines,engines)
  assert.deepEqual(config.workloads,Object.keys(workloads))
  assert.deepEqual(config.concurrency,[1,32])
  assert.deepEqual([audit.requests,audit.errors,audit.blocks,audit.browserLoads,audit.edits,audit.workingPages],
    [442368,0,216,36,90,300])
  assert.equal(audit.freshUUIDs,221184)
  assert.equal(data.runSHA256,snapshot.sha)
  const {http,build,dev,browser}=summary
  assert.deepEqual([http.length,build.length,dev.length,browser.length],[36,4,3,6])
  function cell(value,places=2,count=6) {
    assert.equal(value.n,count)
    assert.ok(value.min>=0 && value.min<=value.median && value.median<=value.max)
    return value.median.toFixed(places)
  }
  const row=(title,fn)=>'| '+[title,...engines.map(fn)].join(' | ')+' |'
  const table=(title,rows)=>['| '+[title,...labels].join(' | ')+' |','| --- | ---: | ---: | ---: |',...rows,'']
  const development=(title,metric,count)=>row(title,engine=>cell(dev.find(r=>r.engine===engine)[metric],2,count))
  const compilation=(title,cold)=>row(title,engine=>cell(build.find(r=>r.cold===cold && r.engine===(engine==='next'?'next':'bless')).ms))
  function traffic(concurrency) {
    return table('Request at '+concurrency+' client'+(concurrency===1?'':'s'),
      Object.entries(workloads).map(([name,label])=>row(label,engine=>{
        const r=http.find(r=>r.workload===name && r.engine===engine && r.concurrency===concurrency)
        assert.deepEqual([r.count,r.errors,r.unstableTrees,r.weakP95],[12288,0,0,false])
        if (engine==='blood') assert.deepEqual([r.processes.min,r.processes.max],[2,2])
        return [cell(r.ttfb.p50,3),cell(r.complete.p50,3),cell(r.complete.p95,3),cell(r.throughput,0)].join(' / ')
      })))
  }
  const visit=(label,slug)=>row(label,engine=>{
    const r=browser.find(r=>r.engine===engine && r.slug===slug)
    return [cell(r.interactive),cell(r.navigation),cell(r.js,0),cell(r.total,0)].join(' / ')
  })
  const v=host.versions
  const spread=(value,places=0)=>{
    cell(value,places)
    return value.min.toFixed(places)+' to '+value.max.toFixed(places)
  }
  const detail=(label,clients,fn)=>row(label,engine=>{
    const r=http.find(r=>r.engine===engine && r.workload==='ssr' && r.concurrency===clients)
    return fn(r)
  })
  function variation() {
    assert.equal(host.cores,14)
    assert.ok(Number.isFinite(host.loadAverage[0]))
    assert.equal(data.live.length,36)
    const paired=clients=>Object.fromEntries(engines.map(engine=>{
      const series=data.live.filter(b=>b.clients===clients && b.engine===engine)
      assert.deepEqual(series.map(b=>b.round),[1,2,3,4,5,6])
      const cell=http.find(r=>r.engine===engine && r.workload==='ssr' && r.concurrency===clients)
      for (const block of series) {
        assert.equal(block.count,config.samples)
        assert.ok(Number.isFinite(block.cpuMs) && block.cpuMs>0)
        assert.ok(0<block.p50 && block.p50<=block.p95)
      }
      for (const metric of ['p50','p95']) {
        const values=series.map(b=>b[metric])
        assert.deepEqual(cell.complete[metric],{ n:6,min:Math.min(...values),max:Math.max(...values),
          median:Number(median(values).toFixed(5)) })
      }
      return [engine,series]
    }))
    const wins=(series,other)=>series.blood.filter((block,i)=>block.p50<series[other][i].p50).length
    const one=paired(1),many=paired(32)
    return [
      '## Variation and cost','',
      'This was a shared development Mac with '+host.cores+' logical cores. Its one-minute load average was '+host.loadAverage[0].toFixed(1)+' at the start. Launch times in particular varied across rounds. These intervals show the full range of measurements. The HTTP rows use the fastest and slowest block medians.','',
      ...table('Across six rounds, ms',[
        row('Launch to working control',engine=>spread(dev.find(r=>r.engine===engine).interactive)),
        row('Clean strict build',engine=>spread(build.find(r=>r.cold && r.engine===(engine==='next'?'next':'bless')).ms)),
        detail('Live HTML at 1 client',1,r=>spread(r.complete.p50,3)),
        detail('Live HTML at 32 clients',32,r=>spread(r.complete.p50,3))
      ]),
      'For live HTML, Vessel had a lower median completion time than direct Node in '+wins(one,'node')+' of 6 rounds at one client and '+wins(many,'node')+' of 6 at 32 clients. Vessel led Next.js in '+wins(one,'next')+' of 6 rounds at one client and '+wins(many,'next')+' of 6 at 32 clients.','',
      'The server measurements below use medians across rounds. CPU includes all server processes and can exceed 100% when they use multiple cores. Per-request CPU divides each block’s CPU time by its completed requests. RSS sums the resident memory of those processes at the start and end of each block and uses the larger sample. It can count shared pages more than once.','',
      ...table('Live HTML at 32 clients',[
        detail('Processes',32,r=>cell(r.processes,0)),
        detail('CPU, % of one core',32,r=>cell(r.cpuPercent,1)),
        row('CPU per request, µs',engine=>median(many[engine].map(r=>r.cpuMs*1000/r.count)).toFixed(1)),
        detail('Resident memory, MiB',32,r=>cell(r.rssMiB,1))
      ])
    ]
  }
  return [
    '# Live React catalog',
    '',
    'Six interleaved rounds on '+host.cpu+' with Node '+host.node+', Chrome '+chrome+' and Next.js '+v.next+' App Router. Both projects install React '+v.react+' and TypeScript '+v.typescript+'. The App Router also bundles React '+v.bundledReact+'. Vessel and direct Node share one strict production build. All 100 interactive pages render on demand. A cache hit reuses only loader data.',
    '',
    'The [catalog harness](../../../../bench/README.md) verified '+audit.requests.toLocaleString('en-US')+' timed requests with zero errors, '+audit.freshUUIDs.toLocaleString('en-US')+' distinct fresh UUIDs, 36 browser loads and 90 state-preserving edits. Each block discards 256 warmups and measures 2,048 requests. The values below are medians across the six rounds. Edits use the median across 30 saves per engine.',
    '',
    ...table('Development and build, ms',[
      development('Launch to verified HTML','verified'),development('Launch to working control','interactive'),
      development('Save to paint opportunity','edit',30),compilation('Clean strict build',true),compilation('Repeat strict build',false)
    ]),
    'Browser cells show time to a working control in ms / navigation in ms / external JS in bytes / all initial response bodies in bytes. Sizes use per-resource gzip estimates from identity transfers. The first two measurements include browser scheduling.',
    '',
    ...table('First document',[visit('Catalog','index'),visit('Record','blue-hour')]),
    'HTTP cells show first byte p50 / completion p50 / completion p95 in ms / successful requests per second. Clients run on the same machine using keep-alive connections. These numbers describe this fixture, hardware and concurrency. They exclude network distance, external services and installation.',
    '',
    ...traffic(1),...traffic(32),
    ...(edition==='reads'?variation():[]),
    '## Reproduce',
    '',
    'Use revision `'+snapshot.revision+'` with the locked dependencies and `npm run restore`. Run these commands from the repository root with no competing benchmarks.',
    '',
    '```sh',
    'npm run bench -- --label=catalog-local --trials=6 --samples=2048 --warmup=256',
    'node bench/audit.mjs evidence/bench/catalog-local',
    '```',
    '',
    'The audit replays the raw samples and checks the computed summaries. Only the [audited aggregates](catalog.json.gz) are archived here. To reproduce the table from them, use `node native/experiments/phase1/catalog.mjs'+(edition==='archive'?'':' '+edition)+'`. The original local `run.json` had SHA-256 `'+data.runSHA256+'`.',
    ''
  ].join('\n')
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  if (process.argv[2]==='--capture') process.stdout.write(await capture(process.argv[3],process.argv[4]))
  else process.stdout.write(catalogReport(undefined,process.argv[2]))
}
