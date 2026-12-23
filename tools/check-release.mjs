// Tie independent test groups to the same distributable, browser and native
// binary. The Docker run is archived so this check stays offline.
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { digest,evidence,json,text } from '../tests/support.mjs'

const {framework,generator,native}=json('artifacts/manifest.json')
const inventory=[framework,generator]
const checksumList=inventory.map(pkg=>pkg.sha256+'  '+pkg.file).join('\n')
assert.equal(text('artifacts/SHA256SUMS').trim(),checksumList)
for (const pkg of inventory) {
  const file=join('artifacts',pkg.file)
  assert.equal(statSync(file).size,pkg.size)
  assert.equal(digest(file),pkg.sha256)
}
for (const {file,sha256} of native) {
  assert.equal(digest(join('packages/blessjs/bin',file)),sha256)
  const system=file.replace(/^bless-/,'')
  const wire=json('evidence/first/native/reliability-'+system+'.json')
  assert.equal(wire.sha256,sha256)
  assert.equal(wire.engine,'blood')
  assert.equal(wire.preservedListener,true)
}
const fresh=path=>json(join(evidence,path+'.json'))
const smoke=fresh('clean/smoke')
assert.ok(smoke.passed)
for (const pkg of inventory) assert.equal(smoke.artifacts[pkg.name],pkg.sha256)
const readme=fresh('clean/readme')
assert.ok(readme.passed)
assert.equal(readme.readme,digest('README.md'))
assert.equal(readme.generator,generator.sha256)
assert.equal(readme.runtime,framework.sha256)
assert.equal(readme.chrome,smoke.browser)
// A full document visit cancels the old tab's outstanding dev long poll.
// Keep these in the report. Even a 502 on that endpoint is a failure.
for (const failure of readme.networkErrors) assert.deepEqual(failure,['/_bless/dev','net::ERR_ABORTED'])
for (const name of ['active','blood-node','lifecycle','root-inputs','streaming']) {
  const result=fresh('integration/packed-'+name)
  assert.equal(result.runtime,framework.sha256)
  assert.ok(result.passed)
}
const visit=fresh('explain/detail')
assert.equal(visit.observed.engine,'blood')
assert.equal(visit.observed.status,200)
assert.ok(visit.observed.reply.dataBytes>0)
assert.ok(visit.observed.reply.bodyBytes<=visit.observed.reply.decodedBytes)
assert.equal(fresh('explain/unvisited').observed,null)
assert.equal(fresh('explain/increased').observed,null)
const sizes=fresh('explain/browser')
for(const [key,ref] of [['beforeChange',visit],['afterChange',fresh('explain/increased')]]){
  const read=sizes[key]
  assert.equal(read.chrome,smoke.browser)
  assert.equal(read.id,ref.build.id)
  assert.deepEqual(read.cases.map(r=>r.engine),['blood','node'])
  for (const row of read.cases) {
    assert.equal(row.jsWire,ref.build.browser.wireBytesWithGzip)
    assert.equal(row.jsGzip,ref.build.browser.gzipBytes)
  }
}
const tour=json('evidence/clean/tour.json')
assert.ok(tour.passed)
assert.equal(tour.guide,digest('START-HERE.md'))
assert.equal(tour.firstVisit.reuse.decision,'miss')
assert.equal(tour.returnVisit.reuse.reason,'Cookie')
const docs=fresh('docs/review')
assert.ok(docs.passed)
assert.equal(docs.chrome,smoke.browser)
for (const engine of ['blood','node']) {
  const shop=fresh('shop/'+engine)
  assert.equal(shop.chrome,smoke.browser)
  assert.equal(shop.engine,engine)
  assert.ok(shop.audits.length>=12)
  assert.deepEqual(shop.issues,[])
}
assert.equal(fresh('shop/blood').sourceSHA256,fresh('shop/node').sourceSHA256)
assert.equal(fresh('shop/blood').sourceSHA256,json('evidence/integration/browsers.json').proof.shop)
const deploy=json('evidence/docker/shop.json')
assert.equal(deploy.framework,framework.sha256)
assert.equal(deploy.generator,generator.sha256)
assert.equal(deploy.dockerfile,digest('Dockerfile'))
assert.deepEqual(deploy.artifacts,native)
assert.ok(deploy.passed && deploy.inside.absent && deploy.inside.uid!==0)
assert.equal(deploy.image.platform,'linux-arm64')
console.log('Install, README, integration, browser and archived two-platform evidence agree with '+framework.sha256.slice(0,12))
