// Always take Vessel from create-vessel, never from a workspace import.
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {readFileSync,writeFileSync,mkdirSync,rmSync,realpathSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
import {generate,root,bench} from '../../bench/fixture.mjs'
import {files,hash,artifacts,version,engine} from '../vessel/shared.mjs'
import {bundles,inspectPack} from '../vessel/pack.mjs'
import {create} from '../vessel/create.mjs'
import {area,encode,json,digest,node,pkg,environment} from './setup.mjs'
import {tabIcon,editControl} from './projects.mjs'
export const appName='listening-room'
export const cli='node_modules/vesseljs/bin/vessel.mjs'

export function generateVessel(pack,base,count){
  const input=pack==='local'?join(artifacts,'packages'):bundles(pack)
  const desc=pack==='local'?json(join(input,'manifest.json')):inspectPack(pack)
  const dir=join(base,appName)
  const start=performance.now()
  const status=create(input,[appName,'--offline'],{cwd:base,node,bin:environment(base).PATH})
  const installMs=performance.now()-start
  assert.equal(status,0)
  assert.equal(join(dir,'node_modules/vesseljs'),realpathSync(join(dir,'node_modules/vesseljs')))
  assert.equal(digest(join(dir,'vendor/vesseljs.tgz')),desc.framework.sha256)
  const sdk=join(dir,'node_modules/vesseljs')
  for(const [name,sum] of Object.entries(desc.framework.members))assert.equal(digest(join(sdk,name)),sum)
  const versions={}
  for(const name of ['vesseljs','react','react-dom','typescript','esbuild']){
    versions[name]=json(join(dir,'node_modules',name,'package.json')).version
  }
  assert.equal(versions.vesseljs,version)
  for(const dep of ['react','react-dom'])assert.equal(versions[dep],'19.3.1')
  for(const sub of ['app','public'])rmSync(join(dir,sub),{recursive:true})
  const source=generate('bless',count,dir)
  const inputs={}
  for(const f of files(join(dir,'app'))){
    const path=join(dir,'app',f)
    const code=readFileSync(path,'utf8').replaceAll('from "blessjs"','from "vesseljs"')
    writeFileSync(path,code)
    inputs[f]=digest(path)
  }
  writeFileSync(join(dir,'tsconfig.json'),readFileSync(join(bench,'bless/tsconfig.json')))
  return {id:'vessel',pack,source,inputs,icon:tabIcon(dir),installMs,versions,
    edit:digest(join(dir,'app/view.tsx')),lock:digest(join(dir,'package-lock.json')),
    archive:desc.framework.sha256,generator:desc.generator.sha256,pinned:desc.hosts['darwin-arm64'].sha256}
}
function clean(dir){
  for(const f of ['.vessel','dist','tsconfig.tsbuildinfo'])rmSync(join(dir,f),{recursive:true,force:true})
}
export function buildVessel(dir,home,log,phase='clean',standalone=true){
  assert.equal(json(join(dir,'package.json')).name,appName)
  if(phase==='clean')clean(dir)
  mkdirSync(home,{recursive:true})
  const env={...environment(home),NODE_ENV:'production',npm_config_offline:'true'}
  const command=['npm','run','build',...standalone?['--','--standalone']:[]]
  const started=new Date().toISOString(),start=performance.now()
  if(phase==='edit'||phase==='restore')editControl('vessel',dir,phase==='edit')
  let body
  try{
    body=execFileSync(node,[pkg,...command.slice(1)],{cwd:dir,env,encoding:'utf8',timeout:360000,maxBuffer:1<<22})
  }catch(error){
    writeFileSync(log,(error.stdout??'')+'\n'+(error.stderr??''))
    throw error
  }
  const ms=performance.now()-start,ended=new Date().toISOString()
  writeFileSync(log,body)
  const row={id:standalone?'vessel':'node',phase,started,ended,ms,command,version,
    script:command.slice(2).join(' '),log:digest(log),view:digest(join(dir,'app/view.tsx'))}
  if(standalone){
    const r=json(join(dir,'.vessel/build/standalone.json'))
    assert.equal(r.framework,'Vessel')
    assert.equal(r.js,engine)
    assert.equal(r.output,'dist/'+appName)
    const path=join(dir,r.output)
    assert.equal(digest(path),r.sha256)
    row.executable={target:r.target,sha256:r.sha256,host:r.hostSha256,bytes:r.bytes,sizes:r.sizes,version:r.version}
  }
  return row
}
export function inventoryVessel(dir){
  const exe=join(dir,'dist',appName)
  const bytes=readFileSync(exe)
  const manifest=json(join(dir,'.vessel/build/manifest.json'))
  const at=bytes.indexOf('BLESS-SINGLE-EXECUTABLE!')
  assert(at>0&&bytes.readUInt32LE(at+24)===1)
  const start=Number(bytes.readBigUInt64LE(at+32))
  const entry=start+5+bytes.readUInt32LE(start)
  const server=bytes.subarray(entry+4,entry+4+bytes.readUInt32LE(entry))
  const routes=manifest.routes.map(({id,pattern})=>[id,pattern])
  const browser=manifest.assets.map(a=>[a.path,digest(join(dir,'.vessel/build',a.file))])
  assert(!bytes.includes(root))
  return {bytes:bytes.length,sha256:hash(bytes),gzip:gzipSync(bytes).length,server:hash(server),
    routes:routes.length,routeHash:hash(encode(routes)),browser:hash(encode(browser)),assets:browser.length}
}
if(import.meta.filename===process.argv[1]){
  const [label,pack]=process.argv.slice(2)
  assert.match(label,/^[a-z0-9-]+$/)
  const base=join(area,label)
  mkdirSync(base)
  const fixture=generateVessel(pack,base,100)
  const dir=join(base,appName)
  const r=buildVessel(dir,join(base,'home'),join(base,'build.txt'))
  const data={fixture,build:r,inventory:inventoryVessel(dir)}
  writeFileSync(join(base,'inventory.json'),encode(data))
  console.log(r.ms,data.inventory)
}
