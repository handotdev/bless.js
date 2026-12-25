// Review upgrades outside the timed run. CI never resolves a floating tag.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { adapters, read, save, settings, validate } from './suite.mjs'
import { checkLock, lockFor, project } from './fixture.mjs'

const registry = 'https://registry.npmjs.org/'
const exact = /^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$/
const id = family => Object.values(adapters).find(a => a.family === family)?.entry
const families = [...new Set(Object.values(adapters).map(a=>a.family))]

export function updateProject(pkg, specs) {
  assert(specs.length, 'Supply one or more exact package@version arguments')
  const updated = structuredClone(pkg)
  const names = new Set()
  for (const spec of specs) {
    const at = spec.lastIndexOf('@')
    const name = spec.slice(0,at), version = spec.slice(at+1)
    assert(at>0 && exact.test(version), 'Use an exact version for ' + spec)
    assert(!names.has(name), 'Duplicate pin for ' + name)
    names.add(name)
    const section = [updated.dependencies,updated.devDependencies].find(part=>Object.hasOwn(part,name))
    assert(section,'Only existing direct dependencies can be repinned')
    section[name]=version
  }
  assert.equal(updated.dependencies.react,updated.dependencies['react-dom'],'Update React and React DOM together')
  return updated
}

export function resolvePin(family,specs) {
  assert(families.includes(family),'Unknown framework family')
  const lock=lockFor(settings,family)
  const pkg=updateProject(project(family, lock),specs)
  if (family === 'vessel') {
    assert.match(pkg.dependencies['vessel-react'],/^0\.2\.0-alpha\.[1-9]\d*$/,'Update the Vessel release packer first')
  }
  // A fresh directory avoids platform-specific pruning from an existing node_modules.
  const scratch=mkdtempSync(join(tmpdir(),'vessel-lock-'))
  try {
    save(join(scratch,'package.json'),pkg)
    save(join(scratch,'package-lock.json'),lock)
    execFileSync('npm',['install','--package-lock-only','--ignore-scripts','--save-exact',
      '--include=dev','--include=optional','--no-fund','--no-audit','--registry='+registry],
      {cwd:scratch,stdio:'inherit',timeout:180000})
    const result=read(join(scratch,'package-lock.json'))
    checkLock(result)
    for (const key of ['dependencies','devDependencies']) assert.deepEqual(result.packages[''][key],pkg[key])
    return { pkg,lock:result }
  } finally { rmSync(scratch,{recursive:true,force:true}) }
}

function commitPin(family,{pkg,lock}) {
  const base=import.meta.dirname
  const dest=join(base,'pins',family)
  const config=structuredClone(settings)
  config.locks[family]='bench/continuous/pins/'+family+'/package-lock.json'
  validate(config)
  mkdirSync(dest,{recursive:true})
  const put=(path,data)=>{
    const stage=path+'.'+process.pid+'.tmp'
    writeFileSync(stage,data,{flag:'wx'})
    renameSync(stage,path)
  }
  const encode=data=>JSON.stringify(data,null,2)+'\n'
  if (family==='vessel') put(join(dest,'package.json'),encode(pkg))
  put(join(dest,'package-lock.json'),encode(lock))
  const path=join(base,'suite.json')
  const source=readFileSync(path,'utf8')
  const output=source.replace(JSON.stringify(settings.locks[family]),JSON.stringify(config.locks[family]))
  assert.deepEqual(JSON.parse(output),config)
  if (output!==source) put(path,output)
}

async function list(latest) {
  for (const family of families) {
    const name=id(family)
    const lock=lockFor(settings,family)
    const version=lock.packages['node_modules/'+name].version
    let suffix=''
    if (latest) {
      const res=await fetch(registry+name.replace('/','%2F')+'/latest',{redirect:'error',signal:AbortSignal.timeout(20000)})
      assert.equal(res.status,200,name)
      const info=await res.json()
      assert.equal(info.name,name)
      assert.match(info.version,exact)
      suffix=version===info.version ? ' (current latest tag)' : ' (latest tag '+info.version+')'
    }
    console.log(family.padEnd(8),name+'@'+version+suffix)
  }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [cmd='list',family,...args]=process.argv.slice(2)
  if (cmd==='list') {
    assert(!args.length && (!family || family==='--latest'))
    await list(family==='--latest')
  } else {
    assert.equal(cmd,'set','Use list [--latest] or set FAMILY PACKAGE@VERSION ... [--write]')
    assert.equal(process.versions.node,settings.node)
    const write=args.at(-1)==='--write'
    if (write) args.pop()
    const resolved=resolvePin(family,args)
    console.log(family,args.join(' '),Object.keys(resolved.lock.packages).length-1,'resolved packages')
    if (write) commitPin(family,resolved)
    console.log(write ? 'Review pins and run the smoke profile before committing.' : 'Preview only. Add --write to apply.')
  }
}
