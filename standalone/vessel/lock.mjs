import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {chmodSync} from 'node:fs'
import {artifacts,root,area,evidence,here,label,make,copy,json,digest,stamp,save,print,targets} from './shared.mjs'
const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const base=tag=>join(evidence,'database',label(tag)+'.json')
const source=(target,diagnostic)=>diagnostic?join(area,'db-try',label(diagnostic),'shop'):join(artifacts,target,'record-shop')
const business=join(root,'standalone/tests/service.mjs'),test=join(here,'lock-client.mjs')
function study(tag,target,diagnostic){
  assert(targets.includes(target))
  const dir=make(join(area,'lock',label(tag)))
  chmodSync(dir,0o755)
  const exe=copy(source(target,diagnostic),join(dir,'shop'))
  const client=copy(test,join(dir,'client.mjs'))
  const service=copy(business,join(dir,'service.mjs'))
  const args=['client.mjs','./shop']
  const mac=target==='darwin-arm64'
  const cmd=mac?[process.execPath,...args]:['docker','run','--rm','--init','--pull=never','--network','none',
    '--user','65532:65532','--platform',target==='linux-arm64'?'linux/arm64':'linux/amd64',
    '--security-opt','no-new-privileges','--cap-drop=ALL','--pids-limit','128','--memory','768m',
    '--mount','type=bind,src='+dir+',dst=/app,readonly','--workdir','/app',image,'node',...args]
  const r={tag,target,diagnostic,started:stamp(),executable:digest(exe),driver:digest(import.meta.filename),
    client:digest(client),service:digest(service),command:cmd.map((x,i)=>mac&&!i?'node':x.replace(dir,'<input>'))}
  try{
    const output=execFileSync(cmd[0],cmd.slice(1),{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','inherit'],timeout:120000})
    r.result=JSON.parse(output)
    assert.equal(digest(exe),r.executable)
    r.passed=r.result.passed
  }catch(e){
    r.error=e.message.slice(0,600)
    throw e
  }finally{
    r.ended=stamp()
    save(base(tag),print(r))
  }
}
export function auditLock(tag){
  const r=json(base(tag))
  assert(r.tag===tag&&r.passed&&r.result.passed&&r.result.target===r.target)
  assert.equal(r.driver,digest(import.meta.filename))
  assert.equal(r.client,digest(test))
  assert.equal(r.service,digest(business))
  const expected=r.diagnostic?json(base(r.diagnostic)).executable:digest(source(r.target))
  assert.equal(r.executable,expected)
  assert.equal(r.result.sha256,expected)
  assert.deepEqual(r.result.cases.map(a=>a.workers),[1,8])
  for(const v of r.result.cases){
    assert.equal(v.svg,digest(join(root,'examples/shop/public/runout.svg')))
    assert.deepEqual(v.writes,[200,200])
    assert.deepEqual(v.counts,[2,2])
    assert.equal(v.restored,2)
    assert.deepEqual(v.paused.map(p=>p.expire),[false,true])
    assert(v.paused[0].heldMs>=185)
    assert(v.paused[1].rejected===500&&v.paused[1].timeoutMs>=1350&&v.paused[1].timeoutMs<6200)
    for(const p of v.paused)assert.equal(p.staticReplies,12)
  }
  return {tag,target:r.target,diagnostic:r.diagnostic,times:r.result.cases.map(v=>v.paused[1].timeoutMs),receipt:digest(base(tag))}
}
if(process.argv[1]===import.meta.filename){
  const [tag,target,diagnostic]=process.argv.slice(2)
  if(target!=='--check')study(tag,target,diagnostic)
  console.log(auditLock(tag))
}
