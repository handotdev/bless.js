#!/usr/bin/env node
import {spawnSync,execFileSync} from 'node:child_process'
import {copyFileSync,mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {stageInstaller,stageLocalCli} from '../../tools/npm/stage-cli.mjs'
import {current,root,json,digest,text,print,sdkVersion as version} from './shared.mjs'

// Use the same current starter in the npm installer and both checkout commands.
// Historical runs call create() directly and keep the measured template and SDK.
export function afterglow(template, sdkExport=true){
  const source=join(root,'tools/npm/template')
  for(const dir of ['app','lib','public'])rmSync(join(template,dir),{recursive:true})
  const files=['app/page.tsx','app/style.css','lib/afterglow.tsx','lib/fonts.css','lib/landscape.ts','public/star.svg',
    'Dockerfile.vercel','.dockerignore','.vercelignore']
  if(!sdkExport)files.push('scripts/export.mjs')
  const pkg=join(template,'package.json')
  const app=json(pkg)
  app.scripts.export=sdkExport?'vessel export':'node scripts/export.mjs'
  writeFileSync(pkg,print(app))
  const readme=text(join(root,'tools/npm/app.md')).replaceAll('"vessel-react"','"vesseljs"')
  writeFileSync(join(template,'README.md'),readme+'\nKeep `vendor/vesseljs.tgz` with this checkout app.\n')
  for(const face of ['ibm-plex-mono','inter','sora']){
    files.push('public/type/'+face+'-LICENSE.txt')
  }
  for(const file of files){
    mkdirSync(dirname(join(template,file)),{recursive:true})
    copyFileSync(join(source,file),join(template,file))
  }
}

export function create(dir,args,{cwd,cache=join(root,'.work/npm'),node=process.execPath,bin=process.env.PATH,workspace=false,starter=workspace}={}){
  const manifest=json(join(dir,'manifest.json'))
  const {generator}=manifest
  if(generator?.name!=='create-vessel-'+version+'.tgz')throw Error('Missing or incompatible create-vessel package')
  const archive=join(dir,generator.name)
  if(digest(archive)!==generator.sha256)throw Error('The create-vessel archive does not match the local checksums.')
  const tmp=mkdtempSync(join(tmpdir(),'vessel-create-'))
  try{
    execFileSync('tar',['-xzf',archive,'-C',tmp])
    const entry=join(tmp,'package/bin/create-vessel.mjs')
    if(digest(entry)!==generator.members['bin/create-vessel.mjs']||
        digest(join(tmp,'package/runtime/vesseljs.tgz'))!==manifest.framework.sha256)
      throw Error('The starter and framework packages do not match.')
    if(starter)afterglow(join(tmp,'package/template'),workspace)
    if(workspace){
      // Keep the archived CLI intact for the historical fixtures.
      stageInstaller(entry)
      if(!args.some(arg=>['-h','--help','-v','--version'].includes(arg)))stageLocalCli(tmp)
    }
    mkdirSync(cache,{recursive:true})
    const exit=spawnSync(node,[entry,...args],{cwd:cwd??resolve(process.env.INIT_CWD||process.cwd()),
      stdio:'inherit',env:{
        ...Object.fromEntries(['NO_COLOR','FORCE_COLOR','TERM','COLORTERM','CI'].filter(key=>key in process.env).map(key=>[key,process.env[key]])),
        PATH:bin,HOME:tmp,LANG:'en_US.UTF-8',npm_config_cache:cache,
        npm_config_globalconfig:join(tmp,'empty-npmrc'),npm_config_userconfig:'/dev/null',npm_config_update_notifier:'false'}})
    if(exit.error)throw exit.error
    return exit.status??1
  }finally{rmSync(tmp,{recursive:true,force:true})}
}
if(import.meta.filename===process.argv[1]){
  const workspace=process.argv[2]==='--afterglow'
  try{process.exitCode=create(current,process.argv.slice(workspace?3:2),{workspace,starter:true})}
  catch(error){
    console.error('Vessel · '+(error.code==='ENOENT'?'Missing local starter. See standalone/START-HERE.md for the archive or build instructions.':error.message))
    process.exitCode=1
  }
}
