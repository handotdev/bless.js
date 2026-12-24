// Derive pass states only from complete release evidence. Never count
// intermediate binaries, a different package or an incomplete soak as green.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {gunzipSync} from 'node:zlib'
import {readFileSync,writeFileSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {root,json,digest} from '../../tests/support.mjs'
import {allSoaks} from '../bench/check-soak.mjs'
import {auditNative} from '../lab/apple/compare.mjs'
import {auditPortability} from './portability.mjs'
const base=join(root,'standalone')
const packages=join(base,'artifacts/packages')
const evidence=join(base,'evidence')
const source=name=>join(root,name)
const local='darwin-arm64'
const environments={
  [local]:'Apple M4 Pro, macOS 26.6.2, restrictive sandbox on a developer Mac',
  'linux-arm64':'Native Linux arm64 VM, Docker Desktop, scratch with bookworm libraries',
  'linux-x64':'Linux amd64 container under Rosetta on arm64 Docker Desktop, scratch with bookworm libraries'
}
const flags=process.argv.slice(2)
assert(flags.every(x=>['--before-soak','--before-measurements','--check'].includes(x)))
const withSoak=!flags.includes('--before-soak'),withBench=withSoak&&!flags.includes('--before-measurements')
const receipt={}
function read(path) {
  const file=join(evidence,path+'.json')
  receipt[path+'.json']=digest(file)
  return json(file)
}
const inventory=json(join(packages,'manifest.json'))
const build=read('release-final/release'), verification=read('verify-final/verification')
const packagesBuilt=read('native/packages-shipped')
const first=read('native/cpu-a/build'),second=read('native/cpu-b/build')
const localCheck=read('walkthrough-shipped'),container=read('container-final')
const move=read('relocate-01')
const legacy=read('linux-adapters-04')
assert(legacy.passed && legacy.platform==='linux/arm64' && legacy.command.includes('--init'))
assert.equal(legacy.source,digest(source('standalone/container/adapters.mjs')))
for(const [path,hash] of Object.entries(legacy.files))assert.equal(digest(source(path)),hash)
assert.equal(legacy.generator,build.generator)
assert.equal(legacy.result.framework,build.framework)
assert.equal(legacy.result.executable,verification.executables['linux-arm64/record-shop'])
assert.deepEqual(legacy.result.leftovers,[])
assert.deepEqual(legacy.result.migration.map(r=>[r.engine,...r.counts]),
  [['node',1,1],['blood',2,1],['standalone',2,2],['node',2,2]])
assert(legacy.result.migration.every(r=>r.visitors===2&&r.guestIsolated))
for(const suite of [legacy.result.lifecycle,legacy.result.streaming]){
  assert(suite.passed)
  assert.equal(suite.runtime,build.framework)
}
assert.equal(legacy.result.lifecycle.checks.length,11)
assert.deepEqual(legacy.result.streaming.checks.map(s=>[s.engine,s.verifiedBytes,s.earlyFailure.status]),
  [['blood',25165824,500],['node',25165824,500]])
assert(move.passed && move.source===digest(source('standalone/container/relocate.mjs')))
assert.deepEqual(move.steps.map(x=>x.target),['linux-arm64','linux-x64','linux-arm64'])
assert.equal(new Set(move.steps.map(x=>x.cwd)).size,3)
assert.equal(new Set(move.steps.map(x=>x.exe)).size,3)
assert.deepEqual(move.steps.map(x=>x.picks),[[1,1],[2,1],[2,1]])
for(const step of move.steps) {
  assert(step.sessions===2 && step.savedHTML && step.guestEmpty && step.exit===0)
  assert.equal(step.sha256,verification.executables[step.target+'/record-shop'])
  assert.deepEqual(step.files,['new','new/records.sqlite'])
}
const original=read('regression-trial-b/archive-924a60b')
assert(original.passed && original.checks.length===54)
assert.equal(read('regression-trial-b/archive-guard').passed,false)
for(const r of [build,verification,first,second,packagesBuilt,localCheck,container])assert.equal(r.passed,true)
for(const [id,hash] of Object.entries(first.source))assert.equal(digest(source(id)),hash,id)
assert.deepEqual(first.source,second.source)
assert.deepEqual(packagesBuilt.builds[0].identities,packagesBuilt.builds[1].identities)
assert.equal(digest(join(packages,'manifest.json')),packagesBuilt.builds[0].identities.manifest)
const identity={}
const hashes=readFileSync(join(packages,'SHA256SUMS'),'utf8').trim().split('\n')
assert.equal(hashes.length,2)
// Read archives to stdout. The generator embeds this exact framework and
// a copy of the starter lock with just one regenerated integrity field.
function checkPackage(pkg){
  const file=join(packages,pkg.file)
  const list=execFileSync('tar',['-tzf',file],{encoding:'utf8'}).trim().split('\n').map(name=>{
    assert(name.startsWith('package/')&&!name.split('/').includes('..'))
    return name.slice(8)
  })
  assert.deepEqual([...list].sort(),[...pkg.files].sort())
  const data=execFileSync('tar',['-xOzf',file],{maxBuffer:32*1024*1024})
  const vendor=readFileSync(join(packages,inventory.framework.file))
  let offset=0
  for(const path of list){
    let expected
    if(path==='runtime/blessjs.tgz')expected=vendor
    else if(path==='runtime/starter-lock.json'){
      const lock=json(source('packages/create-bless/locked-deps.json'))
      lock.packages['node_modules/blessjs'].integrity='sha512-'+createHash('sha512').update(vendor).digest('base64')
      expected=Buffer.from(JSON.stringify(lock,null,2)+'\n')
    }else expected=readFileSync(join(root,'packages',pkg.name,path))
    assert(data.subarray(offset,offset+expected.length).equals(expected),pkg.name+'/'+path+' differs from archive')
    offset+=expected.length
  }
  assert.equal(offset,data.length)
  assert(hashes.includes(pkg.sha256+'  '+pkg.file))
}
for(const kind of ['framework','generator']){
  const {sha256,name,file}=inventory[kind]
  assert.equal(digest(join(packages,file)),sha256)
  checkPackage(inventory[kind])
  assert.equal(packagesBuilt.builds[0].identities[name],sha256)
  for(const r of [build,verification,localCheck])assert.equal(r[kind],sha256)
  identity[kind]={file,sha256}
}
assert.deepEqual(build.targets,Object.keys(environments))
assert.deepEqual(build.apps,['starter','dynamic-hello','greetings-full','record-shop','docs','stress','landing'])
assert.equal(build.builds.length,42)
const labels=new Set()
for(const group of verification.checks) {
  assert(!labels.has(group.id))
  labels.add(group.id)
  assert.equal(group.code,0,group.id)
  assert.equal(digest(join(evidence,'verify-final',group.log)),group.logSha256,group.id)
}
assert.equal(labels.size,38)
for(const [path,hash] of Object.entries(verification.sources))assert.equal(digest(source(path)),hash,path)
const count=id=>verification.checks.find(row=>row.id===id).tests
const tests={unit:count('unit'),harness:count('harness'),standalone:count('standalone'),groups:labels.size,
  installedChecks:readFileSync(join(evidence,'verify-final/packed.txt'),'utf8').match(/✓/g).length}
const recovery=read('mac-recover-01')
assert(recovery.passed && recovery.platform===local)
for(const [file,sha] of Object.entries(recovery.files))assert.equal(digest(source(file)),sha,file)
for(const key of ['framework','generator'])assert.equal(recovery[key],identity[key].sha256)
assert.equal(recovery.executable,verification.executables[local+'/record-shop'])
assert.deepEqual(recovery.steps.map(r=>[r.engine,r.workers,r.writes,r.reads,r.after.picks]),[
  ['node',undefined,112,66,112],['blood',undefined,32,132,144],['standalone',8,64,66,144],
  ['node',undefined,32,132,112],['standalone',1,32,132,144],['blood',undefined,0,66,144]
])
for(const [i,step] of recovery.steps.entries()){
  assert(step.guestChecks>0 && step.after.sets===32)
  if(i)assert.deepEqual(step.before,recovery.steps[i-1].after)
}
assert.equal(recovery.steps[2].signal,'SIGKILL')
assert(recovery.steps[2].walBytes>32)
assert.deepEqual(recovery.database,{ok:'ok',violations:0,sessions:32,picks:144})
tests.macDatabaseRecovery={adapters:recovery.steps.map(r=>r.engine),afterAbruptStop:recovery.steps[3].before.picks,
  writes:recovery.steps.reduce((sum,r)=>sum+r.writes,0),...recovery.database}
assert(tests.unit>=34 && tests.standalone>=24 && tests.harness>=8 && tests.installedChecks>=70)
assert.match(readFileSync(join(evidence,'verify-final/standalone.txt'),'utf8'),/^ok \d+ - late rename for the same inode/m)
const checked=id=>{
  assert(labels.has(id),id)
  const result=read('verify-final/'+id)
  assert.notEqual(result.passed,false)
  return result
}
assert(read('watch-after-02').passed)
assert.deepEqual(read('before-rename/watch-shipped').anomalies,[258])
const direct=read('watch-rename-fixed')
assert(direct.passed && direct.events.length===400 && direct.restored)
assert.equal(direct.dev,digest(source('packages/blessjs/src/dev.mjs')))
assert.equal(direct.source,digest(source('standalone/tests/edits.mjs')))
assert(direct.events.every(e=>e.count===1 && e.compiles===1))
const watch=read('watch-shipped')
assert(watch.passed && watch.restored && watch.which==='release' && watch.events.length===320)
assert.equal(watch.pack.archive,identity.framework.sha256)
assert.equal(watch.source,digest(source('standalone/tests/edits.mjs')))
assert.equal(watch.dev,digest(source('packages/blessjs/src/dev.mjs')))
assert(watch.events.every(e=>e.count===1 && e.compiles===1))
assert.equal(watch.events.filter(e=>e.splitMs===48).length,40)
tests.watcherSaves=watch.events.length
const family=read('family-01')
assert(family.passed && family.framework===identity.framework.sha256 && family.target===local)
assert.equal(family.source,digest(source('standalone/tests/browser-family.mjs')))
assert.deepEqual(family.rows.map(r=>r.name+'/'+r.app),
  ['firefox','webkit'].flatMap(name=>['starter','dynamic-hello','record-shop'].map(app=>name+'/'+app)))
for(const entry of family.rows) {
  assert(entry.passed && entry.version && entry.checks.length>=3)
  assert.equal(entry.sha256,verification.executables[local+'/'+entry.app])
  if(entry.app==='record-shop')assert(entry.navigation>=3)
}
tests.extraBrowserCombinations=family.rows.length
// Use both observed schedules. The first finished without consuming its
// CPU allowance. The other consumed the full allowance in three turns.
// Both happened on a busy host. Neither stands for an idle-machine trial.
const timing=[read('cpu-window-01'),read('cpu-window-check')]
const probe=digest(source('standalone/tests/stress/app/health/route.ts'))
for(const sample of timing){
  assert(sample.passed && sample.source===digest(source('standalone/tests/cpu-window.mjs')))
  assert.equal(sample.sha256,verification.executables[local+'/stress'])
  assert.equal(sample.probe,probe)
  assert.deepEqual(sample.turns.map(t=>t.pauseMs>2500),[false,true,false,false])
  for(const row of sample.turns){
    assert(row.recovered)
    if(row.status===200)assert(row.processCpuMs<1526 && row.wallMs>=3490)
    else assert(row.status===504 && row.processCpuMs>=1490 && row.wallMs<3000)
  }
}
assert.deepEqual(timing[0].turns.map(t=>t.status),[200,200,200,200])
assert.deepEqual(timing[1].turns.map(t=>t.status),[504,200,504,504])
const wall=read('wall-window-01')
assert(wall.passed && wall.probe===probe && wall.variant!==probe)
assert.equal(wall.host,first.builds[local].host.sha256)
assert.equal(wall.source,digest(source('standalone/tests/wall-window.mjs')))
for(const k of ['framework','generator'])assert.equal(wall[k],identity[k].sha256)
assert.equal(wall.turns.length,3)
for(const row of wall.turns){
  assert(row.recovered && row.status===504 && row.elapsedMs>=6990 && row.elapsedMs<8500)
  assert(row.prePauseCpuMs>=35 && row.processCpuMs<1450 && row.pauseMs>=6100)
}
tests.workerDeadlineChecks={finiteSpin:8,elapsedCeiling:wall.turns.length,
  cpuBound:timing[1].turns.filter(t=>t.status===504).map(t=>t.processCpuMs),
  busyPercent:timing.map(sample=>sample.turns.map(t=>t.hostBusyPercent))}
const retention=['before','after'].map(t=>read('bench/retention-'+t))
assert.equal(retention[0].driver,digest(join(evidence,'bench/http-before-retention.mjs.txt')))
assert.equal(retention[1].driver,digest(source('bench/http.mjs')))
for(const [i,pass] of retention.entries()){
  assert.equal(pass.source,digest(source('standalone/bench/retention.mjs')))
  assert.deepEqual(pass.rows.map(r=>r.mode),['capture','copy','validator','capture','copy','validator'])
  for(const r of pass.rows){
    assert.equal(r.count,10000)
    assert.equal(r.retainedPerId,(r.final-r.initial)/r.count)
    if(r.mode==='capture'||(i===0&&r.mode==='validator'))assert(r.retainedPerId>r.bytes)
    else assert(r.retainedPerId>0 && r.retainedPerId<200)
  }
}
tests.loadClientHeapChecks=retention.reduce((n,p)=>n+p.rows.length,0)
const label=read('label-compact')
assert(label.passed && label.privateVariant!==label.repeat && label.browser.noJS)
for(const k of ['framework','generator'])assert.equal(label[k],identity[k].sha256)
for(const [file,hash] of Object.entries(label.source)){
  assert.equal(digest(join(base,'examples/label-maker',file)),hash,file)
}
assert.equal(label.client.files,9)
assert.deepEqual(label.browser.widths.map(s=>s.width),[1280,390,320])
for(const view of label.browser.widths) {
  assert.deepEqual(view.api,[422,200,200,200])
  assert(!view.issues.length && !view.errors.length)
}
const labelFiles=join(base,'artifacts/label-compact')
const labelSums=readFileSync(join(labelFiles,'SHA256SUMS'),'utf8')
assert.equal(label.builds.length,3)
assert.equal(label.repeat,label.builds[0].sha256)
assert.equal(label.linux.recipe,digest(join(base,'deploy/Dockerfile')))
assert.deepEqual(Object.keys(label.adapters),['node','blood','standalone'])
const expected={html:1,navigation:1,accepted:2,malformed:1,rejected:9,concurrent:16}
for(const result of Object.values(label.adapters))assert.deepEqual(result,expected)
for(const [i,b] of label.builds.entries()){
  assert.equal(b.target,build.targets[i])
  assert.equal(b.host,first.builds[b.target].host.sha256)
  assert.equal(b.sha256,digest(join(labelFiles,b.target,'label-maker')))
  assert(labelSums.includes(b.sha256+'  '+b.target+'/label-maker\n'))
  assert(b.estimatedZodBytes>0 && b.zodModules>0)
  if(b.target!==local){
    const container=label.linux.images.find(image=>image.target===b.target)
    assert.equal(container.sha256,b.sha256)
    assert.equal(container.processes,1)
    assert.equal(container.exit,0)
    assert.deepEqual(container.result,expected)
  }
}
const beforeImport=read('label-example'),imports=read('label-imports-final')
assert(beforeImport.passed && imports.passed)
assert.equal(beforeImport.framework,label.framework)
assert.equal(beforeImport.generator,label.generator)
assert.deepEqual(beforeImport.dependency,label.dependency)
assert.deepEqual(beforeImport.client,label.client)
assert.equal(imports.cli,label.framework)
assert.equal(imports.source,digest(join(base,'examples/label-maker/size.mjs')))
assert.deepEqual(imports.rows.map(r=>r.name),['standard','namespace','named','mini'])
assert.equal(new Set(imports.rows.map(r=>r.sha256)).size,4)
const [standard,namespace,named,mini]=imports.rows
for(const [row,report] of [[standard,beforeImport],[namespace,label]]){
  const build=report.builds[0]
  assert.equal(row.sha256,report.repeat)
  assert.equal(row.sha256,build.sha256)
  assert.equal(createHash('sha256').update(row.code).digest('hex'),report.source['lib/label.server.ts'])
  for(const key of ['bytes','server','gzip6'])assert.equal(row[key],build[key])
  assert.equal(row.zod,build.estimatedZodBytes)
  assert.equal(row.modules,build.zodModules)
}
for(const row of imports.rows){
  assert.equal(row.host,label.builds[0].host)
  assert.match(row.browser,/^[0-9a-f]{64}$/)
  assert.equal(row.browser,standard.browser)
  assert(row.localeBytes<=row.zod && row.zod<=row.server && row.server<row.bytes)
  assert.deepEqual(row.checks,expected)
}
assert.equal(namespace.bytes,named.bytes)
assert(mini.bytes<namespace.bytes && namespace.bytes<standard.bytes)
tests.extraExample={app:'label-maker',dependency:label.dependency,files:label.builds.map(b=>b.sha256),
  importVariants:imports.rows.length,macBytesSaved:standard.bytes-namespace.bytes}
for(const entry of ['before-portable/release-final/release','builder-01','builder-02'])read(entry)
tests.portability=auditPortability()
const all=withSoak?allSoaks('sustained','final'):[]
const targets={},assets={files:0,gzip:0}
const sums=readFileSync(join(base,'artifacts/final/SHA256SUMS'),'utf8').trim().split('\n')
assert.equal(sums.length,21)
for(const target of build.targets){
  const mac=target===local
  const label=(mac?'':'linux-'+target.slice(6)+'-')
  const native=first.builds[target],repeat=second.builds[target]
  const host=source('packages/blessjs/bin/standalone/'+target)
  assert(Object.values(repeat.matches).every(Boolean))
  assert.deepEqual(native.host,repeat.host)
  assert.equal(digest(join(host,'bless')),native.host.sha256)
  assert.equal(digest(join(host,'licenses.txt')),native.licenses)
  const files={}
  for(const app of build.apps) {
    const rows=build.builds.filter(b=>b.name===app&&b.target===target)
    assert.deepEqual(rows.map(r=>r.pass),[1,2])
    const [a,b]=rows
    const path=target+'/'+app,physical=join(base,'artifacts/final',path)
    const report=read('release-final/'+target+'-'+app)
    assert(statSync(physical).mode&0o111)
    assert.equal(a.host,native.host.sha256)
    assert.deepEqual(a.source,b.source)
    assert.deepEqual(a.payloadChecks,b.payloadChecks)
    assert.equal(a.payloadChecks.publicFiles,a.files)
    assert.equal(a.sha256,b.sha256)
    assert.equal(a.sha256,report.sha256)
    assert.equal(a.sha256,digest(physical))
    assert.equal(a.sha256,verification.executables[path])
    assert(sums.includes(a.sha256+'  '+path))
    assets.files+=a.files
    assets.gzip+=a.payloadChecks.compressed
    files[app]={sha256:a.sha256,bytes:a.bytes,source:a.source.sha256}
    if(!mac) {
      const r=checked(label+app)
      assert(r.passed && r.freshRequest && !r.observe && r.container.rootReadOnly && r.exit.code===0)
      assert.equal(r.container.network,'none')
      assert.equal(r.container.user,'65532:65532')
      assert.equal(r.binarySha256,a.sha256)
      assert.equal(r.emulation,target==='linux-x64')
      if(app==='stress')assert(r.tls?.wrongHostRejected && r.tls.successfulPOSTs>=16)
      else assert(read('verify-final/'+r.browser.slice(0,-5)).passed)
      if(app==='record-shop')assert(r.restart && r.restartExit.code===0)
    } else if(app!=='stress'){
      const id=({'dynamic-hello':'hello','greetings-full':'greetings','record-shop':'shop'})[app]??app
      const r=checked(id)
      assert(r.passed && r.chrome)
      assert.equal(r.sha256??r.binarySha256,a.sha256)
    }
  }
  if(mac){
    for(const id of ['cache','https','lifecycle','budget','transport'])assert.equal(checked(id).sha256,files.stress.sha256)
    assert.deepEqual(checked('budget').turns.map(t=>t.status),[200,504])
    for(const id of ['parallel','sandbox','integrity'])assert.equal(checked(id).sha256,files['record-shop'].sha256)
    assert(checked('parallel').requests>=1280)
    assert.equal(checked('sandbox').runs.length,2)
    for(const id of ['record-shop','dynamic-hello']){
      const trace=read('release-final/'+id+'-trace')
      assert(trace.sha256===files[id].sha256 && trace.rows===33 && trace.syntheticValuesAbsent && trace.noLoad)
    }
  } else {
    const trace=checked(label+'syscalls'),failures=checked(label+'failures')
    const raw=gunzipSync(readFileSync(join(evidence,'verify-final',label+'syscalls.syscalls.gz')))
    assert.equal(createHash('sha256').update(raw).digest('hex'),trace.trace.sha256)
    assert.deepEqual(raw.toString().split('\n').filter(s=>/\bexecve(at)?\(/.test(s)),trace.trace.exec)
    assert(trace.trace.writes.every(path=>/^\/data\/new(?:\/catalog\.sqlite(?:-(wal|shm|journal))?)?$/.test(path)))
    assert.equal(trace.trace.samePidReentry??false,target==='linux-x64')
    assert(trace.trace.binds.some(line=>line.includes('sin_port=htons(8080)')))
    assert.equal(trace.trace.exec.length,target==='linux-x64'?2:1)
    assert.equal(trace.binarySha256,files['record-shop'].sha256)
    assert.equal(failures.sha256,files['record-shop'].sha256)
    assert(failures.passed && failures.checks.length>=14)
    assert(trace.passed && trace.trace.connections.length===0 && trace.trace.clones.every(s=>s.includes('CLONE_THREAD')))
    assert(checked(label+'pool').passed)
    const deploy=container.targets.find(t=>t.platform===(target==='linux-x64'?'linux/amd64':'linux/arm64'))
    assert(deploy?.sha256===files['dynamic-hello'].sha256 && deploy.result.distinct && deploy.exit===0)
    assert.equal(digest(join(base,'artifacts/container-example',deploy.platform.slice(6),'app')),deploy.sha256)
    assert.equal(digest(source('standalone/deploy/Dockerfile')),container.recipe)
  }
  const endurance=all.filter(r=>r.target===target)
  if(withSoak){
    assert.deepEqual(endurance.map(e=>e.workers),mac?[1,8]:[8])
    for(const run of endurance)assert(run.seconds>=1800 && run.sha256===files['record-shop'].sha256)
  }
  targets[target]={environment:environments[target],host:native.host.sha256,files,
    checks:{embedding:'passed',dynamicSSR:'passed',async:'passed',hydration:'passed',navigation:'passed',
      dependencies:'passed',oneFile:'passed',shop:'passed',persistence:'passed',regression:'passed',
      soak:withSoak?'passed':'unrun',reproducibility:'passed',syscallAudit:mac?'unrun':'passed',
      pristineHost:mac?'unrun':'passed',nativeHardware:target==='linux-x64'?'unrun':'passed',
      legacyLifecycleAndStreaming:target==='linux-x64'?'unrun':'passed',
      switchProductionAdaptersWithOneDatabase:target==='linux-x64'?'unrun':'passed',
      fullLegacySuiteOnTarget:mac?'passed':'unrun'},
    regressionScope:mac?'Source, installed adapters, standalone CLI and runtime':'Isolated app, browser, transport, persistence and failure regression checks',
    endurance:enduranceSummary(endurance)}
}
function enduranceSummary(list){
  return list.map(({path,workers,count,seconds,errors,timeouts,faults})=>({path,workers,count,seconds,errors,timeouts,faults}))
}
if(withBench){
  const performance=read('bench/results')
  assert(performance.passed && performance.framework===identity.framework.sha256)
  const apple=read('bench/release-apple/summary')
  const experiment=read('bench/release-apple/run')
  const original=performance.experiments.engines
  assert.deepEqual(apple,auditNative('release-apple','release-engines'))
  for(const key of ['info','reference','samples','rounds','warmup'])assert.deepEqual(apple[key],original[key])
  assert.equal(apple.rounds,12)
  assert.equal(apple.samples,2000)
  assert.equal(apple.info.executable,performance.executables.primary.sha256)
  for(const block of [...Object.values(performance.suites),original])
    assert(apple.ended<=block.started || apple.started>=block.ended,'Overlapping native comparison')
  for(const group of experiment.groups)receipt['bench/release-apple/'+group.file]=group.sha256
  tests.nativeEngineComparison={pairs:apple.rounds,observations:apple.samples*apple.rounds*2,
    application:apple.info.application,macOSFramework:true}
  tests.cacheBehavior={}
  const supplementary=[apple]
  for(const name of ['cache-history','cache-window']){
    const label=name+'-01'
    const command='standalone/tools/'+name+'.mjs'
    const data=read('bench/'+label+'/run'),rows=read('bench/'+label+'/summary')
    assert(data.passed && data.ended>data.started)
    assert.equal(data.source,digest(source(command)))
    assert.equal(data.artifacts.standalone.executable.sha256,performance.executables.primary.sha256)
    assert.equal(data.installed.archive,identity.framework.sha256)
    supplementary.push({started:data.started,ended:data.ended,label})
    assert.deepEqual(rows.map(x=>x.arm),['node','blood','standalone','pool8','next'])
    execFileSync(process.execPath,[command,label,'--check'],{cwd:root,stdio:'pipe'})
    if(name==='cache-history')for(const row of rows){
      assert.equal(row.requests,529)
      assert.equal(row.keptOld,row.arm==='next')
      assert.equal(row.keptRecent,row.arm==='next')
      assert.equal(row.nextCacheFiles,row.arm==='next'?522:0)
    }
    tests.cacheBehavior[name]={requests:rows.reduce((n,r)=>n+r.requests,0),modes:rows.length}
  }
  const sensitivity=read('bench/sensitivity')
  assert.equal(sensitivity.report,receipt['bench/results.json'])
  assert.equal(sensitivity.script,digest(source('standalone/tools/sensitivity.mjs')))
  assert.deepEqual(sensitivity.host.map(row=>row.job),['primary','tuned','shop'])
  const counted=performance.ratios.filter(r=>['primary','tuned','shop'].includes(r.job)&&['standalone','pool8'].includes(r.arm))
  assert.equal(sensitivity.rows.length,counted.length)
  for(const entry of sensitivity.rows){
    const matching=counted.filter(r=>['job','arm','control','workload','clients'].every(k=>entry[k]===r[k]))
    assert.equal(matching.length,1)
    assert.equal(entry.inputs.length,10)
    for(const key of ['speed','cpu','rss','p95','p99'])assert.equal(entry[key].all,matching[0][key].median)
  }
  tests.sensitivityChecks=sensitivity.rows.length
  assert.equal(sensitivity.probes.length,6)
  for(const p of sensitivity.probes){
    assert.equal(p.inputs.length,10)
    assert.equal(p.dispatch.n,10)
    assert.equal(p.render.n,10)
  }
  const actions=read('bench/shop-paths')
  const shop=await import('./shop-paths.mjs')
  assert.deepEqual(actions,shop.replay())
  assert.equal(actions.run,performance.suites.shop.run)
  assert.equal(actions.framework,identity.framework.sha256)
  assert.equal(actions.executable,targets[local].files['record-shop'].sha256)
  assert.equal(actions.requests,performance.suites.shop.requests)
  assert.equal(shop.render(actions),readFileSync(source('standalone/bench/SHOP.md'),'utf8'))
  tests.shopActions={combinations:actions.rows.length,requests:actions.requests,sequences:actions.sequences}
  for(const job of ['primary','tuned','control']){
    const perEngine=sensitivity.memory.filter(t=>t.job===job)
    assert.equal(perEngine.length,job==='primary'?3:4)
    for(const row of perEngine){
      const rounds=performance.suites[job].rounds
      assert.equal(row.traces.length,rounds)
      assert.equal(row.delta.n,rounds)
      assert.equal((row.early?.n??0)+(row.late?.n??0),rounds)
    }
  }
  const inputs=read('bench/pack-graph-01/run'),profile=read('bench/pack-profile-01/profile')
  const edits=read('bench/refresh-graph-01/run')
  assert(inputs.status==='checked' && profile.passed && edits.passed)
  for(const row of [inputs,profile])assert.equal(row.installed.archive,identity.framework.sha256)
  assert.equal(edits.packages.release.archive,identity.framework.sha256)
  for(const graph of [edits.packages.release.browser,edits.packages.baseline.browser,inputs.artifacts.standalone.browser])
    assert.deepEqual(graph,performance.executables.primary.browser)
  assert.equal(inputs.artifacts.standalone.executable.sha256,performance.executables.primary.sha256)
  assert.equal(profile.binary,performance.executables.primary.sha256)
  const dashboard=read('dashboard-vessel-01')
  assert(dashboard.passed && dashboard.selectors>0)
  assert.equal(dashboard.source,digest(source('standalone/tools/check-report.mjs')))
  assert.equal(dashboard.html,digest(source('standalone/bench/results.html')))
  assert.equal(dashboard.data,receipt['bench/results.json'])
  assert.deepEqual(dashboard.problems,[])
  assert.deepEqual(dashboard.views,[1360,390,320].flatMap(width=>['http','cold','build','dev','engine','size','soak'].map(tab=>({tab,width,issues:0}))))
  tests.offlineReport={views:dashboard.views.length,selectors:dashboard.selectors}
  const losses=read('bench/expired-control')
  const {summarize}=await import('./expired-control.mjs')
  assert.deepEqual(losses,summarize())
  tests.excludedControls=losses.attempts.map(a=>({label:a.label,requests:a.requests,rejected:a.rejected}))
  const replica=read('bench/replication')
  const {compare}=await import('./replication.mjs')
  assert.deepEqual(replica,compare())
  const [initial,repeat]=replica.trials
  assert.equal(initial.raw,performance.suites.primary.run)
  assert.equal(replica.app,performance.executables.primary.sha256)
  assert.equal(replica.framework,identity.framework.sha256)
  tests.replication={label:repeat.label,raw:repeat.raw,host:repeat.host,...repeat.audit}
  const [shopInitial,shopRepeat]=replica.shop
  assert.equal(shopInitial.raw,performance.suites.shop.run)
  assert.deepEqual(shopInitial.busy,performance.suites.shop.busyPercent)
  assert.deepEqual(shopInitial.actions,actions.rows)
  tests.shopRepeat={label:shopRepeat.label,requests:shopRepeat.requests,raw:shopRepeat.raw}
  const [originalRefresh,repeatRefresh]=replica.refresh
  assert.equal(originalRefresh.raw,performance.suites.refresh.run)
  assert.equal(originalRefresh.edits,480)
  assert.equal(repeatRefresh.edits,480)
  tests.refreshRepeat={label:repeatRefresh.label,edits:repeatRefresh.edits,raw:repeatRefresh.raw}
  supplementary.push(...losses.attempts,repeat,shopRepeat,repeatRefresh)
  for(const [name,source,label] of [
    ['compilerProfile','probe','compiler-probe-01'],['startProfile','start','start-probe-01']
  ]){
    const {verify}=await import('../lab/compiler/'+source+'.mjs')
    const data=read('bench/'+label+'/run')
    assert.equal(data.label,label)
    tests[name]=verify(data)
    supplementary.push({started:data.started,ended:data.finished})
  }
  const times=[...Object.values(performance.suites),original,...supplementary].sort((a,b)=>a.started.localeCompare(b.started))
  for(let i=1;i<times.length;i++)assert(times[i-1].ended<=times[i].started,'Overlapping tests at '+times[i].started)
  const {verify:extraLinux}=await import('../container/regression.mjs')
  const {verify:checkDeveloper}=await import('../container/developer.mjs')
  tests.linuxX64Developer=checkDeveloper(read('developer-x64-01'))
  tests.additionalLinux={}
  for(const target of ['linux-arm64','linux-x64']){
    const label='regress-'+target+(target==='linux-x64'?'-02':'-01'),row=read(label)
    assert.equal(row.label,label)
    assert.equal(row.target,target)
    tests.additionalLinux[target]={label,...extraLinux(row)}
  }
  const {verifyHosts}=await import('../lab/hosts/verified.mjs')
  tests.hostExperiment=verifyHosts({read,receipt,performance,extra:supplementary},{
    mac:{apple:'lab-apple-02',v8:'lab-v8-01','v8-batch':'lab-v8-batch-01'},
    linux:{'linux-arm64':'lab-linux-arm64-01','linux-x64':'lab-linux-x64-01'},
    dashboard:'lab-page-02'
  })
}
for(const [target,name] of [['darwin-arm64','mac'],['linux-arm64','linux']]){
  const text=readFileSync(join(evidence,'sanitizer',name+'-final.txt'),'utf8')
  assert(text.includes(targets[target].files.stress.sha256) && text.includes('Passed 24 start/stop cycles'))
  const server=build.builds.find(r=>r.name==='stress'&&r.target===target).payloadChecks.serverSha256
  assert(text.includes(server) && text.includes('60 VM lifetimes, 1848 submitted requests including 768 explicit cancellations and 72 application errors.'))
}
const payload={release:'final',buildStarted:build.started,buildFinished:build.ended,verificationFinished:verification.finished,
  identity,targets,tests,assets,crossArchitectureRelocation:'passed',previousRelease:'passed',originalArchiveGuardOnModifiedTree:'failed as expected',
  releaseBenchmarks:withBench?'passed':'unrun',earlierAttempts:'before-rename, before-portable, before-budget, before-watcher, before-cli and PROGRESS.md',
  evidence:receipt}
const output=join(evidence,'checklist.json')
if(flags.includes('--check'))assert.deepEqual(json(output),payload)
else writeFileSync(output,JSON.stringify(payload,null,2)+'\n')
console.log('Checked release inputs, applications, evidence and reported gate states',tests,assets)
