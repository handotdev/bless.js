import assert from 'node:assert/strict'
import test from 'node:test'
import {join} from 'node:path'
import {json,replay,targets} from '../vessel/shared.mjs'
import {evidence} from './release.mjs'

const binaries=json(join(evidence,'apps.json')).apps['record-shop'].outputs
for(const target of targets)test(target+' matched interleaved responses to dispatch errors, delivery records and traces',()=>{
  const r=json(join(evidence,'log-load',target+'.json'))
  assert.equal(r.target,target)
  assert.equal(r.sha256,binaries[target].sha256)
  assert.deepEqual(Object.keys(r.sources),['standalone/production/log-load.mjs',
    'standalone/production/diagnostics.mjs','standalone/tests/service.mjs'])
  replay(r.sources)
  assert(r.passed && r.started<r.ended)
  assert.deepEqual(r.runs.map(row=>row.workers),[1,8])
  for(const row of r.runs){
    const sessions=32, exchanges=sessions*(320+2)+1
    const failedWrites=sessions*4
    assert.equal(row.activeWorkers,row.workers)
    assert.equal(row.sessions,sessions)
    assert.equal(row.replies,exchanges)
    assert.equal(row.events,exchanges)
    assert.equal(row.traces,exchanges)
    assert.equal(row.failedWrites,failedWrites)
    assert.deepEqual(row.statuses,{200:exchanges-failedWrites,500:failedWrites})
    assert.deepEqual(row.sqlite,{1811:failedWrites})
    assert.equal(row.droppedEvents,0)
    assert.equal(row.capacityRefusals,0)
    assert.equal(row.deliveredAll,true)
  }
})
