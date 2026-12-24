#!/usr/bin/env node
// Stage a new starter in private storage, then copy the fixed inputs. The
// destination must not exist. This works without a workspace npm install.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,lstatSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {basename,dirname,join,resolve} from 'node:path'
import {parseArgs} from 'node:util'
import {create} from '../../vessel/create.mjs'
import {current,copy,digest,files,json,print,root,save,text} from '../../vessel/shared.mjs'

const here=import.meta.dirname,reader=join(here,'../reading-list')
export const parts=['public/drizzle-license.txt',...files(join(reader,'app')).map(f=>'app/'+f)]
const help='Usage  npm run create:library -- [directory] [--offline] [--no-install]'
const quote=s=>"'"+s.replaceAll("'","'\\''")+"'"
export function scaffold(cwd,project,offline=false,noInstall=false,packages=current){
  if(!project?.trim())throw Error(help)
  const target=resolve(cwd,project)
  if(lstatSync(target,{throwIfNoEntry:false}))throw Error('Choose a new directory. '+target+' already exists.')
  const metadata=json(join(packages,'manifest.json'))
  const {framework}=metadata
  const home=mkdtempSync(join(tmpdir(),'vessel-library-'))
  const env={HOME:home,PATH:process.env.PATH,LANG:'en_US.UTF-8',npm_config_cache:join(root,'.work/npm'),
    npm_config_userconfig:'/dev/null',npm_config_globalconfig:join(home,'empty'),npm_config_workspaces:'false',
    npm_config_offline:String(offline),npm_config_registry:'https://registry.npmjs.org/'}
  try{
    const work=join(home,'stage'),app=basename(target),seed=join(work,app)
    mkdirSync(work)
    assert.equal(create(packages,['--no-install','--',app],{cwd:work}),0)
    const p=json(join(seed,'package.json')),lock=json(join(seed,'package-lock.json'))
    const pins=json(join(reader,'dependencies.json')),source=json(join(reader,'lock.json'))
    assert.equal(digest(join(seed,'vendor/vesseljs.tgz')),framework.sha256)
    assert.equal(lock.packages['node_modules/vesseljs'].integrity,framework.integrity)
    // Keep the generator's SDK and compiler lock unchanged. Only add the
    // three tested direct dependencies, each pinned by registry integrity.
    for(const [k,entry] of Object.entries(pins)){
      const key='node_modules/'+k
      const pin=source.packages[key]
      assert.equal(pin.version,entry.version)
      assert.equal(pin.integrity,entry.integrity)
      assert.equal(pin.license,entry.license)
      assert.equal(pin.resolved,'https://registry.npmjs.org/'+k+'/-/'+k+'-'+entry.version+'.tgz')
      assert.equal(Object.keys(pin.dependencies??{}).length,0)
      if(lock.packages[key])assert.equal(lock.packages[key].integrity,pin.integrity)
      else lock.packages[key]=pin
      lock.packages[''].dependencies[k]=p.dependencies[k]=pin.version
    }
    mkdirSync(dirname(target),{recursive:true})
    mkdirSync(target)
    for(const f of ['.gitignore','tsconfig.json','vendor/vesseljs.tgz'])
      copy(join(seed,f),join(target,f))
    for(const f of parts)copy(join(reader,f),join(target,f))
    copy(join(here,'books.server.ts'),join(target,'books.server.ts'))
    save(join(target,'package.json'),print(p))
    save(join(target,'package-lock.json'),print(lock))
    save(join(target,'README.md'),text(join(here,'Library.md')).replaceAll('dist/reading-list','dist/'+p.name))
    if(!noInstall){
      try{
        execFileSync('npm',['ci','--no-audit','--no-fund','--ignore-scripts'],{cwd:target,env,stdio:'inherit',timeout:240000})
      }catch{
        throw Error('Source is ready in '+target+'. Run npm ci there to finish installation.')
      }
      for(const [key,d] of Object.entries(pins))assert.equal(json(join(target,'node_modules',key,'package.json')).version,d.version)
    }
    assert(!existsSync(join(target,'library.sqlite')))
    return target
  }finally{rmSync(home,{recursive:true,force:true})}
}
if(import.meta.filename===process.argv[1]){
  try{
    const {positionals,values}=parseArgs({allowPositionals:true,options:{
      offline:{type:'boolean'},'no-install':{type:'boolean'},help:{type:'boolean',short:'h'}
    }})
    if(values.help)console.log(help)
    else{
      if(positionals.length>1)throw Error(help)
      const name=positionals[0]??'library'
      scaffold(resolve(process.env.INIT_CWD||process.cwd()),name,values.offline,values['no-install'])
      console.log('\nReading list · Vessel and Drizzle\n\n  cd -- '+quote(name)+'\n'+(values['no-install']?'  npm ci\n':'')+
        '  npm run dev\n\nEdit books.server.ts for queries. Build one file with npm run build -- --standalone.\n')
    }
  }catch(e){console.error('Vessel · '+e.message);process.exitCode=1}
}
