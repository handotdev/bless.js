import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { json, root } from './support.mjs'

// The website lock pins both the package version and integrity. Always use
// the same validation as the candidate before extracting a rollback SDK.
export function websiteSDK(archive) {
  const {version,integrity} = json(join(root,'examples/docs/package-lock.json')).packages['node_modules/vessel-react']
  const {runtimes} = json(join(root,'.work/npm-release/manifest.json'))
  console.log('Starting the rollout from the locked website package',version)
  return {sdkDir:dirname(archive),manifest:{version,runtimes,framework:{filename:basename(archive),integrity}}}
}

// Exercise the checked tarball inside the repository, borrowing the same
// exact React and TypeScript versions across compiler variants. npm-install
// separately tests the published installation flow with a loopback registry.
export function testSDK(app, {stage=join(root,'.work/npm-release'),target=process.platform+'-'+process.arch,
  manifest=json(join(stage,'manifest.json')), sdkDir=stage, runtimeDir=stage}={}) {
  function checked(dir,item) {
    assert.match(item.filename,/^[a-z0-9.-]+\.tgz$/)
    const bytes = readFileSync(join(dir,item.filename))
    assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),item.integrity)
    return bytes
  }
  const dest = join(app,'node_modules/vessel-react')
  mkdirSync(dest,{recursive:true})
  execFileSync('tar',['-xzf','-','--strip-components','1','-C',dest],{input:checked(sdkDir,manifest.framework)})
  assert.equal(json(join(dest,'package.json')).version,manifest.version)
  if (manifest.runtimes) {
    const item = manifest.runtimes[target]
    mkdirSync(join(app,'vendor'))
    writeFileSync(join(app,'vendor',item.filename),checked(runtimeDir,item))
  } else {
    // The pinned upstream comparison SDK already contains the three hosts.
    assert.match(manifest.revision,/^[a-f0-9]{40}$/)
    const folder = join(dest,'bin/standalone',target)
    const inventory = json(join(root,'standalone/production/packages/manifest.json')).hosts[target]
    assert.deepEqual(json(join(folder,'host.json')),inventory)
    assert.equal(createHash('sha256').update(readFileSync(join(folder,'vessel'))).digest('hex'),inventory.sha256)
  }
  for (const name of ['react','react-dom','scheduler'])
    cpSync(join(root,'node_modules',name),join(app,'node_modules',name),{recursive:true})
  writeFileSync(join(app,'package.json'),JSON.stringify({name:basename(app),private:true,type:'module'}))
  return join(dest,'bin/vessel.mjs')
}
