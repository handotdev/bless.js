// Run the existing Mac handover sequence on the shipped Linux executables.
// Reuse the distribution's isolated npm cache and exact project sources.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdtempSync,rmSync,existsSync,chmodSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {root,here,evidence,work,label,stamp,hash,text,json,copy,save,digest,print,recording,replay,replace} from '../../vessel/shared.mjs'
import {handover} from '../../vessel/handover.mjs'

const parent='handover-mac-01'
const past=join(evidence,'database',parent+'.json')
const developer=join(here,'development.mjs')
const client=join(here,'linux-client.mjs')
const helpers=join(root,'standalone/tests/helpers.mjs')
const script=join(here,'handover.mjs')
const out=(tag,target)=>join(evidence,'database',label(tag),target+'.json')
function part(file,from,until){
  const a=file.indexOf(from),b=file.indexOf(until,a+from.length)
  assert(a>=0&&b>a,from)
  return file.slice(a,b)
}
function program(){
  const c=text(client),h=text(script),p=text(helpers)
  // Only the installer and paths change. All requests, state checks, kill
  // points, cookie checks and integrity assertions are copied verbatim.
  return [
    part(c,'import assert',"const report=").replace('linux-client.mjs','recovery.mjs'),
    "import {DatabaseSync} from 'node:sqlite'",
    "import {chmodSync,mkdirSync,statSync} from 'node:fs'",
    part(p,'export const hash =','function fixtureDigest('),
    part(p,'export function publicOnly','export function assertResponse'),
    part(h,'const steps=[','const output='),
    "const stamp=()=>new Date().toISOString()",
    "const area=home,cwd=join(area,'empty')",
    'mkdirSync(cwd)',
    part(h,'  const db=join(area,','  const env=packageEnv'),
    part(h,'  const users=Array.from','  try{\n    const {app}=install'),
    "const name='record-shop'",
    part(c,"cpSync('/input/cache'","const cli=app=>"),
    part(c,'  const app=join(home,name)','  for(const platform of'),
    "const exe=join(home,'Only one file – 音')",
    "cpSync('/input/record-shop',exe)",
    'chmodSync(exe,0o555)',
    'const r={started:stamp(),node:process.version,target,uid:process.getuid(),generator:digest(g),',
    '  sdk,lock:locked,binary:digest(exe),tests:[],passed:false}',
    "const bin=join(app,'node_modules/vesseljs/bin/vessel.mjs')",
    "assert(run(app,'npm','run','build').includes('Vessel'))",
    'assert.equal(digest(lock),locked)',
    part(h,'    assert(!existsSync(db))','  }finally{\n    r.ended=stamp()').replace('console.log(engine,action','console.error(engine,action'),
    'r.ended=stamp()',
    'console.log(JSON.stringify(r))',''
  ].join('\n')
}
async function environment(){
  const scratch=mkdtempSync(join(tmpdir(),'vessel-recovery-'))
  try{
    const base=pathToFileURL(developer)
    const code=text(developer).replace(/from '([.][^']+)'/g,(_,f)=>"from '"+new URL(f,base).href+"'")
      .replaceAll('import.meta.filename',JSON.stringify(developer))+
      '\nexport {inputs,prepare,image,command}\n'
    return await import(pathToFileURL(save(join(scratch,'inputs.mjs'),code)))
  }finally{rmSync(scratch,{recursive:true,force:true})}
}
function identity(env,data,target){
  const {source,log}=recording()
  const {release,bin,archive,blobs,shop,ref,platform}=data
  for(const f of [past,script,import.meta.filename,client,developer,helpers,
    join(root,'tests/support.mjs'),join(root,'standalone/tests/service.mjs')])log(f)
  const generated=program()
  const shipped=join(bin,target,'record-shop')
  const command=input=>{
    const args=env.command(platform,input)
    assert.equal(args.at(-1),'/input/linux-client.mjs')
    args.splice(args.indexOf('--network'),0,'--read-only','--tmpfs','/tmp:rw,exec,nosuid,nodev,size=1610612736,mode=1777')
    args[args.length-1]='/input/recovery.mjs'
    return args
  }
  const short={source,generated:hash(generated),binary:digest(shipped),release:release.tag,
    generator:digest(archive),sdk:release.framework,ref,blobs,shop,image:env.image,platform,
    command:['docker',...command('<input>')]}
  return {short,command,generated,shipped}
}
function compare(d){
  const mac=json(past)
  handover(parent)
  const a=d.result
  assert(a.passed&&a.ended>a.started)
  assert.equal(a.uid,65532)
  assert.equal(a.target,d.target)
  assert.equal(a.node,'v22.18.0')
  assert.equal(a.generator,d.inputs.generator)
  assert.equal(a.generator,mac.generator)
  assert.equal(a.sdk,d.inputs.sdk)
  assert.equal(a.sdk,mac.framework)
  assert.equal(a.binary,d.inputs.binary)
  assert.match(a.lock,/^[a-f0-9]{64}$/)
  assert.equal(a.tests.length,mac.tests.length)
  let kills=0,reads=0,writes=0,time=a.started
  for(const [i,t] of a.tests.entries()){
    const v=mac.tests[i]
    assert(t.started>=time&&t.ended>t.started)
    time=t.ended
    for(const field of ['engine','action','workers','abrupt','signal','reads','writes','guests','before','after']){
      assert.deepEqual(t[field],v[field],i+' '+field)
    }
    if(t.abrupt){
      assert.equal(t.signal,'SIGKILL')
      assert(t.walBytes>32)
      kills++
    }
    reads+=t.reads
    writes+=t.writes
  }
  assert(a.ended>=time)
  assert.deepEqual(a.database,mac.database)
  assert.deepEqual([kills,reads,writes],[2,792,336])
  assert.equal(d.translated,!d.docker.endsWith(d.inputs.platform))
  return {kills,reads,writes,...a.database}
}
async function run(tag,target,env,data,issue){
  const destination=out(tag,target)
  assert(!existsSync(destination))
  const scratch=mkdtempSync(join(work,'recover-adapter-'))
  const record={tag,target,started:stamp(),inputs:issue.short,passed:false}
  try{
    await env.prepare(scratch,data,false)
    chmodSync(scratch,0o755)
    save(join(scratch,'recovery.mjs'),issue.generated)
    chmodSync(copy(issue.shipped,join(scratch,'record-shop')),0o555)
    record.docker=execFileSync('docker',['version','--format','{{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}'],{encoding:'utf8'}).trim()
    record.translated=!record.docker.endsWith(data.platform)
    record.result=JSON.parse(execFileSync('docker',issue.command(scratch),{encoding:'utf8',timeout:480000,stdio:['ignore','pipe','inherit']}))
    compare(record)
    record.passed=true
  }catch(e){
    record.error=String(e.stack).replaceAll(scratch,'<input>').replaceAll(root,'<root>').slice(-1200)
    throw e
  }finally{
    record.ended=stamp()
    save(destination,print(record))
    rmSync(scratch,{recursive:true,force:true})
  }
}
async function main(tag,platform,mode){
  const env=await environment()
  assert(!mode||mode==='--check')
  for(const target of platform==='all'?['linux-arm64','linux-x64']:[platform]){
    assert(['linux-arm64','linux-x64'].includes(target))
    const data=env.inputs('local',target)
    const issue=identity(env,data,target)
    if(!mode)await run(label(tag),target,env,data,issue)
    const file=out(tag,target),r=json(file)
    assert(r.tag===tag&&r.target===target&&r.passed&&r.ended>r.started)
    assert.deepEqual(r.inputs,issue.short)
    replay(r.inputs.source)
    console.log(tag,target,compare(r),digest(file))
  }
}
if(import.meta.filename===process.argv[1]){
  const [tag,platform,mode]=process.argv.slice(2)
  if(tag==='--source')process.stdout.write(program())
  else await main(tag,platform,mode)
}
