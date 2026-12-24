// Bind the standalone website to the exact benchmark report, app inputs,
// downloaded starter and the public CLI output of two independent installs.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {chmodSync,existsSync,mkdtempSync,realpathSync,rmSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {artifacts,copy,digest,evidence,files,hash,json,label,make,print,recording,replay,
  root,save,stamp,targets,text} from '../../vessel/shared.mjs'
import {inputs} from '../../vessel/apps.mjs'
import {packageEnv} from '../../vessel/pack.mjs'
import {install} from './create.mjs'
import {exercise} from './browser.mjs'
import {readings} from './data.mjs'

const here=import.meta.dirname
const app='vessel-site'
const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const site=join(artifacts,'../website')
const folder=tag=>join(evidence,'site',label(tag))
const manifest=join(artifacts,'packages/manifest.json')
const service=join(root,'standalone/tests/service.mjs')
const widths=[1360,1024,920,768,390,320]
const sums=rows=>targets.map(t=>rows[t].sha+'  '+t+'/'+app+'\n').join('')
const executable=t=>join(site,t,app)

function guest(base,t,exe){
  const dir=make(join(base,t)),local=t==='darwin-arm64'
  chmodSync(dir,0o755)
  const file=copy(exe,join(dir,'Site demo'))
  chmodSync(file,0o555)
  copy(service,join(dir,'service.mjs'))
  copy(join(here,'guest.mjs'),join(dir,'guest.mjs'))
  const pkg=json(manifest).generator,data=readings()
  const cmd=local?[process.execPath,join(dir,'guest.mjs'),file]:
    ['docker','run','--rm','--pull=never','--init','--user','65532:65532','--read-only','--network','none',
      '--cap-drop=ALL','--security-opt=no-new-privileges','--pids-limit','128','--memory','768m',
      '--tmpfs','/tmp:rw,nosuid,nodev,noexec,size=32m,mode=1777','--platform',t==='linux-arm64'?'linux/arm64':'linux/amd64',
      '--mount','type=bind,src='+dir+',dst=/app,readonly','--workdir','/tmp',image,
      'node','/app/guest.mjs','/app/Site demo']
  cmd.push(digest(exe),pkg.name,pkg.sha256,data.report.sha256,hash(print(data)))
  const command=cmd.map(s=>s===process.execPath?'node':s.replaceAll(base,'<trial>'))
  const raw=execFileSync(cmd[0],cmd.slice(1),{cwd:make(join(base,'cwd-'+t)),timeout:100000,
    encoding:'utf8',stdio:['ignore','pipe','inherit']})
  return {...JSON.parse(raw),command}
}
async function build(tag,promote){
  assert(!existsSync(folder(tag)),'Pick a new label')
  if(promote)assert(!existsSync(site),'An existing website release cannot be replaced')
  const tmp=realpathSync(mkdtempSync(join(process.platform==='darwin'?'/private/tmp':tmpdir(),'vessel-site-')))
  const dest=make(folder(tag))
  const {source,log}=recording()
  const record={tag,started:stamp(),node:process.version,source,targets:{},promote,passed:false}
  try{
    for(const f of [import.meta.filename,service,manifest,...[
      'guest.mjs','browser.mjs','../../../bench/browser.mjs','../../../tests/support.mjs',
      '../../frameworks/server.mjs','../../vessel/pack.mjs','../../vessel/apps.mjs'
    ].map(n=>join(here,n))])log(f)
    const env=packageEnv(make(join(tmp,'home')))
    for(let pass=1;pass<=2;pass++){
      const dir=join(tmp,pass===1?'first project':'second Ω build',app)
      assert.equal(install(dir,{offline:true,log}),app)
      assert.throws(()=>install(dir,{offline:true}),/Existing paths/)
      const original=inputs(dir)
      if(pass===1)record.inputs=original
      else assert.deepEqual(original,record.inputs)
      for(const t of targets){
        execFileSync('npm',['run','build','--','--standalone','--target',t],
          {cwd:dir,env,timeout:240000,stdio:['ignore','pipe','inherit']})
        assert.deepEqual(files(join(dir,'dist')),[app])
        const exe=join(dir,'dist',app),meta=json(join(dir,'.vessel/build/standalone.json'))
        const sha=digest(exe),bytes=statSync(exe).size
        assert.equal(meta.sha256,sha)
        assert.equal(meta.bytes,bytes)
        assert.equal(meta.target,t)
        assert.equal(meta.hostSha256,json(manifest).hosts[t].sha256)
        if(pass===1){
          const staged=copy(exe,join(tmp,'built',t,app))
          record.targets[t]={sha,bytes,checked:guest(tmp,t,staged)}
        }else{
          const row=record.targets[t]
          assert.equal(row.sha,sha)
          assert.equal(row.bytes,bytes)
          row.second=sha
        }
        console.log(pass,t,sha)
      }
      assert.deepEqual(inputs(dir),original)
    }
    record.browser=await exercise(join(tmp,'built','darwin-arm64',app),make(join(dest,'screens')),widths)
    record.passed=true
    validate(record)
    if(promote){
      for(const t of targets)copy(join(tmp,'built',t,app),executable(t))
      save(join(site,'SHA256SUMS'),sums(record.targets))
    }
  }catch(e){
    record.passed=false
    record.failure=String(e.stack).replaceAll(tmp,'<trial>').slice(0,1500)
    throw e
  }finally{
    record.ended=stamp()
    save(join(dest,'receipt.json'),print(record))
    rmSync(tmp,{recursive:true,force:true})
  }
}
function validate(r){
  assert(r.passed&&r.inputs.sha256===hash(JSON.stringify(r.inputs.rows)))
  replay(r.source)
  const data=readings(),pkg=json(manifest).generator,browser=r.browser
  assert.equal(r.inputs.rows['public/benchmarks.json'],hash(print(data)))
  assert.equal(r.inputs.rows['public/results.html'],data.report.sha256)
  assert.equal(r.inputs.rows['public/'+pkg.name],pkg.sha256)
  assert.equal(r.inputs.rows['vendor/vesseljs.tgz'],data.release)
  for(const t of targets){
    const row=r.targets[t],s=row.checked
    assert.equal(s.os+'-'+s.arch,t)
    assert.equal(row.sha,row.second)
    assert.equal(s.binary,row.sha)
    assert.equal(s.checks,8)
    assert.deepEqual(s.downloads.map(d=>d.sha256),[data.report.sha256,hash(print(data)),pkg.sha256])
    assert.equal(s.downloads[2].bytes,pkg.bytes)
    assert(row.bytes>pkg.bytes)
    if(t!=='darwin-arm64')assert(s.command.includes(image)&&s.command.includes('--read-only')&&s.command.includes('none'))
  }
  assert.equal(browser.binary,r.targets['darwin-arm64'].sha)
  assert.equal(browser.report,data.report.sha256)
  assert.equal(browser.axe,json(join(root,'node_modules/axe-core/package.json')).version)
  assert(browser.noJS)
  const clean=data.metrics.find(m=>m.key==='build').numbers
  assert.deepEqual(browser.replay,[clean[0],clean[2]].map(n=>n.toFixed(3)+' s'))
  assert.deepEqual(browser.views.map(v=>v.width),widths)
  for(const v of browser.views){
    assert.deepEqual(v.errors,[])
    assert.deepEqual(v.scans,['rate','time','guide','docs'].map(name=>({name,issues:[]})))
    assert.deepEqual(Object.keys(v.figures),[1360,390].includes(v.width)?['rate','time','guide']:['rate','time'])
    for(const [k,sha] of Object.entries(v.figures))
      assert.equal(digest(join(folder(r.tag),'screens',k+'-'+v.width+'.png')),sha)
  }
}
export function check(tag){
  const file=join(folder(tag),'receipt.json'),r=json(file)
  assert(r.tag===tag&&r.started<r.ended)
  validate(r)
  if(r.promote){
    assert.equal(text(join(site,'SHA256SUMS')),sums(r.targets))
    for(const t of targets){
      const exe=executable(t),meta=statSync(exe)
      assert(meta.isFile()&&(meta.mode&0o111)!==0)
      assert.equal(r.targets[t].bytes,meta.size)
      assert.equal(r.targets[t].sha,digest(exe))
    }
  }
  return {tag,digest:digest(file),promote:r.promote,widths,scans:r.browser.views.reduce((n,x)=>n+x.scans.length,0)}
}
if(process.argv[1]===import.meta.filename){
  const [tag,option]=process.argv.slice(2)
  assert(['--run','--promote','--check'].includes(option))
  if(option!=='--check')await build(tag,option==='--promote')
  console.log(check(tag))
}
