// Exercise the actual website without changing its SDK pin, public export
// or deployment. Only the selected page exports in a disposable copy change.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { paths, site } from './site-fixture.mjs'
import { build, json, root, serve } from './support.mjs'
import { testSDK } from './test-sdk.mjs'

const nav = {accept:'application/vnd.vessel+json'}
const env = {...process.env,VERCEL_ENV:'test'}
const area = join(root,'.work')
mkdirSync(area,{recursive:true})
const app = mkdtempSync(join(area,'mixed-docs-'))

async function verify(server) {
  for (const path of paths) {
    let state
    for (const headers of [{},nav]) {
      const snapshot=await server.get(path,{headers})
      assert.equal(snapshot.status,200,path)
      assert.equal(snapshot.headers.get('x-bless-cache'),'prerender',path)
      assert.equal(snapshot.headers.has('set-cookie'),false)
      const live=await server.get(path,{headers:{...headers,cookie:'member=returning'}})
      assert.equal(live.status,200,path)
      assert.notEqual(live.headers.get('x-bless-cache'),'prerender',path)
      const text=await snapshot.text()
      const rendered=await live.text()
      assert.ok(text===rendered,'Live and build-time rendering differ for '+path+' '+(headers.accept??'HTML'))
      if (!headers.accept) {
        const embedded=text.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)
        assert(embedded,path)
        state=JSON.parse(embedded[1])
      } else assert.deepEqual(JSON.parse(text),state,path)
    }
  }
  const legacy=await server.get('/from-next?ref=docs',{redirect:'manual'})
  assert.equal(legacy.status,308)
  assert.equal(legacy.headers.get('location'),'/migration?ref=docs#nextjs')
}

async function browse(origin) {
  const { chromium }=await import('playwright')
  const browser=await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {channel:'chrome'})
  try {
    const page=await browser.newPage({viewport:{width:1400,height:930}})
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    page.on('console',message=>{ if (message.type()==='error') errors.push(message.text()) })
    const first=await page.goto(origin+'/')
    assert.equal(first.headers()['x-bless-cache'],'prerender')
    await page.locator('html[data-bless-ready="true"] main h1').waitFor()
    await page.evaluate(()=>{window.sameDocument=true})
    for (const path of ['/start','/benchmarks','/changelog']) {
      const loaded=page.waitForResponse(r=>r.url()===origin+path && r.headers()['content-type']?.startsWith('application/json'))
      await page.locator('#topbar a[href="'+path+'"]').click()
      assert.equal((await loaded).headers()['x-bless-cache'],'prerender')
      await page.waitForURL(origin+path)
      await page.locator('html[data-bless-ready="true"] main h1').waitFor()
      assert.equal(await page.evaluate(()=>window.sameDocument),true)
    }
    assert.deepEqual(errors,[])
    console.log('Chrome hydrated the public homepage and navigated through three generated JSON responses')
  } finally { await browser.close() }
}

try {
  const bin=testSDK(app)
  site(app)
  build(app,env,bin)
  const manifest=json(join(app,'.vessel/build/manifest.json'))
  assert.deepEqual(manifest.prerendered.map(p=>p.path).sort(),paths.toSorted())
  for (const engine of ['blood','node']) {
    const server=await serve(app,{engine,env,bin})
    try {
      await verify(server)
      console.log(engine,'matched',paths.length,'public HTML and JSON pairs to live rendering and preserved the legacy redirect')
      if (engine==='blood' && process.argv.includes('--browser')) await browse(server.url)
    } finally { await server.stop() }
  }
} finally { rmSync(app,{recursive:true,force:true}) }
