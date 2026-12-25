// One-client crossover with an identical-build control. The measured SDK
// always keeps its real version. A third build isolates release metadata.
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cpus, tmpdir } from 'node:os'
import { launch } from '../../../standalone/tests/service.mjs'
import { trial } from '../../../bench/http.mjs'
import { digest, json, root, text } from '../../../tests/support.mjs'
import { prepare, build, reference } from './fixture.mjs'

const [label, directory, studyFile] = process.argv.slice(2)
assert(/^[a-z0-9-]+$/.test(label??'') && directory && studyFile)
const study = json(studyFile)
assert(study.finished && study.mode==='study')
const prior = reference(directory)
const old = join(resolve(directory),prior.framework.filename)
const report = {
  started:new Date(), cpu:cpus()[0].model, node:process.version, platform:process.platform+'-'+process.arch,
  study:digest(studyFile), hashes:{}, requests:10000, warmup:1500, trials:[]
}
const out = join(root,'.work/npm-benchmarks',label+'.json')
mkdirSync(join(root,'.work/npm-benchmarks'),{recursive:true})
writeFileSync(out,'{}\n',{flag:'wx'})
const save = () => writeFileSync(out,JSON.stringify(report,null,2)+'\n')
const temp = realpathSync(mkdtempSync(join(tmpdir(),'vessel-control-')))
function keep(arm, job, sha) {
  const file = join(temp,arm)
  copyFileSync(job.exe,file)
  report.hashes[arm] = digest(file)
  assert.equal(report.hashes[arm],sha)
}
try {
  for (const arm of ['baseline','candidate']) {
    const dir = join(temp,arm+'-project')
    const job = prepare(dir,arm,{old,pages:study.options.pages,baseline:prior})
    assert.equal(job.details.integrity,study.inputs[arm].integrity)
    const result = build(job)
    assert.equal(result.sha256,study.inputs[arm].exe)
    keep(arm,job,result.sha256)
    if (arm==='candidate') {
      const pkg = join(job.app,'node_modules/vessel-react/package.json')
      const original = text(pkg)
      try {
        const metadata = JSON.parse(original)
        metadata.version = study.inputs.baseline.version
        writeFileSync(pkg,JSON.stringify(metadata))
        const identity = build(job)
        assert.equal(identity.sha256,report.hashes.baseline,'Version alone must explain the binary difference')
        keep('control',job,identity.sha256)
      } finally { writeFileSync(pkg,original) }
    }
    rmSync(dir,{recursive:true,force:true})
  }
  console.log('Identical executable after normalizing only package version',report.hashes.control)
  save()
  // Each label occupies each position four times, and each possible order
  // occurs twice. All processes have the same cwd, arguments and environment.
  const arms = ['baseline','candidate','control']
  const orders = [[0,1,2],[1,2,0],[2,0,1],[2,1,0],[0,2,1],[1,0,2]]
  for (let i=0;i<12;i++) for (const index of orders[i%6]) {
    const arm = arms[index]
    const server = await launch(join(temp,arm),{cwd:temp})
    try {
      const { okPerSecond,complete,failed } = await trial({
        engine:'standalone', port:server.port, workload:'ssr', concurrency:1,
        count:report.requests, warmup:report.warmup, seen:new Set(), timeout:15000
      })
      assert.equal(failed,0)
      assert.equal(complete.n,report.requests)
      report.trials.push({i,arm,okPerSecond,complete,failed})
      console.log(i,arm,Math.round(okPerSecond))
      save()
    } finally { await server.stop() }
  }
  report.finished = new Date()
  save()
} finally { rmSync(temp,{recursive:true,force:true}) }
