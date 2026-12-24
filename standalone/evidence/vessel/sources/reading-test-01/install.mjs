// Rehearse the documented install and record npm's own dependency lock.
// The study itself uses npm ci against those pins in a fresh project.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,realpathSync,rmSync,existsSync,copyFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {create} from '../../vessel/create.mjs'
import {packageEnv} from '../../vessel/pack.mjs'
import {artifacts,files,json,text,digest,save,print} from '../../vessel/shared.mjs'

export const here=import.meta.dirname
export const dependencies=join(here,'dependencies.json')
export const lock=join(here,'lock.json')
export const pins=json(dependencies)
export const packageDir=join(artifacts,'packages')
export const code=['books.server.ts','public/drizzle-license.txt',...files(join(here,'app')).map(f=>'app/'+f)]
export const project='reading-list'
export function fresh(){
  const base=realpathSync(mkdtempSync(join(tmpdir(),'vessel-reading-')))
  for(let f=base;;f=dirname(f)){
    assert(!existsSync(join(f,'node_modules')))
    if(f===dirname(f))break
  }
  return base
}
export function populate(base){
  assert.equal(create(packageDir,['--no-install','--',project],{cwd:base}),0)
  const dir=join(base,project)
  const sdk=digest(join(dir,'vendor/vesseljs.tgz'))
  assert.equal(sdk,json(join(packageDir,'manifest.json')).framework.sha256)
  for(const f of code){
    mkdirSync(dirname(join(dir,f)),{recursive:true})
    copyFileSync(join(here,f),join(dir,f))
  }
  return dir
}
export function verify(lockfile){
  const {packages}=lockfile
  const {framework}=json(join(packageDir,'manifest.json'))
  assert.equal(packages[''].name,project)
  assert.equal(packages['node_modules/vesseljs'].version,framework.version??json(join(packageDir,'manifest.json')).version)
  for(const [name,{version,license,integrity}] of Object.entries(pins)){
    assert.equal(packages[''].dependencies[name],version,name)
    const p=packages['node_modules/'+name]
    assert.equal(p.version,version)
    assert.equal(p.license,license)
    assert.equal(p.integrity,integrity)
    assert.equal(p.resolved,'https://registry.npmjs.org/'+name+'/-/'+name+'-'+version+'.tgz')
    assert.equal(Object.keys(p.dependencies??{}).length,0)
  }
}
export function install(base,dir,offline=true){
  const env={...packageEnv(base),npm_config_workspaces:'false',npm_config_offline:String(offline),
    npm_config_registry:'https://registry.npmjs.org/'}
  const npm=(...args)=>execFileSync('npm',args,{cwd:dir,env,encoding:'utf8',timeout:240000,maxBuffer:8<<20})
  const pkg=join(dir,'package.json'),manifest=json(pkg),output=join(dir,'package-lock.json')
  const original=json(output)
  if(!offline&&!existsSync(lock)){
    npm('install','--package-lock-only','--save-exact',...Object.entries(pins).map(([name,p])=>name+'@'+p.version))
    const next=json(output)
    verify(next)
    // These three exact package versions require no new transitive code.
    const expected=[...Object.keys(original.packages),...Object.keys(pins).map(k=>'node_modules/'+k)].sort()
    assert.deepEqual(Object.keys(next.packages).sort(),expected)
    for(const [key,v] of Object.entries(original.packages)){
      if(!key)continue
      const p=next.packages[key]
      assert.equal(p.integrity,v.integrity,key)
      assert.equal(p.version,v.version,key)
    }
    save(lock,text(output))
  }else{
    const next=json(lock)
    verify(next)
    for(const [id,p] of Object.entries(pins))manifest.dependencies[id]=p.version
    assert.deepEqual(manifest.dependencies,next.packages[''].dependencies)
    writeFileSync(pkg,print(manifest))
    copyFileSync(lock,output)
  }
  console.log(npm('ci','--ignore-scripts','--no-audit','--no-fund').trim())
  assert.equal(digest(lock),digest(output))
  for(const [name,p] of Object.entries(pins)){
    const installed=json(join(dir,'node_modules',name,'package.json'))
    assert.equal(installed.version,p.version)
    assert.equal(installed.license,p.license)
  }
  return env
}
if(process.argv[1]===import.meta.filename){
  assert.equal(process.argv[2],'--prepare')
  const base=fresh()
  try{
    const app=populate(base)
    install(base,app,false)
    console.log('Verified installed dependency pins',digest(lock))
  }finally{rmSync(base,{force:true,recursive:true})}
}
