import assert from 'node:assert/strict'
import test from 'node:test'
import {join} from 'node:path'
import {json,replay,targets} from '../vessel/shared.mjs'
import {report} from '../vessel/pack.mjs'
import {evidence,releasePath} from './release.mjs'
import {matchRelease,standardApps} from './inspect.mjs'

const release=json(releasePath)
const {apps}=json(join(evidence,'apps.json'))
const rebuilt=file=>json(join(evidence,'rebuild',file+'.json'))

test('the SDK repacks identically and the clean checkout reproduced all 18 default outputs',()=>{
  function inventory({run,started,ended,...record}){
    assert(started<ended)
    return record
  }
  const pinned=inventory(json(report(release.pack)))
  for(const copy of [json(report('p0-repack-02')),rebuilt('fresh-repack')])
    assert.deepEqual(inventory(copy),pinned)
  const clean=rebuilt('apps')
  assert.equal(clean.manifest,release.manifest)
  assert.equal(clean.version,release.version)
  const names=['faults','library','portable','record-shop','starter','stress']
  assert.deepEqual(Object.keys(clean.apps).sort(),names)
  for(const name of names){
    assert.deepEqual(clean.apps[name],apps[name])
    assert.deepEqual(Object.keys(clean.apps[name].outputs),targets)
  }
})

test('a reproducible build requires all fixture inputs, executables and target libraries',()=>{
  const inventory=json(join(evidence,'abi.json'))
  assert.equal(matchRelease(inventory,targets).verified,33)
  const linux=targets.filter(t=>t.startsWith('linux-'))
  delete inventory.architectures['darwin-arm64']
  for(const {apps} of Object.values(inventory.architectures)){
    for(const name in apps)if(!standardApps.includes(name))delete apps[name]
  }
  assert.equal(matchRelease(inventory,linux).verified,12)
  assert.throws(()=>matchRelease(inventory,targets))
  for(const change of [
    r=>delete r.apps.library,
    r=>r.apps.stress.bytes++,
    r=>r.apps.starter.inputs='changed',
    r=>r.apps.portable.sha256='changed',
    r=>r.abi.linked.push('libnode.so'),
    r=>r.host='changed'
  ]){
    const altered=structuredClone(inventory)
    change(altered.architectures['linux-x64'])
    assert.throws(()=>matchRelease(altered,linux))
  }
})

test('sanitizer output identifies the release programs and the separate C boundary harness',()=>{
  const r=json(join(evidence,'sanitizers.json'))
  replay(r.sources)
  assert.equal(r.instrument,'address,undefined')
  assert.equal(r.engine,'QuickJS-NG 0.18.0')
  const programs=['stress','faults']
  const counts=[
    'Passed 24 start/stop cycles, 60 VM lifetimes, 1848 submitted requests including 768 explicit cancellations and 72 application errors.',
    'Passed 12 database cycles, 30 VM lifetimes, 1200 statement-pool close/reopen checks, constraints and lock recovery.'
  ]
  for(const target of ['darwin-arm64','linux-arm64']){
    const {log}=r.records[target]
    assert.equal(log.length,6)
    for(const [i,app] of programs.entries()){
      assert.equal(log[i*3],'Input '+apps[app].outputs[target].sha256)
      assert.match(log[i*3+1],/^Program [a-f0-9]{64}$/)
      assert.equal(log[i*3+1],r.records['darwin-arm64'].log[i*3+1])
      assert.equal(log[i*3+2],counts[i])
    }
    assert.notEqual(log[1],log[4])
  }
})
