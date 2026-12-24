// Run the failure, compatibility and durability checks outside the app.
// Inputs are limited to the selected programs, public fixtures and drivers.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {chmodSync,rmSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {artifacts,copy,current,digest,evidence,json,label,make,print,root,save,sdkVersion,stamp,targets} from '../vessel/shared.mjs'

const host=process.platform+'-'+process.arch
const {values:opt}=parseArgs({options:{
  name:{type:'string'},build:{type:'string'},target:{type:'string'},rollouts:{type:'string'},
  cold:{type:'string'},crashes:{type:'string'},upgrade:{type:'boolean'},browser:{type:'boolean'},docker:{type:'boolean'}
}})
const target=opt.target??host
const docker=opt.docker||target!==host
const tag=label(opt.name??'check-'+Date.now())
const build=label(opt.build??'apps-'+tag)
const rollouts=Number(opt.rollouts??20)
const cold=Number(opt.cold??20)
const crashes=Number(opt.crashes??3)
const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
assert(targets.includes(target),'Unknown target')
assert(!docker||target.startsWith('linux-'),'The Apple binary needs macOS ARM64')
assert(!docker||!opt.browser,'Run the browser checks on your host')
for(const n of [cold,rollouts,crashes])assert(Number.isSafeInteger(n)&&n>0&&n<=10000,'Count must be between 1 and 10000')
const dir=make(join(root,'.work/p0/results',tag))
const mount=make(join(dir,'inputs'))
chmodSync(mount,0o755)
const source=join(root,'.work/p0',build)
const summary={version:sdkVersion,tag,build,target,host,started:stamp(),cases:[],sources:{},passed:false}
const log=(file,as=file)=>{
  summary.sources[file]=digest(join(root,file))
  copy(join(root,file),join(mount,as))
}
const plan=[
  ['capacity','stress'],['http','stress'],['faults','faults'],['packages-test','portable'],
  ['library-test','library'],['recovery','record-shop',String(crashes)],
  ['storage','record-shop','verify',String(rollouts)],
  ['db-client','record-shop',String(cold),'8','32','10']
]
const old='bin/alpha1'
if(opt.upgrade)plan.push(['upgrade','record-shop'])
if(opt.browser)plan.push(['browser','portable'])
try{
  if(!opt.build)execFileSync(process.execPath,['standalone/production/build-apps.mjs',build],{cwd:root,stdio:'inherit'})
  const receipt=json(join(source,'apps.json'))
  assert.equal(receipt.manifest,digest(join(current,'manifest.json')))
  assert.equal(receipt.version,sdkVersion)
  summary.manifest=receipt.manifest
  if(docker){
    summary.image=image
    summary.engine=execFileSync('docker',['version','--format','{{.Server.Os}}/{{.Server.Arch}}'],{encoding:'utf8'}).trim()
    summary.translated=summary.engine!==(target==='linux-x64'?'linux/amd64':'linux/arm64')
  }
  for(const app of new Set(plan.map(r=>r[1]))){
    const dest=copy(join(source,target,app),join(mount,'bin',app))
    assert.equal(digest(dest),receipt.apps[app].outputs[target].sha256)
    chmodSync(dest,0o555)
  }
  if(opt.upgrade){
    const frozen=json(join(artifacts,'release.json'))
    const proof=join(evidence,'releases',label(frozen.tag),'release.json')
    assert.equal(digest(proof),frozen.proof)
    const expected=json(proof).builds.find(b=>b.pass===1 && b.target===target && b.name==='record-shop')
    const previous=copy(join(artifacts,target,'record-shop'),join(mount,old))
    assert.equal(digest(previous),expected.sha256)
    chmodSync(previous,0o555)
  }
  log('standalone/tests/service.mjs')
  log('standalone/production/diagnostics.mjs')
  log('standalone/vessel/db-client.mjs','standalone/tests/db-client.mjs')
  for(const f of ['exercise.mjs','dependencies.json','public/drizzle-license.txt'])log('standalone/examples/reading-list/'+f)
  for(const [id,app,...params] of plan){
    const file='standalone/'+(id==='db-client'?'tests':'production')+'/'+id+'.mjs'
    if(id!=='db-client')log(file)
    const browser=opt.browser&&['browser','library-test'].includes(id)
    const args=[browser?join(root,file):file,...id==='upgrade'?[old]:[],'bin/'+app,...params]
    if(id==='library-test'&&browser)args.push('--browser')
    const row={id,app,started:stamp(),passed:false}
    summary.cases.push(row)
    console.log(target,id,app)
    const command=docker?['docker','run','--rm','--init','--pull=never','--network','none','--user','65532:65532',
      '--platform',target==='linux-x64'?'linux/amd64':'linux/arm64','--security-opt','no-new-privileges',
      '--cap-drop=ALL','--pids-limit','256','--memory','1g','--read-only','--tmpfs','/tmp:rw,nosuid,nodev,size=512m',
      '--mount','type=bind,src='+mount+',dst=/app,readonly','--workdir','/app',image,'node',...args]
      :[process.execPath,...args]
    const rounds={storage:rollouts,'db-client':cold,recovery:crashes}[id]??0
    const options={cwd:mount,stdio:['ignore','pipe','inherit'],encoding:'utf8',maxBuffer:32<<20,
      timeout:Math.max(360000,rounds*(summary.translated?15000:6000))}
    let stdout
    try{stdout=execFileSync(command[0],command.slice(1),options)}
    catch(error){
      if(error.stdout)save(join(dir,id+'.failed.txt'),error.stdout)
      throw error
    }
    const result=JSON.parse(stdout.trim().split('\n').at(-1))
    row.sha256=receipt.apps[app].outputs[target].sha256
    row.output=digest(save(join(dir,id+'.json'),print(result)))
    assert.equal(result.passed,true,id)
    assert.equal(result.sha256??result.current,row.sha256)
    if(id!=='browser')assert.equal(result.target,target)
    if(id==='db-client')assert.equal(result.trials.length,cold)
    if(id==='storage')assert.equal(result.rolling.length,rollouts)
    if(id==='recovery')assert.equal(result.cycles.length,crashes)
    if(id==='upgrade')assert.equal(result.prior,digest(join(mount,old)))
    assert.equal(digest(join(mount,'bin',app)),row.sha256)
    row.ended=stamp()
    row.passed=true
  }
  summary.passed=true
}finally{
  summary.ended=stamp()
  summary.driver=digest(import.meta.filename)
  save(join(dir,'results.json'),print(summary))
  rmSync(mount,{recursive:true,force:true})
}
console.log('Passed',summary.cases.length,'checks. Results in',dir)
