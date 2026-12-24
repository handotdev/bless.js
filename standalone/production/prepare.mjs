// Seed the workspace-local test cache with one disposable, locked install.
// This includes the generator, portable fixture and reading-list packages.
// Normal builds and tests stay offline even after a partially failed install.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {parseArgs} from 'node:util'
import {digest,json,make,root} from '../vessel/shared.mjs'
import {packageEnv} from '../vessel/pack.mjs'
import {addPortableDependencies} from './portable.mjs'

const {values}=parseArgs({options:{fetch:{type:'boolean'}}})
const temp=mkdtempSync(join(tmpdir(),'vessel-prepare-'))
try{
  const env=packageEnv(make(join(temp,'home')))
  const app=join(temp,'production-tests')
  execFileSync(process.execPath,[join(root,'standalone/examples/drizzle/create.mjs'),app,'--no-install'],
    {cwd:temp,env,stdio:['ignore','pipe','inherit']})
  addPortableDependencies(app)
  const lock=join(app,'package-lock.json')
  const pin=digest(lock)
  for(const [name,item] of Object.entries(json(lock).packages)){
    if(!name)continue
    assert.match(item.integrity,/^sha512-[a-zA-Z0-9+/]{86}==$/)
    if(name==='node_modules/vesseljs')assert.equal(item.resolved,'file:vendor/vesseljs.tgz')
    else assert.match(item.resolved,/^https:\/\/registry\.npmjs\.org\/[^?#]+\.tgz$/)
  }
  if(values.fetch)env.npm_config_offline='false'
  execFileSync('npm',['ci','--ignore-scripts','--no-audit','--no-fund',
    '--registry=https://registry.npmjs.org/',values.fetch?'--prefer-offline':'--offline'],
    {cwd:app,env,stdio:'inherit',timeout:300000})
  assert.equal(digest(lock),pin)
  console.log('Verified the production fixture install for',process.platform+'-'+process.arch)
}finally{
  rmSync(temp,{recursive:true,force:true})
}
