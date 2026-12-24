import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {label,root,path,here,area,targets,artifacts,evidence,stamp,make,digest,copy,save,print} from './shared.mjs'
import {location} from './release.mjs'
const [tag,build,target='darwin-arm64',mode='smoke',count='2']=process.argv.slice(2)
const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const input=join(build==='local'?artifacts:location(build),target,'stress')
assert(targets.includes(target))
const tmp=make(join(area,'shutdown',label(tag)))
const app=copy(input,join(tmp,'test-app'))
const client=copy(join(here,'shutdown-client.mjs'),join(tmp,'client.mjs'))
const service=copy(join(root,'standalone/tests/service.mjs'),join(tmp,'service.mjs'))
const linux=target!=='darwin-arm64'
const args=linux?['run','--rm','--init','--pull=never','--network','none','--read-only','--platform',
  target==='linux-arm64'?'linux/arm64':'linux/amd64','--user','65532:65532',
  '--security-opt','no-new-privileges','--cap-drop=ALL','--mount','type=bind,src='+tmp+',dst=/app,readonly',
  '--workdir','/app',image,'node','client.mjs','./test-app',mode,count]:['client.mjs','./test-app',mode,count]
const r={tag,build,started:stamp(),target,mode,count:+count,executable:digest(input),driver:digest(import.meta.filename),
  client:digest(client),service:digest(service),args:args.map(a=>a.replace(tmp,'<input>'))}
try{
  const output=execFileSync(linux?'docker':process.execPath,args,{cwd:tmp,timeout:1200000,stdio:['ignore','pipe','inherit'],encoding:'utf8'})
  r.result=JSON.parse(output)
  assert.equal(r.result.sha256,r.executable)
  assert.equal(r.result.target,target)
  assert.equal(digest(app),r.executable)
  r.passed=r.result.passed
}finally{
  r.ended=stamp()
  save(join(evidence,'shutdown',tag+'.json'),print(r))
}
assert.equal(r.passed,true)
