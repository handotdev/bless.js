// Prepare a minimal build context without contacting any hosting provider.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {copyFileSync,mkdirSync,readFileSync,chmodSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const here=import.meta.dirname
const base=resolve(here,'..')
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
export function prepare(context,release='final',app='dynamic-hello') {
  for(const label of [app,release])assert(/^[a-z0-9-]+$/.test(label))
  const report=JSON.parse(readFileSync(join(base,'evidence/release-'+release+'/release.json')))
  assert(report.passed && report.apps.includes(app))
  const sources=['arm64','amd64'].map(arch=>{
    const target='linux-'+(arch==='arm64'?'arm64':'x64')
    const file=join(base,'artifacts',release,target,app)
    const results=report.builds.filter(b=>b.target===target && b.name===app)
    const sha256=hash(file)
    assert(results.length && results.every(r=>r.sha256===sha256))
    return {arch,file,sha256}
  })
  mkdirSync(context)
  for(const file of ['Dockerfile','.dockerignore']) copyFileSync(join(here,file),join(context,file))
  for(const {arch,file,sha256} of sources){
    const dest=join(context,arch,'app')
    mkdirSync(join(context,arch))
    copyFileSync(file,dest)
    chmodSync(dest,0o555)
    assert.equal(hash(dest),sha256)
  }
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [dest=join(base,'artifacts/container-example'),release,app]=process.argv.slice(2)
  prepare(resolve(dest),release,app)
  console.log('Prepared',resolve(dest))
}
