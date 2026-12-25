// node bench/continuous/run.mjs smoke|check|monitor|control RUN_DIRECTORY [PREVIOUS_HISTORY.json]
// node bench/continuous/run.mjs replay EVIDENCE_DIRECTORY REPORT_DIRECTORY [PREVIOUS_HISTORY.json]
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, rmSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from './build.mjs'
import { runBlocks } from './measure.mjs'
import { render } from './report.mjs'
import { save, settings, validate } from './suite.mjs'

const [profile,directory,arg,history] = process.argv.slice(2)
assert(directory,'Expected smoke|check|monitor|control RUN_DIRECTORY or replay EVIDENCE_DIRECTORY REPORT_DIRECTORY')
const run = resolve(directory)
function report(evidence,dir,previous) {
  const result = render(evidence,dir,previous)
  console.log('Report', join(dir,'index.html'))
  if (result.failures) process.exitCode=1
}
if (profile === 'replay') {
  assert(arg && !existsSync(arg),'Provide a new report directory')
  assert(!existsSync(join(run,'incomplete.json')),'Refusing to replay an incomplete run')
  report(run,resolve(arg),history)
} else {
  validate(settings)
  assert(Object.hasOwn(settings.profiles,profile),'Unknown profile')
  assert.equal(process.versions.node,settings.node,'Run on the pinned version of Node')
  if (process.env.BENCH_ARCH) assert.equal(process.arch,process.env.BENCH_ARCH,'Wrong runner architecture')
  const seed = process.env.BENCH_SEED || randomBytes(12).toString('hex')
  assert.match(seed,/^[a-zA-Z0-9_.-]{1,96}$/)
  mkdirSync(resolve(run,'..'), { recursive:true })
  mkdirSync(run,{ mode:0o700 })
  const evidence = join(run,'evidence')
  mkdirSync(evidence)
  const marker = join(evidence,'incomplete.json')
  save(marker,{profile,seed,started:new Date().toISOString()})
  const work = mkdtempSync(join(tmpdir(),'vessel-monitor-'))
  const controller = new AbortController()
  for (const event of ['SIGINT','SIGTERM','SIGHUP']) process.once(event,()=>controller.abort())
  try {
    const receipt = build(settings,work,evidence,profile==='control')
    if (process.env.GITHUB_ACTIONS) assert.equal(receipt.sha, process.env.GITHUB_SHA, 'Unexpected commit')
    await runBlocks({ config:settings,profile,apps:join(work,'apps'),evidence,build:receipt,seed,signal:controller.signal })
    report(evidence,join(run,'report'),arg)
    unlinkSync(marker)
  } finally {
    rmSync(work,{recursive:true,force:true})
  }
}
