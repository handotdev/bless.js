import assert from 'node:assert/strict'
import test from 'node:test'
import {join} from 'node:path'
import {drivers} from '../vessel/drivers.mjs'
import {checkRetained} from '../vessel/soak-audit.mjs'
import {json,files,targets,root,digest} from '../vessel/shared.mjs'
import {evidence} from './release.mjs'

const base=join(evidence,'endurance')
const receipt=join(base,'apps.json')
const shop=json(join(evidence,'apps.json')).apps['record-shop']
// A subsequent repackage changed landing and crate. Require identical
// shop sources and all three executables before using the endurance runs.
assert.deepEqual(json(receipt).apps['record-shop'],shop)

for(const target of targets)for(const workers of [1,8]){
  test(target+' with '+workers+' worker(s) sustained 32 private sessions and recovered after restart',()=>{
    const dir=join(base,target+'-'+workers)
    const cases=json(join(dir,'cases.json'))
    const hash=shop.outputs[target].sha256
    assert.equal(cases.source,digest(receipt))
    assert.equal(cases.driver,digest(join(root,'standalone/vessel/verify.mjs')))
    assert.equal(cases.target,target)
    assert.equal(cases.workers,workers)
    assert.equal(cases.seconds,1830)
    assert.equal(cases.mode,'soak')
    assert.equal(cases.passed,true)
    assert.equal(cases.files['record-shop'],hash)
    const expected=drivers(cases.tag,cases.hosts)
    // The first runs captured the old browser-only starter check, unused
    // by the soak. All materialized programs must match in both runs.
    if(workers===1)expected.sources['standalone/vessel/ui.mjs']='2f2d36ce9d00dc2c717149dc0b78236282026731743b58100349c3a17d106e9f'
    assert.deepEqual(cases.sources,expected.sources)
    assert.deepEqual(cases.materialized,expected.materialized)
    assert.deepEqual(cases.commands.map(c=>c.id),['soak'])
    const command=cases.commands[0]
    assert(command.passed && command.name==='record-shop')
    assert.equal(command.sha256,hash)
    assert.equal(command.output,cases.artifacts['soak.json'])
    assert.deepEqual(files(dir),[...Object.keys(cases.artifacts),'audit.json','cases.json'].sort())
    for(const [file,expected] of Object.entries(cases.artifacts))assert.equal(digest(join(dir,file)),expected)
    // Recompute every request window, SQLite check, fault cycle, resource
    // sample and timing distribution from the compressed rows and VM data.
    const audit=checkRetained(cases,dir,hash)
    assert.deepEqual(audit,json(join(dir,'audit.json')))
    const raw=json(join(dir,audit.raw))
    assert.equal(audit.faults,61)
    assert.equal(audit.fds.first,audit.fds.last)
    assert.equal(audit.totals.aborted,raw.probes.length)
    assert.equal(raw.vm.reduce((n,v)=>n+v.last.faults,0),raw.probes.length)
    for(const {last} of raw.vm){
      for(const name of ['dbErrors','dbBusy','timeouts','droppedEvents','capacityRefusals',
        'uploadBytes','inputBytes','responseBytes'])assert.equal(last[name],0,name)
      assert(last.dbPrepares>0 && last.dbReuses>0)
    }
    if(target==='darwin-arm64')return
    const linux=json(join(dir,'soak.json'))
    assert.equal(linux.emulation,target==='linux-x64')
    assert.equal(linux.binarySha256,hash)
    assert(linux.passed && linux.restart && linux.container.rootReadOnly)
    assert.equal(linux.container.network,'none')
    assert.equal(linux.container.user,'65532:65532')
  })
}
