// Use --packed for the default server or a delivery-targets label for standalone.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { build, digest, json, root, serve, watchErrors } from './support.mjs'
import { createDemo } from '../examples/delivery/create.mjs'
import { testSDK } from './test-sdk.mjs'
import { deliveryRoutes } from './delivery-routes.mjs'
import { launch } from '../standalone/tests/service.mjs'

const packed=process.argv[2]==='--packed'
const label=packed?'default':process.argv[2]
assert.match(label ?? '',/^[a-z0-9-]+$/)
const input=join(root,'.work','demo-'+label)
const folder=join(input,process.platform+'-'+process.arch)
const file=join(folder,'listening-shelf')
const output=join(input,'screens')
if (process.argv.includes('--screenshots')) mkdirSync(output,{recursive:true})
const home=mkdtempSync(join(root,'.work/demo-browser-'))
let server,chrome,meta

async function publicTempo() {
  // Visit before the first save, in a separate context so no cookie or
  // browser cache can carry over into the full interaction checks.
  const page=await chrome.newPage()
  const errors=watchErrors(page)
  try {
    const response=await page.goto(server.url+'/tempo')
    assert.equal(response.status(),200)
    assert.equal(response.headers()['x-bless-engine'],'blood')
    assert.equal(response.headers()['x-bless-cache'],'prerender')
    const tap=page.getByRole('button',{name:'Tap the beat'})
    await tap.click({timeout:5500})
    await tap.press('Space')
    assert.match(await page.locator('output').innerText(),/\d+ BPM/)
    assert.deepEqual(errors,[])
  } finally { await page.close() }
}
async function check(width,javaScriptEnabled) {
  const page=await chrome.newPage({viewport:{width,height:width<500?844:880},javaScriptEnabled})
  page.setDefaultTimeout(5500)
  const errors=watchErrors(page)
  const wire={}, scriptRequests={}
  const scripts=[]
  page.on('request',request=>{
    if (request.resourceType()==='script') scripts.push(new URL(request.url()).pathname)
  })
  const observe=async (path,name)=>{
    await page.waitForLoadState('load')
    const expected=meta.routes[path]
    if (javaScriptEnabled && expected.bytes) await page.locator('html[data-bless-ready="true"]').waitFor()
    assert.equal(await page.locator('body').evaluate(node=>node.scrollWidth<=window.innerWidth),true)
    const resources=await page.evaluate(()=>performance.getEntriesByType('resource')
      .filter(e=>new URL(e.name).pathname.endsWith('.js'))
      .map(e=>[new URL(e.name).pathname,e.encodedBodySize]))
    if (javaScriptEnabled) {
      assert.deepEqual(Object.fromEntries(resources),expected.scripts)
      assert.equal(resources.length,scripts.length)
    } else {
      // Chrome can honor modulepreload even with scripting disabled. Only
      // the interactive routes declare those hints, never the HTML shelf.
      const hints=await page.locator('link[rel="modulepreload"]').evaluateAll(
        items=>items.map(link=>new URL(link.href).pathname))
      assert(scripts.every(path=>hints.includes(path) && expected.scripts[path]))
      assert(!await page.locator('html[data-bless-ready]').count())
      if (!expected.bytes) assert.deepEqual(scripts,[])
    }
    scriptRequests[path]=scripts.length
    wire[path]=javaScriptEnabled || !scripts.length ? resources.reduce((sum,[,bytes])=>sum+bytes,0) : null
    if (process.argv.includes('--screenshots') && javaScriptEnabled)
      await page.screenshot({path:join(output,name+'-'+width+'.png'),fullPage:true})
    scripts.length=0
  }
  try {
    await page.goto(server.url+'/')
    const save=async title=>{
      await page.getByLabel('Record title').fill(title)
      await page.getByRole('button',{name:'Save'}).click()
      await page.locator('li span').getByText(title,{exact:true}).waitFor()
      assert.deepEqual(scripts,[])
    }
    await save('Blue Hour')
    await save('After Rain')
    await save('Soft Focus')
    await observe('/','shelf')
    const [response]=await Promise.all([
      page.waitForResponse(r=>r.request().isNavigationRequest() && new URL(r.url()).pathname==='/tempo'),
      page.getByRole('link',{name:'Tap tempo'}).click()
    ])
    if (packed) {
      assert.equal(response.status(),200)
      assert.equal(response.headers()['x-bless-cache'],'none')
      assert.equal(response.headers()['cache-control'],'private, no-store')
    }
    await observe('/tempo','tempo')
    if (javaScriptEnabled) {
      const tap=page.getByRole('button',{name:'Tap the beat'})
      await tap.click()
      await tap.press('Space')
      assert.match(await page.locator('output').innerText(),/\d+ BPM/)
      await page.getByText('Reset',{exact:true}).click()
      assert.match(await page.locator('output').innerText(),/···/)
    }
    await page.getByRole('link',{name:'Search'}).click()
    await observe('/search','search')
    await page.getByLabel('Find a saved record').fill('blue')
    if (!javaScriptEnabled) await page.getByRole('button',{name:'Search'}).click()
    await page.getByText('Matches (1)',{exact:true}).waitFor()
    assert.deepEqual(await page.locator('li').allTextContents(),['Blue Hour'])
    scripts.length=0
    if (javaScriptEnabled) await page.evaluate(()=>window.sameDocument=true)
    await page.getByRole('link',{name:'Back to shelf'}).click()
    await page.getByLabel('Record title').waitFor()
    if (javaScriptEnabled) assert.equal(await page.evaluate(()=>window.sameDocument),true)
    await page.getByRole('button',{name:'Remove'}).first().click()
    await page.getByText('Saved records (2)',{exact:true}).waitFor()
    if (javaScriptEnabled) assert.equal(await page.evaluate(()=>window.sameDocument),true)
    else assert.deepEqual(scripts,[])
    assert.deepEqual(errors,[])
    console.log(JSON.stringify({width,javaScriptEnabled,wire,scriptRequests}))
  } finally {await page.close()}
}

try {
  if (packed) {
    const app=join(home,'side-a')
    createDemo(app,'vessel-react')
    const bin=testSDK(app)
    const env={...process.env,SHELF_DB:join(home,'shelf.sqlite')}
    build(app,env,bin)
    const graph=json(join(app,'.vessel/build/manifest.json'))
    assert.deepEqual(graph.prerendered.map(p=>p.path),['/tempo'])
    meta={routes:deliveryRoutes(app,bin,graph,env)}
    server=await serve(app,{bin,env})
  } else {
    meta=json(join(folder,'expected.json'))
    assert.equal(digest(file),meta.sha256)
    server=await launch(file,{cwd:home,workers:4})
  }
  chrome=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'chrome'})
  if (packed) await publicTempo()
  for (const width of [1344,390]) for (const enabled of [true,false]) await check(width,enabled)
} finally {
  await chrome?.close()
  await server?.stop()
  rmSync(home,{recursive:true,force:true})
}
