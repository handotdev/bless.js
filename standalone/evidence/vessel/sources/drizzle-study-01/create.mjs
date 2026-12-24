#!/usr/bin/env node
// Create a new example from the actual local generator and pinned npm inputs.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {copyFileSync,constants,existsSync,lstatSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join,resolve} from 'node:path'
import {parseArgs} from 'node:util'
import {create} from '../../vessel/create.mjs'
import {artifacts,copy,digest,evidence,files,json,print,root} from '../../vessel/shared.mjs'

const here=import.meta.dirname,reader=join(here,'../reading-list')
export const parts=['public/drizzle-license.txt',...files(join(reader,'app')).map(f=>'app/'+f)]
const packageDir=join(artifacts,'packages')
const help='Usage  node standalone/examples/drizzle/create.mjs [directory] [--offline]'
export function scaffold(cwd,project,offline=false){
  const target=resolve(cwd,project)
  if(lstatSync(target,{throwIfNoEntry:false}))throw Error('Choose a new directory. '+target+' already exists.')
  const bundle=json(join(evidence,'examples/drizzle-pack.json'))
  assert(bundle.passed&&bundle.name==='vessel-drizzle-sqlite'&&bundle.builds===2)
  const {name,version,result}=bundle
  assert.equal(result.filename,name+'-'+version+'.tgz')
  const pkg=join(artifacts,'../drizzle',result.filename)
  assert.equal(digest(pkg),result.sha256)
  const source=json(join(reader,'lock.json')),pins=json(join(reader,'dependencies.json'))
  assert.equal(create(packageDir,['--no-install','--',project],{cwd}),0)
  const manifest=join(target,'package.json'),p=json(manifest)
  const lock=join(target,'package-lock.json')
  assert.equal(digest(join(target,'vendor/vesseljs.tgz')),json(join(packageDir,'manifest.json')).framework.sha256)
  for(const [k,entry] of Object.entries(pins))p.dependencies[k]=entry.version
  assert.deepEqual(p.dependencies,source.packages[''].dependencies)
  assert.deepEqual(p.devDependencies,source.packages[''].devDependencies)
  const vendor='vendor/'+result.filename
  copy(pkg,join(target,vendor))
  p.dependencies[name]='file:'+vendor
  source.name=source.packages[''].name=p.name
  writeFileSync(manifest,print(p))
  writeFileSync(lock,print(source))
  for(const f of parts){
    mkdirSync(dirname(join(target,f)),{recursive:true})
    copyFileSync(join(reader,f),join(target,f),constants.COPYFILE_FICLONE)
  }
  copy(join(here,'books.server.ts'),join(target,'books.server.ts'))
  const home=mkdtempSync(join(tmpdir(),'vessel-library-'))
  const env={HOME:home,PATH:process.env.PATH,LANG:'en_US.UTF-8',npm_config_cache:join(root,'.work/npm'),
    npm_config_userconfig:'/dev/null',npm_config_globalconfig:join(home,'empty'),npm_config_workspaces:'false',
    npm_config_offline:String(offline),npm_config_registry:'https://registry.npmjs.org/'}
  const npm=(...args)=>execFileSync('npm',[...args,'--no-audit','--no-fund','--ignore-scripts'],
    {cwd:target,env,stdio:'inherit',timeout:240000})
  try{
    npm('install','--package-lock-only')
    const installed=json(lock).packages
    const key='node_modules/'+name
    assert.deepEqual(Object.keys(installed).sort(),[...Object.keys(source.packages),key].sort())
    for(const [k,pin] of Object.entries(source.packages)){
      if(!k)continue
      for(const field of ['integrity','version','resolved'])assert.equal(installed[k][field],pin[field],k)
    }
    assert.equal(installed[key].version,version)
    assert.equal(installed[key].integrity,result.integrity)
    assert.equal(installed[key].resolved,'file:'+vendor)
    npm('ci')
    for(const [file,d] of Object.entries(result.members))assert.equal(digest(join(target,key,file)),d.sha256)
    assert(!existsSync(join(target,'library.sqlite')))
    return target
  }finally{rmSync(home,{recursive:true,force:true})}
}
if(import.meta.filename===process.argv[1]){
  try{
    const {positionals,values}=parseArgs({allowPositionals:true,options:{offline:{type:'boolean'},help:{type:'boolean',short:'h'}}})
    if(values.help)console.log(help)
    else{
      if(positionals.length>1)throw Error(help)
      const app=scaffold(resolve(process.env.INIT_CWD||process.cwd()),positionals[0]??'library',values.offline)
      console.log('\nLibrary ready. From '+app+' run npm run dev or npm run build -- --standalone.')
    }
  }catch(e){console.error('Vessel · '+e.message);process.exitCode=1}
}
