// Reproduce startup contention. The comparison always executes the original
// shop. A diagnostic host may change, but the complete payload must match.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {chmodSync} from 'node:fs'
import {runtime,verifyHost} from './native.mjs'
import {assemble} from './executable.mjs'
import {extract} from '../frameworks/io.mjs'
import {artifacts,root,area,evidence,here,label,make,copy,json,digest,stamp,save,print,hash,targets} from './shared.mjs'
import {proof,published,location} from './release.mjs'

const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const base=tag=>join(evidence,'database',label(tag)+'.json')
function study(tag,hosts='original',target='linux-arm64',runs='100',workers='8',count='32',restart='0',from='local'){
  const dir=make(join(area,'db-try',label(tag)))
  chmodSync(dir,0o755)
  assert(targets.includes(target))
  for(const [v,min,max] of [[runs,1,2000],[workers,1,16],[count,1,256],[restart,0,2000]])
    assert(Number.isInteger(+v)&&+v>=min&&+v<=max)
  const release=from==='local'?published().tag:label(from)
  const prev=json(join(proof(release),target+'-record-shop.json'))
  const old=join(from==='local'?artifacts:location(from),target,'record-shop')
  assert.equal(digest(old),prev.sha256)
  const before=extract(old),exe=join(dir,'shop')
  const client=copy(join(here,'db-client.mjs'),join(dir,'client.mjs'))
  const service=copy(join(root,'standalone/tests/service.mjs'),join(dir,'service.mjs'))
  let host=prev.hostSha256
  if(hosts==='original')copy(old,exe)
  else{
    const {info}=verifyHost(hosts,target)
    for(const k of ['shared','components','blood','js','sqlite','curl','mbedtls','version','target'])assert.deepEqual(prev[k],info[k],k)
    assemble(join(runtime(hosts,target),'vessel'),exe,before,target==='darwin-arm64',info)
    host=info.sha256
  }
  assert(extract(exe).data.equals(before.data))
  const args=['client.mjs','./shop',runs,workers,count,restart]
  const mac=target==='darwin-arm64'
  const cmd=mac?[process.execPath,...args]:['docker','run','--rm','--init','--pull=never','--network','none',
    '--user','65532:65532','--platform',target==='linux-arm64'?'linux/arm64':'linux/amd64',
    '--security-opt','no-new-privileges','--cap-drop=ALL','--pids-limit','128','--memory','768m',
    '--mount','type=bind,src='+dir+',dst=/app,readonly','--workdir','/app',image,'node',...args]
  const r={tag,hosts,target,release,host,started:stamp(),executable:digest(exe),original:prev.sha256,payload:hash(before.data),
    driver:digest(import.meta.filename),client:digest(client),service:digest(service),
    rounds:+runs,workers:+workers,count:+count,restart:+restart,command:cmd.map((x,i)=>mac&&!i?'node':x.replace(dir,'<input>'))}
  try{
    const output=execFileSync(cmd[0],cmd.slice(1),{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','inherit'],maxBuffer:32<<20,timeout:3600000})
    r.result=JSON.parse(output)
    assert.equal(r.result.target,target)
    assert.equal(r.result.sha256,r.executable)
    assert.equal(digest(exe),r.executable)
    r.passed=r.result.passed
  }finally{
    r.ended=stamp()
    save(base(tag),print(r))
  }
}
export function verify(tag,required=true){
  const r=json(base(tag))
  assert.equal(r.tag,tag)
  assert.equal(r.driver,digest(import.meta.filename))
  assert.equal(r.client,digest(join(here,'db-client.mjs')))
  assert.equal(r.service,digest(join(root,'standalone/tests/service.mjs')))
  assert.equal(r.result.sha256,r.executable)
  const prev=json(join(proof(r.release),r.target+'-record-shop.json'))
  assert.equal(prev.sha256,r.original)
  if(r.hosts==='original'){
    assert.equal(r.executable,r.original)
    assert.equal(r.host,prev.hostSha256)
  }
  assert.equal(r.result.trials.length,r.rounds)
  let errors=0,verified=0,restored=0,failures=0,wal=0
  for(const [i,t] of r.result.trials.entries()){
    assert.equal(t.index,i)
    if(t.files.length>1)wal++
    errors+=t.failures.length
    failures+=+!t.passed
    verified+=t.posts+t.reads+t.restored
    restored+=t.restored
    if(t.passed){
      assert.deepEqual([t.posts,t.reads,t.picks,t.sessions],[r.count,r.count,r.count,r.count])
      assert.equal(t.restored,r.restart&&i%r.restart===0?r.count:0)
      assert.equal(t.failures.length,0)
    }
  }
  assert.equal(r.passed,failures===0)
  const result={tag,rounds:r.rounds,workers:r.workers,verified,restored,errors,failures,wal,receipt:digest(base(tag))}
  if(required)assert.equal(r.passed,true,JSON.stringify(result))
  return result
}
if(process.argv[1]===import.meta.filename){
  const [tag,host,...options]=process.argv.slice(2)
  if(host!=='--check')study(tag,host,...options)
  console.log(verify(tag))
}
