// Two SQLite apps, one owner per volume. Exercise live replacement with
// both Linux executables. The external verifiers never enter the app image.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {chmodSync,existsSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {join,resolve,basename} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {artifacts,evidence,root,here,label,stamp,json,text,files,copy,digest,hash,print,save,recording,replay} from './shared.mjs'

const targets=[['linux-arm64','arm64'],['linux-x64','amd64']]
const release=join(evidence,'releases/candidate-02/release.json')
const abi=join(evidence,'releases/candidate-02/abi.json')
const library=join(evidence,'examples/drizzle-binaries.json')
const recipe=join(here,'container','Dockerfile')
const ignore=join(here,'container','.dockerignore')
const client=join(here,'container/storage-client.mjs')
const out=tag=>join(evidence,'containers',label(tag)+'.json')
const probe='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const clean=['--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user','65532:65532']
const hex=/^[0-9a-f]{64}$/
const imageId=/^sha256:[0-9a-f]{64}$/

function settings(app){
  assert(['record-shop','reading-list'].includes(app),'Choose record-shop or reading-list')
  return app==='record-shop'?
    {variable:'VESSEL_SHOP_DB',database:'shop.sqlite',dir:artifacts,proof:release}:
    {variable:'VESSEL_READING_DB',database:'library.sqlite',dir:join(artifacts,'../drizzle'),proof:library}
}
function inputs(app){
  const {variable,database,dir,proof}=settings(app)
  const record=json(proof),sums=join(dir,'SHA256SUMS')
  assert(record.passed)
  const env=variable+'=/data/'+database
  const template=text(recipe)
  assert(template.includes('mkdir /rootfs;')&&template.includes('ENV PORT=8080'))
  const dockerfile=template.replace('mkdir /rootfs;',
    'mkdir -p /rootfs/data; chmod 0700 /rootfs/data; chown 65532:65532 /rootfs/data;')
    .replace('ENV PORT=8080','ENV PORT=8080\nENV '+env)
  const builds=targets.map(([target,arch])=>{
    const file=join(dir,target,app),sha=digest(file)
    assert(text(sums).split('\n').includes(sha+'  '+target+'/'+app))
    if(app==='record-shop'){
      const pair=record.builds.filter(b=>b.target===target&&b.name===app)
      assert(pair.length===2&&pair.every(b=>b.sha256===sha))
    }else{
      assert.equal(record.sums,digest(sums))
      assert.equal(record.binaries[target].sha,sha)
    }
    return {target,arch,file,sha,platform:'linux/'+arch}
  })
  const {source,log}=recording()
  for(const file of [import.meta.filename,join(here,'shared.mjs'),client,proof,abi,sums,recipe,ignore,...builds.map(b=>b.file)])log(file)
  return {app,source,builds,env,database,dockerfile}
}
export function prepare(context,app='record-shop'){
  const {builds,dockerfile}=inputs(app)
  mkdirSync(context)
  save(join(context,'Dockerfile'),dockerfile)
  copy(ignore,join(context,'.dockerignore'))
  for(const {arch,file,sha} of builds){
    const target=copy(file,join(context,arch,'app'))
    chmodSync(target,0o555)
    assert.equal(digest(target),sha)
  }
  assert.deepEqual(files(context),['.dockerignore','Dockerfile','amd64/app','arm64/app'])
}

function rounds(app){
  const shop=app==='record-shop'
  const a='blue-hour',b='melt-index',c='after-rain',d='soft-focus'
  const pick=(i,slug,saved=true)=>[i,{slug,saved}]
  const one={id:1,title:'Transit π',finished:false}
  const two={id:2,title:'夜の舟',finished:false}
  const three={id:3,title:'Le café 📖',finished:false}
  const finish=b=>({...b,finished:true})
  const end=shop?[[c],[d]]:[finish(one),finish(three)]
  const states=shop?
    [[[],[]],[[a],[b]],[[c,a],[]],end,end]:
    [[],[one,two],[finish(one),two,three],end,end]
  const changes=shop?
    [[pick(0,a),pick(1,b)],[pick(0,c),pick(1,b,false)],[pick(0,a,false),pick(1,d)],[]]:
    [[[0,{add:one.title}],[0,{add:two.title}]],[[0,{id:1,finished:true}],[0,{add:three.title}]],
      [[0,{remove:2}],[0,{id:3,finished:true}]],[]]
  return changes.map((updates,i)=>({before:states[i],changes:updates,after:states[i+1],hard:i<2}))
}

const options={maxBuffer:256*1024*1024,timeout:240000,stdio:['pipe','pipe','pipe']}
const docker=(...args)=>execFileSync('docker',args,options)
const cli=(...args)=>docker(...args).toString().trim()
const parse=(...args)=>JSON.parse(cli(...args))
const field=(id,key)=>parse('inspect','-f','{{json .'+key+'}}',id)
function volumeInfo(name,tag){
  const [v]=parse('volume','inspect',name)
  assert.equal(v.Name,name)
  assert.equal(v.Labels['vessel.test'],tag)
  assert.equal(v.Driver,'local')
  return v
}
function inspectFiles(target,names){
  const {linked,loader}=json(abi).machines[target]
  const runtime=new Set(['.dockerenv','dev/console','etc/hosts','etc/hostname','etc/mtab','etc/resolv.conf'])
  const libs=[]
  assert.equal(names.filter(n=>n==='app').length,1)
  assert(names.includes(loader.slice(1)))
  for(const n of names){
    if(runtime.has(n)||n==='app')continue
    assert(/^(lib|lib64)\/([a-z0-9_-]+\/)?[^/]+$/.test(n),n)
    libs.push(basename(n))
  }
  assert.deepEqual(libs.sort(),[...linked].sort())
  return libs
}
function exported(id,target,sha){
  const tar=docker('export',id)
  const read=(...args)=>execFileSync('tar',args,{...options,input:tar})
  const actual=hash(read('-xOf','-','app'))
  assert.equal(actual,sha)
  const names=read('-tf','-').toString().trim().split('\n').filter(n=>!n.endsWith('/')).sort()
  return {sha:actual,names,libs:inspectFiles(target,names)}
}
function verifier(args,plan){
  // Pass only locally created synthetic session cookies on stdin. Do not
  // include them in commands, Docker metadata, logs or the test receipt.
  const input='const plan='+JSON.stringify(plan)+'\n'+text(client)
  return JSON.parse(execFileSync('docker',['run','--rm','--pull=never','--log-driver=none',
    ...clean,...args,'-i',probe,'node','--input-type=module','-'],{...options,input}))
}
async function trial(info,build,image,vol,step,jar){
  const {app,env,database}=info
  const {target,sha,platform}=build
  const mount='type=volume,source='+vol+',target=/data'
  const id=cli('run','--platform',platform,...clean,'--network','none','--mount',mount,'-d',image)
  assert.match(id,hex)
  try{
    for(let i=0;!cli('logs',id).includes('READY 8080');i++){
      assert(i<80&&field(id,'State.Running'),'Server failed to start')
      await delay(100)
    }
    const config=field(id,'Config'),host=field(id,'HostConfig'),mounts=field(id,'Mounts')
    assert.equal(config.User,'65532:65532')
    assert.deepEqual(config.Entrypoint,['/app','--host','0.0.0.0'])
    assert(config.Env.includes('PORT=8080')&&config.Env.includes(env))
    assert(host.ReadonlyRootfs&&!host.Privileged&&!host.Binds?.length&&host.NetworkMode==='none')
    assert.equal(mounts.length,1)
    const {Name,Destination,Type,RW}=mounts[0]
    assert.deepEqual([Name,Destination,Type,RW],[vol,'/data','volume',true])
    const base={app,database,...step}
    const result=verifier(['--network','container:'+id],{...base,mode:'http',jar})
    if(step.hard)cli('kill','--signal=KILL',id)
    else cli('stop','-t','6',id)
    const status=field(id,'State')
    assert(!status.Running&&!status.OOMKilled)
    assert.equal(status.ExitCode,step.hard?137:0)
    const diff=cli('diff',id)
    assert.equal(diff,'')
    const snapshot=exported(id,target,sha)
    const check=verifier(['--network','none','--mount',mount+',readonly',
      '--tmpfs','/tmp:rw,nosuid,nodev,noexec,size=16m,mode=1777'],{...base,mode:'inspect'})
    return {jar:result.jar,record:{target,image,env,readonly:host.ReadonlyRootfs,network:host.NetworkMode,
      user:config.User,volume:{type:Type,destination:Destination,writable:RW},http:result.count,
      exit:status.ExitCode,diff,snapshot,check}}
  }finally{
    if(field(id,'State.Running'))cli('stop','-t','6',id)
    cli('rm',id)
  }
}

async function exercise(dir,info,report){
  const {app,builds}=info
  const context=join(dir,'context')
  prepare(context,app)
  const token=randomUUID(),vol='vessel-data-'+token
  const images=[]
  let created=false
  try{
    for(const {arch,platform} of builds){
      const name='vessel-state-'+arch+'-'+token
      const id=cli('build','--network=none','--platform',platform,'-q','-t',name,context)
      assert.match(id,imageId)
      images.push({id,name})
    }
    assert.equal(cli('volume','create','--label','vessel.test='+token,vol),vol)
    volumeInfo(vol,token)
    created=true
    let jar=[]
    for(const [index,step] of rounds(app).entries()){
      const i=index%builds.length
      const {jar:next,record}=await trial(info,builds[i],images[i].id,vol,step,jar)
      volumeInfo(vol,token)
      assert(next.length===(app==='record-shop'?2:0))
      assert(!jar.length||jar.every((v,i)=>v===next[i]))
      jar=next
      report.steps.push(record)
      console.log(app,index+1,record.target,'exit',record.exit,'integrity',record.check.integrity,
        'data files',record.check.entries.map(e=>e.name).join(', '))
    }
  }finally{
    if(created){
      volumeInfo(vol,token)
      assert.equal(cli('volume','rm',vol),vol)
    }
    for(const {id,name} of images){
      assert.equal(cli('image','inspect','-f','{{.Id}}',name),id)
      cli('image','rm',name)
    }
  }
}
async function test(tag,app){
  const file=out(tag)
  assert(!existsSync(file),'Use a new run name')
  const info=inputs(app)
  const report={tag,app,started:stamp(),client:probe,restrictions:clean,source:info.source,
    dockerfile:hash(info.dockerfile),steps:[],passed:false}
  const parent=join(root,'.work')
  mkdirSync(parent,{recursive:true})
  const dir=mkdtempSync(join(parent,'vessel-storage-'))
  try{
    await exercise(dir,info,report)
    report.passed=true
  }catch(e){
    const reason=String(e.stderr||e.message).replaceAll(dir,'<context>').replaceAll(/runout=[a-f0-9]+/g,'runout=<token>')
    report.failure=reason.slice(-1900)
    throw new Error(report.failure)
  }finally{
    rmSync(dir,{recursive:true,force:true})
    report.ended=stamp()
    save(file,print(report))
  }
}
export function audit(tag){
  const f=out(tag),r=json(f),{app}=r
  assert(r.passed&&r.started<r.ended&&r.tag===tag)
  const {source,builds,env,database,dockerfile}=inputs(app)
  assert.deepEqual(r.source,source)
  replay(source)
  assert.equal(r.dockerfile,hash(dockerfile))
  assert.equal(r.client,probe)
  assert.deepEqual(r.restrictions,clean)
  const plan=rounds(app)
  assert.equal(r.steps.length,plan.length)
  const shop=app==='record-shop'
  for(const [i,s] of r.steps.entries()){
    const b=builds[i%builds.length],p=plan[i]
    assert.equal(s.target,b.target)
    assert.match(s.image,imageId)
    assert.equal(s.image,r.steps[i%2].image)
    assert.equal(s.snapshot.sha,b.sha)
    assert.deepEqual(s.snapshot.libs,inspectFiles(b.target,s.snapshot.names))
    assert.equal(s.env,env)
    assert(s.readonly&&s.user==='65532:65532'&&s.network==='none'&&s.diff==='')
    assert.deepEqual(s.volume,{type:'volume',destination:'/data',writable:true})
    assert.equal(s.exit,p.hard?137:0)
    assert.deepEqual(s.http,{writes:p.changes.length,gets:shop?6:2,pages:shop?6:2})
    const d=s.check
    assert.deepEqual(d.owner,[65532,65532,0o700])
    assert.equal(d.integrity,'ok')
    assert.equal(d.foreign,0)
    assert.equal(d.journal,shop?'wal':'delete')
    assert.deepEqual(d.rows,p.after)
    assert(d.entries.some(e=>e.name===database&&e.bytes>0))
    for(const e of d.entries)assert(['','-wal','-shm','-journal'].some(t=>e.name===database+t))
    if(shop&&p.hard)assert(d.entries.some(e=>e.name===database+'-wal'&&e.bytes>0))
  }
  return {tag,app,receipt:digest(f)}
}
if(import.meta.filename===process.argv[1]){
  const [arg,name,app='record-shop']=process.argv.slice(2)
  if(arg==='--prepare'){
    assert(name,'Supply a new directory')
    prepare(resolve(name),app)
    console.log('Prepared',app,resolve(name))
  }else{
    if(arg==='--test')await test(name,app)
    else assert.equal(arg,'--check','Use --prepare DIR [APP], --test TAG [APP] or --check TAG')
    console.log(audit(name))
  }
}
