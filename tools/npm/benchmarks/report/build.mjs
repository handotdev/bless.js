// Rebuild the offline report as a real one-route Vessel static export.
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cli, command, json, root, text } from '../../../../tests/support.mjs'
import { testSDK } from '../../../../tests/test-sdk.mjs'
import { getReport } from './data.mjs'

const here=import.meta.dirname
const work=join(root,'.work')
mkdirSync(work,{recursive:true})
const dir=mkdtempSync(join(work,'paper-'))
const packed=process.argv.includes('--packed')
const target=join(work,packed?'vessel-report.html':'vessel-report-dev.html')
try {
  const app=join(dir,'app')
  mkdirSync(app)
  const report=getReport()
  if (packed) {
    const sdk=json(join(work,'npm-release/manifest.json'))
    assert.deepEqual(sdk.framework,json(join(here,'../results/delivery-packages.json')).framework)
  }
  const bin=packed ? testSDK(dir) : cli
  copyFileSync(join(root,'examples/shelf/tsconfig.json'),join(dir,'tsconfig.json'))
  copyFileSync(join(here,'paper.css'),join(app,'paper.css'))
  const page=text(join(here,'page.tsx'))
  writeFileSync(join(app,'page.tsx'),packed ? page : page.replace('"vessel-react"','"blessjs"'))
  writeFileSync(join(app,'metrics.server.ts'),'export default '+JSON.stringify(report,null,2)+'\n')
  writeFileSync(join(dir,'vessel.config.json'),JSON.stringify({maxInitialJsBytes:0}))
  command(dir,['export'],process.env,bin)
  const manifest=json(join(dir,packed?'.vessel':'.bless','build/manifest.json'))
  assert.equal(manifest.routes.length,1)
  const route=manifest.routes[0]
  assert.equal(route.delivery.mode,'html')
  assert.equal(route.maxInitialJsBytes,0)
  assert.deepEqual(route.js,[])
  assert.equal(manifest.boot,null)
  assert(!manifest.assets.some(asset=>asset.path.endsWith('.js')))
  const out=join(dir,'dist')
  // The export uses one local stylesheet. Inline that exact CSS so the
  // artifact also works directly from the filesystem, without a server.
  assert.equal(route.browser.css.length,1)
  const [href]=route.browser.css
  assert.match(href,/^\/_bless\/[\w-]+\.css$/)
  const css=text(join(out,href))
  assert.doesNotMatch(css,/<\/style|@import|url\(/i)
  const html=text(join(out,'index.html')).replace(
    '<link rel="stylesheet" data-bless-css href="'+href+'">',()=>'<style>'+css+'</style>')
  assert(html.includes('<style>'))
  assert.doesNotMatch(html,/<script|<link|<iframe|<object|<embed|<img|modulepreload|__bless|metrics\.server/i)
  assert.equal(html.match(/<section /g)?.length,report.charts.length)
  writeFileSync(target,html)
  console.log('Exported',report.charts.length,'comparisons in',Buffer.byteLength(html),'bytes, zero scripts at',target)
} catch(error) {
  if (error.stderr) console.error(error.stderr.slice(-1600))
  throw error
} finally {
  rmSync(dir,{recursive:true,force:true})
}
