// Build from a real archive outside the workspace. A new output directory is
// required so mismatched executables and verification reports cannot mix.
import assert from 'node:assert/strict'
import {mkdtempSync, realpathSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {current,copy,make,label,root,print,save,file,json,digest,stamp,targets,sdkVersion} from '../vessel/shared.mjs'
import {bundles,packageEnv} from '../vessel/pack.mjs'
import {scaffold} from '../examples/drizzle/create.mjs'
import {command,install,apps,inputs} from '../vessel/apps.mjs'
import {installPortable,extra} from './portable.mjs'

const [tag, from = 'current', ...names] = process.argv.slice(2)
const packages = from === 'current' ? current : bundles(from)
const metadata = json(join(packages,'manifest.json'))
assert.equal(metadata.version, sdkVersion)
// Linux builders can produce both ELF executables without an Apple
// codesigning toolchain. An official three-platform release still needs
// all targets and passes through the stricter release inventory check.
const platforms=metadata.platforms.filter(t=>process.platform==='darwin'||t!=='darwin-arm64')
assert(platforms.length,'No compatible standalone target in this SDK')
const out = make(join(root,'.work/p0',label(tag)))
const temp = mkdtempSync(join(realpathSync(tmpdir()),'vessel-production-'))
const env = packageEnv(make(join(temp,'home')))
const receipt = {started:stamp(), version:sdkVersion, manifest:digest(join(packages,'manifest.json')), apps:{}}
try {
  for (const name of names.length ? names : ['record-shop','stress','starter','portable','faults','library']) {
    assert(apps.includes(name) || ['library','portable','faults'].includes(name))
    assert(!receipt.apps[name], 'Duplicate application '+name)
    const installed = name==='library' ? {app:scaffold(temp,name,true,false,packages)}
      : ['portable','faults'].includes(name) ? installPortable(packages,temp,env,name)
      : install(packages,temp,name,env)
    const {app,source=inputs(app)} = installed
    if (['library','portable','faults'].includes(name)) command(app,env,'npm','run','check')
    const row = receipt.apps[name] = {source, outputs:{}}
    for (const target of platforms) {
      assert(targets.includes(target))
      const log = command(app,env,process.execPath,'node_modules/vesseljs/bin/vessel.mjs','build','--standalone','--target',target)
      const info = json(join(app,'.vessel/build/standalone.json'))
      assert.equal(info.hostSha256, metadata.hosts[target].sha256)
      assert.equal(info.target, target)
      assert.equal(info.version, sdkVersion)
      if (name==='portable') {
        for(const [pkg,version] of Object.entries(extra[''].dependencies)) {
          assert(info.packages.some(p=>p.name===pkg && p.version===version),pkg)
        }
        row.dependencies = extra[''].dependencies
      }
      const exe = copy(join(app,'dist',name),join(out,target,name))
      row.outputs[target] = file(exe)
      assert.equal(row.outputs[target].sha256, info.sha256)
      console.log(log.trim(), row.outputs[target].sha256)
    }
  }
  receipt.ended = stamp()
  save(join(out,'apps.json'),print(receipt))
} finally { rmSync(temp, {recursive:true,force:true}) }
