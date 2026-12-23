// Compare the same edit in the two successive packed distributions. Both
// sides use exact copies of the main fixture generator and Chrome stopwatch.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join,dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { root } from './fixture.mjs'
import { openBrowser } from './browser.mjs'
import { provenance, sha } from './system.mjs'
import { spread } from './report.mjs'
import { round } from './http.mjs'
import { json } from '../tests/support.mjs'

const [label='edit-pairs',action='audit']=process.argv.slice(2)
assert.match(label,/^[a-z0-9-]+$/)
const output=join(root,'evidence/bench',label)
const file=join(output,'run.json')
// The first comparison isolates the root input watcher. Fresh comparisons
// hold that watcher fixed and change only the CLI shutdown ordering.
const historical=label==='edit-pairs'
const revisions=historical?{previous:'d8df1fe',release:'8a0fb90'}:{previous:'8a0fb90',release:'dc53320'}
const middle=json('evidence/clean/before-interrupt.json')
const manifests=historical
  ? {previous:json('evidence/clean/distribution.json'),release:middle}
  : {previous:middle,release:json('artifacts/manifest.json')}
const engines=['blood','node']
const sides=Object.keys(manifests)
const code=['fixture.mjs','http.mjs','browser.mjs','system.mjs']
const sources=Object.fromEntries([...code,'edit-pairs.mjs','report.mjs','bless/tsconfig.json','bless/package.json']
  .map(path=>['bench/'+path,sha('bench/'+path)]))
if(historical) {
  assert.equal(action,'audit','Use a fresh label to compare the current packages')
  // SHA-256 of the collector at 3646fb1. The timing and fixture modules
  // continue to be checked directly against their current source files.
  sources['bench/edit-pairs.mjs']='a2ab5106d1a4f01c9b7ed7f6f963a377f05d6e47d7745115cc39dcbc2bac9567'
}
const reference=json('evidence/bench/'+(historical?'alpha-1-r2':'alpha-1-r3')+'/run.json')
const config={rounds:16,saves:5,pages:100}
const alternate=(list,n)=>n%2?[...list].reverse():list
function schedule(){
  const pairs=[]
  for(let i=0;i<config.rounds;i++) {
    // Reverse which package goes first within each engine. Independently
    // switch which engine starts the round every two rounds.
    for(const engine of alternate(engines,Math.floor(i/2)))
      for(const side of alternate(sides,i+engines.indexOf(engine))) pairs.push({i,engine,side})
  }
  return pairs
}
function audit(report){
  assert.deepEqual(report.config,config)
  assert.deepEqual(report.sources,sources)
  assert.deepEqual(report.revisions,revisions)
  assert.deepEqual(report.rows.map(({i,engine,side})=>({i,engine,side})),schedule())
  for(const side of sides){
    const meta=manifests[side],archive=report.packages[side]
    assert.equal(archive.framework,meta.framework.sha256)
    assert.equal(archive.generator,meta.generator.sha256)
    assert.deepEqual(archive.fixture,reference.fixtures.bless)
    assert.equal(archive.native,meta.native.find(p=>p.file==='bless-darwin-arm64').sha256)
    for(const name of ['react','react-dom','typescript']) assert.equal(archive[name],report.packages.release[name])
  }
  const shape=reference.dev.find(r=>r.engine==='blood').textAndStyle
  for(const row of report.rows){
    assert.deepEqual(row.textAndStyle,shape)
    assert.equal(row.editsMs.length,config.saves)
    assert.ok(row.editsMs.every(v=>Number.isFinite(v)&&v>0))
    assert.ok(row.log.includes('· '+row.engine))
    assert.equal(row.argv[row.argv.indexOf('--engine')+1],row.engine)
  }
  const summary=engines.map(engine=>{
    const get=side=>report.rows.filter(r=>r.engine===engine&&r.side===side)
    const left=get('previous'),right=get('release')
    const pooled=rows=>spread(rows.flatMap(row=>row.editsMs))
    const delta=left.map((row,i)=>round(spread(right[i].editsMs).median-spread(row.editsMs).median))
    const compiler=rows=>spread(rows.flatMap(r=>[...r.log.matchAll(/Updated in (\d+) ms/g)].map(m=>Number(m[1]))))
    return {engine,previous:pooled(left),release:pooled(right),pairedMs:spread(delta),lower:delta.filter(d=>d<0).length,
      rebuild:{previous:compiler(left),release:compiler(right)}}
  })
  for(const r of summary) console.log(r.engine, r.previous.median,'→',r.release.median,'ms · median paired difference',
    r.pairedMs.median,'ms ·',r.lower+'/'+config.rounds,'faster · compiler',r.rebuild.previous?.median,'→',r.rebuild.release?.median)
  return {saves:report.rows.length*config.saves,summary}
}
async function install(side,base,report){
  const meta=manifests[side]
  const dir=join(base,side)
  const temp=join(base,'install-'+side)
  mkdirSync(temp)
  const filename='artifacts/'+meta.generator.file
  const bytes=side==='release'?readFileSync(filename):execFileSync('git',['show',revisions[side]+':'+filename],{cwd:root,maxBuffer:2*1024*1024})
  const generator=join(temp,'create.tgz')
  writeFileSync(generator,bytes)
  assert.equal(sha(generator),meta.generator.sha256)
  const env={HOME:temp,PATH:[dirname(process.execPath),'/usr/bin','/bin','/usr/local/bin'].join(':'),
    npm_config_cache:join(root,'.work/npm'),npm_config_userconfig:'/dev/null',npm_config_offline:'true'}
  execFileSync('tar',['-xzf',generator],{cwd:temp,env})
  execFileSync(process.execPath,['package/bin/create-bless.mjs',dir,'--offline'],{cwd:temp,env,timeout:45000})
  const installed=join(dir,'node_modules/blessjs')
  assert.equal(realpathSync(installed),installed)
  assert.equal(sha(join(dir,'vendor/blessjs.tgz')),meta.framework.sha256)
  mkdirSync(join(dir,'packages'))
  // Reproduce the launch path expected by bench/system.mjs. The target is
  // this arm's own installation. Neither arm uses the checkout's framework.
  symlinkSync('../node_modules/blessjs',join(dir,'packages/blessjs'))
  assert.equal(realpathSync(join(dir,'packages/blessjs')),installed)
  const bench=join(dir,'bench')
  mkdirSync(join(bench,'bless'),{recursive:true})
  for(const name of [...code,'bless/package.json','bless/tsconfig.json']) copyFileSync('bench/'+name,join(bench,name))
  cpSync('bench/shared',join(bench,'shared'),{recursive:true})
  const fixture=await import(pathToFileURL(join(bench,'fixture.mjs')))
  const generated=fixture.generate('bless',config.pages)
  assert.deepEqual(generated,reference.fixtures.bless)
  const native=sha(join(installed,'bin/bless-darwin-arm64'))
  const version=name=>json(join(dir,'node_modules',name,'package.json')).version
  report.packages[side]={fixture:generated,generator:sha(generator),framework:sha(join(dir,'vendor/blessjs.tgz')),
    native,react:version('react'),'react-dom':version('react-dom'),typescript:version('typescript')}
  return import(pathToFileURL(join(bench,'browser.mjs')))
}
async function collect(){
  assert.equal(process.platform+'-'+process.arch,'darwin-arm64')
  assert.ok(!existsSync(output),'Choose an unused run label')
  mkdirSync(output,{recursive:true})
  const base=realpathSync(mkdtempSync(join(root,'.work/edit-trials-')))
  const report={started:new Date(),label,config,revisions,sources,host:provenance(engines),packages:{},rows:[],passed:false}
  const save=()=>writeFileSync(file,JSON.stringify(report,null,2)+'\n')
  let browser
  try {
    const drivers={}
    for(const side of sides) drivers[side]=await install(side,base,report)
    browser=await openBrowser()
    report.chrome=browser.version()
    save()
    for(const entry of schedule()){
      const row=await drivers[entry.side].devTrial(browser,entry.engine,config.saves)
      report.rows.push({...entry,...row})
      save()
      console.log(entry.i+1,entry.engine,entry.side,spread(row.editsMs).median)
    }
    report.audit=audit(report)
    report.passed=true
  } catch(error) {
    report.failure=error.message.replaceAll(base,'<room>').slice(0,640)
    throw error
  } finally {
    await browser?.close()
    report.finished=new Date()
    save()
    rmSync(base,{recursive:true,force:true})
  }
}
if(action==='collect') await collect()
else {
  assert.equal(action,'audit')
  const report=json(file)
  assert.ok(report.passed)
  assert.deepEqual(audit(report),report.audit)
}
