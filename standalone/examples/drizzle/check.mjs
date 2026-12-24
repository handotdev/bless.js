// Check the actual npm tarball in a new starter with no parent dependencies.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {chmodSync,existsSync,rmSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {evidence,targets,root,artifacts,copy,recording,replay,label,make,digest,json,text,hash,save,print,stamp,files} from '../../vessel/shared.mjs'
import {packageEnv} from '../../vessel/pack.mjs'
import {fresh,lock} from '../reading-list/install.mjs'
import {actions,list,titles,change} from '../reading-list/exercise.mjs'
import {interact} from '../reading-list/browser.mjs'
import {serve} from '../../../tests/support.mjs'
import {launch} from '../../tests/service.mjs'
import {openBrowser} from '../../../bench/browser.mjs'
import {scaffold,parts} from './create.mjs'
import {verifyPackage,archive,name,version,heading,here,proof} from './pack.mjs'

const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const folder=tag=>join(evidence,'examples',label(tag))
const previous=join(folder('reading-study-01'),'receipt.json')
const manifest=join(artifacts,'packages/manifest.json')
const read=join(here,'../reading-list'),license=join(read,'public/drizzle-license.txt')
const service=join(root,'standalone/tests/service.mjs')
const widths=[1080,390,320]
function inputs(){
  const {log,source}=recording()
  for(const f of [previous,manifest,proof,archive,service,lock,import.meta.filename,
    ...['../../vessel/create.mjs','../../../tests/support.mjs','../../../bench/browser.mjs','create.mjs','app-lock.json','Library.md','books.server.ts','guest.mjs'].map(x=>join(here,x)),
    ...['exercise.mjs','browser.mjs','install.mjs','dependencies.json',...parts].map(x=>join(read,x))])log(f)
  return source
}
function guest(base,exe,target,sha){
  const src=make(join(base,target))
  chmodSync(src,0o755)
  const app=copy(exe,join(src,'Relocated library'))
  chmodSync(app,0o555)
  copy(service,join(src,'service.mjs'))
  copy(join(here,'guest.mjs'),join(src,'guest.mjs'))
  copy(join(read,'exercise.mjs'),join(src,'exercise.mjs'))
  const local=target==='darwin-arm64'
  const cmd=local?[process.execPath,join(src,'guest.mjs'),app]:
    ['docker','run','--rm','--init','--network','none','--pull=never','--read-only','--user','65532:65532',
      '--cap-drop=ALL','--security-opt=no-new-privileges','--pids-limit','128','--memory','768m',
      '--tmpfs','/tmp:rw,nosuid,nodev,noexec,size=33554432,mode=1777','--platform',target==='linux-arm64'?'linux/arm64':'linux/amd64',
      '--mount','type=bind,src='+src+',dst=/app,readonly','--workdir','/tmp',image,
      'node','/app/guest.mjs','/app/Relocated library']
  const cwd=make(join(base,target+' work'))
  cmd.push(sha,digest(license))
  const raw=execFileSync(cmd[0],cmd.slice(1),{cwd,timeout:90000,encoding:'utf8',stdio:['ignore','pipe','inherit']})
  const result=JSON.parse(raw)
  result.command=cmd.map(x=>x===process.execPath?'node':x.replaceAll(base,'<fixture>'))
  return result
}
async function use(server,fn){
  try{return await fn(server)}
  catch(e){console.error(server.logs());throw e}
  finally{await server.stop()}
}
async function run(tag,all){
  const p=verifyPackage(),out=make(folder(tag)),base=fresh()
  const r={tag,started:stamp(),all,passed:false,node:process.version,adapter:p.sha256,source:inputs(),apps:{},views:[]}
  try{
    const created=join(base,'shelf copy')
    const output=execFileSync('npm',['run','create:library','--',created,'--offline','--no-install'],
      {cwd:root,env:packageEnv(base),encoding:'utf8',timeout:90000})
    assert(output.includes('Reading list · Vessel')&&output.includes('npm ci'))
    assert(!existsSync(join(created,'node_modules')))
    const instructions=text(join(created,'README.md'))
    assert(instructions.includes('./dist/shelf-copy --host')&&instructions.includes('library.sqlite'))
    r.scaffold={name:json(join(created,'package.json')).name,readme:digest(join(created,'README.md')),noInstall:true}
    assert.equal(digest(join(created,'books.server.ts')),digest(join(here,'books.server.ts')))
    assert.equal(json(join(created,'package.json')).name,json(join(created,'package-lock.json')).name)
    const app=scaffold(base,'reading-list',true)
    assert.throws(()=>scaffold(base,'reading-list',true),/already exists/)
    r.lock=digest(save(join(out,'app-lock.json'),print(json(join(app,'package-lock.json')))))
    assert.equal(r.lock,digest(join(here,'app-lock.json')))
    const env=packageEnv(base),db=join(base,'collection.sqlite')
    const bin=join(app,'node_modules/vesseljs/bin/vessel.mjs')
    const npm=(...args)=>execFileSync('npm',['run',...args],{cwd:app,env,encoding:'utf8',timeout:240000,maxBuffer:8<<20})
    const start=engine=>serve(app,{engine,bin,env:{...env,VESSEL_READING_DB:db}})
    const queries=join(app,'books.server.ts'),body=text(queries)
    try{
      writeFileSync(queries,body+'\nconst invalidBook: typeof books.$inferInsert = { details: { title: 99 } }\n')
      npm('check')
      assert.fail('Expected a Drizzle input type error')
    }catch(e){
      const diagnostic=String(e.stdout).split('\n').find(line=>line.includes('books.server.ts')&&line.includes('TS2322'))
      assert.match(diagnostic??'',/number.*not assignable.*string/)
      r.diagnostic=diagnostic.trim()
    }finally{writeFileSync(queries,body)}
    assert.equal(digest(queries),digest(join(here,'books.server.ts')))
    npm('check')
    npm('build')
    assert(!existsSync(db)&&!existsSync(join(app,'library.sqlite')))
    console.log('Node and Blood adapters')
    r.nodeFlow=await use(await start('node'),s=>actions(s,digest(license)))
    r.blood=await use(await start('blood'),async s=>{
      assert.deepEqual(await list(s),r.nodeFlow.rows)
      const {id}=r.nodeFlow.rows[0]
      assert((await change(s,{id,finished:true}))[0].finished)
      return change(s,{id,finished:false})
    })
    for(const target of all?targets:targets.slice(0,1)){
      console.log('Standalone',target)
      npm('build','--','--standalone','--target',target)
      const file=join(app,'dist/reading-list'),build=join(app,'.vessel/build')
      const meta=json(join(build,'standalone.json')),sha=digest(file)
      assert.equal(meta.sha256,sha)
      assert(!existsSync(join(app,'library.sqlite')))
      const client=join(build,'client')
      const scripts=Object.fromEntries(files(client).filter(f=>f.endsWith('.js')).map(f=>[f,digest(join(client,f))]))
      const data=r.apps[target]={sha,scripts,report:digest(save(join(out,target+'.json'),print(meta)))}
      data.guest=guest(base,file,target,sha)
      if(target!=='darwin-arm64')continue
      const licenses=execFileSync(file,['--licenses'],{cwd:base,env:{PATH:'/absent'},encoding:'utf8',maxBuffer:5<<20})
      r.notices=Object.entries(p.deps).map(([k,v])=>heading(k,v))
      for(const line of r.notices)assert(licenses.includes(line),line)
      const browser=await openBrowser()
      try{
        r.chrome=browser.version()
        const local=()=>launch(file,{cwd:base,env:{VESSEL_READING_DB:db}})
        await use(await local(),async s=>{
          r.before=await list(s)
          for(const width of widths)r.views.push(await interact(browser,s,width,out))
        })
        r.after=await use(await local(),list)
      }finally{await browser.close()}
    }
    r.passed=true
  }catch(e){
    r.failure=[String(e.stack),e.stdout,e.stderr].join('\n').replaceAll(base,'<fixture>').replaceAll(root,'<root>').slice(-4400)
    throw e
  }finally{
    r.ended=stamp()
    save(join(out,'receipt.json'),print(r))
    rmSync(base,{recursive:true,force:true})
  }
}
function check(tag){
  const pkg=verifyPackage(),out=folder(tag),r=json(join(out,'receipt.json'))
  assert(r.tag===tag&&r.passed&&r.ended>r.started)
  assert.equal(r.adapter,pkg.sha256)
  assert.match(r.diagnostic,/books\.server\.ts.*TS2322.*number.*not assignable.*string/)
  assert.deepEqual(r.scaffold,{name:'shelf-copy',noInstall:true,readme:hash(text(join(here,'Library.md')).replaceAll('dist/reading-list','dist/shelf-copy'))})
  assert.deepEqual(r.source,inputs())
  replay(r.source)
  const recorded=join(out,'app-lock.json')
  assert.equal(r.lock,digest(recorded))
  assert.equal(r.lock,digest(join(here,'app-lock.json')))
  const installed=json(recorded).packages
  assert.equal(installed['node_modules/'+name].integrity,pkg.integrity)
  for(const [k,v] of Object.entries(json(lock).packages))if(k)assert.equal(installed[k].integrity,v.integrity)
  const meta=json(manifest)
  const flow=t=>{
    assert.equal(t.license,digest(license))
    assert.deepEqual(t.invalid,[415,400,...Array(6).fill(422)])
    assert(t.escaped&&t.reads===12)
    assert.deepEqual(t.rows.map(b=>[b.title,b.finished]),titles.map(title=>[title,false]))
  }
  flow(r.nodeFlow)
  for(const value of [r.blood,r.before,r.after])assert.deepEqual(value,r.nodeFlow.rows)
  assert.deepEqual(r.notices,Object.entries(pkg.deps).map(([k,v])=>heading(k,v)))
  assert.deepEqual(r.views.map(v=>v.width),widths)
  for(const {width,shot,...v} of r.views){
    assert.equal(shot,digest(join(out,width+'.png')))
    assert.deepEqual(v,{docs:2,posts:4,jsDisabled:3,svg:3,errors:[],issues:[],overflow:0})
  }
  assert.deepEqual(Object.keys(r.apps),r.all?targets:targets.slice(0,1))
  for(const [target,a] of Object.entries(r.apps)){
    const f=join(out,target+'.json'),info=json(f)
    assert.equal(a.report,digest(f))
    assert.equal(a.sha,info.sha256)
    assert.equal(info.target,target)
    assert.equal(info.hostSha256,meta.hosts[target].sha256)
    assert.equal(info.packages.find(x=>x.name===name).version,version)
    assert.deepEqual(a.scripts,json(previous).apps[target].scripts)
    const g=a.guest
    assert.equal(g.target,target)
    assert.equal(g.sha,a.sha)
    if(target!=='darwin-arm64')assert(g.command.includes(image)&&g.command.includes('--read-only'))
    flow(g.flow)
    assert.deepEqual(g.restored,g.flow.rows)
    assert.equal(g.blobs,4)
    assert(g.unicodeRestored&&g.restarts===2&&g.integrity==='ok')
    assert.deepEqual(g.fileList,['library.sqlite'])
    console.log(target,info.bytes,'bytes,',Object.keys(a.scripts).length,'unchanged client scripts,',g.blobs,'verified blobs')
  }
  return digest(join(out,'receipt.json'))
}
const [tag,op]=process.argv.slice(2)
assert(['test','all','--check'].includes(op))
if(op!=='--check')await run(tag,op==='all')
console.log(tag,check(tag))
