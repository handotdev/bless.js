// Run the repo's real browser stopwatch against the original, locally
// modified source and the installed standalone-capable distribution.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,symlinkSync,copyFileSync,cpSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {loadavg} from 'node:os'
import {openBrowser} from '../../bench/browser.mjs'
import {spread} from '../../bench/report.mjs'
import {round} from '../../bench/http.mjs'
import {root,json,digest} from '../../tests/support.mjs'
import {installRefresh} from './refresh-input.mjs'
import {machine,artifact} from './apps.mjs'

const [label,action='audit',count='12',saves='10']=process.argv.slice(2)
assert(label && /^[a-z0-9-]+$/.test(label))
const dir=join(root,'standalone/evidence/bench',label)
const file=join(dir,'run.json')
const engines=['blood','node'],sides=['baseline','release']
const order=(list,i)=>i%2?[...list].reverse():list
function* schedule(rounds) {
  for(let i=0;i<rounds;i++)for(const engine of order(engines,Math.floor(i/2)))
    for(const side of order(sides,i+engines.indexOf(engine)))yield {i,engine,side}
}
// Build only after the last developer timing. Both package versions use
// their own installed production compiler on the same restored 100 pages.
function production(base){
  const cwd=join(base,'bench/bless')
  const cli=join(base,'node_modules/blessjs/bin/bless.mjs')
  execFileSync(process.execPath,[cli,'build'],{cwd,timeout:120000,env:{
    PATH:process.env.PATH,HOME:join(base,'bench/.tmp/home'),LANG:'en_US.UTF-8',NODE_ENV:'production'
  }})
  return artifact(cwd,'bless').browser
}
function audit(run){
  const {rounds,edits,rows,packages}=run
  const before=packages.baseline,after=packages.release
  assert.equal(before.native,after.native)
  assert.deepEqual(before.fixture,after.fixture)
  if (run.graphCheck) {
    assert(before.browser.bytes>0 && before.browser.files>0)
    assert.deepEqual(before.browser,after.browser,'The production client graph changed')
  }
  assert.equal(before.archive,json(join(root,'artifacts/manifest.json')).framework.sha256)
  assert.equal(before.tracked,digest(join(root,'standalone/evidence/baseline/preserve.patch')))
  assert.equal(before.bootstrap,digest(join(root,'standalone/evidence/baseline/preserve-dev-deps.mjs')))
  assert.equal(after.archive,json(join(root,'standalone/artifacts/packages/manifest.json')).framework.sha256)
  assert.deepEqual(rows.map(({i,engine,side})=>({i,engine,side})),[...schedule(rounds)])
  for(const row of rows){
    assert.equal(row.editsMs.length,edits)
    assert(row.editsMs.every(ms=>Number.isFinite(ms)&&ms>0))
    assert.deepEqual(row.textAndStyle,rows[0].textAndStyle)
  }
  return engines.map(engine=>{
    const trials={}
    for(const side of sides){
      const group=rows.filter(r=>r.engine===engine && r.side===side)
      const values=group.flatMap(r=>r.editsMs).sort((a,b)=>a-b)
      trials[side]={
        n:values.length,editMs:spread(values),p95:values[Math.ceil(values.length*0.95)-1],
        byRun:group.map(r=>spread(r.editsMs).median),
        updates:group.map(r=>r.log.match(/Updated in /g)?.length??0),
        clickMs:spread(group.map(r=>r.interactiveMs))
      }
    }
    return {engine,...trials,pairedDeltaMs:spread(trials.release.byRun.map((ms,i)=>round(ms-trials.baseline.byRun[i])))}
  })
}
if(action==='audit'){
  const run=json(file)
  assert(run.passed)
  assert.deepEqual(audit(run),run.summary)
  console.log('Verified',run.rows.length,'browser trials')
} else {
  assert.equal(action,'collect')
  for(const value of [+count,+saves])assert(Number.isSafeInteger(value)&&value>=1&&value<=30)
  mkdirSync(dir)
  const run={started:new Date(),command:process.argv.slice(2),rounds:+count,edits:+saves,graphCheck:true,host:machine({engines}),
    packages:{},rows:[],passed:false}
  const save=()=>writeFileSync(file,JSON.stringify(run,null,2)+'\n')
  const work=mkdtempSync(join(root,'.work/refresh-'))
  let browser
  try {
    const drivers={}
    for(const side of sides){
      const base=join(work,side),bench=join(base,'bench')
      for(const d of ['node_modules','packages','bench/bless','bench/.tmp/home'])mkdirSync(join(base,d),{recursive:true})
      run.packages[side]=installRefresh(side,base)
      symlinkSync('../node_modules/blessjs',join(base,'packages/blessjs'))
      for(const path of ['system.mjs','fixture.mjs','browser.mjs','http.mjs','bless/tsconfig.json','bless/package.json'])
        copyFileSync(join(root,'bench',path),join(bench,path))
      cpSync(join(root,'bench/shared'),join(bench,'shared'),{recursive:true})
      const {generate}=await import(pathToFileURL(join(bench,'fixture.mjs')))
      run.packages[side].fixture=generate('bless',100)
      drivers[side]=await import(pathToFileURL(join(bench,'browser.mjs')))
    }
    browser=await openBrowser()
    run.chrome=browser.version()
    save()
    for(const trial of schedule(run.rounds)){
      const measured=await drivers[trial.side].devTrial(browser,trial.engine,run.edits)
      run.rows.push({...trial,...measured,averageLoad:loadavg()})
      save()
      console.log(trial.i+1,trial.engine,trial.side,spread(measured.editsMs).median)
    }
    for(const side of sides)run.packages[side].browser=production(join(work,side))
    run.summary=audit(run)
    run.passed=true
  } catch(error){
    run.failure=error.message.replaceAll(work,'<work>').slice(0,580)
    throw error
  } finally {
    await browser?.close()
    run.finished=new Date()
    save()
    rmSync(work,{recursive:true,force:true})
  }
}
