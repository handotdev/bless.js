// Install from the packed generator. Run the same typed Drizzle app
// through the Node and Blood adapters and the standalone executable.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync,readdirSync,rmSync,chmodSync,statSync} from 'node:fs'
import {root,targets,stamp,make,json,save,print,label,digest,hash,files,copy,recording,replay,evidence} from '../../vessel/shared.mjs'
import {serve} from '../../../tests/support.mjs'
import {openBrowser} from '../../../bench/browser.mjs'
import {launch} from '../../tests/service.mjs'
import {pins,here,packageDir,dependencies,code,project,fresh,populate,install,lock,verify} from './install.mjs'
import {actions,titles,list,change} from './exercise.mjs'
import {interact} from './browser.mjs'

const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const archive=join(packageDir,'manifest.json'),service=join(root,'standalone/tests/service.mjs')
const dirFor=tag=>join(evidence,'examples',label(tag))
const widths=[1080,390,320]
const notice=join(here,'public/drizzle-license.txt')
const license=()=>digest(notice)
function inputs(){
  const {source,log}=recording()
  for(const file of [archive,notice,service,dependencies,lock,import.meta.filename,join(root,'tests/support.mjs'),
    join(root,'bench/browser.mjs'),join(root,'standalone/vessel/create.mjs'),join(root,'standalone/vessel/pack.mjs'),
    ...['browser.mjs','install.mjs','exercise.mjs','guest.mjs',...code].map(f=>join(here,f))])log(file)
  return source
}
async function using(server,fn){
  try{return await fn(server)}
  catch(e){console.error(server.logs());throw e}
  finally{await server.stop()}
}
function guest(base,exe,target,sha){
  const dir=make(join(base,target))
  chmodSync(dir,0o755)
  copy(join(here,'exercise.mjs'),join(dir,'exercise.mjs'))
  copy(join(here,'guest.mjs'),join(dir,'guest.mjs'))
  copy(service,join(dir,'service.mjs'))
  const app=copy(exe,join(dir,'one file'))
  chmodSync(app,0o555)
  const cmd=['run','--rm','--init','--pull=never','--network','none','--read-only','--user','65532:65532',
    '--cap-drop=ALL','--security-opt','no-new-privileges','--pids-limit','128','--memory','768m',
    '--tmpfs','/tmp:rw,nosuid,nodev,noexec,size=33554432,mode=1777','--platform',target==='linux-arm64'?'linux/arm64':'linux/amd64',
    '--mount','type=bind,src='+dir+',dst=/app,readonly','--workdir','/app',image,
    'node','guest.mjs','/app/one file',sha,license()]
  const raw=execFileSync('docker',cmd,{timeout:90000,encoding:'utf8',stdio:['ignore','pipe','inherit']})
  return {command:['docker',...cmd.map(s=>s.replace(dir,'<input>'))],...JSON.parse(raw)}
}
async function run(tag,all){
  const dir=make(dirFor(tag)),base=fresh()
  const r={tag,all,started:stamp(),node:process.version,source:inputs(),passed:false,apps:{},flows:{},views:[],guests:{}}
  try{
    const app=populate(base),env=install(base,app)
    r.sdk=digest(join(app,'vendor/vesseljs.tgz'))
    const npm=(...args)=>execFileSync('npm',['run',...args],{cwd:app,env,encoding:'utf8',timeout:240000,maxBuffer:6<<20})
    const db=join(base,'private.sqlite')
    const bin=join(app,'node_modules/vesseljs/bin/vessel.mjs')
    const adapt=engine=>serve(app,{engine,bin,env:{...env,VESSEL_READING_DB:db}})
    npm('check')
    npm('build')
    assert(!existsSync(db)&&!existsSync(join(app,'books.sqlite')))
    const browser=await openBrowser()
    try{
      r.chrome=browser.version()
      for(const id of ['node','blood']){
        console.log('Verifying',id)
        await using(await adapt(id),async s=>{
          if(id==='node')r.flows[id]=await actions(s,license())
          else{
            assert.deepEqual(await list(s),r.flows.node.rows)
            const [book]=r.flows.node.rows
            const rows=await change(s,{id:book.id,finished:true})
            assert.equal(rows[0].finished,true)
            r.flows.blood=await change(s,{id:book.id,finished:false})
            assert.deepEqual(r.flows.blood,r.flows.node.rows)
          }
        })
      }
      for(const target of all?targets:[targets[0]]){
        console.log('Packaging',target)
        npm('build','--','--standalone','--target',target)
        const exe=join(app,'dist',project),dirBuild=join(app,'.vessel/build')
        const info=json(join(dirBuild,'standalone.json'))
        const sha=digest(exe)
        assert.equal(info.sha256,sha)
        assert.equal(info.target,target)
        assert.equal(info.hostSha256,json(archive).hosts[target].sha256)
        assert(!existsSync(join(app,'books.sqlite')))
        for(const [name,pin] of Object.entries(pins)){
          const found=info.packages.find(v=>v.name===name)
          assert.deepEqual(found,{name,version:pin.version,license:pin.license})
        }
        const scripts={}
        for(const f of files(join(dirBuild,'client')).filter(f=>f.endsWith('.js'))){
          const bytes=readFileSync(join(dirBuild,'client',f))
          for(const forbidden of ['VESSEL_READING_DB','Books only bind text and numbers','CREATE TABLE IF NOT EXISTS books','Invalid book change.'])
            assert(!bytes.includes(forbidden),forbidden)
          scripts[f]=hash(bytes)
        }
        assert(Object.keys(scripts).length)
        const proof=save(join(dir,target+'.json'),print(info))
        r.apps[target]={sha,bytes:statSync(exe).size,report:digest(proof),scripts}
        if(target!=='darwin-arm64'){
          assert.deepEqual(scripts,r.apps['darwin-arm64'].scripts)
          r.guests[target]=guest(base,exe,target,sha)
          continue
        }
        const cwd=make(join(base,'working directory')),folder=make(join(base,'relocated'))
        const file=copy(exe,join(folder,'My library'))
        chmodSync(file,0o555)
        const notices=execFileSync(file,['--licenses'],{cwd,env:{PATH:'/absent'},encoding:'utf8',maxBuffer:4<<20})
        for(const [name,pin] of Object.entries(pins))assert(notices.includes(name+' '+pin.version+' ('+pin.license+')'))
        const open=database=>launch(file,{cwd,env:database?{VESSEL_READING_DB:database}:{}})
        r.flows.handover=await using(await open(db),s=>list(s))
        assert.deepEqual(r.flows.handover,r.flows.node.rows)
        assert.deepEqual(readdirSync(cwd),[])
        await using(await open(),async s=>{
          r.flows.standalone=await actions(s,license())
          for(const width of widths){
            console.log('Browser',width)
            r.views.push(await interact(browser,s,width,dir))
          }
        })
        r.flows.restart=await using(await open(),s=>list(s))
        assert.deepEqual(r.flows.restart,r.flows.standalone.rows)
        assert.deepEqual(readdirSync(cwd),['books.sqlite'])
        assert.deepEqual(readdirSync(folder),['My library'])
        assert.equal(digest(file),sha)
      }
    }finally{await browser.close()}
    r.passed=true
  }catch(e){
    r.failure=(String(e.stack)+'\n'+(e.stderr??'')).replaceAll(base,'<temp>').replaceAll(root,'<root>').slice(-3200)
    throw e
  }finally{
    r.ended=stamp()
    save(join(dir,'receipt.json'),print(r))
    rmSync(base,{recursive:true,force:true})
  }
}
function check(tag){
  const dir=dirFor(tag),r=json(join(dir,'receipt.json'))
  assert.equal(tag,r.tag)
  assert(r.passed&&r.ended>r.started)
  verify(json(lock))
  assert.deepEqual(r.source,inputs())
  replay(r.source)
  const meta=json(archive)
  assert.equal(r.sdk,meta.framework.sha256)
  assert.deepEqual(Object.keys(r.apps),r.all?targets:[targets[0]])
  function activity(v){
    assert.deepEqual(v.invalid,[415,400,...Array(6).fill(422)])
    assert.equal(v.reads,12)
    assert(v.escaped)
    assert.equal(v.license,license())
    assert.deepEqual(v.rows.map(b=>[b.title,b.finished]),titles.map(t=>[t,false]))
  }
  activity(r.flows.node)
  assert.deepEqual(r.flows.node.rows,r.flows.blood)
  assert.deepEqual(r.flows.handover,r.flows.blood)
  activity(r.flows.standalone)
  assert.deepEqual(r.flows.standalone.rows,r.flows.restart)
  for(const [target,app] of Object.entries(r.apps)){
    const file=join(dir,target+'.json')
    assert.equal(app.report,digest(file))
    const info=json(file)
    assert.equal(info.sha256,app.sha)
    assert.equal(info.target,target)
    assert.equal(info.hostSha256,meta.hosts[target].sha256)
    assert.deepEqual(app.scripts,r.apps[targets[0]].scripts)
    for(const [name,p] of Object.entries(pins))assert.deepEqual(info.packages.find(b=>b.name===name),{name,version:p.version,license:p.license})
    if(target!==targets[0]){
      const result=r.guests[target]
      assert.equal(result.target,target)
      assert.equal(result.sha,app.sha)
      assert(result.command.includes(image)&&result.command.includes('--read-only'))
      assert.deepEqual(result.fileList,['books.sqlite'])
      assert.equal(result.integrity,'ok')
      assert.deepEqual(result.flow.rows,result.restored)
      activity(result.flow)
    }
  }
  assert.deepEqual(r.views.map(v=>v.width),widths)
  for(const v of r.views){
    assert.equal(v.shot,digest(join(dir,v.width+'.png')))
    assert.deepEqual([v.docs,v.posts,v.jsDisabled,v.svg,v.errors,v.issues,v.overflow],[2,4,3,3,[],[],0])
  }
  console.log('Verified',r.tag,Object.keys(r.apps),r.chrome)
}
const [tag,mode]=process.argv.slice(2)
assert(['test','study','--check'].includes(mode))
if(mode!=='--check')await run(tag,mode==='study')
check(tag)
