#!/usr/bin/env node
import {spawnSync,execFileSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {artifacts,root,json,digest,version} from './shared.mjs'

export function create(dir,args,{cwd,cache=join(root,'.work/npm'),node=process.execPath,bin=process.env.PATH}={}){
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
    mkdirSync(cache,{recursive:true})
    const exit=spawnSync(node,[entry,...args],{cwd:cwd??resolve(process.env.INIT_CWD||process.cwd()),
      stdio:'inherit',env:{PATH:bin,HOME:tmp,LANG:'en_US.UTF-8',npm_config_cache:cache,
        npm_config_globalconfig:join(tmp,'empty-npmrc'),npm_config_userconfig:'/dev/null',npm_config_update_notifier:'false'}})
    if(exit.error)throw exit.error
    return exit.status??1
  }finally{rmSync(tmp,{recursive:true,force:true})}
}
if(import.meta.filename===process.argv[1]){
  try{process.exitCode=create(join(artifacts,'packages'),process.argv.slice(2))}
  catch(error){
    console.error('Vessel · '+(error.code==='ENOENT'?'Missing local starter. See standalone/START-HERE.md for the archive or build instructions.':error.message))
    process.exitCode=1
  }
}
