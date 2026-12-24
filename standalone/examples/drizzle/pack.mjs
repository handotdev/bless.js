// Optional, server-only adapter. Resolve npm sources in an empty directory,
// include the portable byte implementation explicitly and keep its notices.
// Nothing here patches the app, published dependencies or the Vessel SDK.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import {existsSync,readFileSync,rmSync,statSync} from 'node:fs'
import {build,version as esbuild} from 'esbuild'
import {fresh,pins} from '../reading-list/install.mjs'
import {packageEnv} from '../../vessel/pack.mjs'
import {artifacts,copy,digest,evidence,files,hash,json,make,path,print,recording,replay,save,text} from '../../vessel/shared.mjs'

export const here=import.meta.dirname
export const folder=join(artifacts,'../drizzle')
export const name='vessel-drizzle-sqlite',version='0.1.0-alpha.1'
export const filename=name+'-'+version+'.tgz'
export const archive=join(folder,filename)
export const proof=join(evidence,'examples/drizzle-pack.json')
const entry='exports.mjs',shim='binary.mjs'
const apache=join(here,'../reading-list/public/drizzle-license.txt')
const input=join(here,'input-lock.json')
const dependencies=json(input).packages[''].dependencies
const notice='NOTICE'
const members=[notice,'index.d.ts','index.mjs','package.json']
const identity=f=>({sha256:digest(f),bytes:statSync(f).size})
function sources(){
  const {source,log}=recording()
  for(const f of [import.meta.filename,input,apache,...[entry,shim,'../reading-list/install.mjs','../reading-list/dependencies.json',
    '../../vessel/pack.mjs','../../vessel/shared.mjs','../../../package-lock.json'].map(f=>join(here,f))])log(f)
  return source
}
function lock(){
  const {packages}=json(input)
  const keys=['base64-js','buffer','drizzle-orm','ieee754']
  assert.deepEqual(Object.keys(dependencies),keys)
  assert.deepEqual(Object.keys(packages),['',...keys.map(k=>'node_modules/'+k)])
  return Object.fromEntries(keys.map(k=>{
    const meta=packages['node_modules/'+k],v=dependencies[k]
    assert.equal(meta.version,v)
    assert.equal(meta.resolved,'https://registry.npmjs.org/'+k+'/-/'+k+'-'+v+'.tgz')
    assert.match(meta.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/)
    if(k==='drizzle-orm')assert.equal(meta.integrity,pins[k].integrity)
    return [k,{version:v,license:meta.license,integrity:meta.integrity}]
  }))
}
export const heading=(k,p)=>k+' '+p.version+' ('+p.license+')'
function notices(cwd,deps){
  const lines=['This local adapter bundles selected JavaScript modules with esbuild.',
    'The source packages listed here have been combined and minified.',
    'The browser implementation of Buffer is a local import in this bundle.']
  for(const [k,dep] of Object.entries(deps)){
    const dir=join(cwd,'node_modules',k)
    const pkg=json(join(dir,'package.json'))
    assert.equal(pkg.name,k)
    assert.equal(pkg.version,dep.version)
    assert.equal(pkg.license,dep.license)
    const body=text(k==='drizzle-orm'?apache:join(dir,'LICENSE'))
    assert(body.length>500)
    lines.push(heading(k,dep),body.trimEnd())
  }
  return lines.join('\n\n')+'\n'
}
async function emit(base,online){
  const inputDir=make(join(base,'inputs')),output=make(join(base,'adapter'))
  const env={...packageEnv(base),npm_config_workspaces:'false',npm_config_offline:String(!online),
    npm_config_registry:'https://registry.npmjs.org/'}
  const npm=(cwd,...args)=>execFileSync('npm',args,{cwd,env,encoding:'utf8',timeout:180000,maxBuffer:4<<20})
  const deps=lock()
  save(join(inputDir,'package.json'),print({...json(input).packages[''],private:true,type:'module'}))
  copy(input,join(inputDir,'package-lock.json'))
  for(const f of [entry,shim])copy(join(here,f),join(inputDir,f))
  npm(inputDir,'ci','--ignore-scripts','--no-fund','--no-audit')
  assert.equal(digest(input),digest(join(inputDir,'package-lock.json')))
  const result=await build({absWorkingDir:inputDir,entryPoints:[entry],inject:['./'+shim],outfile:'index.mjs',
    bundle:true,write:false,metafile:true,platform:'neutral',mainFields:['module','main'],format:'esm',
    target:'es2022',legalComments:'inline',minify:true,charset:'utf8'})
  assert.equal(result.warnings.length,0)
  assert.equal(result.outputFiles.length,1)
  const out=result.metafile.outputs['index.mjs']
  assert.deepEqual(out.imports,[])
  for(const name of ['drizzle','sqliteTable','integer','blob','text','eq'])assert(out.exports.includes(name))
  const included=Object.fromEntries(Object.keys(deps).map(k=>[k,{files:0,bytes:0}]))
  for(const [file,{bytesInOutput}] of Object.entries(out.inputs)){
    if([entry,shim].includes(file))continue
    assert.match(file,/^node_modules\/[^/]+\//)
    assert(!file.split('/').includes('..'))
    const pkg=file.split('/')[1]
    assert(Object.hasOwn(included,pkg))
    included[pkg].files++
    included[pkg].bytes+=bytesInOutput
  }
  for(const d of Object.values(included))assert(d.files&&d.bytes)
  const code=result.outputFiles[0].contents
  assert.equal(code.length,out.bytes)
  assert(!Buffer.from(code).includes(inputDir))
  save(join(output,'index.mjs'),code)
  copy(join(inputDir,entry),join(output,'index.d.ts'))
  save(join(output,notice),notices(inputDir,deps))
  save(join(output,'package.json'),print({name,version,private:true,type:'module',license:'SEE LICENSE IN NOTICE',
    description:'Selected Drizzle SQLite exports with a local JavaScript Buffer implementation for Vessel',
    main:'./index.mjs',types:'./index.d.ts',exports:{'.':{types:'./index.d.ts',import:'./index.mjs'}},
    peerDependencies:{'drizzle-orm':dependencies['drizzle-orm']}}))
  const [packed]=JSON.parse(npm(output,'pack','--offline','--ignore-scripts','--json','--pack-destination',base))
  assert.equal(packed.filename,filename)
  assert.deepEqual(packed.files.map(f=>f.path).sort(),members)
  assert.deepEqual(files(output),members)
  const f=join(base,filename)
  const integrity='sha512-'+Buffer.from(hash(readFileSync(f),'sha512'),'hex').toString('base64')
  assert.equal(packed.integrity,integrity)
  return {deps,included,exports:out.exports,members:Object.fromEntries(members.map(k=>[k,identity(join(output,k))])),
    filename,integrity,...identity(f),esbuild,npm:npm(base,'--version').trim(),node:process.version}
}
async function twice(online,write){
  const a=fresh(),b=fresh()
  try{
    const result=await emit(a,online)
    assert.deepEqual(result,await emit(b,false))
    if(write){
      assert(!existsSync(proof)&&!existsSync(archive))
      copy(join(a,filename),archive)
      save(proof,print({name,version,source:sources(),result,builds:2,passed:true}))
    }
    assert.deepEqual(result,json(proof).result)
  }finally{
    for(const base of [a,b])rmSync(base,{recursive:true,force:true})
  }
}
export function verifyPackage(){
  const r=json(proof),p=r.result
  assert(r.passed&&r.name===name&&r.version===version&&r.builds===2)
  assert.deepEqual(r.source,sources())
  replay(r.source)
  assert.equal(p.esbuild,esbuild)
  assert.deepEqual(p.deps,lock())
  assert.equal(p.filename,filename)
  assert.deepEqual(Object.keys(p.members),members)
  assert.equal(p.members['index.d.ts'].sha256,digest(join(here,entry)))
  assert.deepEqual(identity(archive),{sha256:p.sha256,bytes:p.bytes})
  assert.equal(p.integrity,'sha512-'+Buffer.from(hash(readFileSync(archive),'sha512'),'hex').toString('base64'))
  return p
}
if(import.meta.filename===resolve(process.argv[1]??'')){
  const [mode,fetch]=process.argv.slice(2)
  assert(['--create','--rebuild','--check'].includes(mode))
  assert(!fetch||fetch==='--fetch')
  if(mode!=='--check')await twice(fetch==='--fetch',mode==='--create')
  console.log(path(archive),verifyPackage().sha256)
}
