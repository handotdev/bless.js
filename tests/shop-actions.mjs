// The record store is the same application used for the release workload.
// Exercise its real SQLite/session code with native and hydrated submissions.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { cli, command, json, root, serve, text, watchErrors } from './support.mjs'
import { testSDK } from './test-sdk.mjs'
import { createShop } from '../examples/shop-actions/create.mjs'
import { launch } from '../standalone/tests/service.mjs'

const packed = process.argv.includes('--packed')
const detail='/records/blue-hour'
const button='[data-save="blue-hour"]'
const saved=button+'[aria-pressed=true]'
const tag = 'runout='
const file = join(root,'.work')
mkdirSync(file,{recursive:true})
const home = mkdtempSync(join(file,'shop-actions-'))
const app = join(home,'record-shop')
const work = join(app,packed?'.vessel':'.bless','build')
const accept=packed?'application/vnd.vessel+json':'application/vnd.bless+json'

async function contract(server) {
  function post(path,slug,intent,cookie='',origin=server.url) {
    return server.get(path,{method:'POST',body:new URLSearchParams({slug,intent}),
      headers:{origin,...cookie?{cookie}:{}},redirect:'manual'})
  }
  async function picks(cookie) {
    const response = await server.get('/saved',{headers:{accept,...cookie?{cookie}:{}}})
    assert.equal(response.status,200)
    assert.equal(response.headers.get('cache-control'),'private, no-store')
    const body = await response.json()
    assert(!JSON.stringify(body).includes(tag))
    return body.data.initial
  }
  const added=await post(detail,'blue-hour','save')
  assert.equal(added.status,303)
  assert.equal(added.headers.get('location'),detail)
  const cookie=added.headers.get('set-cookie').split(';')[0]
  assert.match(cookie,/^runout=[0-9a-f]{48}$/)
  assert.deepEqual(await picks(cookie),['blue-hour'])
  assert.deepEqual(await picks(''),[])
  assert.equal((await post(detail,'blue-hour','remove',cookie,'https://another.example')).status,403)
  for (const [path,slug,intent] of [[detail,'after-rain','save'],['/','blue-hour','toggle'],['/saved','missing','remove']]) {
    const response=await post(path,slug,intent,cookie)
    assert.equal(response.status,422)
    assert.match(await response.text(),/role="alert"/)
  }
  assert.equal((await post('/','blue-hour','save',cookie)).status,303)
  assert.deepEqual(await picks(cookie),['blue-hour'])
  const fake=tag+'a'.repeat(48)
  const changed=await post('/','after-rain','save',fake)
  assert.equal(changed.status,303)
  const other=changed.headers.get('set-cookie').split(';')[0]
  assert.notEqual(other,fake)
  assert.deepEqual(await picks(fake),[])
  assert.deepEqual(await picks(other),['after-rain'])
  assert.equal((await post('/saved','blue-hour','remove',cookie)).status,303)
  assert.deepEqual(await picks(cookie),[])
  assert.deepEqual(await picks(other),['after-rain'])
  const enhanced = cookie => server.get(detail,{method:'POST',redirect:'manual',
    headers:{origin:server.url,accept,...cookie?{cookie}:{}},body:new URLSearchParams({slug:'blue-hour',intent:'save'})})
  const first=await enhanced()
  assert.equal(first.status,303)
  assert(first.headers.has('set-cookie'))
  const repeat=await enhanced(cookie)
  assert.equal(repeat.status,200)
  assert.equal(repeat.headers.has('location'),false)
  assert.equal(repeat.headers.get('cache-control'),'private, no-store')
  const updated=await repeat.json()
  assert.deepEqual(updated.data.initial,['blue-hour'])
  assert.equal(updated.actionData,undefined)
  assert.deepEqual(await picks(other),['after-rain'])
}

async function browse(server,chrome,js) {
  const context=await chrome.newContext({javaScriptEnabled:js,viewport:{width:js?1280:390,height:844}})
  try {
    const tab=await context.newPage()
    tab.setDefaultTimeout(7000)
    const errors=watchErrors(tab)
    const writes=[]
    tab.on('request',req=>{ if(req.method()==='POST') writes.push(new URL(req.url()).pathname) })
    await tab.goto(server.url+'/')
    if (js) {
      await tab.locator('html[data-bless-ready="true"]').waitFor()
      await tab.evaluate(()=>window.header=document.querySelector('.mast'))
      await tab.getByLabel('List view').click()
    }
    assert.equal(await tab.locator('.counter').innerText(),'0')
    await tab.getByLabel('Search records',{exact:true}).fill('Blue Hour')
    await tab.getByLabel('Search records',{exact:true}).press('Enter')
    await tab.locator('ul.shelf > li:only-child').waitFor()
    await tab.locator('.counter').waitFor()
    await tab.locator(button).waitFor()
    await tab.locator(button).focus()
    await tab.keyboard.press('Enter')
    await tab.locator(saved).waitFor()
    assert.equal(await tab.locator('.counter').innerText(),'1')
    if (js) assert.equal(await tab.locator(button+':focus').count(),1)
    assert.equal(new URL(tab.url()).searchParams.get('q'),'Blue Hour')
    await tab.locator('a[href="'+detail+'"]').click()
    await tab.locator('article '+saved).waitFor()
    assert.equal(await tab.locator('.counter').innerText(),'1')
    if (js) await tab.locator('h1:focus').waitFor()
    await tab.locator(button).click()
    await tab.locator(button+'[aria-pressed=false]').waitFor()
    assert.equal(await tab.locator('.counter').innerText(),'0')
    if (js) assert.equal(await tab.locator(button+':focus').count(),1)
    await tab.locator(button).click()
    await tab.locator(saved).waitFor()
    await tab.locator('.saved-link').click()
    await tab.locator('.shelf '+saved).waitFor()
    if (js) {
      assert.equal(await tab.locator('.shelf').getAttribute('data-view'),'list')
      await tab.goBack()
      await tab.locator('article '+saved).waitFor()
      await tab.goForward()
      await tab.locator('.shelf '+saved).waitFor()
      assert(await tab.evaluate(()=>window.header===document.querySelector('.mast')))
    }
    await tab.locator(button).click()
    await tab.locator('.saved-empty').waitFor()
    assert.equal(await tab.locator('.counter').innerText(),'0')
    assert.deepEqual(writes,['/',detail,detail,'/saved'])
    await tab.reload()
    await tab.locator('.saved-empty').waitFor()
    assert.deepEqual(errors,[])
  } finally {await context.close()}
}

async function run() {
  createShop(app,{sdk:packed?'vessel-react':'blessjs'})
  const bin=packed?testSDK(app):cli
  const env={...process.env, VESSEL_RUNTIME_CACHE:join(home,'cache'), npm_config_offline:'true'}
  command(app,['build','--standalone',...packed?['--offline']:[]],env,bin)
  const manifest=json(join(work,'manifest.json'))
  assert.deepEqual(manifest.routes.filter(r=>r.browser.action).map(r=>r.pattern).sort(),['/','/records/[slug]','/saved'])
  for (const a of manifest.assets.filter(a=>a.path.endsWith('.js')))
    assert.doesNotMatch(text(join(work,a.file)),/BLESS_SHOP_SERVER_ONLY|INSERT INTO picks|Choose Save or Remove|node:sqlite/)
  const chrome=process.argv.includes('--browser') ? await (await import('playwright')).chromium.launch({channel:'chrome'}) : null
  try {
    for (const engine of ['node','blood','standalone']) {
      const db=join(home,engine+'.sqlite')
      const state={BLESS_SHOP_DB:db,VESSEL_SHOP_DB:db}
      const server=engine==='standalone' ? await launch(join(app,'dist/record-shop'),{cwd:home,env:state,workers:4}) :
        await serve(app,{engine,bin,env:{...env,...state}})
      try {
        await contract(server)
        if (chrome) for (const js of [false,true]) await browse(server,chrome,js)
        console.log(engine,'verified the shop, private sessions and validation'+(chrome?' with keyboard focus, history, persistent view and no-script saves':''))
      } finally {await server.stop()}
    }
  } finally { await chrome?.close() }
}
try {await run()} finally {rmSync(home,{recursive:true,force:true})}
