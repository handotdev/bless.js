// Build portable checks from the measured SDK, without a registry or a
// container. Keep the app, metadata and driver together on each machine.
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { command, digest, json, root } from '../../../tests/support.mjs'
import { testSDK } from '../../../tests/test-sdk.mjs'
import { createDemo } from '../../../examples/delivery/create.mjs'

const [label,...selection]=process.argv.slice(2)
assert.match(label ?? '',/^[a-z0-9-]+$/,'Choose an unused label for the output directory.')
const stage=join(root,'.work/npm-release')
const manifest=json(join(stage,'manifest.json'))
const targets=selection.length ? selection : Object.keys(manifest.runtimes)
for (const target of targets) assert(Object.hasOwn(manifest.runtimes,target),'Unknown target.')
const out=join(root,'.work','demo-'+label)
mkdirSync(out)
for (const target of targets) {
  const temp=mkdtempSync(join(root,'.work/make-demo-'))
  try {
    const env={...process.env,VESSEL_RUNTIME_CACHE:join(temp,'cache'),npm_config_offline:'true'}
    const app=join(temp,'listening-shelf')
    createDemo(app,'vessel-react')
    const bin=testSDK(app,{target})
    command(app,['build','--standalone','--target',target,'--offline'],env,bin)
    const build=join(app,'.vessel/build')
    const graph=json(join(build,'manifest.json'))
    const report=json(join(build,'standalone.json'))
    assert.equal(report.version,manifest.version)
    assert.equal(report.target,target)
    const exe=join(app,'dist/listening-shelf')
    assert.equal(report.sha256,digest(exe))
    const modes={'/':'html','/tempo':'islands','/search':'full'}
    const routes={}
    for (const [path,mode] of Object.entries(modes)) {
      const route=graph.routes.find(r=>r.pattern===path)
      const {browser}=JSON.parse(command(app,['explain',path,'--json'],env,bin)).build
      assert.equal(browser.mode,mode)
      const assets=route.js.map(path=>{
        const info=graph.assets.find(asset=>asset.path===path)
        return [path,info.compressed?info.gzip:info.bytes]
      })
      assert.equal(browser.wireBytesWithGzip,assets.reduce((n,[,bytes])=>n+bytes,0))
      routes[path]={mode,bytes:browser.wireBytesWithGzip,scripts:Object.fromEntries(assets)}
    }
    assert.equal(routes['/'].bytes,0)
    const dir=join(out,target)
    mkdirSync(dir)
    renameSync(exe,join(dir,'listening-shelf'))
    copyFileSync(join(import.meta.dirname,'delivery-check.mjs'),join(dir,'check.mjs'))
    if (target==='darwin-arm64') copyFileSync(join(root,'examples/delivery/Start.command'),join(dir,'Start.command'))
    const result={target,version:report.version,sha256:report.sha256,sdk:manifest.framework.integrity,
      runtime:manifest.runtimes[target].integrity,routes}
    writeFileSync(join(dir,'expected.json'),JSON.stringify(result,null,2)+'\n')
    console.log(target,report.sha256,Object.values(routes).map(r=>r.mode+' '+r.bytes+' B').join(', '))
  } finally {rmSync(temp,{recursive:true,force:true})}
}
