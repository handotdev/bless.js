// Apply a small, temporary storage limit to a private Linux test instance.
// Only the test inputs are mounted and that mount is read-only.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {chmodSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {root,label,copy,digest,json,print} from '../vessel/shared.mjs'
import {evidence,releasePath} from './release.mjs'

const [build,target]=process.argv.slice(2)
assert(['linux-arm64','linux-x64'].includes(target),'Choose linux-arm64 or linux-x64')
const folder=join(root,'.work/p0',label(build))
const app='record-shop'
const binary=join(folder,target,app)
const expected=json(join(evidence,'apps.json')).apps[app].outputs[target].sha256
assert.equal(json(join(folder,'apps.json')).manifest,json(releasePath).manifest)
assert.equal(digest(binary),expected)
const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const arch=target==='linux-x64'?'amd64':'arm64'
const engine=execFileSync('docker',['version','--format','{{.Server.Os}}/{{.Server.Arch}}'],{encoding:'utf8'}).trim()
const input=mkdtempSync(join(tmpdir(),'vessel-volume-'))
const client='standalone/production/volume-client.mjs'
try{
  chmodSync(input,0o755)
  const exe=copy(binary,join(input,app))
  chmodSync(exe,0o555)
  const sources={}
  for(const f of [client,'standalone/production/diagnostics.mjs','standalone/tests/service.mjs']){
    const file=copy(join(root,f),join(input,f))
    chmodSync(file,0o444)
    sources[f]=digest(file)
  }
  const args=['run','--rm','--init','--pull=never','--network','none','--user','65532:65532',
    '--platform','linux/'+arch,'--cap-drop=ALL','--security-opt','no-new-privileges',
    '--memory','768m','--pids-limit','256','--read-only',
    '--tmpfs','/tmp:rw,nodev,nosuid,noexec,size=32m,mode=1777',
    '--tmpfs','/store:rw,nodev,nosuid,noexec,size=2m,mode=1777',
    '--mount','type=bind,src='+input+',dst=/app,readonly','--workdir','/app',image,'node',client]
  const result=JSON.parse(execFileSync('docker',args,{stdio:['ignore','pipe','inherit'],timeout:120000,encoding:'utf8'}))
  assert(result.passed && result.target===target)
  assert.equal(result.sha256,expected)
  assert.equal(digest(exe),expected)
  console.log(print({target,engine,translated:engine!=='linux/'+arch,image,driver:digest(import.meta.filename),sources,result}).trim())
}finally{
  rmSync(input,{recursive:true,force:true})
}
