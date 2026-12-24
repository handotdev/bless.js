import assert from 'node:assert/strict'
import {join} from 'node:path'
import test from 'node:test'
import {json,replay,targets} from '../vessel/shared.mjs'
import {evidence} from './release.mjs'

const outputs=json(join(evidence,'apps.json')).apps['record-shop'].outputs
for(const target of targets)test(target+' restored private lists on both sides of 40 live changes',()=>{
  const r=json(join(evidence,'backup',target+'.json'))
  assert.equal(r.target,target)
  assert.equal(r.sha256,outputs[target].sha256)
  assert.equal(r.node,'v22.18.0')
  assert.equal(r.sqlite,'3.50.2')
  assert.deepEqual(Object.keys(r.sources),['standalone/production/backup.mjs','standalone/tests/service.mjs'])
  replay(r.sources)
  assert(r.passed&&r.started<r.ended)
  const members=32, added=8, after=members+added
  assert.equal(r.writes,2*members+after+members+after)
  assert.equal(r.reads,6*(after+1))
  assert.deepEqual(r.copies.map(c=>[c.name,c.sessions,c.picks]),[
    ['before',members,2*members],['after',after,after]
  ])
  for(const c of r.copies){
    assert(c.pages>1&&c.bytes===c.pages*4096)
  }
  assert.doesNotMatch(JSON.stringify(r),/runout=|\/Users\/|\/tmp\/|cookie|\b[a-f0-9]{48}\b/i)
})
