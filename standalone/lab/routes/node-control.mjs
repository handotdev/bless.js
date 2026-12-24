// A sensitivity run against a faster direct Node control. Never touch the
// shipped package or previous fixture. Use a fresh offline installation,
// finish both production builds, then change only the installed JS matcher.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {lstatSync,realpathSync,writeFileSync} from 'node:fs'
import {path,digest,hash,artifacts,json,label,root,make} from '../../vessel/shared.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {resources,report} from '../../frameworks/trials.mjs'
import {appName} from '../../frameworks/vessel.mjs'
import {receipt} from '../../vessel/native.mjs'
import {audit as fullAudit} from './run.mjs'
import {build} from './fixture.mjs'
import {programs,program} from './traffic.mjs'
import {local} from './transform.mjs'
import {replacement,before,after,receipt as tests} from './check-js.mjs'

const target='darwin-arm64'
function validate(r){
  const parent=join(evidence(r.baseline),'run.json')
  const p=json(parent)
  assert(p.passed&&p.tag===r.baseline&&!p.modified)
  assert.equal(digest(parent),r.source[path(parent)])
  assert.deepEqual(r.test,p.test)
  for(const f of ['host','order','inputDigest','additions','payload','patterns','transforms','inventory','indexed'])
    assert.deepEqual(r[f],p[f],f)
  const {proof,original,changed}=r.modified
  assert.equal(changed,hash(replacement()))
  assert.equal(original,digest(before))
  assert.notEqual(original,changed)
  const verdict=json(tests(proof))
  assert.equal(changed,verdict.installed)
  assert.equal(verdict.source[path(before)],original)
  assert.equal(verdict.source[path(after)],digest(after))
  assert(verdict.total>0&&verdict.hits>0)
  assert.equal(r.source[path(tests(proof))],digest(tests(proof)))
}
async function measure(tag,baseline,proof){
  const parent=join(evidence(label(baseline)),'run.json')
  const {host,test}=json(parent)
  const ctx=resources(tag,test,import.meta.filename)
  const {base,data:r}=ctx
  r.baseline=baseline
  r.host=label(host)
  const {original,transformed}=programs()
  Object.assign(r.source,original)
  for(const f of [join(artifacts,'packages/manifest.json'),receipt(host,target),receipt('release-01',target),
    local('run.mjs'),local('traffic.mjs'),local('fixture.mjs'),local('build.mjs'),local('transform.mjs'),
    local('check-js.mjs'),parent,tests(proof),before,after,join(root,'standalone/frameworks/io.mjs')])
    r.source[path(f)]=digest(f)
  r.transforms=transformed
  const {exercise}=await program(make(join(base,'traffic')))
  await exercise(ctx,job=>{
    const apps=build(job)
    const module=join(base,appName,'node_modules/vesseljs/src/match.mjs')
    assert.equal(realpathSync(module),module)
    assert(lstatSync(module).isFile()&&lstatSync(module).nlink===1)
    const old=digest(module)
    assert.equal(old,digest(before))
    writeFileSync(module,replacement())
    r.modified={original:old,changed:digest(module),proof}
    validate(r)
    return apps
  })
}
function audit(tag){
  const r=json(join(evidence(tag),'run.json'))
  validate(r)
  return {...fullAudit(tag),modified:r.modified,baseline:r.baseline}
}
if(process.argv[1]===import.meta.filename){
  const [tag,baseline,proof]=process.argv.slice(2)
  if(!['--check','--score'].includes(baseline))await measure(tag,baseline,proof)
  report(audit(tag),baseline==='--check')
}
