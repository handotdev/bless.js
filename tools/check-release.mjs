// Tie independent test groups to the same distributable, browser and native
// binary. The Docker run is archived so this check stays offline.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { digest,evidence,json,text } from '../tests/support.mjs'

const {framework,generator,native}=json('artifacts/manifest.json')
const guide=text('START-HERE.md')
const onboarding=text('README.md')
const review=text('VERIFICATION.md')
const inventory=[framework,generator]
const checksumList=inventory.map(pkg=>pkg.sha256+'  '+pkg.file).join('\n')
assert.equal(text('artifacts/SHA256SUMS').trim(),checksumList)
for (const pkg of inventory) {
  const file=join('artifacts',pkg.file)
  assert.equal(statSync(file).size,pkg.size)
  assert.equal(digest(file),pkg.sha256)
  assert.ok(review.includes(pkg.sha256) && review.includes(pkg.size.toLocaleString('en-US')),'Stale package in VERIFICATION.md')
}
for (const {file,sha256} of native) {
  assert.equal(digest(join('packages/blessjs/bin',file)),sha256)
  assert.ok(review.includes(sha256),'Stale listener in VERIFICATION.md')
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
assert.equal(readme.cold,false)
assert.equal(readme.commands[0],'npx --yes ./'+generator.file+' my-app')
assert.ok(readme.commands.includes("npm run explain -- '/crate?q=i'"))
assert.equal(readme.chrome,smoke.browser)
assert.deepEqual(readme.stops.map(s=>[s.dev,s.leftover]),[[true,[]],[false,[]]])
// A full document visit can cancel a dev poll. Even a 502 is a failure.
for(const failure of readme.networkErrors) assert.deepEqual(failure,['/_bless/dev','net::ERR_ABORTED'])
const crate=fresh('clean/crate')
assert.ok(crate.passed)
assert.equal(crate.runtime,framework.sha256)
assert.equal(crate.generator,generator.sha256)
assert.equal(crate.example,digest('examples/docs/samples/crate.tsx'))
assert.equal(crate.guide,digest('START-HERE.md'))
assert.equal(crate.readme,digest('README.md'))
assert.equal(crate.chrome,smoke.browser)
assert.deepEqual(crate.checks.map(c=>c.engine+'/'+c.mode),['blood/dev','blood/start','node/dev','node/start'])
for(const c of crate.checks) {
  assert.equal(c.back,'/crate?q=i')
  assert.equal(c.boundary.html.length,2)
  assert.equal(c.boundary.publicJSON.length,3)
  assert.ok(c.boundary.scriptsChecked>0)
  if(c.mode==='dev') assert.match(c.expectedDiagnostic,/TS2339/)
  else assert.equal(c.narrow,320)
}
for (const name of ['active','blood-node','lifecycle','root-inputs','streaming']) {
  const result=fresh('integration/packed-'+name)
  assert.equal(result.runtime,framework.sha256)
  assert.ok(result.passed)
}
const stops=fresh('integration/startup-interrupts')
assert.ok(stops.passed)
assert.equal(stops.hook,digest('tests/interrupt-at-create.mjs'))
assert.equal(stops.runtime,framework.sha256)
assert.equal(stops.generator,generator.sha256)
assert.equal(stops.rounds,10)
assert.equal(stops.checks.length,8)
for (const engine of ['blood','node']) for (const mode of ['start','dev']) for (const signal of ['SIGINT','SIGTERM']) {
  const row=stops.checks.find(c=>c.engine===engine && c.mode===mode && c.signal===signal)
  assert.equal(row.clean,stops.rounds)
}
const inputs=fresh('integration/packed-root-inputs')
assert.equal(inputs.checks.length,6)
assert.deepEqual(inputs.blood,inputs.node)
assert.deepEqual(inputs.blood.at(-1),['dark','red','front','Repaired'])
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
// The first-screen build and bundle claims should be as reproducible as the
// interactive chapter. Its tables are independently audited from raw samples.
const {run}=json('examples/docs/lib/numbers.json')
const measured=json('evidence/bench/'+run+'/summary.json')
const js=engine=>measured.browser.find(r=>r.slug==='blue-hour'&&r.engine===engine).js.median
const saving=(100*(1-js('blood')/js('next'))).toFixed(1)+'%'
const headline=guide.split('## Go one step further')[0]
for(const entry of measured.build.filter(row=>row.cold))
  assert.ok(headline.includes((entry.ms.median/1000).toFixed(3)+' s'),'Stale build time in START-HERE.md')
assert.ok(headline.includes(saving),'Stale JavaScript comparison in START-HERE.md')
// The short GitHub table and diagnostic example are public entry points too.
const metrics=onboarding.split('<summary>Earlier 0.1 release measurements</summary>')[1].split('</details>')[0].replaceAll('**','')
for (const [index,engine] of ['blood','next'].entries()) {
  const dev=measured.dev.find(row=>row.engine===engine)
  const build=measured.build.find(row=>row.cold && row.engine===(engine==='blood'?'bless':'next'))
  const expected=[
    (build.ms.median/1000).toFixed(3)+' s',
    Math.round(dev.interactive.median).toLocaleString('en-US')+' ms',
    dev.edit.median.toFixed(2)+' ms',
    (js(engine)/1024).toFixed(1)+' KiB'
  ]
  const rows=metrics.split('\n').filter(line=>line.startsWith('|')).slice(2)
  assert.deepEqual(rows.map(line=>line.split('|')[index+2].trim()),expected,'Stale '+engine+' measurements in README.md')
}
// The archived native measurements still appear in VERIFICATION.md.
const focused=json('evidence/bench/native-r3/summary.json').http
const p95=(workload,engine,concurrency=1)=>{
  const row=focused.find(r=>r.workload===workload && r.engine===engine && r.concurrency===concurrency)
  assert.equal(row.trials,16)
  assert.equal(row.errors,0)
  return row.ttfb.p95.median
}
const nativeDelta=(workload,clients)=>100*(p95(workload,'blood',clients)/p95(workload,'node',clients)-1)
for(const clients of [1,32]) {
  const extra=(p95('ssr','blood',clients)-p95('ssr','node',clients)).toFixed(3)
  assert.ok(review.includes(extra+' ms') && review.includes(nativeDelta('ssr',clients).toFixed(1)+'%'),
    'Stale native comparison in VERIFICATION.md · '+clients+' clients')
}
const chain=onboarding.split('```text\n')[1].split('\n')[0]
const increased=text(join(evidence,'explain/increased.txt'))
assert.ok(chain && increased.includes(chain),'Stale import path in README.md')
const change=increased.match(/Change\s+\+([\d.]+ KiB) JS gzip/)[1]
assert.ok(onboarding.includes('**'+change+'**'),'Stale import size in README.md')
const docs=fresh('docs/review')
assert.ok(docs.passed)
assert.ok(docs.scans>=18)
// Every peer on p95 completion, plus five more measurements for the default peer.
const {studies}=json('examples/docs/public/benchmarks.json')
const combinations=studies.reduce((n,s)=>n+s.series.length-1+5,0)
const changes=studies.reduce((n,s)=>n+(s.series.length-1+5)*s.rounds,0)
assert.equal(docs.checks.filter(c=>c.combinations===combinations && c.changes===changes).length,2)
assert.deepEqual(docs.issues,[])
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
// Replay the archived shop recipe with its recorded base. Only the pinned
// image can differ. The live smoke test checks the image and running Node.
const recipe=text('Dockerfile')
const bases=[...recipe.matchAll(/^FROM (node:\d+\.\d+\.\d+-bookworm-slim@sha256:[0-9a-f]{64}) AS base$/gm)]
assert.equal(bases.length,1)
assert.ok(text('native/Dockerfile').split('\n').includes('FROM '+bases[0][1]+' AS compiler'))
const recordedRecipe=recipe.replace(bases[0][0],'FROM '+deploy.base+' AS base')
assert.equal(deploy.dockerfile,createHash('sha256').update(recordedRecipe).digest('hex'))
assert.deepEqual(deploy.artifacts,native)
assert.ok(deploy.passed && deploy.inside.absent && deploy.inside.uid!==0)
assert.equal(deploy.image.platform,'linux-arm64')
console.log('Install, README, integration, browser and archived two-platform evidence agree with '+framework.sha256.slice(0,12))
