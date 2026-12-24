import assert from 'node:assert/strict'
import {join} from 'node:path'
import test from 'node:test'
import {digest,json,replay} from '../vessel/shared.mjs'
import {evidence} from './release.mjs'

for(const target of ['linux-arm64','linux-x64'])test(target+' full database and full log volumes recover independently',()=>{
  const r=json(join(evidence,'volume',target+'.json'))
  const expected=json(join(evidence,'apps.json')).apps['record-shop'].outputs[target]
  const {result}=r
  assert.equal(r.target,target)
  assert.equal(r.engine,'linux/arm64')
  assert.equal(r.translated,target==='linux-x64')
  assert.equal(r.image,json(join(evidence,'checks',target,'results.json')).image)
  assert.equal(r.driver,digest(join(import.meta.dirname,'volume.mjs')))
  assert.deepEqual(Object.keys(r.sources),['standalone/production/volume-client.mjs',
    'standalone/production/diagnostics.mjs','standalone/tests/service.mjs'])
  replay(r.sources)
  assert.equal(result.target,target)
  assert.equal(result.sha256,expected.sha256)
  assert(result.passed && result.ended>result.started)
  assert.equal(result.quota,2097152)
  assert.deepEqual(result.cases.map(c=>c.workers),[1,8])
  for(const c of result.cases){
    assert.equal(c.cold,result.quota)
    assert(c.reserved>0 && c.reserved<result.quota)
    assert.deepEqual(c.failures,['wal','run','exec'].map(operation=>({phase:'api',cause:'sqlite',code:13,operation})))
    assert.deepEqual(c.afterFailure,[1,1])
    assert.deepEqual(c.afterRestart,[2,3])
  }
  assert.deepEqual(result.logVolume,{dropped:33,resumed:1,rows:[1,1]})
})
