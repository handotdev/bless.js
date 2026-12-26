import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { load, median, report, validate, validateBuilds, validateSoak } from '../native/experiments/phase1/report.mjs'
import { scaleReport, validateScale } from '../native/experiments/phase1/scale.mjs'
import { catalogReport } from '../native/experiments/phase1/catalog.mjs'
import { checkClock, checkHost } from '../bench/peers/clock.mjs'
import { peerReport, validatePeers } from '../native/experiments/phase1/peers.mjs'
import { burstReport, validateBurst } from '../native/experiments/phase1/burst.mjs'

test('all connection attempts count, including warmups, recovery and reused sockets',()=>{
  const data=load('burst/attempts')
  assert.equal(burstReport(data),readFileSync(new URL('../native/experiments/phase1/burst/RESULTS.md',import.meta.url),'utf8'))
  const summary=validateBurst(data)
  assert.equal(summary.reference.open256.failed,2002)
  assert.equal(summary.api.warm256.failed,4673)
  const groups=Object.values(summary.fixed)
  assert.equal(groups.reduce((n,b)=>n+b.total,0),1908736)
  assert.ok(groups.every(b=>b.failed===0))
  const warm=d=>d.blocks.find(b=>b.id==='fixed' && b.clients===256).warm
  for (const change of [
    d=>{d.waves[0].batches[0].runs[0][1][0]=200},
    d=>{d.waves[2].batches[0].runs[0][0][0]+=1024},
    d=>{d.waves[7].batches.pop()},
    d=>{d.blocks.splice(d.blocks.findIndex(b=>b.recovery),1)},
    d=>{warm(d).runs[0].pop()},
    d=>{warm(d).valid--},
    d=>{d.blocks[3].pid++},
    d=>{d.blocks[3].after.processes[0][1]++},
    d=>{d.blocks[4].complete.p95=0},
    d=>{d.blocks[6].costs.rss++},
    d=>{d.builds.fixed.listener=d.builds.api.listener},
    d=>{d.clock[1].wall+=2000},
  ]) {
    const run=structuredClone(data)
    change(run)
    assert.throws(()=>validateBurst(run),assert.AssertionError)
  }
})

test('the updated renderer serves the full burst schedule with the same packaged Blood listener',()=>{
  const data=load('burst/live')
  const file=new URL('../native/experiments/phase1/burst/LIVE.md',import.meta.url)
  assert.equal(burstReport(data),readFileSync(file,'utf8'))
  const latest=load('headers/macos')
  assert.equal(data.pins.live,latest.framework.integrity)
  assert.equal(data.pins.ranges,latest.framework.archive)
  assert.equal(data.builds.live.listener,latest.binaries.blood)
  assert.deepEqual(data.builds.live,data.builds.ranges)
  const summary=validateBurst(data)
  for(const id of ['ranges','live']) {
    const groups=Object.values(summary[id])
    assert.equal(groups.reduce((n,b)=>n+b.total,0),1908736)
    assert.ok(groups.every(b=>b.failed===0))
  }
  for(const change of [
    d=>{d.pins.live=d.pins.ranges},
    d=>{d.changed.push('bin/vessel-darwin-arm64')},
    d=>{d.waves.find(b=>b.id==='live').batches.pop()},
    d=>{d.blocks.find(b=>b.id==='live').warm.valid--}
  ]) {
    const run=structuredClone(data)
    change(run)
    assert.throws(()=>validateBurst(run),assert.AssertionError)
  }
})

test('the Linux launch study retains every process, ordered block and checked workload',()=>{
  const data=load('peers/summary')
  const path=new URL('../native/experiments/phase1/peers/RESULTS.md',import.meta.url)
  assert.equal(peerReport(data),readFileSync(path,'utf8'))
  const vessel=d=>d.blocks.find(b=>b.id==='vessel' && b.tag==='ssr32')
  const first=d=>d.starts.find(s=>s.id==='vessel')
  for (const change of [
    d=>{d.host[1].wall+=20000},
    d=>{d.sha256='a'.repeat(64)},
    d=>{d.inputs.runner['worker.mjs']='b'.repeat(64)},
    d=>{d.header.builds.next.versions.next='different'},
    d=>{d.header.builds.node.lock='different'},
    d=>{d.header.builds.router.loader='different'},
    d=>{d.header.builds.standalone.runtime='different'},
    d=>{d.header.configs[5].rate++},
    d=>{d.starts[1].position++},
    d=>{first(d).initial.pop()},
    d=>{first(d).cache='prerender'},
    d=>{[d.blocks[0],d.blocks[1]]=[d.blocks[1],d.blocks[0]]},
    d=>{vessel(d).after[1].start++},
    d=>{vessel(d).before[1].parent++},
    d=>{vessel(d).after[1].ticks++},
    d=>{vessel(d).rss++},
    d=>{vessel(d).cpu++},
    d=>{vessel(d).p50=vessel(d).p99+1},
    d=>{vessel(d).n--},
    d=>{vessel(d).warm--},
    d=>{vessel(d).bytes=0},
    d=>{vessel(d).failed=1},
    d=>{vessel(d).at=d.ended},
    d=>{d.blocks.find(b=>b.tag==='paced').lag95=1e5},
    d=>{d.total++}
  ]) {
    const damaged=structuredClone(data)
    change(damaged)
    assert.throws(()=>validatePeers(damaged),assert.AssertionError)
  }
})

for (const [previous,edition] of [['summary','updated'],['updated','pressure'],['pressure','latest']])
test('the '+edition+' catalog run has its own SDK, lock, inputs and trace',()=>{
  const first=load('peers/'+previous), current=load('peers/'+edition)
  const path=new URL('../native/experiments/phase1/peers/'+edition.toUpperCase()+'.md',import.meta.url)
  assert.equal(peerReport(current),readFileSync(path,'utf8'))
  assert.notEqual(first.inputs.archives.vessel,current.inputs.archives.vessel)
  assert.notEqual(first.inputs.locks.vessel,current.inputs.locks.vessel)
  for (const id of ['pages','next','router','start','reference'])
    assert.deepEqual(first.header.builds[id],current.header.builds[id])
  assert.equal(first.header.builds.vessel.build,current.header.builds.vessel.build)
  if (edition==='pressure') {
    assert.equal(current.inputs.archives.vessel,load('burst/attempts').pins.fixed)
    assert.notEqual(first.header.builds.vessel.listener,current.header.builds.vessel.listener)
  }
  if (edition==='latest') {
    const run=load('headers/linux-arm64')
    assert.equal(current.inputs.archives.vessel,run.framework.integrity)
    assert.equal(current.header.builds.vessel.listener,run.binaries.blood)
    assert.notEqual(first.header.builds.vessel.listener,current.header.builds.vessel.listener)
  }
  for (const change of [
    d=>{d.input=first.input},
    d=>{d.inputs=first.inputs},
    d=>{d.sha256=first.sha256},
    d=>{d.header.builds=first.header.builds},
    d=>{d.blocks.pop()},
    d=>{d.blocks[0].failed++}
  ]) {
    const data=structuredClone(current)
    change(data)
    assert.throws(()=>validatePeers(data),assert.AssertionError)
  }
})

test('production builds preserve the balanced order, checked routes and initial script size',()=>{
  const builds=load('headers/build')
  validateBuilds(builds)
  for (const change of [
    d=>{d.vessel=d.reference},
    d=>{d.versions.typescript='different'},
    d=>{[d.blocks[5],d.blocks[6]]=[d.blocks[6],d.blocks[5]]},
    d=>{d.blocks[7].verified--},
    d=>{d.blocks[8].clean.initial--},
    d=>{d.blocks[10].repeat.types=0},
    d=>{d.clock[1].wall-=3000}
  ]) {
    const run=structuredClone(builds)
    change(run)
    assert.throws(()=>validateBuilds(run),assert.AssertionError)
  }
})

test('first private reads follow public traffic and preserve cookie and API checks',()=>{
  const file=new URL('../native/experiments/phase1/headers/RESULTS.md',import.meta.url)
  assert.equal(report('headers'),readFileSync(file,'utf8'))
  const source=load('headers/linux-arm64')
  const row=(d,name)=>d.rows.find(r=>r.id==='blood' && r.name===name)
  for (const corrupt of [
    d=>{d.framework.headers=undefined},
    d=>{d.framework.skipped.push('/api/viewer')},
    d=>{d.framework.archive=d.framework.integrity},
    d=>{[d.rows[1],d.rows[2]]=[d.rows[2],d.rows[1]]},
    d=>{row(d,'private').probeMs=undefined},
    d=>{row(d,'privateWarm').decision='prerender'},
    d=>{row(d,'privateMany').bytes--},
    d=>{row(d,'privateOne').clients=32},
    d=>{row(d,'apiMany').calls--},
    d=>{for (const r of d.rows) if (r.name.startsWith('private')) r.source=r.sha=r.logical='a'.repeat(64)}
  ]) {
    const data=structuredClone(source)
    corrupt(data)
    assert.throws(()=>validate(data,'linux-arm64',false,false,'headers'),assert.AssertionError)
  }
  const soak=load('headers/soak')
  for (const corrupt of [
    d=>{d.count.partial--},
    d=>{d.count.cancelled--},
    d=>{d.gzip.requests--},
    d=>{d.windows.at(-1).listenerFD+=100},
    d=>{d.clock[1].wall-=5000}
  ]) {
    const data=structuredClone(soak)
    corrupt(data)
    assert.throws(()=>validateSoak(data,'headers'),assert.AssertionError)
  }
})

test('download comparisons verify the selected interval, the source file and both response modes',()=>{
  const file=new URL('../native/experiments/phase1/ranges/RESULTS.md',import.meta.url)
  assert.equal(report('ranges'),readFileSync(file,'utf8'))
  const pick=(data,id='blood')=>data.rows.find(r=>r.id===id && r.name==='seek4096')
  const data=load('ranges/linux-arm64')
  assert.equal(pick(data).bytes,65536)
  assert.equal(pick(data,'archive').bytes,4194304)
  for (const corrupt of [
    d=>{pick(d).range='bytes=0-65535'},
    d=>{pick(d).contentRange='bytes 0-65535/4194304'},
    d=>{pick(d).bytes--},
    d=>{pick(d).status=200},
    d=>{pick(d).sha=pick(d).source},
    d=>{pick(d,'node').source=pick(d).sha},
    d=>{pick(d,'archive').status=206},
    d=>{d.slow.pop()},
    d=>{d.framework.archive=d.framework.integrity},
    d=>{d.clock.reverse()}
  ]) {
    const altered=structuredClone(data)
    corrupt(altered)
    assert.throws(()=>validate(altered,'linux-arm64',false,false,'ranges'),assert.AssertionError)
  }
})

test('the preview checks public and private bodies, encodings and separate identical warmup blocks',()=>{
  const path=new URL('../native/experiments/phase1/candidate/RESULTS.md',import.meta.url)
  assert.equal(report('candidate'),readFileSync(path,'utf8'))
  for (const [site,change] of [
    [false,d=>{d.framework.integrity=load('gzip/macos').framework.integrity}],
    [false,d=>{d.framework.build='a'.repeat(16)}],
    [false,d=>{d.rows.find(r=>r.id==='blood' && r.name==='repeat').status=200}],
    [false,d=>{d.rows.find(r=>r.id==='blood' && r.name==='prebuiltData').decision='fresh'}],
    [false,d=>{for (const r of d.rows) if (r.name==='file4096') r.logical='f'.repeat(64)}],
    [true,d=>{d.clock[1].wall+=10000}],
    [true,d=>{d.rows[0].decodedBytes++}],
    [true,d=>{d.rows.find(r=>r.name==='siteGzipPrivate').decision='prerender'}],
    [true,d=>{delete d.framework.compression}],
    [true,d=>{for (const r of d.rows) if (r.id==='node' && r.name==='siteGzip') r.bytes--}]
  ]) {
    const trial=load('candidate/macos'+(site?'-site':''))
    change(trial)
    assert.throws(()=>validate(trial,'darwin-arm64',false,site,'candidate'),assert.AssertionError)
  }
  for (const change of [
    d=>{d.framework.passes=1},
    d=>{d.rows[1].pass=1},
    d=>{d.rows.splice(4,4)},
    d=>{d.rows[7].name='prebuilt'},
    d=>{d.rows[11].decision='prerender'},
    d=>{d.framework.driver=load('candidate/macos').framework.driver}
  ]) {
    const repeat=load('candidate/macos-private')
    change(repeat)
    assert.throws(()=>validate(repeat,'darwin-arm64',false,false,'repeats'),assert.AssertionError)
  }
})

test('host clock differences catch suspensions outside the guest VM',()=>{
  const stamp=(wall,monotonic)=>({wall,monotonic})
  assert.equal(checkHost([stamp(0,100),stamp(15102,15200)]),2)
  assert.throws(()=>checkHost([stamp(0,100),stamp(615002,15200)]),/Host wall time/)
  assert.throws(()=>checkHost([stamp(0,100),stamp(1,0)]),/Host wall time/)
})

test('a stopped VM invalidates the complete measurement even if request timings are short',()=>{
  const stamp=n=>new Date(n).toISOString()
  const data={header:{started:stamp(0)},blocks:[{at:stamp(1500),ms:125.6}],ended:stamp(1750)}
  assert.equal(checkClock(data),1500)
  assert.throws(()=>checkClock({...data,ended:stamp(640000)}),/Clock discontinuity/)
  assert.throws(()=>checkClock({...data,ended:stamp(1400)}),/Clock discontinuity/)
  assert.throws(()=>checkClock({...data,ended:'invalid'}),/Clock discontinuity/)
})

test('live catalog compares every request type on the same builds and two-process Blood server',()=>{
  const data=load('archive/catalog')
  const path=new URL('../native/experiments/phase1/archive/CATALOG.md',import.meta.url)
  assert.equal(catalogReport(data),readFileSync(path,'utf8'))
  for (const change of [
    run=>{run.runSHA256='f'.repeat(64)},
    run=>{run.audit.errors++},
    run=>{run.config.warmup--},
    run=>{run.summary.http[0].count--},
    run=>{run.summary.http.find(row=>row.engine==='blood').processes.max=3},
    run=>{run.summary.dev[0].edit.n--},
    run=>{run.host.versions.next='different'}
  ]) {
    const run=structuredClone(data)
    change(run)
    assert.throws(()=>catalogReport(run),assert.AssertionError)
  }
})

test('five-way delivery and live catalog results replay the matching SDK, binary and application',()=>{
  const path=new URL('../native/experiments/phase1/reads/',import.meta.url)
  assert.equal(report('reads'),readFileSync(new URL('RESULTS.md',path),'utf8'))
  assert.equal(catalogReport(undefined,'reads'),readFileSync(new URL('CATALOG.md',path),'utf8'))
  const catalog=load('reads/catalog')
  assert.throws(()=>catalogReport(catalog,'archive'),assert.AssertionError)
  for (const change of [
    run=>run.live.pop(),
    run=>run.live[0].round++,
    run=>run.live[0].count++,
    run=>{run.live[0].cpuMs=-1},
    run=>{run.live[0].p95=5000}
  ]) {
    const run=structuredClone(catalog)
    change(run)
    assert.throws(()=>catalogReport(run,'reads'),assert.AssertionError)
  }
  catalog.host.hashes['packages/blessjs/bin/bless-darwin-arm64']=load('archive/macos').binaries.blood
  assert.throws(()=>catalogReport(catalog,'reads'),assert.AssertionError)
  assert.throws(()=>validateSoak(load('archive/soak'),'reads'),assert.AssertionError)
})

test('live loader comparisons reject missing controls and mismatched responses behind a proxy',()=>{
  for (const [name,mutations] of [
    ['macos-24',[
      d=>{d.framework.loaders=false},
      d=>{d.framework.build='bbbbbbbbbbbbbbbb'},
      d=>{d.framework.archive=d.framework.integrity},
      d=>{d.binaries.archive=d.binaries.blood},
      d=>{d.rows.find(r=>r.name==='param').decision='hit'},
      d=>{d.rows=d.rows.filter(r=>r.id!=='standalone')},
      d=>{for (const r of d.rows) if (r.name==='oneParam') r.logical='f'.repeat(64)}
    ]],
    ['macos-site',[
      d=>{d.rows.find(r=>r.name==='siteProxy' && r.id==='archive').decision='prerender'},
      d=>{d.rows.find(r=>r.name==='siteProxy' && r.id==='blood').decision='fresh'},
      d=>{d.rows.find(r=>r.name==='siteProxyPrivate' && r.id==='node').decision='prerender'},
      d=>{for (const r of d.rows) if (r.name==='siteProxyPrivate') r.sha=r.source='0'.repeat(64)}
    ]]
  ]) {
    const source=load('reads/'+name)
    const check=data=>validate(data,'darwin-arm64',false,name.endsWith('-site'),'reads')
    check(source)
    for (const change of mutations) {
      const data=structuredClone(source)
      change(data)
      assert.throws(()=>check(data),assert.AssertionError)
    }
  }
})

test('fixed-rate mixed traffic includes every file read, background response and dispatch delay',()=>{
  const path=new URL('../native/experiments/phase1/gzip/PRESSURE.md',import.meta.url)
  assert.equal(report('pressure'),readFileSync(path,'utf8'))
  const source=load('gzip/macos-pressure')
  const check=data=>validate(data,'darwin-arm64',false,false,'pressure')
  const burst=d=>d.rows.find(r=>r.name==='pacedBurst')
  check(source)
  for (const change of [
    d=>{delete d.framework.ioPressure},
    d=>{d.rows[0].pace.target++},
    d=>{d.rows[0].rate*=2},
    d=>{delete burst(d).traffic},
    d=>{burst(d).traffic.count--},
    d=>{burst(d).traffic.burst=false},
    d=>{burst(d).traffic.encoding='identity'},
    d=>{burst(d).traffic.logical='a'.repeat(64)},
    d=>{burst(d).traffic.late95=1e9},
    d=>{burst(d).traffic.p99=0},
    d=>{burst(d).traffic.sha='b'.repeat(64)}
  ]) {
    const data=structuredClone(source)
    change(data)
    assert.throws(()=>check(data),assert.AssertionError)
  }
})

test('API study requires the right GET policies, uninterrupted clocks and every handler invocation',()=>{
  const path=new URL('../native/experiments/phase1/api/RESULTS.md',import.meta.url)
  assert.equal(report('api'),readFileSync(path,'utf8'))
  const source=load('api/linux-arm64')
  const check=data=>validate(data,'linux-arm64',false,false,'api')
  for (const change of [
    d=>{d.clock[1].wall+=15000},
    d=>{d.framework.skipped.push('/api/viewer')},
    d=>{d.framework.skipped.pop()},
    d=>{d.framework.archive=d.framework.integrity},
    d=>{d.rows[0].decision='hit'},
    d=>{d.rows[0].calls--},
    d=>{d.rows[0].count--},
    d=>{d.rows[0].decodedBytes++},
    d=>{for (const r of d.rows) if (r.name==='apiCookie') r.source=r.logical=r.sha='b'.repeat(64)}
  ]) {
    const data=structuredClone(source)
    change(data)
    assert.throws(()=>check(data),assert.AssertionError)
  }
})

test('gzip tables require equal wire bytes, decoded lengths and independent private reads',()=>{
  const path=new URL('../native/experiments/phase1/gzip/RESULTS.md',import.meta.url)
  assert.equal(report('gzip'),readFileSync(path,'utf8'))
  const site=load('gzip/linux-arm64-site')
  const check=data=>validate(data,'linux-arm64',false,true,'gzip')
  check(site)
  assert.throws(()=>check(load('reads/linux-arm64-site')),assert.AssertionError)
  for (const change of [
    d=>{delete d.framework.compression},
    d=>{d.framework.loaders=true},
    d=>{d.framework.archive=load('reads/linux-arm64-site').framework.archive},
    d=>{d.rows.find(r=>r.name==='siteTwoPrivate').clients=1},
    d=>{d.rows.find(r=>r.name==='siteGzipGuidePrivate').encoding='identity'},
    d=>{d.rows.find(r=>r.name==='siteGzipPrivate').decision='prerender'},
    d=>{d.rows.find(r=>r.name==='siteGzip' && r.id==='standalone').decodedBytes++},
    d=>{for (const r of d.rows) if (r.name==='siteGzip' && r.id==='archive') r.sha='e'.repeat(64)},
    d=>{for (const r of d.rows) if (r.name==='siteOnePrivate' && r.id==='blood') r.bytes--},
    d=>{for (const r of d.rows) if (r.name==='siteOneGuidePrivate') r.logical='0'.repeat(64)}
  ]) {
    const data=structuredClone(site)
    change(data)
    assert.throws(()=>check(data),assert.AssertionError)
  }
  const main=load('gzip/macos')
  main.rows.find(r=>r.name==='zip16').count--
  assert.throws(()=>validate(main,'darwin-arm64',false,false,'gzip'),assert.AssertionError)
})

test('gzip recovery needs a compressed and verified response for every private read',()=>{
  const soak=load('gzip/soak')
  validateSoak(soak,'gzip')
  assert.throws(()=>validateSoak(load('reads/soak'),'gzip'),assert.AssertionError)
  for (const change of [
    d=>{delete d.gzip},
    d=>{d.gzip.requests--},
    d=>{d.gzip.min=16383},
    d=>{d.gzip.max=131072},
    d=>{d.gzip.decoded=d.gzip.max*d.gzip.requests},
    d=>{d.gzip.wire=d.gzip.decoded}
  ]) {
    const data=structuredClone(soak)
    change(data)
    assert.throws(()=>validateSoak(data,'gzip'),assert.AssertionError)
  }
})

test('both 30,000-path builds validate every read and switch adapter order',()=>{
  const data=load('scale-30k')
  validateScale(data,true)
  for (const change of [
    run=>{run.rows[1].order.reverse()},
    run=>{run.rows[0].blood.requests--},
    run=>{run.rows[1].node.clones=60000},
    run=>{run.integrity=load('scale').integrity},
    run=>{run.clock[0].wall-=2000},
  ]) {
    const run=structuredClone(data)
    change(run)
    assert.throws(()=>validateScale(run,true),assert.AssertionError)
  }
})

test('scale measurements include two complete, alternating app builds per round',()=>{
  const data=load('scale')
  assert.equal(scaleReport(data),readFileSync(new URL('../native/experiments/phase1/SCALE.md',import.meta.url),'utf8'))
  for (const change of [
    run=>run.rows.pop(),
    run=>{ [run.rows[0],run.rows[1]]=[run.rows[1],run.rows[0]] },
    run=>run.rows[1].order.reverse(),
    run=>run.rows[0].blood.clones++,
    run=>run.rows[1].node.requests--,
    run=>run.rows[1].ms=0,
    run=>run.integrity=run.control
  ]) {
    const run=structuredClone(data)
    change(run)
    assert.throws(()=>validateScale(run),assert.AssertionError)
  }
})

test('delivery tables are reproducible from complete paired server measurements',()=>{
  assert.equal(median([4,1,3,8]),3.5)
  const path = new URL('../native/experiments/phase1/RESULTS.md',import.meta.url)
  assert.equal(report(),readFileSync(path,'utf8'))
  assert.equal(report('archive'),readFileSync(new URL('archive/RESULTS.md',path),'utf8'))
  assert.throws(()=>report('unknown'),assert.AssertionError)
})

test('the shared archive recovery test requires a full run on the matching SDK',()=>{
  const current=load('archive/soak')
  assert.throws(()=>validateSoak(current),assert.AssertionError)
  assert.throws(()=>validateSoak(load('soak'),'archive'),assert.AssertionError)
  for (const change of [
    data=>{data.ms=599999},
    data=>{data.count.private--},
    data=>{data.windows[0].replaced=true},
    data=>{data.windows.at(-1).listenerFD+=100}
  ]) {
    const run=structuredClone(current)
    change(run)
    assert.throws(()=>validateSoak(run,'archive'),assert.AssertionError)
  }
})

test('reject a missing round, changed body or accidentally public private read',()=>{
  const source=load('macos')
  for (const change of [
    data=>data.rows.pop(),
    data=>{data.rows[0].logical='0'.repeat(64)},
    data=>{data.rows.find(r=>r.name==='private').decision='prerender'},
    data=>{data.rows.find(r=>r.name==='repeat' && r.id==='blood').bytes=262144},
    data=>{data.rows.find(r=>r.name==='mixed').bulk.count++},
    data=>{data.rows.find(r=>r.pace).pace.p95=-1},
    data=>{data.idle[0].processes++},
    data=>{data.binaries.blood=data.binaries.reference}
  ]) {
    const data=structuredClone(source)
    change(data)
    assert.throws(()=>validate(data,'darwin-arm64'),assert.AssertionError)
  }
})

test('reject changed redirect targets and recovery evidence without replacement',()=>{
  const data=load('linux-arm64-routing')
  data.rows.find(r=>r.name==='redirect').location='/wrong'
  assert.throws(()=>validate(data,'linux-arm64',true),assert.AssertionError)
  const soak=load('soak')
  for (const window of soak.windows) window.replaced=false
  assert.throws(()=>validateSoak(soak),assert.AssertionError)
})

test('equal-volume comparisons require the original engines, schedule, time window and downloads',()=>{
  const source=load('archive/macos-competition')
  const check=data=>validate(data,'darwin-arm64',false,false,'archive',true)
  check(source)
  assert.throws(()=>validate(source,'darwin-arm64',false,false,'initial',true),assert.AssertionError)
  assert.throws(()=>check(load('archive/macos')),assert.AssertionError)
  for (const change of [
    data=>{ [data.rows[0],data.rows[1]]=[data.rows[1],data.rows[0]] },
    data=>{ [data.idle[0],data.idle[1]]=[data.idle[1],data.idle[0]] },
    data=>{ data.binaries.reference=data.binaries.node },
    data=>{ data.framework.driver='1'.repeat(64) },
    data=>{ data.framework.integrity=data.framework.reference },
    data=>{ data.rows[0].rate*=2 },
    data=>{ data.rows[1].bulk.targetMiB=96 },
    data=>{ data.rows[1].bulk.last=1500 },
    data=>{ data.rows[1].bulk.count=63; data.rows[1].bulk.mibPerSecond*=63/64 }
  ]) {
    const run=structuredClone(source)
    change(run)
    assert.throws(()=>check(run),assert.AssertionError)
  }
})
