#!/usr/bin/env node
// Checkout-only example installer. Use the release generator for the SDK,
// starter lock and project metadata. Copy only reviewed example input paths.
import {execFileSync,spawnSync} from 'node:child_process'
import {mkdirSync,lstatSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve,basename,dirname} from 'node:path'
import {parseArgs} from 'node:util'
import {current,here,root,digest,save,json,hash,text,sdkVersion} from './shared.mjs'

const help='Usage  npm run create:shop -- [directory] [--offline] [--no-install]'
const quote=value=>"'"+value.replaceAll("'","'\\''")+"'"
function filesFromShop(){
  const release=json(join(current,'../release.json'))
  const lock=join(current,'../evidence/apps.json')
  if(release.version!==sdkVersion || digest(lock)!==release.builds ||
      digest(join(current,'manifest.json'))!==release.manifest)throw Error('The local release record changed.')
  const {rows}=json(lock).apps['record-shop'].source
  const items=[]
  for(const [file,sha] of Object.entries(rows)){
    if(!/^(app\/|lib\/|public\/|tsconfig\.json$)/.test(file))continue
    if(file.split('/').some(x=>['..','.',''].includes(x)))throw Error('Unexpected shop file path.')
    const source=join(root,'examples/shop',file)
    let body=readFileSync(source)
    if(/\.tsx?$/.test(file)){
      body=body.toString().replaceAll(/(['"])blessjs(?=['"/])/g,'$1vesseljs')
      if(file==='lib/catalog.server.ts')body=body.replace('process.env.BLESS_SHOP_DB ??','process.env.VESSEL_SHOP_DB ?? process.env.BLESS_SHOP_DB ??')
    }
    if(hash(body)!==sha)throw Error(file+' differs from the tested shop. Restore a matching example before using this helper.')
    items.push([file,body])
  }
  if(!items.some(([f])=>f==='app/page.tsx'))throw Error('Missing record shop input list.')
  return items
}
export function installShop(args,cwd=process.env.INIT_CWD||process.cwd()){
  const {positionals,values}=parseArgs({args,allowPositionals:true,options:{
    offline:{type:'boolean'},'no-install':{type:'boolean'},help:{type:'boolean',short:'h'}
  }})
  if(values.help){console.log(help);return}
  if(positionals.length>1||positionals[0]?.trim()==='')throw Error(help)
  const target=positionals[0]??'record-shop'
  const dir=resolve(cwd,target)
  if(lstatSync(dir,{throwIfNoEntry:false}))throw Error('Choose a new directory. Existing files and links stay untouched.')
  const app=basename(dir)
  const items=filesFromShop()
  const stage=mkdtempSync(join(tmpdir(),'vessel-shop-source-'))
  const work=join(stage,'project')
  const env={PATH:process.env.PATH,LANG:'en_US.UTF-8',HOME:stage,npm_config_cache:join(root,'.work/npm'),
    npm_config_workspaces:'false',npm_config_userconfig:join(stage,'user-npmrc'),npm_config_globalconfig:join(stage,'global-npmrc'),
    npm_config_update_notifier:'false'}
  try{
    mkdirSync(work)
    execFileSync(process.execPath,[join(here,'create.mjs'),'--no-install','--',app],{cwd:work,env})
    const seed=join(work,app)
    const pkg=json(join(seed,'package.json'))
    const sdk=json(join(current,'manifest.json')).framework
    if(digest(join(seed,'vendor/vesseljs.tgz'))!==sdk.sha256)throw Error('Unexpected SDK in starter.')
    for(const f of ['.gitignore','package.json','package-lock.json','vendor/vesseljs.tgz'])items.push([f,readFileSync(join(seed,f))])
    items.push(['README.md',text(join(here,'Shop.md')).replaceAll('../../examples/shop/','').replaceAll('dist/record-shop','dist/'+pkg.name)])
    mkdirSync(dirname(dir),{recursive:true})
    mkdirSync(dir)
    for(const [f,data] of items)save(join(dir,f),data)
    if(!values['no-install']){
      const install=spawnSync('npm',['ci','--no-audit','--no-fund','--ignore-scripts','--registry=https://registry.npmjs.org/',
        values.offline?'--offline':'--prefer-offline'],{cwd:dir,env,stdio:'inherit'})
      if(install.error||install.status!==0)throw Error('Source is ready in '+dir+'. Run npm ci there to finish installation.')
    }
    console.log('\nRunout Records · Vessel\n\n  cd -- '+quote(target)+'\n'+(values['no-install']?'  npm ci\n':'')+
      '  npm run dev\n\nEdit app/page.tsx. To build one file, run npm run build -- --standalone.\n')
  }finally{rmSync(stage,{recursive:true,force:true})}
}
if(import.meta.filename===process.argv[1]){
  try{installShop(process.argv.slice(2))}
  catch(error){console.error('Vessel · '+error.message);process.exitCode=1}
}
