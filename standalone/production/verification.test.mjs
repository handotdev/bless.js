// Check the retained outputs independently of optional binaries, Docker,
// local compiler inputs and browser installations.
import assert from 'node:assert/strict'
import test from 'node:test'
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {drivers} from '../vessel/drivers.mjs'
import {application,groups} from '../vessel/verify.mjs'
import {digest,json,files,hash,targets,root} from '../vessel/shared.mjs'
import {evidence,releasePath} from './release.mjs'

const release=json(releasePath)
const installed=json(join(evidence,'apps.json'))
for(const target of targets)test(target+' regression reports match the release and drivers',()=>{
  const dir=join(evidence,'regression',target)
  const r=json(join(dir,'cases.json'))
  assert.equal(r.source,release.builds)
  assert.equal(r.build,release.tag)
  assert.equal(r.target,target)
  assert.equal(r.passed,true)
  assert.equal(r.driver,digest(join(root,'standalone/vessel/verify.mjs')))
  const expected=drivers(r.tag,r.hosts)
  assert.deepEqual(r.sources,expected.sources)
  assert.deepEqual(r.materialized,expected.materialized)
  assert.deepEqual(r.tests,groups(target))
  assert.deepEqual(r.commands.map(row=>row.id),r.tests)
  assert.deepEqual(files(dir),[...Object.keys(r.artifacts),'cases.json'].sort())
  for(const [name,hash] of Object.entries(r.artifacts))assert.equal(digest(join(dir,name)),hash,name)
  for(const row of r.commands){
    const {id,name,sha256}=row
    assert(row.passed && row.ended>=row.started,id)
    assert.equal(name,application(id))
    assert.equal(sha256,installed.apps[name].outputs[target].sha256,id)
    assert.equal(r.files[name],sha256)
    assert.equal(row.output,r.artifacts[id+'.json'])
    const result=json(join(dir,id+'.json'))
    if(id==='regression'){
      assert.deepEqual(result.checks.map(q=>q.name),['integrity','parallel','cache','transport','lifecycle','budget'])
      for(const check of result.checks)assert(check.passed && check.code===0)
      for(const app of ['stress','record-shop'])
        assert.equal(result.files['standalone/artifacts/vessel/'+target+'/'+app],r.files[app])
      continue
    }
    assert.equal(result.sha256??result.binarySha256,sha256,id)
    if('passed' in result)assert.equal(result.passed,true,id)
    if(target==='darwin-arm64')continue
    assert.equal(result.target,target)
    assert.equal(result.emulation,target==='linux-x64')
    assert.equal(result.container.user,'65532:65532')
    assert.equal(result.container.rootReadOnly,true)
    assert.equal(result.container.network,'none')
    assert.equal(result.container.path,id==='trace'?'/strace':'/bin/renamed-app')
    assert(!result.container.files.some(f=>/node_modules|node$|\.[mc]?jsx?$/.test(f)))
    if(id==='trace')assert.equal(result.trace.sha256,hash(gunzipSync(readFileSync(join(dir,'trace.syscalls.gz')))))
  }
})
