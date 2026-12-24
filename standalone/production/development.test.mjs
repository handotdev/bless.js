import assert from 'node:assert/strict'
import test from 'node:test'
import {checkDeveloper} from '../vessel/development.mjs'

// checkDeveloper verifies the exact input file digests, lock-selected
// packages, output hashes, watch events and cross-renderer private reads.
for(const [id,target] of [['arm','linux-arm64'],['x64','linux-x64']]){
  test(target+' offline builder reproduced both Linux targets and carried state across renderers',()=>{
    const report=checkDeveloper('p0-developer-'+id+'-02')
    assert.equal(report.target,target)
    assert.equal(report.run,'current')
    assert.equal(report.emulated,id==='x64')
    assert.equal(report.builds,4)
    assert.equal(report.blobs,80)
  })
}
