// Supplemental regression coverage. Node runs the original test drivers
// here. Only the separate scratch-image runs count for one-file isolation.
import assert from 'node:assert/strict'
import {spawnSync,execFileSync} from 'node:child_process'
import {chmodSync,copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir,release} from 'node:os'
import {join,dirname,resolve} from 'node:path'
import {createHash} from 'node:crypto'

const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const jobs=['integrity','parallel','cache','transport','lifecycle','budget']
const app=name=>['integrity','parallel'].includes(name)?'record-shop':'stress'
const templates=['standalone/container/regression.mjs','tests/support.mjs',
  ...['service','stress',...jobs].map(t=>'standalone/tests/'+t+'.mjs')]
const hash=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
const read=f=>JSON.parse(readFileSync(f,'utf8'))
const now=()=>new Date().toISOString()
const base=resolve(import.meta.dirname,'../..')
function checkFiles(target){
  const paths=templates.concat(['record-shop','stress'].map(a=>'standalone/artifacts/final/'+target+'/'+a))
  return Object.fromEntries(paths.map(f=>[f,hash(join(base,f))]))
}
function copy(root,name,dest){
  mkdirSync(dirname(join(dest,name)),{recursive:true})
  copyFileSync(join(root,name),join(dest,name))
}
function inside(target){
  assert.equal(process.platform+'-'+process.arch,target)
  const files=checkFiles(target)
  const dir=mkdtempSync(join(tmpdir(),'bless-ci-'))
  for(const name of templates)copy(base,name,dir)
  const checks=[]
  for(const name of jobs){
    const file='standalone/artifacts/final/'+target+'/'+app(name)
    const path=join(base,file)
    const output=name+'.json'
    const args=['standalone/tests/'+name+'.mjs',...app(name)==='record-shop'?[path,output]:
      ['--binary='+path,'--out='+output]]
    const row={name,started:now(),file,sha256:hash(path),args}
    const test=spawnSync(process.execPath,args,{cwd:dir,timeout:180000,encoding:'utf8',
      env:{LANG:'C.UTF-8',PATH:'/usr/local/bin:/usr/bin:/bin',HOME:dir},maxBuffer:1048576})
    row.code=test.status
    row.signal=test.signal
    row.log=[test.stdout,test.stderr,test.error?.message].filter(Boolean).join('\n').replaceAll(dir,'.').trim().slice(-4000)
    if(existsSync(join(dir,output)))row.result=read(join(dir,output))
    row.passed=!!(test.status===0&&row.result&&row.result.sha256===row.sha256)
    row.finished=now()
    process.stderr.write(name+' '+(row.passed?'passed':'failed')+'\n')
    if(!row.passed)process.stderr.write(row.log.slice(-900)+'\n')
    assert.equal(hash(path),files[file])
    checks.push(row)
  }
  process.stdout.write(JSON.stringify({files,checks,node:process.version,kernel:release(),target}))
}
function platform(target){
  assert(['linux-arm64','linux-x64'].includes(target))
  return target==='linux-arm64'?'linux/arm64':'linux/amd64'
}
function run(target,label){
  const arch=platform(target)
  assert.match(label,/^[a-z0-9-]+$/)
  const path=join(base,'standalone/evidence',label+'.json')
  writeFileSync(path,'',{flag:'wx'})
  const input=mkdtempSync(join(base,'.work/standalone/regress-'))
  const report={started:now(),label,image,target,platform:arch,passed:false}
  try{
    for(const file of Object.keys(checkFiles(target)))copy(base,file,input)
    // The different test UID must be able to traverse this disposable
    // copy. Its bind mount stays read-only.
    chmodSync(input,0o755)
    report.docker=execFileSync('docker',['version','--format','{{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}'],{encoding:'utf8'}).trim()
    const args=['run','--rm','--init','--pull=never','--platform',arch,'--network','none','--user','65532:65532',
      '--cap-drop=ALL','--security-opt','no-new-privileges','--pids-limit','128','--memory','768m',
      '--mount','type=bind,src='+input+',dst=/input,readonly','--workdir','/tmp',image,
      'node','/input/standalone/container/regression.mjs','--inside',target]
    report.command=args.map(s=>s.replace(input,'<test-input>'))
    const p=spawnSync('docker',args,{stdio:['ignore','pipe','inherit'],timeout:1200000,encoding:'utf8'})
    assert.ifError(p.error)
    assert.equal(p.status,0)
    report.run=JSON.parse(p.stdout)
    assert.deepEqual(report.run.files,checkFiles(target))
    report.passed=report.run.checks.every(r=>r.passed)
  }finally{
    report.finished=now()
    writeFileSync(path,JSON.stringify(report,null,2)+'\n')
    if(report.passed)rmSync(input,{recursive:true,force:true})
    else console.error('Preserved input',input)
  }
  assert(report.passed,'See '+path)
  verify(report)
}
export function verify(r){
  assert(r.passed && r.finished>r.started)
  assert.equal(r.platform,platform(r.target))
  assert.equal(r.image,image)
  assert.equal(r.run.target,r.target)
  assert.equal(r.run.node,'v22.18.0')
  assert.deepEqual(r.run.files,checkFiles(r.target))
  assert.deepEqual(r.run.checks.map(t=>t.name),jobs)
  const refs=join(base,'standalone/evidence/verify-final')
  let cursor=r.started
  for(const t of r.run.checks){
    const info=t.result
    assert(t.passed && t.code===0 && t.signal===null)
    const file='standalone/artifacts/final/'+r.target+'/'+app(t.name)
    assert.equal(t.file,file)
    assert.equal(t.sha256,r.run.files[file])
    assert.equal(info.sha256,t.sha256)
    assert(t.started>=cursor && t.finished>t.started && t.finished<=r.finished)
    cursor=t.finished
    if(t.name==='budget'){
      assert(info.passed && info.target===r.target)
      assert.deepEqual(info.turns.map(u=>u.status),[200,504])
      assert(info.turns[0].completedLoop && info.turns[0].ms>=3450)
      assert(info.turns[1].ms>=1400 && info.turns[1].ms<3000)
    }else if(t.name==='integrity'){
      assert(info.passed && info.platform+'-'+info.arch===r.target)
      assert.equal(Object.keys(info.cases).length,5)
      assert(Object.values(info.cases).every(v=>v.code===1 && v.diagnostic))
    }else if(t.name==='parallel'){
      assert(info.passed && info.platform+'-'+info.arch===r.target && info.workers===8)
      assert(info.rounds===20 && info.requests===1280)
    }else assert.deepEqual(info.cases,read(join(refs,t.name+'.json')).cases)
  }
  return {groups:jobs.length,parallelRequests:1280,kind:'Node-driven supplemental tests'}
}
if(import.meta.filename===process.argv[1]){
  const [mode,label]=process.argv.slice(2)
  if(mode==='--inside')inside(label)
  else if(mode==='--check'){
    assert.match(label,/^[a-z0-9-]+$/)
    console.log(verify(read(join(base,'standalone/evidence',label+'.json'))))
  }else run(mode,label)
}
