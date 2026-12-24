#!/usr/bin/env node
// Stage a new starter in private storage, then copy the fixed inputs. The
// destination must not exist. This works without a workspace npm install.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,lstatSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {basename,dirname,join,resolve} from 'node:path'
import {parseArgs} from 'node:util'
import {artifacts,copy,digest,evidence,files,json,print,root,save,text} from '../../vessel/shared.mjs'

const here=import.meta.dirname,reader=join(here,'../reading-list')
export const parts=['public/drizzle-license.txt',...files(join(reader,'app')).map(f=>'app/'+f)]
const help='Usage  npm run create:library -- [directory] [--offline] [--no-install]'
const quote=s=>"'"+s.replaceAll("'","'\\''")+"'"
export function scaffold(cwd,project,offline=false,noInstall=false){
  if(!project?.trim())throw Error(help)
  const target=resolve(cwd,project)
  if(lstatSync(target,{throwIfNoEntry:false}))throw Error('Choose a new directory. '+target+' already exists.')
  const bundle=json(join(evidence,'examples/drizzle-pack.json'))
  assert(bundle.passed&&bundle.name==='vessel-drizzle-sqlite'&&bundle.builds===2)
  const {name,version,result}=bundle
  assert.equal(result.filename,name+'-'+version+'.tgz')
  const pkg=join(artifacts,'../drizzle',result.filename)
  assert.equal(digest(pkg),result.sha256)
  const home=mkdtempSync(join(tmpdir(),'vessel-library-'))
  const env={HOME:home,PATH:process.env.PATH,LANG:'en_US.UTF-8',npm_config_cache:join(root,'.work/npm'),
    npm_config_userconfig:'/dev/null',npm_config_globalconfig:join(home,'empty'),npm_config_workspaces:'false',
    npm_config_offline:String(offline),npm_config_registry:'https://registry.npmjs.org/'}
  try{
    const work=join(home,'stage'),app=basename(target),seed=join(work,app)
    mkdirSync(work)
    execFileSync(process.execPath,[join(here,'../../vessel/create.mjs'),'--no-install','--',app],{cwd:work,env})
    const p=json(join(seed,'package.json')),lock=json(join(here,'app-lock.json'))
    const pins=json(join(reader,'dependencies.json')),source=json(join(reader,'lock.json'))
    assert.equal(digest(join(seed,'vendor/vesseljs.tgz')),json(join(artifacts,'packages/manifest.json')).framework.sha256)
    for(const [k,entry] of Object.entries(pins))p.dependencies[k]=entry.version
    const vendor='vendor/'+result.filename
    p.dependencies[name]='file:'+vendor
    lock.name=lock.packages[''].name=p.name
    for(const f of ['version','dependencies','devDependencies'])assert.deepEqual(p[f],lock.packages[''][f])
    const key='node_modules/'+name
    assert.deepEqual(Object.keys(lock.packages).sort(),[...Object.keys(source.packages),key].sort())
    for(const [k,pin] of Object.entries(source.packages)){
      if(!k)continue
      for(const field of ['integrity','version','resolved'])assert.equal(lock.packages[k][field],pin[field],k)
    }
    assert.equal(lock.packages[key].version,version)
    assert.equal(lock.packages[key].integrity,result.integrity)
    assert.equal(lock.packages[key].resolved,'file:'+vendor)
    mkdirSync(dirname(target),{recursive:true})
    mkdirSync(target)
    for(const f of files(seed)){
      if(['package.json','package-lock.json','README.md'].includes(f)||parts.includes(f))continue
      copy(join(seed,f),join(target,f))
    }
    for(const f of parts)copy(join(reader,f),join(target,f))
    copy(join(here,'books.server.ts'),join(target,'books.server.ts'))
    copy(pkg,join(target,vendor))
    save(join(target,'package.json'),print(p))
    save(join(target,'package-lock.json'),print(lock))
    save(join(target,'README.md'),text(join(here,'Library.md')).replaceAll('dist/reading-list','dist/'+p.name))
    if(!noInstall){
      try{
        execFileSync('npm',['ci','--no-audit','--no-fund','--ignore-scripts'],{cwd:target,env,stdio:'inherit',timeout:240000})
      }catch{
        throw Error('Source is ready in '+target+'. Run npm ci there to finish installation.')
      }
      for(const [file,d] of Object.entries(result.members))assert.equal(digest(join(target,key,file)),d.sha256)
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
