// Only the fixture's direct and transitive test dependencies are added to
// the freshly installed SDK lock. An overlap must have the same integrity.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {renameSync,writeFileSync,existsSync} from 'node:fs'
import {freshProject,command,inputs} from '../vessel/apps.mjs'
import {copy,files,json,make,print} from '../vessel/shared.mjs'

export const source = join(import.meta.dirname,'portable')
export const extra = json(join(source,'dependencies.json')).packages

export function installPortable(packages,parent,env,name='portable') {
  const app = freshProject(packages,parent,name)
  const starter = make(join(parent,'starter-'+name))
  for (const dir of ['app','lib','public']) {
    if (existsSync(join(app,dir))) renameSync(join(app,dir),join(starter,dir))
  }
  if (name==='faults') {
    const dir=join(import.meta.dirname,'faults')
    for (const f of files(dir)) copy(join(dir,f),join(app,f))
    return {app,source:inputs(app)}
  }
  assert.equal(name,'portable')
  for(const f of files(source)) if(f!=='dependencies.json') copy(join(source,f),join(app,f))
  addPortableDependencies(app)
  command(app,env,'npm','ci','--offline','--no-fund','--no-audit','--ignore-scripts')
  return {app,source:inputs(app)}
}

export function addPortableDependencies(app) {
  const manifest = json(join(app,'package.json'))
  const lock = json(join(app,'package-lock.json'))
  for (const group of ['dependencies','devDependencies']) {
    Object.assign(manifest[group],extra[''][group])
    lock.packages[''][group]=manifest[group]
  }
  for (const [key,value] of Object.entries(extra)) {
    if (!key) continue
    assert.match(key,/^node_modules\//)
    assert.match(value.integrity,/^sha512-/)
    if (lock.packages[key]) assert.equal(lock.packages[key].integrity,value.integrity,key)
    else lock.packages[key]=value
  }
  writeFileSync(join(app,'package.json'),print(manifest))
  writeFileSync(join(app,'package-lock.json'),print(lock))
}
