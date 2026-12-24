// Reconstruct the release checklist from artifacts and test results. The
// default never compiles, downloads, serves traffic, or overwrites evidence.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,rmSync} from 'node:fs'
import {artifacts,here,root,evidence,targets,version,engine,digest,files,json,print,save,replay} from './shared.mjs'
import {promoted,proof} from './release.mjs'
import {inspectPack,report} from './pack.mjs'
import {verifyHost,receipt} from './native.mjs'
import {verifyListener,proof as listener} from './listeners.mjs'
import {abi} from './abi.mjs'
import {auditIsolation} from './isolation.mjs'
import {checkDeveloper} from './development.mjs'
import {audit as suite} from './audit.mjs'
import {handover} from './handover.mjs'
import {auditLock} from './lock.mjs'
import {verify as database} from './db-study.mjs'
import {auditRenderer} from './render-check.mjs'
import {audit as dependencies} from './link-check.mjs'
import {audit as transport} from './wire-check.mjs'
import {score as unicode} from '../frameworks/text.mjs'

const product=join(artifacts,'packages')
const names={
  'darwin-arm64':{suffix:'mac',suite:'darwin-final-01',soaks:[['soak-mac-01',1],['soak-pool-01',8]]},
  'linux-arm64':{suffix:'arm',suite:'arm-final-02',soaks:[['soak-linux-arm-01',1],['soak-arm-pool-01',8]]},
  'linux-x64':{suffix:'x64',suite:'x64-final-01',soaks:[['soak-linux-x64-01',1]]}
}
const hashIn=(dir,f)=>digest(join(dir,f))
const program=f=>hashIn(here,f+'.mjs')
function checked(name,driver){
  const file=join(evidence,name+'.json'),r=json(file)
  assert(r.passed&&r.started<r.ended,file)
  if(driver)assert.equal(r.driver,program(driver))
  return {r,receipt:digest(file)}
}
function unpack(bundle,tmp){
  const path=join(product,bundle.name)
  const entries=execFileSync('tar',['-tzf',path],{encoding:'utf8'}).trim().split('\n')
  const names=Object.keys(bundle.members).sort()
  assert.deepEqual(entries.sort(),names.map(f=>'package/'+f))
  for(const f of names)assert(!f.startsWith('/')&&!f.split('/').some(s=>!s||s==='..'||s==='.'))
  const dir=mkdtempSync(join(tmp,'inspect-'))
  execFileSync('tar',['-xzf',path,'-C',dir])
  const src=join(dir,'package')
  assert.deepEqual(files(src),names)
  for(const f of names)assert.equal(hashIn(src,f),bundle.members[f],f)
  const meta=json(join(src,'package.json'))
  assert.equal(meta.name,bundle.id)
  assert.equal(meta.version,version)
  return src
}
function archives(release){
  const {pack}=release
  const inv=inspectPack(pack,product),log=json(report(pack))
  assert.equal(release.manifest,hashIn(product,'manifest.json'))
  assert.deepEqual(inv.platforms,targets)
  const tmp=mkdtempSync(join(tmpdir(),'vessel-check-'))
  const native={}
  try{
    const sdk=unpack(inv.framework,tmp)
    const creator=unpack(inv.generator,tmp)
    assert.equal(hashIn(creator,'runtime/vesseljs.tgz'),inv.framework.sha256)
    for(const target of targets){
      const runtime=join(sdk,'bin/standalone',target),bin=join(sdk,'bin/vessel-'+target)
      const hosts=[log.hosts,'release-02'],listeners=[log.listeners,'adapter-03']
      assert.notEqual(hosts[0],hosts[1])
      assert.notEqual(listeners[0],listeners[1])
      for(const name of hosts){
        const record=verifyHost(name,target,runtime)
        assert.equal(record.variant,'wired')
        assert.deepEqual(record.info,inv.hosts[target])
      }
      for(const name of listeners)verifyListener(name,target,bin)
      native[target]={host:inv.hosts[target].sha256,listener:inv.listeners[target],
        receipts:hosts.map(name=>digest(receipt(name,target))),
        adapters:listeners.map(name=>digest(listener(name,target)))}
    }
  }finally{rmSync(tmp,{recursive:true,force:true})}
  const {r,receipt:repack}=checked('repacks/repack-final-01','repack')
  assert.equal(r.from,'local')
  assert.equal(r.original,pack)
  assert.equal(r.initial,digest(report(pack)))
  assert.equal(r.repack,digest(report(r.run)))
  assert.deepEqual(r.match,Object.fromEntries(files(product).map(f=>[f,hashIn(product,f)])))
  replay(json(report(r.run)).source)
  return {manifest:log.manifest,initial:r.initial,repack,native}
}
function releaseMetadata(release){
  const dir=proof(release.tag)
  assert.deepEqual(json(join(dir,'abi.json')),abi())
  const explain={}
  for(const name of release.apps){
    const path=join(dir,name+'-explain.json'),r=json(path)
    assert.equal(r.observed,null)
    const x=r.build.executable
    const item=release.builds.find(b=>b.pass===1&&b.target===x.target&&b.name===name)
    assert.equal(x.sha256,item.sha256)
    assert.equal(x.js,engine)
    assert.deepEqual(x.sizes,item.sizes)
    assert.equal(x.bytes,item.bytes)
    explain[name]=digest(path)
  }
  return {tag:release.tag,version,archive:release.framework,generator:release.generator,
    builds:release.builds.length,pairs:release.apps.length*targets.length,sha256:release.checksums,
    release:hashIn(dir,'release.json'),abi:hashIn(dir,'abi.json'),explain}
}
function applicationTests(release){
  const fresh=checked('starter/installed-final-01/run','starter-check')
  const r=fresh.r
  assert.equal(r.run,release.pack)
  assert.equal(r.archive,release.framework)
  assert.equal(r.generator,release.generator)
  assert.equal(r.proof.length,10)
  assert.equal(r.proof[1].sha256,r.proof[3].sha256)
  assert.deepEqual(r.proof[2].sizes,[1360,390,320])
  assert.deepEqual(r.proof.filter(t=>t.engine).map(t=>t.engine),['blood','node','node','blood'])
  assert.match(r.proof[6].step,/preserved installed app on type error/)
  const download=checked('site/download-final-01','site-check')
  const site=download.r
  assert.equal(site.run,'local')
  assert.equal(site.part,'all')
  assert.equal(site.exe,hashIn(artifacts,'darwin-arm64/landing'))
  assert.equal(site.download,release.generator)
  assert.notEqual(site.starter,site.withSample)
  for(const x of [site.starter,site.withSample,site.sample])assert.match(x,/^[a-f0-9]{64}$/)
  assert.deepEqual(site.views.map(t=>t.width),[1360,1024,390,320])
  const gallery=join(evidence,'gallery',site.tag)
  for(const v of site.views){
    assert.deepEqual(v.docs,['/'])
    assert.deepEqual(v.links,['/docs'])
    assert.deepEqual(Object.keys(v.shots).sort(),['docs','hero','light'])
    for(const [key,sha] of Object.entries(v.shots))assert.equal(hashIn(gallery,key+'-'+v.width+'.png'),sha)
  }
  const screenshots=Object.fromEntries(files(gallery).map(f=>[f,hashIn(gallery,f)]))
  const link=dependencies('link-matrix-final-01')
  assert.equal(link.framework,release.framework)
  const render=auditRenderer('render-local-01')
  assert.equal(render.pack,'local')
  assert.equal(render.arm,'base')
  assert.equal(render.cases,26)
  const http=transport('stress-final-01')
  assert.equal(http.framework,release.framework)
  assert.equal(http.generator,release.generator)
  const wire=join(evidence,'wire',http.tag)
  for(const [f,n] of Object.entries({transport:8,cache:10,https:5})){
    const test=json(join(wire,f+'.json'))
    assert.equal(test.sha256,http.exe.sha256)
    assert.equal(test.cases.length,n)
    assert(test.cases.every(s=>typeof s==='string'&&s.length>0))
  }
  const encoding=unicode('text-final-01')
  const path=join(root,'standalone/evidence/bench',encoding.tag)
  assert.deepEqual(encoding,json(join(path,'summary.json')))
  assert.equal(encoding.pack,'local')
  assert.equal(json(join(path,'run.json')).input.archive,release.framework)
  return {fresh:fresh.receipt,download:download.receipt,screenshots,render,encoding:encoding.run,
    packages:hashIn(evidence,'compiler/'+link.tag+'/cases.json'),wire:Object.fromEntries(files(wire).map(f=>[f,hashIn(wire,f)]))}
}
function shutdown(target,suffix){
  const tag='drain-'+suffix+'-final-01'
  const {r,receipt}=checked('shutdown/'+tag,'shutdown')
  assert.equal(r.build,'local')
  assert.equal(r.target,target)
  assert.equal(r.client,program('shutdown-client'))
  assert.equal(r.service,hashIn(root,'standalone/tests/service.mjs'))
  assert.equal(r.executable,hashIn(artifacts,target+'/stress'))
  assert.equal(r.result.sha256,r.executable)
  assert.equal(r.mode,'all')
  assert.equal(r.count,4)
  const order=['ready-1','ready-8','pending-1','pending-8','normal-8','idle-8']
  const trials=r.result.trials
  assert.equal(trials.length,order.length*r.count)
  let replies=0
  for(const [i,t] of trials.entries()){
    assert.equal(t.round,Math.floor(i/order.length))
    assert.equal(t.type+'-'+t.workers,order[i%order.length])
    assert(t.passed&&t.exit.code===0&&t.exit.signal===null)
    assert.equal(t.responses.length,12)
    if(t.type==='idle'){
      assert(t.duration<1800&&t.responses.every(s=>s.bytes===0))
    }else{
      assert(t.responses.every(s=>s.ok))
      assert.equal(new Set(t.responses.map(s=>s.id)).size,12)
      replies+=t.responses.length
    }
  }
  return {tag,receipt,trials:trials.length,replies}
}
function concurrency(release){
  const dir=join(evidence,'verify','arm-final-01')
  const first=json(join(dir,'cases.json'))
  assert.equal(first.build,release.tag)
  assert.equal(first.passed,false)
  assert.deepEqual(first.commands.filter(t=>!t.passed).map(t=>t.id),['regression'])
  assert.equal(first.artifacts['regression.json'],hashIn(dir,'regression.json'))
  const result=json(join(dir,'regression.json')).checks.find(c=>c.name==='parallel')
  assert(!result.passed&&result.log.includes('SQLite exec failed'))
  const expected=hashIn(artifacts,'linux-arm64/record-shop')
  assert.equal(result.sha256,expected)
  const redo=database('db-exact-01')
  const trial=json(join(evidence,'database/db-exact-01.json'))
  assert.equal(trial.executable,expected)
  assert.equal(trial.hosts,'original')
  assert(redo.rounds>=300&&redo.restored===9600&&redo.errors===0)
  const diagnostic=['db-observe-01','db-confirm-01','db-wide-01','db-contend-01'].map(tag=>{
    const r=json(join(evidence,'database',tag+'.json'))
    assert.equal(r.original,expected)
    assert.equal(r.payload,trial.payload)
    assert.equal(r.host,json(join(evidence,'database/dbhost-02-build.json')).sha256)
    return database(tag)
  })
  const held=auditLock('lock-observed-01')
  return {handover:handover('handover-mac-01'),initial:{failed:true,roundsBeforeFailure:result.result.rounds,driver:hashIn(dir,'cases.json'),
    evidence:first.artifacts['regression.json']},redo,diagnostic,held}
}
export function check({quick=false}={}){
  const release=promoted()
  const app=releaseMetadata(release)
  const packages=archives(release)
  console.log('Verified',app.pairs,'pairs of executable builds, native imports and both package archives')
  const browser=applicationTests(release)
  const stress=concurrency(release)
  const machines=[]
  for(const target of targets){
    const profile=names[target],{suffix}=profile
    const record=suite(profile.suite,{requireLocal:true,full:true,release})
    assert.equal(record.target,target)
    // The release has no diagnostic host. Keep the receipt JSON-stable.
    const {diagnostic,...lock}=auditLock('lock-'+suffix+'-final-01')
    assert.equal(diagnostic,undefined)
    assert.equal(lock.target,target)
    const row={target,record,lock,shutdown:shutdown(target,suffix)}
    if(target!=='darwin-arm64'){
      row.developer=checkDeveloper('developer-'+suffix+'-final-01')
      row.libraries=auditIsolation('os-'+suffix+'-final-01')
      for(const t of [row.developer,row.libraries])assert(t.target===target&&t.run==='local')
    }
    if(!quick)row.soaks=profile.soaks.map(([tag,workers])=>{
      const s=suite(tag,{requireLocal:true,release})
      assert(s.mode==='soak'&&s.target===target&&s.soak.workers===workers)
      assert(s.soak.seconds>=1800&&s.soak.count>70000)
      return s
    })
    machines.push(row)
    console.log('Verified',target,record.groups.length,'test groups,',row.shutdown.replies,'drained requests',
      quick?'(endurance excluded)':row.soaks.reduce((s,r)=>s+r.soak.count,0)+' mixed requests')
  }
  console.log('Earlier Linux arm64 failure retained. Exact repeat verified',stress.redo.verified,'requests across',stress.redo.rounds,'restarts.')
  return {app,packages,browser,stress,machines,drivers:Object.fromEntries(
    ['check','audit','soak-audit','db-study','abi','lock'].map(n=>[n,program(n)]))}
}
if(process.argv[1]===import.meta.filename){
  const flags=process.argv.slice(2)
  assert(flags.length===0||flags.length===1&&['--write','--quick'].includes(flags[0]),'Usage: check.mjs [--quick | --write]')
  const quick=flags.includes('--quick')
  const result=check({quick})
  if(quick)console.log('Quick review complete. Run without flags to check endurance and the archived checklist.')
  else{
    const path=join(evidence,'checklist.json')
    if(flags.includes('--write'))save(path,print(result))
    assert.deepEqual(result,json(path))
    console.log('Vessel',version,'evidence verified',digest(path))
  }
}
