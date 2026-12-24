// Run the existing Linux isolation driver in a private working directory.
// Keep its scratch image, namespace checks, browser, data and syscall tests.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {copyFileSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,relative} from 'node:path'
import {execFileSync} from 'node:child_process'
import {gunzipSync} from 'node:zlib'
import {root,json,digest} from '../../../tests/support.mjs'

const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const now=()=>new Date().toISOString()
const read=name=>readFileSync(join(root,'standalone/container',name),'utf8')
const folder=name=>join(root,'standalone/evidence/bench',name)
const valid=name=>assert.match(name,/^[a-z0-9-]+$/)
const inputs=()=>Object.fromEntries(['standalone/lab/hosts/clean.mjs',
  ...['isolate.mjs','Dockerfile','inspect.mjs','trust.mjs','loopback.mjs'].map(f=>'standalone/container/'+f),
  ...['browser','shop','helpers','https'].map(f=>'standalone/tests/'+f+'.mjs'),
  'tests/support.mjs'].map(file=>[file,digest(join(root,file))]))
const cases=quick=>quick?[['start','record-shop',1]]:[
  ['hello','dynamic-hello',1],['greetings','greetings-full',1],['shop','record-shop',1],
  ['pool','record-shop',8],['greetings-pool','greetings-full',8],
  ['tls','stress',4],['trace','record-shop',1,true]
]
function harness(){
  let source=read('isolate.mjs')
  function edit(a,b){
    assert.equal(source.split(a).length,2,a)
    source=source.replace(a,b)
  }
  // Imports move with the driver. Keep the actual bridge and tests shared.
  for(const name of ['trust','loopback'])edit("from './"+name+".mjs'","from '../../../../standalone/container/"+name+".mjs'")
  edit("from '../bench/soak.mjs'","from '../../../../standalone/bench/soak.mjs'")
  edit("const root=resolve(import.meta.dirname,'../..')","const root=resolve(import.meta.dirname,'../../../..')")
  edit("const work=join(root,'.work/standalone',target)","const work=join(import.meta.dirname,'../linux')")
  edit("const ctx=import.meta.dirname","const ctx=join(root,'standalone/container')")
  edit("join(ctx,'Dockerfile')","join(import.meta.dirname,'Dockerfile')")
  // Limit the additional system dependencies to the GNU C++ libraries.
  edit('lib[cmz]',String.raw`lib(?:[cmz]|stdc\+\+|gcc_s)`)
  edit(String.raw`"0\.0\.0\.0"`,String.raw`"127\.0\.0\.1"`)
  // A V8 binary plus its libraries can exceed the default tar buffer.
  source=source.replaceAll('maxBuffer:64*1024*1024','maxBuffer:128*1024*1024')
  const recipe=read('Dockerfile')
  assert.equal(recipe.split('"0.0.0.0"').length,3)
  return {source,recipe:recipe.replaceAll('"0.0.0.0"','"127.0.0.1"')}
}

function run(label,name,quick){
  valid(label);valid(name)
  const dir=folder(label)
  const lab=join(root,'.work/standalone/lab-'+name)
  const build=json(join(lab,'build.json'))
  const target=build.target
  assert.equal(build.label,name)
  assert(['linux-arm64','linux-x64'].includes(target))
  assert(['v8','v8-batch'].includes(build.engine))
  for(const [key,id] of Object.entries(build.source))assert.equal(digest(join(root,key)),id,key)
  const {source,recipe}=harness()
  const path=join(lab,'check-'+label)
  mkdirSync(dir)
  mkdirSync(path)
  const file=join(path,'isolate.mjs')
  writeFileSync(file,source)
  writeFileSync(join(path,'Dockerfile'),recipe)
  copyFileSync(join(lab,'build.json'),join(dir,'build.json'))
  const info={started:now(),name,label,target,quick,engine:build.engine,source:hash(source),
    recipe:hash(recipe),drivers:inputs(),commands:[],passed:false}
  const save=()=>writeFileSync(join(dir,'cases.json'),JSON.stringify(info,null,2)+'\n')
  try{
    for(const [id,app,workers,trace] of cases(quick)){
      const binary=join(lab,'service',app)
      assert.equal(digest(binary),build.apps[app].sha256)
      const args=[relative(root,file),'--target='+target,'--app='+app,'--binary='+relative(root,binary),
        '--workers='+workers,'--out='+relative(root,join(dir,id+'.json'))]
      if(quick)args.push('--quick')
      if(trace)args.push('--observe')
      info.commands.push(args)
      save()
      execFileSync(process.execPath,args,{cwd:root,stdio:'inherit',timeout:300000})
    }
    info.passed=true
  }finally{
    info.finished=now()
    save()
  }
}
export function auditClean(label,load,receipt={}){
  valid(label)
  const get=item=>load('bench/'+label+'/'+item)
  const data=get('cases'),build=get('build')
  const {source,recipe}=harness()
  assert(data.passed && data.finished>data.started)
  assert.equal(data.label,label)
  assert.equal(build.label,data.name)
  assert.equal(build.engine,data.engine)
  assert.equal(build.target,data.target)
  assert.equal(hash(source),data.source)
  assert.equal(hash(recipe),data.recipe)
  assert.deepEqual(data.drivers,inputs())
  for(const [key,id] of Object.entries(build.source))if(!key.startsWith('.work/'))
    assert.equal(digest(join(root,key)),id,key)
  assert.equal(data.commands.length,cases(data.quick).length)
  let previous=data.started
  for(const [id,app,workers,trace] of cases(data.quick)){
    const r=get(id)
    assert(r.passed && r.started>=previous && r.finished<=data.finished && r.finished>r.started)
    previous=r.finished
    assert.equal(r.app,app)
    assert.equal(r.target,build.target)
    assert.equal(r.workers,workers)
    assert.equal(r.binarySha256,build.apps[app].sha256)
    assert.equal(build.apps[app].original,digest(join(root,'standalone/artifacts/final',build.target,app)))
    assert.equal(r.driverSha256,data.source)
    assert(r.freshRequest && r.exit.code===0 && !r.exit.oom)
    if(trace){
      const path='trace.syscalls.gz'
      const bytes=readFileSync(join(folder(label),path))
      receipt['bench/'+label+'/'+path]=hash(bytes)
      assert.equal(hash(gunzipSync(bytes)),r.trace.sha256)
      assert.equal(r.trace.connections.length,0)
      assert(r.trace.writes.every(p=>p.startsWith('/data/')))
      assert(r.trace.exec.length>=1 && r.trace.exec.length<=2)
      continue
    }
    assert.equal(r.processes.length,1)
    assert.equal(r.live.cwd,'/elsewhere')
    assert.equal(r.live.status.NoNewPrivs,'1')
    assert.equal(Number(r.live.status.CapEff),0)
    assert(r.live.mappings.every(m=>!/libnode|node_modules|javascriptcore|deno|bun\.so/.test(m)))
    assert.equal(r.container.path,'/bin/renamed-app')
    assert.deepEqual(r.container.args,['--host','127.0.0.1'])
    assert(r.container.rootReadOnly && r.container.network==='none' && r.container.user==='65532:65532')
    if(app==='record-shop'){
      assert(r.restart && r.restartExit.code===0 && !r.restartExit.oom)
      assert.deepEqual(r.restartContainer.files.slice().sort(),r.container.files.slice().sort())
    }
    if(data.quick)continue
    if(app==='stress')assert(r.tls)
    else {
      assert.equal(r.browser,id+'.browser.json')
      const b=get(id+'.browser')
      assert(b.passed && b.checks.length>0)
    }
  }
  return {build,quick:data.quick,cases:data.commands.length}
}
if(import.meta.filename===process.argv[1]){
  const [label,build,flag]=process.argv.slice(2)
  if(build!=='--check')run(label,build,flag==='--quick')
  const result=auditClean(label,k=>json(join(root,'standalone/evidence',k+'.json')))
  console.log('Verified',result.cases,'private V8 service runs on',result.build.platform)
}
