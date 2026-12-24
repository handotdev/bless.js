// The finite production test normally runs into the 1.5 s CPU limit. Make
// a longer handler in a disposable app, pause only its child process, and
// require the independent 7 s elapsed ceiling before the 9 s app timer.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {loadavg,tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {digest,json,root} from '../../tests/support.mjs'
import {snapshot,prepareMeter} from '../../bench/system.mjs'
import {launch} from './service.mjs'

const label=process.argv[2]??String(Date.now())
assert.match(label,/^[a-z0-9-]+$/)
const file=join(root,'standalone/evidence/wall-window-'+label+'.json')
const packages=json(join(root,'standalone/artifacts/packages/manifest.json'))
const probe=join(root,'standalone/tests/stress/app/health/route.ts')
const result={started:new Date(),framework:packages.framework.sha256,generator:packages.generator.sha256,
  source:digest(import.meta.filename),probe:digest(probe),turns:[],passed:false}
writeFileSync(file,'',{flag:'wx'})
const dir=realpathSync(mkdtempSync(join(tmpdir(),'bless-wall-')))
const home=join(dir,'home'),app=join(dir,'deadline'),meter=join(dir,'meter')
const env={PATH:process.env.PATH,HOME:home,LANG:'en_US.UTF-8',npm_config_userconfig:'/dev/null',
  npm_config_cache:join(root,'.work/npm'),npm_config_update_notifier:'false',npm_config_audit:'false'}
let service
try{
  mkdirSync(home)
  prepareMeter(meter)
  execFileSync('npm',['run','create:standalone','--',app,'--offline'],{cwd:root,env,timeout:90000})
  assert.equal(digest(join(app,'vendor/blessjs.tgz')),result.framework)
  const original=readFileSync(probe,'utf8')
  assert.equal(original.split(' + 3500').length,2)
  const health=join(app,'app/health/route.ts')
  mkdirSync(join(app,'app/health'))
  writeFileSync(health,original.replace(' + 3500',' + 16000'),{flag:'wx'})
  result.variant=digest(health)
  execFileSync('npm',['run','build','--','--standalone'],{cwd:app,env,timeout:90000})
  const build=json(join(app,'.bless/build/standalone.json'))
  result.host=build.hostSha256
  const file=join(app,build.output)
  assert.equal(build.sha256,digest(file))
  result.sha256=build.sha256
  service=await launch(file,{cwd:dir})
  const healthy=async()=>{
    const r=await service.get('/health')
    assert.equal(r.status,200)
    assert((await r.json()).ok)
  }
  await healthy()
  const cpu=()=>{
    const reading=snapshot(service.pid,meter)
    assert.equal(reading.processes.length,1)
    return reading.cpuMs
  }
  for(let i=0;i<3;i++){
    const startCpu=cpu(),start=performance.now()
    const pending=service.get('/health?spin')
    // Establish that this request is actually executing before the pause.
    let used=0
    while(used<35 && performance.now()-start<1200) {
      await wait(25)
      used=cpu()-startCpu
    }
    assert(used>=35 && used<450,'Could not establish an active turn before pausing')
    const pause=performance.now()
    assert(service.child.kill('SIGSTOP'))
    try {await wait(6200)} finally {service.child.kill('SIGCONT')}
    const resume=performance.now()
    const response=await pending
    await response.text()
    const elapsed=performance.now()-start
    const consumed=cpu()-startCpu
    const row={elapsedMs:Math.round(elapsed),pauseMs:Math.round(resume-pause),
      prePauseCpuMs:Math.round(used),processCpuMs:Math.round(consumed),status:response.status,load:loadavg()[0]}
    result.turns.push(row)
    console.log(row)
    assert.equal(response.status,504,service.logs())
    assert(elapsed>=6990 && elapsed<8500,'Expected the turn ceiling before the application timer')
    assert(consumed<1450,'Cannot distinguish the elapsed limit from the CPU limit')
    await healthy()
    row.recovered=true
  }
  await service.stop()
  service=null
  result.passed=true
}finally{
  try{await service?.stop()}finally{
    result.finished=new Date()
    writeFileSync(file,JSON.stringify(result,null,2)+'\n')
    rmSync(dir,{force:true,recursive:true})
  }
}
