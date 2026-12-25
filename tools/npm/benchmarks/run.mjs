// Run after npm run pack:npm. All installers, browsers, and servers are local.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, release, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { trial } from '../../../bench/http.mjs'
import { launch } from '../../../standalone/tests/service.mjs'
import { root, text } from '../../../tests/support.mjs'
import { build, prepare, reference } from './fixture.mjs'
import { editTrial, stopwatch, wireTrial } from './browser.mjs'
import { summarize } from './summary.mjs'

const [tag, directory, mode = 'smoke'] = process.argv.slice(2)
assert(directory && /^[a-z0-9-]+$/.test(tag), 'Supply a label and the directory holding both reference tarballs')
const modes = ['smoke','study','build','edit','http','wire']
assert(modes.includes(mode),'Choose ' + modes.join(', '))
const run = phase => ['smoke','study',phase].includes(mode)
const prior = reference(directory)
const old = join(resolve(directory),prior.framework.filename)
const output = join(root,'.work/npm-benchmarks')
mkdirSync(output,{recursive:true})
const file = join(output,tag+'.json')
const smoke = mode === 'smoke'
const rounds = smoke ? 1 : 12
const options = { pages:100, rounds, requests:smoke?250:10000, warmup:smoke?50:1500, edits:smoke?3:10 }
const report = {
  mode, clonedHosts:!!process.env.VESSEL_BENCH_HOSTS, reference:prior.revision ?? prior.version, started:new Date(), node:process.version, npm:execFileSync('npm',['--version'],{encoding:'utf8'}).trim(),
  platform:process.platform+'-'+process.arch, os:release(), cpu:cpus()[0].model, options,
  inputs:{}, build:[], http:[], edit:[], wire:{}
}
const save = () => writeFileSync(file,JSON.stringify(report,null,2)+'\n')
writeFileSync(file,'{}\n',{flag:'wx'})
const tmp = realpathSync(mkdtempSync(join(tmpdir(),'vessel-comparison-')))
const jobs = {}
function order(i) { return i%2 ? ['candidate','baseline'] : ['baseline','candidate'] }

function compile(arm, i, sequence) {
  const fixture = jobs[arm]
  const original = text(fixture.view)
  const edit = original.replace('<h1>Listening room</h1>', '<h1>Room for two</h1>')
  const row = { arm, i }
  assert.notEqual(original,edit)
  const clean = build(fixture)
  assert.equal(clean.pages,options.pages)
  assert.equal(clean.host,report.inputs[arm].host ?? clean.host)
  const input = report.inputs[arm]
  if (!input.host) Object.assign(input,{host:clean.host,program:clean.program,js:clean.js,exe:clean.sha256,exeBytes:clean.bytes})
  assert.equal(input.exe,clean.sha256)
  function times(b) { return {ms:b.ms, compilerMs:b.compilerMs} }
  row.clean = times(clean)
  if (sequence) {
    const same = build(fixture,false)
    assert.equal(clean.sha256,same.sha256)
    row.unchanged = times(same)
    try {
      writeFileSync(fixture.view,edit)
      const changed = build(fixture,false)
      assert.notEqual(clean.sha256,changed.sha256)
      row.edit = times(changed)
    } finally { writeFileSync(fixture.view,original) }
    const restored = build(fixture,false)
    assert.equal(clean.sha256,restored.sha256)
    row.restored = times(restored)
  }
  report.build.push(row)
  console.log('build',i,arm,Math.round(clean.ms),'ms')
  save()
}

async function serveTrial(arm,i) {
  const f = jobs[arm]
  const server = await launch(f.exe,{cwd:f.app})
  const seen = new Set()
  try {
    for (const concurrency of i%2?[32,1]:[1,32]) {
      const result = await trial({
        engine:'standalone', port:server.port, workload:'ssr', concurrency, count:options.requests,
        warmup:options.warmup, seen, timeout:15000
      })
      assert.equal(result.failed,0,result.errors.join(', '))
      assert.equal(result.count,result.complete.n)
      const {okPerSecond,complete,failed} = result
      report.http.push({arm,i,concurrency,okPerSecond,complete,failed})
      console.log('http',i,arm,concurrency,Math.round(okPerSecond),'requests/s')
      save()
    }
  } finally { await server.stop() }
}

try {
  for (const arm of order(0)) {
    const job = prepare(join(tmp,arm),arm,{old,pages:options.pages,baseline:prior})
    report.inputs[arm] = job.details
    jobs[arm] = job
    save()
  }
  const {baseline,candidate} = report.inputs
  assert.deepEqual(baseline.fixture,candidate.fixture)
  for (const key of ['react','react-dom','esbuild']) assert.equal(baseline.versions[key],candidate.versions[key])
  if (run('build') || run('http')) {
    for (let i=0;i<(run('build') ? rounds : 1);i++)
      for (const arm of order(i)) compile(arm,i,run('build'))
    assert.equal(baseline.host,candidate.host)
    assert.deepEqual(baseline.program,candidate.program,'Embedded routes or server changed')
    assert.deepEqual(baseline.js,candidate.js,'Interactive route bundle changed')
    if (baseline.version===candidate.version)
      assert.equal(baseline.exe,candidate.exe,'Same-version interactive executable changed')
  }
  if (run('http')) for (let i=0;i<rounds;i++)
    for (const arm of order(i)) await serveTrial(arm,i)
  if (run('edit') || run('wire')) {
    const driver = await stopwatch()
    const browser = await driver.openBrowser()
    report.chrome = browser.version()
    try {
      if (run('edit')) for (const schedule of ['fixed','varied'])
        for (let i=0;i<rounds;i++) for (const arm of order(i)) {
          const result = await editTrial(jobs[arm],driver,browser,options.edits,schedule==='varied'?i:undefined)
          report.edit.push({arm,i,schedule,...result})
          console.log('edit',schedule,i,arm,options.edits,'changes verified')
          save()
        }
      if (run('wire')) for (const arm of order(0)) {
        report.wire[arm] = await wireTrial(jobs[arm],browser)
        for (const mode of ['blood','standalone']) {
          const {jsBytes,scripts} = report.wire[arm][mode]
          assert(arm==='candidate' ? !scripts.length && !jsBytes : jsBytes>0)
        }
        save()
      }
    } finally { await browser.close() }
  }
  report.finished = new Date()
  report.summary = summarize(report)
  save()
  console.log(file,JSON.stringify(report.summary))
} finally { rmSync(tmp,{recursive:true,force:true}) }
