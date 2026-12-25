// Produce self-contained Linux checks using the same offline SDK and hosts
// as the benchmark. Keep the driver and the expected hash beside the app.
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest, json, root } from '../../../tests/support.mjs'
import { prepare } from './fixture.mjs'

const label = process.argv[2]
assert(/^[a-z0-9-]+$/.test(label ?? ''),'Choose an output label')
const release = join(root,'.work/npm-release')
const { runtimes,version } = json(join(release,'manifest.json'))
const directory = join(root,'.work','target-'+label)
mkdirSync(directory)
const temp = realpathSync(mkdtempSync(join(tmpdir(),'vessel-target-')))
try {
  const {app,exe,run,bin} = prepare(temp,'candidate',{prefetch:false})
  mkdirSync(join(app,'app/plain'))
  writeFileSync(join(app,'app/plain/page.tsx'),'export default function Page(){ return <h1>Hello</h1> }')
  for (const target of ['linux-arm64','linux-x64']) {
    const {filename} = runtimes[target]
    copyFileSync(join(release,filename),join(app,'vendor',filename))
    run(process.execPath,[bin,'build','--standalone','--offline','--target',target])
    rmSync(join(app,'vendor',filename))
    const report = json(join(app,'.vessel/build/standalone.json'))
    assert.equal(report.version,version)
    assert.equal(report.target,target)
    const out = join(directory,target)
    mkdirSync(out)
    copyFileSync(exe,join(out,'listening-room'))
    const sha256 = digest(join(out,'listening-room'))
    assert.equal(report.sha256,sha256)
    copyFileSync(join(import.meta.dirname,'target-check.mjs'),join(out,'check.mjs'))
    writeFileSync(join(out,'expected.json'),JSON.stringify({target,version,sha256})+'\n')
    console.log(out+' · '+sha256)
  }
} finally { rmSync(temp,{recursive:true,force:true}) }
