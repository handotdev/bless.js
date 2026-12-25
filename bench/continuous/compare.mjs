// Place verified measurements side by side without combining hosts or averaging ratios.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { analyze, verify } from './analysis.mjs'
import { dashboard, snapshot } from './report.mjs'

export function comparable({run,build}) {
  const { sha, tree, npm, integrity, builds } = build
  return {
    sha, tree, npm, integrity, config:run.config, harness:run.harness, profile:run.profile,
    artifacts:Object.values(builds).map(item=>{
      const {id,role,version,integrity,sourceHash,lockHash,sdkHash}=item
      return {id,role,version,integrity,sourceHash,lockHash,sdkHash}
    })
  }
}

export function combine(directories) {
  assert(directories.length>=2,'Supply at least two evidence directories')
  let inputs
  const seen = new Set()
  return directories.map(dir=>{
    assert(!existsSync(join(dir,'incomplete.json')), 'Incomplete run')
    const data=verify(dir)
    const spec=comparable(data)
    if (inputs) assert.deepEqual(spec,inputs,'Unmatched commits, harnesses, settings, fixtures or versions')
    inputs=spec
    assert(!seen.has(data.manifest),'Duplicate input run')
    seen.add(data.manifest)
    const summary=analyze(data)
    assert.equal(summary.failures,0,'Keep failed comparisons in their individual reports')
    console.log(summary.host.os,summary.host.arch,summary.sha,summary.requests,'requests')
    return { summary, history:[snapshot(summary)] }
  })
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [out,...evidence]=process.argv.slice(2)
  dashboard(out,combine(evidence))
}
