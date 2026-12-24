// Dedicated failure-testing image with isolated damaged copies. Evidence
// about file counts and normal startup comes only from isolate.mjs.
import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import {randomUUID,createHash} from 'node:crypto'
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {cases,malformed} from '../tests/integrity.mjs'
const [target,file,out]=process.argv.slice(2)
assert(['linux-arm64','linux-x64'].includes(target))
assert(!existsSync(out))
const root=resolve(import.meta.dirname,'../..')
const platform=target==='linux-x64'?'linux/amd64':'linux/arm64'
const home=mkdtempSync(join(root,'.work/negative-'))
const tag='bless-errors-'+randomUUID()
const hash=b=>createHash('sha256').update(b).digest('hex')
const sha256=hash(readFileSync(file))
const docker=(...args)=>execFileSync('docker',args,{timeout:45000,encoding:'utf8'}).trim()
const opts=['--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user','65532:65532']
const testClient='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const report={started:new Date(),target,platform,sha256,passed:false,checks:[]}
let id,built=false
function check(label,code,re,args=[],extra=[],exe='original',net='none') {
  const result=spawnSync('docker',['run','--platform',platform,...opts,'--network',net,'--rm',
    ...extra,tag,'/bin/'+exe,...args],{encoding:'utf8',timeout:25000})
  const text=result.stdout+result.stderr
  assert.ifError(result.error)
  assert.equal(result.status,code,text.slice(0,240))
  assert.match(text,re)
  assert(!text.includes('READY 8080'))
  report.checks.push({label,exit:result.status})
  return result.stdout
}
try {
  cpSync(join(root,'.work/standalone',target,'runtime'),join(home,'runtime'),{recursive:true})
  mkdirSync(join(home,'programs'))
  for (const kind of ['original',...Object.keys(cases)]) {
    const bytes=readFileSync(file)
    writeFileSync(join(home,'programs',kind),kind==='original'?bytes:malformed(bytes,kind),{mode:0o555})
  }
  writeFileSync(join(home,'Dockerfile'),'FROM scratch\nCOPY runtime/ /\nCOPY programs/ /bin/\nUSER 65532:65532\nENV PORT=8080 PATH=/absent\n')
  report.image=docker('build','--platform',platform,'--network=none','-q','-t',tag,home)
  built=true
  const facts=JSON.parse(check('inspect',0,/QuickJS-NG/,['--inspect']))
  assert.equal(facts.target,target)
  assert.equal(facts.name,'record-shop')
  report.licenseSha256=hash(check('licenses',0,/Permission is hereby granted/,['--licenses']))
  check('version',0,/Blood .*QuickJS-NG/,['--version'])
  check('help',0,/--port/,['--help'])
  check('invalid port',2,/65535/,['--port','65536'])
  check('invalid pool',2,/1 through 16/,['--workers','17'])
  check('invalid origin',1,/initialization|BLESS_ORIGIN/,[],['-e','BLESS_ORIGIN=https://shop.invalid/path'])
  for(const [kind,expected] of Object.entries(cases))check(kind,1,new RegExp(expected),[],[],kind)
  id=docker('run','--platform',platform,'-d',...opts,'--network','none','-e','BLESS_SHOP_DB=/catalog.sqlite',tag,'/bin/original')
  for(let n=0;!docker('logs',id).includes('READY 8080');n++) {
    if(n>50)throw Error('Service startup timed out')
    await wait(80)
  }
  check('port already in use',1,/port/,[],[],'original','container:'+id)
  docker('run','--rm','--pull=never',...opts,'--network','container:'+id,testClient,'node','--input-type=module','-e',String.raw`
    import assert from 'node:assert/strict'
    for (const [path,code] of [['/',500],['/runout.svg',200],['/api/records',200]]) {
      const r=await fetch('http://127.0.0.1:8080'+path)
      assert.equal(r.status,code)
      const body=await r.text()
      if (path==='/') assert.doesNotMatch(body,/catalog.sqlite|SQLITE|Error:|\.tsx/i)
      if (path==='/runout.svg') assert.match(body,/<svg/)
      if (path==='/api/records') assert.deepEqual(JSON.parse(body),{picks:[]})
    }
  `)
  const logs=spawnSync('docker',['logs',id],{encoding:'utf8'})
  assert.match(logs.stderr,/writable|data directory/)
  docker('stop','-t','5',id)
  assert.equal(docker('inspect','-f','{{.State.ExitCode}}',id),'0')
  assert.equal(docker('diff',id),'')
  assert.equal(hash(readFileSync(file)),sha256)
  report.checks.push({label:'read-only data directory, redacted 500 and static and API recovery',exit:0})
  report.passed=true
  console.log('Verified',target,report.checks.length,'startup, format and error cases')
} finally {
  if(id){ docker('stop','-t','5',id);docker('rm',id) }
  if(built)docker('image','rm',tag)
  rmSync(home,{recursive:true,force:true})
  writeFileSync(out,JSON.stringify({...report,ended:new Date()},null,2)+'\n',{flag:'wx'})
}
