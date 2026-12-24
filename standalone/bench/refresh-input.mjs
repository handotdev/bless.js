// Reconstruct the exact working copy including its uncommitted Refresh inputs.
// Only a private test installation is modified.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {mkdirSync,copyFileSync,readFileSync} from 'node:fs'
import {root, digest,json} from '../../tests/support.mjs'

export function installRefresh(side,dir){
  assert(['baseline','release'].includes(side))
  const before=side==='baseline'
  const packages=join(root,before?'artifacts':'standalone/artifacts/packages')
  const {framework}=json(join(packages,'manifest.json'))
  const archive=join(packages,framework.file)
  assert.equal(digest(archive),framework.sha256)
  const meta={archive:framework.sha256}
  const dest=join(dir,'node_modules/blessjs')
  mkdirSync(dest)
  execFileSync('tar',['-xzf',archive,'--strip-components','1'],{cwd:dest})
  if(before){
    const path=join(root,'standalone/evidence/baseline')
    const changes=join(path,'preserve.patch'),bootstrap=join(path,'preserve-dev-deps.mjs')
    meta.tracked=digest(changes)
    meta.bootstrap=digest(bootstrap)
    const input=readFileSync(changes,'utf8').split(/^diff --git a\/tests\//m)[0]
    execFileSync('patch',['-p3','-s','-f'],{cwd:dest,input})
    copyFileSync(bootstrap,join(dest,'src/dev-deps.mjs'))
  }
  meta.native=digest(join(dest,'bin/bless-'+process.platform+'-'+process.arch))
  meta.inputs=Object.fromEntries(['dev.mjs','dev-deps.mjs','dev-entry.mjs','dev-outputs.mjs','build.mjs'].map(f=>[f,digest(join(dest,'src',f))]))
  return meta
}

// Keep the package and app at the same relative depth in every Bless
// comparison. Bundler output names can depend on relative input paths.
export function prepareRelease(scratch){
  const parent=join(scratch,'release'),work=join(parent,'bench')
  mkdirSync(join(parent,'node_modules'),{recursive:true})
  mkdirSync(join(work,'home'),{recursive:true})
  const installed=installRefresh('release',parent)
  return {work,installed,cli:installedCli(work)}
}
export const installedCli=work=>join(work,'../node_modules/blessjs/bin/bless.mjs')
