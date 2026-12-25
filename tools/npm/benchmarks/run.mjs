// Run after npm run pack:npm. All installers, browsers, and servers are local.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, release, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { trial } from '../../../bench/http.mjs'
import { launch } from '../../../standalone/tests/service.mjs'
import { digest, json, root, text } from '../../../tests/support.mjs'
import { build, prepare, reference } from './fixture.mjs'
import { editTrial, stopwatch, wireTrial } from './browser.mjs'
import { summarize } from './summary.mjs'

const [tag, directory, mode = 'smoke', fourth, source] = process.argv.slice(2)
const resume = mode==='study' && fourth==='--resume-browser'
const repetitions = resume ? undefined : fourth
if (resume || source) assert(resume && /^[a-z0-9-]+$/.test(source??''),'Use study --resume-browser CHECKPOINT_LABEL')
assert(directory && /^[a-z0-9-]+$/.test(tag), 'Supply a label and the directory holding both reference tarballs')
const modes = ['smoke','study','build','edit','http','wire','mixed']
assert(modes.includes(mode),'Choose ' + modes.join(', '))
// A mixed site necessarily has a different server program. Keep this
// comparison separate from the identical-executable study.
const mixed = mode === 'mixed'
const run = phase => ['smoke','study',phase].includes(mode) || (mixed && phase === 'http')
const prior = reference(directory)
const old = join(resolve(directory),prior.framework.filename)
const output = join(root,'.work/npm-benchmarks')
mkdirSync(output,{recursive:true})
const file = join(output,tag+'.json')
const smoke = mode === 'smoke'
const rounds = smoke ? 1 : mixed && repetitions ? Number(repetitions) : 12
if (repetitions !== undefined) {
  assert(mixed && Number.isSafeInteger(rounds) && rounds > 0 && rounds%4===0,
    'Only mixed mode supports custom rounds. Choose a positive multiple of four to balance both orders.')
}
const options = { pages:100, rounds, requests:smoke?250:10000, warmup:smoke?50:1500, edits:smoke?3:10 }
const report = {
  mode, clonedHosts:!!process.env.VESSEL_BENCH_HOSTS, reference:prior.revision ?? prior.version, started:new Date(), node:process.version, npm:execFileSync('npm',['--version'],{encoding:'utf8'}).trim(),
  platform:process.platform+'-'+process.arch, os:release(), cpu:cpus()[0].model, options,
  inputs:{}, build:[], http:[], edit:[], wire:{}
}
// An interrupted write must leave the previous completed block readable.
const save = () => {
  const next = file+'.next'
  writeFileSync(next,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  renameSync(next,file)
}
writeFileSync(file,'{}\n',{flag:'wx'})
const tmp = realpathSync(mkdtempSync(join(tmpdir(),'vessel-comparison-')))
const jobs = {}
function order(i) { return i%2 ? ['candidate','baseline'] : ['baseline','candidate'] }

// Restart the entire browser phase, never just a selection of slow or
// failed visits. Verify the installations and rebuild both executables
// before carrying forward a complete build and HTTP checkpoint.
function resumeBrowser() {
  const path = join(output,source+'.json')
  const previous = json(path)
  assert(!previous.finished && previous.chrome && previous.edit.length<4*rounds)
  for (const key of ['mode','reference','node','npm','platform','cpu','os','options','clonedHosts'])
    assert.deepEqual(report[key],previous[key],key)
  const expected = Array.from({length:rounds},(_,i)=>order(i).map(arm=>[i,arm])).flat()
  const pairs = rows => rows.map(({i,arm})=>[i,arm])
  assert.deepEqual(pairs(previous.build),expected)
  for (const row of previous.build) for (const key of ['clean','unchanged','edit','restored'])
    assert(row[key].ms>0 && row[key].compilerMs>0)
  for (const n of [1,32]) assert.deepEqual(pairs(previous.http.filter(r=>r.concurrency===n)),expected)
  assert.equal(previous.http.length,4*rounds)
  assert(previous.http.every(r=>!r.failed && r.complete.n===options.requests))
  for (const arm of order(0)) {
    const input = previous.inputs[arm]
    for (const [key,value] of Object.entries(report.inputs[arm]))
      if (!['installMs','prefetchMs'].includes(key)) assert.deepEqual(value,input[key],key)
    const result = build(jobs[arm])
    assert.equal(result.sha256,input.exe)
    assert.equal(result.host,input.host)
    assert.deepEqual(result.js,input.js)
    assert.deepEqual(result.program,input.program)
    clearBuild(jobs[arm])
  }
  report.browserRestart = { time:report.started, checkpoint:digest(path), visits:previous.edit.length }
  for (const key of ['started','build','http','inputs','chrome']) report[key] = previous[key]
  save()
  console.log('Verified both executables and starting browser visits from the beginning')
}

function clearBuild({app}) {
  for (const sub of ['dist','.vessel']) rmSync(join(app,sub),{recursive:true,force:true})
}

function compile(arm, i, sequence) {
  const fixture = jobs[arm]
  const original = text(fixture.view)
  const edit = original.replace('<h1>Listening room</h1>', '<h1>Room for two</h1>')
  const row = { arm, i }
  assert.notEqual(original,edit)
  const clean = build(fixture)
  assert.equal(clean.pages,options.pages + (mixed ? 1 : 0))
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
    if (mixed) {
      const response = await server.get('/plain')
      assert.equal(response.status,200)
      const html = await response.text()
      assert.match(html,/<header>Frequency FM<\/header><h1>Hello<\/h1>/)
      assert.match(html,/rel="stylesheet"/)
      if (arm==='baseline') assert.match(html,/type="module"/)
      else assert.doesNotMatch(html,/<script|modulepreload|__bless|\.js["?]/i)
      const size = Buffer.byteLength(html)
      const input = report.inputs[arm]
      input.plainBytes ??= size
      assert.equal(input.plainBytes,size)
    }
    const reverse = mixed ? Math.floor(i/2)%2 : i%2
    for (const concurrency of reverse?[32,1]:[1,32]) {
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
    if (mixed) {
      mkdirSync(join(job.app,'app/plain'))
      job.details.plain = 'export default function Page(){ return <h1>Hello</h1> }'
      writeFileSync(join(job.app,'app/plain/page.tsx'),job.details.plain)
    }
    report.inputs[arm] = job.details
    jobs[arm] = job
    save()
  }
  const {baseline,candidate} = report.inputs
  assert.deepEqual(baseline.fixture,candidate.fixture)
  for (const key of ['react','react-dom','esbuild']) assert.equal(baseline.versions[key],candidate.versions[key])
  if (resume) resumeBrowser()
  else if (run('build') || run('http')) {
    for (let i=0;i<(run('build') ? rounds : 1);i++)
      for (const arm of order(i)) compile(arm,i,run('build'))
    assert.equal(baseline.host,candidate.host)
    assert.deepEqual(baseline.js,candidate.js,'Interactive route bundle changed')
    if (mixed) {
      assert.equal(baseline.plain,candidate.plain)
      assert.equal(baseline.program.table,candidate.program.table)
      assert.notEqual(baseline.program.server,candidate.program.server)
    } else {
      assert.deepEqual(baseline.program,candidate.program,'Embedded routes or server changed')
      if (baseline.version===candidate.version)
        assert.equal(baseline.exe,candidate.exe,'Same-version interactive executable changed')
    }
  }
  if (!resume && run('http')) for (let i=0;i<rounds;i++)
    for (const arm of order(i)) await serveTrial(arm,i)
  if (run('edit') || run('wire')) {
    for (const job of Object.values(jobs)) clearBuild(job)
    const driver = await stopwatch()
    const browser = await driver.openBrowser()
    try {
      if (resume) assert.equal(report.chrome,browser.version())
      report.chrome = browser.version()
      if (run('edit')) for (const schedule of ['fixed','varied'])
        for (let i=0;i<rounds;i++) for (const arm of order(i)) {
          const result = await editTrial(jobs[arm],driver,browser,options.edits,schedule==='varied'?i:undefined)
          report.edit.push({arm,i,schedule,...result})
          console.log('edit',schedule,i,arm,options.edits,'changes verified')
          save()
        }
      if (run('wire')) for (const arm of order(0)) {
        report.wire[arm] = await wireTrial(jobs[arm],browser)
        clearBuild(jobs[arm])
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
