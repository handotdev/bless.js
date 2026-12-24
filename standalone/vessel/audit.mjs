// Replay a verification run without a server, Docker or a package cache.
// Validate driver inputs, exact target binaries and meaningful outputs.
// Use separate traces for Linux isolation and the Node-driven regressions.
import assert from 'node:assert/strict'
import {join,basename} from 'node:path'
import {root,artifacts,json,digest,files,targets,here} from './shared.mjs'
import {drivers} from './drivers.mjs'
import {testArgs,verifyDir,groups,platform,application} from './verify.mjs'
import {location,proof,published} from './release.mjs'
import {report as packReport} from './pack.mjs'
import {check as checkSoak} from './soak-audit.mjs'

const ui=['landing','label-maker','starter','crate']
const regress=['integrity','parallel','cache','transport','lifecycle','budget']
function browser(id,r,expected,local){
  assert(r.passed&&(id==='label-maker'?r.interaction?.chrome:r.chrome))
  if(ui.includes(id)){
    assert.equal(r.driver,digest(join(here,'ui.mjs')))
    assert.equal(r.app,id)
    assert(r.cases.length>=2)
    if(id==='label-maker')assert(r.http.rejected===9&&r.http.concurrent===16&&r.interaction.widths.length>=2)
    else assert.deepEqual(r.docs,[id==='crate'?'/crate':'/'])
    return
  }
  const which=id==='pool'||id==='shop'?'shop':id==='hello'?'hello':'greetings'
  assert.equal(r.driverSha256,expected[(which==='shop'?'shop':'browser')+'.mjs'])
  const count=local?{hello:4,greetings:12,shop:11}:{hello:3,greetings:5,shop:6}
  assert(r.checks.length>=count[which])
  assert.equal(r.engine,'standalone')
  if(which!=='shop')assert.equal(r.helloOnly,which==='hello')
}
function control(id,r){
  if(id==='integrity'){
    assert(r.passed)
    assert.deepEqual(Object.keys(r.cases),['version','checksum','dimensions','item','truncated'])
    for(const x of Object.values(r.cases))assert(x.code===1&&x.diagnostic.includes('Vessel standalone'))
  }else if(id==='budget'){
    assert(r.passed)
    assert.deepEqual(r.turns.map(t=>[t.paused,t.status,t.completedLoop]),[[true,200,true],[false,504,false]])
  }else if(id==='parallel'){
    assert(r.passed&&r.workers===8&&r.rounds>=20&&r.requests>=1280)
  }else{
    assert.equal(r.cases.length,{cache:10,https:5,lifecycle:8,transport:8}[id],id)
    assert(r.cases.every(x=>typeof x==='string'&&x.length>0))
  }
}
function supplemental(d,r){
  assert.equal(r.target,d.target)
  const src=d.materialized
  const tests={'standalone/container/regression.mjs':src['regression.mjs'],
    'tests/support.mjs':d.sources['tests/support.mjs']}
  for(const key of ['service','stress',...regress])
    tests['standalone/tests/'+key+'.mjs']=src[key+'.mjs']
  for(const name of ['stress','record-shop'])
    tests['standalone/artifacts/vessel/'+d.target+'/'+name]=d.files[name]
  assert.deepEqual(r.files,tests)
  assert.deepEqual(r.checks.map(c=>c.name),regress)
  for(const c of r.checks){
    assert.equal(c.sha256,d.files[application(c.name)])
    assert.equal(c.sha256,r.files[c.file])
    assert.equal(c.result.sha256,c.sha256)
    assert(c.passed&&c.code===0&&!c.signal)
    control(c.name,c.result)
  }
}
function mac(id,r){
  assert(r.controls.includes('fork and spawn denied'))
  assert.equal(r.workers,id==='pool'?8:1)
  assert.equal(r.runs.length,2)
  assert.notEqual(r.runs[0].name,r.runs[1].name)
  for(const run of r.runs){
    assert(run.requestsChecked>=400&&run.gracefulExit)
    assert.equal(run.linked.length,6)
    assert(run.linked.every(s=>s.startsWith('/usr/lib/')||s.startsWith('/System/Library/Frameworks/')))
    assert.deepEqual(run.observations.map(s=>s.phase),['startup','serving','after'])
    for(const obs of run.observations){
      assert.deepEqual(obs.live.processes.map(r=>r[0]),[run.pid])
      assert(obs.tcp.includes('127.0.0.1:'+run.port))
      assert(!obs.paths.some(s=>s.includes('node_modules')))
    }
    // The shop sets journal_mode=WAL. Multiple workers can close together
    // without a last writer removing the SQLite WAL and shared memory.
    // Both belong to the explicitly configured data directory. Check the
    // complete listing and require that the process actually opened them.
    const database='catalog.sqlite'
    const names=run.data.length===1?[database]:[database,database+'-shm',database+'-wal']
    assert.deepEqual(run.data,names)
    const opened=new Set(run.observations.flatMap(obs=>obs.paths))
    for(const name of names)assert(opened.has('<temp>/data/'+name),name)
  }
}
function linux(d,id,r,dir){
  const x64=d.target==='linux-x64',trace=id==='trace',shop=r.app==='record-shop'
  assert.equal(r.target,d.target)
  assert.equal(r.app,application(id))
  assert.equal(r.driverSha256,d.materialized['isolate.mjs'])
  assert.equal(r.platform,x64?'linux/amd64':'linux/arm64')
  assert.equal(r.emulation,!r.docker.endsWith(r.platform))
  assert.equal(r.workers,id==='tls'?4:id==='soak'?d.workers:id.includes('pool')?8:1)
  assert(r.freshRequest&&r.passed)
  assert.deepEqual(r.exit,{code:0,oom:false})
  const c=r.container
  assert(c.rootReadOnly&&c.user==='65532:65532'&&c.network==='none')
  assert.deepEqual(c.mounts,shop?['/data']:id==='tls'?['/data/ca.pem']:[])
  if(trace){
    assert.equal(c.path,'/strace')
    assert.equal(r.trace.connections.length,0)
    assert(r.trace.binds.some(s=>s.includes('sin_port=htons(8080)')))
    assert(r.trace.writes.every(s=>s.startsWith('/data/')))
    assert.equal(r.trace.exec.length,r.trace.samePidReentry?2:1)
    if(r.trace.samePidReentry)assert(x64&&r.emulation)
    assert(r.trace.exec.every(s=>s.includes('execve("/bin/renamed-app"')))
    return
  }
  const program='/bin/renamed-app'
  assert.equal(c.path,program)
  assert.equal(r.processes.length,1)
  const live=r.live
  assert.equal(live.cwd,'/elsewhere')
  assert.equal(live.exe,r.emulation&&x64?'/run/rosetta/rosetta':program)
  assert.equal(live.status.NoNewPrivs,'1')
  assert(/^0+$/.test(live.status.CapEff))
  for(const key of ['Uid','Gid'])assert.deepEqual(live.status[key].split(/\s+/),Array(4).fill('65532'))
  const libs=['libc.so.6','libm.so.6','libgcc_s.so.1','libz.so.1','libstdc++.so.6',
    x64?'ld-linux-x86-64.so.2':'ld-linux-aarch64.so.1']
  const base=['.dockerenv','dev/console','etc/hostname','etc/hosts','etc/mtab','etc/resolv.conf','bin/renamed-app']
  if(id==='tls')base.push('data/ca.pem')
  const linked=c.files.filter(s=>!base.includes(s))
  assert.deepEqual(linked.map(p=>basename(p)).sort(),libs.sort())
  for(const p of [...linked,'bin/renamed-app'])assert(live.mappings.includes('/'+p),p)
  const allowed=new Set([...linked.map(p=>'/'+p),program,live.exe,'/data/new/catalog.sqlite-shm'])
  for(const p of live.mappings)assert(allowed.has(p),p)
  if(shop){
    assert(r.restart)
    assert.deepEqual(r.restartExit,{code:0,oom:false})
    assert.deepEqual(r.restartContainer.files,c.files)
    for(const list of [r.dataFiles,r.restartFiles]){
      assert(list.includes('new/catalog.sqlite'))
      assert(list.every(p=>/^(new|new\/catalog[.]sqlite(?:-wal|-shm)?)$/.test(p)||id==='soak'&&p==='metrics.jsonl'))
    }
  }else assert.deepEqual(r.dataFiles,[])
  if(id==='tls'){
    assert(r.tls.wrongHostRejected&&r.tls.successfulPOSTs===16)
  }else if(id==='soak'){
    assert(r.quick&&r.soak==='soak.soak.json')
  }else{
    assert.equal(r.browser,id+'.browser.json')
    browser(id,json(join(dir,r.browser)),d.materialized,false)
  }
}

export function audit(tag,{requireLocal=false,full=false,release}={}){
  const dir=verifyDir(tag),file=join(dir,'cases.json')
  const d=json(file)
  const {target,run,hosts,workers,seconds}=d
  assert.equal(tag,d.tag)
  assert(targets.includes(target)&&d.passed)
  const local=run==='local'
  if(requireLocal)assert(local)
  assert.equal(d.build,local?published().tag:run)
  const exe=local?artifacts:location(run)
  const source=join(proof(d.build),'release.json')
  const build=release??json(source)
  assert.equal(d.source,digest(source))
  assert(build.passed&&build.tag===d.build&&build.targets.includes(target))
  assert.equal(hosts,json(packReport(build.pack)).hosts)
  assert.equal(d.driver,digest(join(here,'verify.mjs')))
  assert.deepEqual({sources:d.sources,materialized:d.materialized},drivers(tag,hosts))
  assert.deepEqual(d.tests,groups(target,d.mode))
  if(full)assert.deepEqual(d.tests,groups(target))
  assert.deepEqual(d.tests,d.commands.map(c=>c.id))
  const rows=build.builds.filter(b=>b.target===target&&b.pass===1)
  const expected=Object.fromEntries(rows.map(b=>[b.name,b.sha256]))
  assert.deepEqual(d.files,expected)
  for(const [app,sha] of Object.entries(expected))assert.equal(digest(join(exe,target,app)),sha)
  const outputs=files(dir).filter(f=>f!=='cases.json')
  assert.deepEqual(Object.fromEntries(outputs.map(f=>[f,digest(join(dir,f))])),d.artifacts)
  const result={tag,target,run,mode:d.mode,build:d.build,groups:d.tests,started:d.started,ended:d.ended,receipt:digest(file)}
  for(const c of d.commands){
    const {id,name,sha256,command}=c
    assert(c.passed&&!c.failure&&c.started>=d.started&&c.ended<=d.ended)
    assert.equal(name,application(id))
    assert.equal(sha256,expected[name])
    const out=id+'.json',r=json(join(dir,out))
    assert.equal(d.artifacts[out],c.output)
    if(id==='regression'){
      assert.equal(command[0],'docker')
      assert(command.includes('--network')&&command.includes('none')&&command.includes('65532:65532'))
      supplemental(d,r)
      continue
    }
    assert.deepEqual(command,['node',...testArgs({tag,target,exe,dir,id,workers,seconds})])
    assert.equal(r.sha256??r.binarySha256,sha256)
    if('passed' in r)assert(r.passed)
    if(target!==platform)linux(d,id,r,dir)
    else if(['pool','sandbox'].includes(id))mac(id,r)
    else if([...regress,'https'].includes(id))control(id,r)
    else if(id!=='soak')browser(id,r,d.materialized,true)
    if(id==='soak')result.soak=checkSoak(d,dir,exe)
  }
  return result
}
if(process.argv[1]===import.meta.filename)for(const tag of process.argv.slice(2)){
  const r=audit(tag)
  console.log('Verified',tag,r.target,r.groups.length,r.soak?.count??'',r.receipt)
}
