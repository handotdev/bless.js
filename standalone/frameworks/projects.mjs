// The React component, catalog, and CSS stay in bench/shared. Dependency
// installation and dependency copying occur before the build clock.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join,dirname,relative} from 'node:path'
import {copyFileSync,cpSync,constants,existsSync,mkdirSync,readFileSync,readdirSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {bench,generate} from '../../bench/fixture.mjs'
import {application} from './fixture.mjs'
import {encode,environment,json,node,pkg,lock,meta,digest,depRoot,validate} from './setup.mjs'
export const peers=['next','router','start']
const text=f=>readFileSync(f,'utf8')
const inDir=dir=>f=>join(dir,f)
const clone={recursive:true,verbatimSymlinks:true,mode:constants.COPYFILE_FICLONE}
const outputs={router:['build'],start:['.output'],next:['.next']}
const app=id=>id==='start'?'src':'app'

// Chrome asks for a tab icon after load. Serve the same small ICO from
// public/ in all four apps, keeping 404s visible to the browser verifier.
export function tabIcon(dir){
  const image=Buffer.from('00000100010001010000010020003000000016000000'+
    '28000000010000000200000001002000000000000400000000000000000000000000000000000000'+
    '1522acff00000000','hex')
  assert.equal(image.length,70)
  const file=join(dir,'public/favicon.ico')
  writeFileSync(file,image,{flag:'wx'})
  return digest(file)
}

export function generateControl(id,dir,pages){
  assert(peers.includes(id))
  const path=inDir(dir)
  mkdirSync(dir,{recursive:true})
  assert.equal(readdirSync(dir).length,0)
  let source
  if(id==='next'){
    for(const name of ['tsconfig.json','package.json','next.config.mjs','next-env.d.ts']){
      const f=join(bench,'next',name)
      if(name!=='next-env.d.ts'||existsSync(f))copyFileSync(f,path(name))
    }
    source=generate(id,pages,dir)
  }else source=application(id,pages,dir)
  if(id==='router')copyFileSync(join(import.meta.dirname,'router-node.mjs'),path('router-node.mjs'))
  const archive=lock(id)
  const from=depRoot(id)
  assert.equal(digest(join(from,'package-lock.json')),digest(archive))
  validate(id,json(archive))
  copyFileSync(archive,path('package-lock.json'))
  cpSync(join(from,'node_modules'),path('node_modules'),clone)
  const declared=meta(id)
  assert.deepEqual(json(path('package.json')),declared)
  const versions={}
  for(const [name,version] of Object.entries({...declared.dependencies,...declared.devDependencies})){
    const local=json(path(join('node_modules',name,'package.json')))
    assert.equal(version,local.version)
    versions[name]=local.version
  }
  return {id,source,icon:tabIcon(dir),lock:digest(archive),versions,build:declared.scripts.build,
    edit:digest(path(app(id)+'/view.tsx'))}
}

export function cleanControl(id,dir){
  assert(peers.includes(id))
  for(const entry of [...outputs[id],'dist','.nitro','.react-router','.tanstack','tsconfig.tsbuildinfo',
    'node_modules/.vite','node_modules/.vite-temp','node_modules/.cache',...id==='start'?['src/routeTree.gen.ts']:[]]){
    rmSync(join(dir,entry),{recursive:true,force:true})
  }
}
export function editControl(id,dir,change=true){
  const file=join(dir,app(id),'view.tsx')
  const original=text(file)
  const from='<h1>Listening room</h1>',to='<h1>Listening lounge</h1>'
  const [before,after]=change?[from,to]:[to,from]
  assert.equal(original.split(before).length,2)
  writeFileSync(file,original.replace(before,after))
}
export function inventory(dir,id){
  const hash=createHash('sha256')
  let bytes=0,files=0
  for(const folder of outputs[id]){
    for(const entry of readdirSync(join(dir,folder),{recursive:true,withFileTypes:true})
      .filter(e=>e.isFile()).map(e=>join(e.parentPath,e.name)).sort()){
      const name=relative(dir,entry)
      if(name.startsWith('.next/cache/'))continue
      const n=statSync(entry).size
      hash.update(name+'\0'+n+'\0'+digest(entry)+'\n')
      bytes+=n
      files++
    }
  }
  assert(files>0&&bytes>0)
  return {bytes,files,sha256:hash.digest('hex')}
}

export function buildControl(id,dir,home,log,phase='clean'){
  assert(peers.includes(id))
  if(phase==='clean')cleanControl(id,dir)
  mkdirSync(home,{recursive:true})
  const env={...environment(home),NODE_ENV:'production',npm_config_offline:'true'}
  const started=new Date().toISOString(),start=performance.now()
  if(phase==='edit'||phase==='restore')editControl(id,dir,phase==='edit')
  let result
  try{
    result=execFileSync(node,[pkg,'run','build'],{cwd:dir,env,timeout:360000,encoding:'utf8',maxBuffer:1<<24,stdio:['ignore','pipe','pipe']})
  }catch(error){
    writeFileSync(log,(error.stdout??'')+'\n'+(error.stderr??''))
    throw Error('Build failed for '+id+', see '+log+'\n'+text(log).slice(-1700))
  }
  const ms=performance.now()-start,ended=new Date().toISOString()
  writeFileSync(log,result)
  assert.equal(digest(join(dir,'package-lock.json')),digest(lock(id)))
  return {id,phase,started,ended,ms,command:['npm','run','build'],version:meta(id).version,
    script:meta(id).scripts.build,log:digest(log),view:digest(join(dir,app(id),'view.tsx'))}
}
if(process.argv[1]===import.meta.filename){
  const {area}=await import('./setup.mjs')
  const [id,label,count]=process.argv.slice(2)
  assert.match(label,/^[a-z0-9-]+$/)
  const base=join(area,label)
  mkdirSync(base)
  const dir=join(base,id)
  const fixture=generateControl(id,dir,Number(count||100))
  writeFileSync(join(base,'fixture.json'),encode(fixture))
  const result=buildControl(id,dir,join(base,'home'),join(base,'build.txt'))
  result.inventory=inventory(dir,id)
  console.log(result)
  writeFileSync(join(base,'build.json'),encode(result))
}
