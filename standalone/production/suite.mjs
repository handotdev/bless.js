// Bind the established sandbox, TLS, browser, transport, cache and endurance
// tests to executables built from an installed production package.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {root,label,json,digest,save,print,sdkVersion,targets} from '../vessel/shared.mjs'
import {report} from '../vessel/pack.mjs'
import {execute} from '../vessel/verify.mjs'
import {check} from '../vessel/soak-audit.mjs'

const [tag,build,target,mode='all',duration='1830',count='1',pack=build]=process.argv.slice(2)
const exe=join(root,'.work/p0',label(build))
const source=join(exe,'apps.json')
const apps=json(source)
const receipt=json(report(label(pack)))
assert.equal(receipt.version,sdkVersion)
assert.equal(apps.manifest,receipt.manifest)
assert.deepEqual(receipt.platforms,targets)
assert.equal(apps.version,sdkVersion)
const release={builds:[]}
for(const [name,row] of Object.entries(apps.apps)){
  const {sha256}=row.outputs[target]
  assert.equal(digest(join(exe,target,label(name))),sha256)
  release.builds.push({pass:1,name,sha256,target})
}
const destination=join(root,'.work/p0/suites',label(tag))
const seconds=Number(duration), workers=Number(count)
execute({tag,target,mode,run:pack,seconds,workers,build,exe,source,hosts:receipt.hosts,release,destination})
if(mode==='soak'){
  const result=check(json(join(destination,'cases.json')),destination,exe)
  save(join(destination,'audit.json'),print(result))
  console.log('Recomputed the request windows, errors, worker statistics, durable state and retry checks.')
}
