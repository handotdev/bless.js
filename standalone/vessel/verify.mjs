// Run only compiled artifacts. Keep one trail per invocation, including
// unsuccessful trials. A smoke run never satisfies the release checklist.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {existsSync,writeFileSync,chmodSync} from 'node:fs'
import {artifacts,root,here,make,targets,evidence,label,json,copy,save,stamp,digest,files,print,path} from './shared.mjs'
import {location,proof,published} from './release.mjs'
import {report as receipt} from './pack.mjs'
import {directory,drivers} from './drivers.mjs'
import {apps} from './apps.mjs'

export const platform='darwin-arm64'
export const verifyDir=tag=>join(evidence,'verify',label(tag))
const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const ui=['starter','landing','crate','label-maker']
const stress=['cache','https','transport','lifecycle','budget']
const regression=['integrity','parallel','cache','transport','lifecycle','budget']
const shop='record-shop'
const defaultTest=['hello','greetings','shop','parallel',...ui,'integrity',...stress,'sandbox','pool']
const coreLinux=['hello','greetings','shop','pool','greetings-pool','tls','trace']
const allLinux=[...coreLinux,...ui,'regression']
export function groups(target,mode='all'){
  const mac=target===platform
  assert(targets.includes(target))
  const all=mac?defaultTest:allLinux
  if(mode==='all')return all
  if(mode==='core')return mac?defaultTest.filter(t=>!ui.includes(t)):coreLinux
  if(mode==='ui')return ui
  if(mode==='soak')return ['soak']
  const subset=mode.split(',')
  assert(new Set(subset).size===subset.length&&subset.every(t=>all.includes(t)),'Unknown suite '+mode)
  return subset
}
export function application(id){
  if(id==='hello')return 'dynamic-hello'
  if(id.startsWith('greetings'))return 'greetings-full'
  if(ui.includes(id))return id
  if(stress.includes(id)||id==='tls')return 'stress'
  return shop
}
export function testArgs({tag,target,exe,dir,id,workers,seconds}){
  const driver=name=>path(join(directory(tag),name+'.mjs'))
  const mac=target===platform
  const name=application(id)
  const file=path(join(exe,target,name))
  const out=path(join(dir,id+'.json'))
  const count=id==='pool'||id==='greetings-pool'?8:id==='tls'?4:id==='soak'?workers:1
  const pair=['--binary='+file,'--out='+out]
  if(!mac)return [driver('isolate'),'--target='+target,'--app='+name,...pair,'--workers='+count,
    ...id==='trace'?['--observe']:id==='soak'?['--soak='+seconds,'--quick']:[]]
  if(id==='soak')return [driver('soak'),...pair,'--workers='+workers,'--seconds='+seconds]
  if(id==='sandbox'||id==='pool')return [driver('mac'),...pair,'--workers='+count,...id==='pool'?['--quick']:[]]
  if(id==='hello'||id==='greetings')return [driver('browser'),...id==='hello'?['--hello']:[],...pair]
  if(id==='shop'||stress.includes(id))return [driver(id),...pair]
  if(ui.includes(id))return ['standalone/vessel/ui.mjs','--app='+id,...pair]
  assert(['parallel','integrity'].includes(id))
  return [driver(id),file,out]
}
function regress(tag,target,exe,out,row){
  // These are supplemental Node-driven controls in a disposable read-only
  // mount. Scratch images in the other trials contain no Node executable.
  const dir=directory(tag)
  const src=make(join(dir,'linux-tests'))
  chmodSync(src,0o755)
  for(const file of ['service','stress',...regression])
    copy(join(dir,file+'.mjs'),join(src,'standalone/tests',file+'.mjs'))
  copy(join(dir,'regression.mjs'),join(src,'standalone/container/regression.mjs'))
  copy(join(root,'tests/support.mjs'),join(src,'tests/support.mjs'))
  for(const name of [shop,'stress'])copy(join(exe,target,name),join(src,'standalone/artifacts/vessel',target,name))
  const platform=target==='linux-arm64'?'linux/arm64':'linux/amd64'
  const command=['run','--rm','--init','--pull=never','--platform',platform,'--network','none','--user','65532:65532',
    '--cap-drop=ALL','--security-opt','no-new-privileges','--pids-limit','128','--memory','768m',
    '--mount','type=bind,src='+src+',dst=/input,readonly','--workdir','/tmp',image,
    'node','/input/standalone/container/regression.mjs','--inside',target]
  row.command=['docker',...command.map(s=>s.replace(src,'<read-only-input>'))]
  const result=JSON.parse(execFileSync('docker',command,{cwd:root,timeout:1200000,encoding:'utf8',stdio:['ignore','pipe','inherit']}))
  save(out,print(result))
  assert.deepEqual(result.checks.map(c=>c.name),regression)
  assert.deepEqual(result.files,Object.fromEntries(files(src).map(f=>[f,digest(join(src,f))])))
  assert(result.checks.every(c=>c.passed&&c.code===0&&!c.signal))
}
export function run(tag,target=platform,mode='all',run='local',seconds=1830,workers=1){
  const local=run==='local'
  const build=local?published().tag:label(run)
  const exe=local?artifacts:location(run)
  const source=join(proof(build),'release.json')
  const release=json(source)
  assert(release.passed&&release.targets.includes(target))
  const hosts=json(receipt(release.pack)).hosts
  execute({tag,target,mode,run,seconds,workers,build,exe,source,hosts,release,destination:verifyDir(tag)})
}
export function execute({tag,target,mode,run,seconds,workers,build,exe,source,hosts,release,destination}){
  const tests=groups(target,mode)
  assert(Number.isInteger(workers)&&workers>0&&workers<=16)
  assert(Number.isInteger(seconds)&&seconds>=6&&seconds<=86400)
  const dir=make(destination)
  const data={tag,build,run,target,mode,seconds,workers,hosts,source:digest(source),
    started:stamp(),node:process.version,driver:digest(import.meta.filename),
    ...drivers(tag,hosts,true),tests,commands:[],files:{},passed:false}
  const outputs=join(dir,'cases.json')
  const persist=()=>writeFileSync(outputs,print(data))
  try{
    for(const app of apps){
      const row=release.builds.find(b=>b.pass===1&&b.name===app&&b.target===target)
      if(!row)continue
      const f=join(exe,target,app)
      assert.equal(digest(f),row.sha256,app)
      data.files[app]=row.sha256
    }
    if(target!==platform){
      data.docker=execFileSync('docker',['version','--format','{{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}'],{encoding:'utf8'}).trim()
    }
    for(const id of tests){
      const name=application(id),sha256=data.files[name]
      const out=join(dir,id+'.json')
      const row={id,name,sha256,started:stamp(),passed:false}
      data.commands.push(row)
      persist()
      console.log(stamp(),target,id,name,sha256)
      try{
        assert(sha256&&!existsSync(out))
        if(id==='regression')regress(tag,target,exe,out,row)
        else{
          const args=testArgs({tag,target,exe,dir,id,workers,seconds})
          row.command=['node',...args]
          persist()
          execFileSync(process.execPath,args,{cwd:root,stdio:'inherit',timeout:id==='soak'?(seconds+350)*1000:420000})
        }
        const r=json(out)
        const actual=r.sha256??r.binarySha256
        if(id!=='regression')assert.equal(actual,sha256,id+' binary')
        assert.equal(digest(join(exe,target,name)),sha256)
        if('passed' in r)assert.equal(r.passed,true)
        row.output=digest(out)
        row.passed=true
      }catch(e){
        row.failure=e.message.replaceAll(root,'<root>').slice(0,1000)
        console.error('Failed',id,row.failure)
      }finally{row.ended=stamp();persist()}
    }
    data.passed=data.commands.every(c=>c.passed)
    data.artifacts=Object.fromEntries(files(dir).filter(f=>f!=='cases.json').map(f=>[f,digest(join(dir,f))]))
  }finally{
    data.ended=stamp()
    persist()
  }
  const failed=data.commands.filter(c=>!c.passed).map(c=>c.id)
  assert.deepEqual(failed,[],'Failed '+failed.join(', ')+' in '+path(dir))
  console.log('Verified',target,tests.length,'groups in',path(dir))
}
if(import.meta.filename===process.argv[1]){
  const [tag='verify-'+Date.now(),target,mode,build,seconds,workers]=process.argv.slice(2)
  run(tag,target,mode,build,seconds?Number(seconds):undefined,workers?Number(workers):undefined)
}
