// Exercise the existing shop with the same browser and HTTP assertions on all
// engines. --origin must point to a fresh disposable BLESS_TEST=1 instance.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { eventually, root } from '../../tests/support.mjs'
import { assertResponse, data, hash, publicOnly, runCase, snapshot, visit, watchPage } from './helpers.mjs'

const source = join(root,'examples/shop')
const target = '/records/blue-hour'
const title = 'Blue Hour'
const privateCache = 'private, no-store'
const detailLink = page => page.getByRole('link',{name:title,exact:true})
const heading = (page,name) => page.getByRole('heading',{level:1,name,exact:true}).waitFor()
const tiny = {width:390,height:844}

async function withoutJS({browser,mark,report},server) {
  const page = await browser.newPage({viewport:tiny,javaScriptEnabled:false})
  const initial = await visit(page,server,'/',false)
  if (report.build) assert.equal(initial.build,report.build)
  report.build = initial.build
  assert(initial.data.records.length >= 10)
  const search = page.getByLabel('Search records')
  await search.fill('Blue')
  await search.press('Enter')
  await page.waitForURL(url=>url.searchParams.get('q') === 'Blue')
  assert.equal(await page.locator('li[data-slug]').count(),1)
  await detailLink(page).click()
  await page.waitForURL(server.url+target)
  await heading(page,title)
  assert(await page.locator('#tracks').isVisible())
  assert(await page.locator('main img').evaluate(img=>img.complete && img.naturalWidth>0))
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.equal(await page.locator('article li').first().evaluate(el=>getComputedStyle(el).display),'grid')
  assert.equal((await page.goto(server.url+'/records/missing')).status(),404)
  await page.close()

  for (const [path,mime] of [['/sleeves/blue-hour.svg','image/svg+xml'],['/type/dm-sans.woff2','font/woff2']]) {
    const response = await server.get(path)
    assertResponse(response,200,mime)
    assert.equal(hash(Buffer.from(await response.arrayBuffer())),hash(readFileSync(join(source,'public',path))))
  }
  mark('Mobile search, detail and missing pages without JS, CSS module, byte-identical cover and font')
}

async function submit(server,slug,details,headers={}) {
  return server.get('/api/records',{method:'POST',headers:{'Content-Type':'application/json',...headers},
    body:JSON.stringify({slug,...details})})
}

async function apiFailures({mark},server) {
  const rejects = [
    [await submit(server,'missing',{saved:true}),404],
    [await submit(server,'blue-hour',{saved:'yes'}),400],
    [await submit(server,'blue-hour',{saved:true},{origin:'https://other.invalid'}),400],
    [await server.get('/api/records',{method:'POST',body:'{',headers:{'Content-Type':'application/json'}}),400]
  ]
  for (const [response,status] of rejects) {
    assertResponse(response,status,'application/json')
    assert.equal(response.headers.get('cache-control'),privateCache)
    assert(!response.headers.has('set-cookie'))
    assert.equal(typeof (await response.json()).error,'string')
  }
  const method = await server.get('/api/records',{method:'DELETE'})
  assertResponse(method,405)
  assert.match(method.headers.get('allow'),/\bPOST\b/)
  await method.text()
  mark('Malformed POST, cross-origin POST, missing record and unsupported method rejected')
}

async function toggle(page,server,slug,saved) {
  const button = page.locator(`button[data-save="${slug}"][aria-disabled=false]`)
  await button.waitFor()
  assert.equal(await button.getAttribute('aria-pressed'),String(!saved))
  const posted = page.waitForResponse(r=>r.url()===server.url+'/api/records' && r.request().method()==='POST')
  await button.click()
  const response = await posted
  assert.equal(response.status(),200)
  assert.equal(response.headers()['cache-control'],privateCache)
  assert.deepEqual((await response.json()).picks,saved?[slug]:[])
  if (saved) await page.locator(`button[data-save="${slug}"][aria-pressed=true][aria-disabled=false]`).waitFor()
  else await button.waitFor({state:'detached'})
  assert.equal(await page.locator('.counter').textContent(),saved?'1':'0')
}

async function session(page,server,slug) {
  const found = (await page.context().cookies(server.url)).filter(c=>c.name==='runout')
  assert.equal(found.length,1)
  const cookie = found[0]
  assert(cookie.httpOnly && cookie.sameSite==='Lax' && cookie.path==='/' && cookie.expires>Date.now()/1000)
  assert(/^[0-9a-f]{48}$/.test(cookie.value))
  assert(!await page.evaluate(()=>document.cookie.includes('runout=')))
  return {cookie:'runout='+cookie.value, slug}
}

async function verifyReaders(server,users) {
  // Interleave authenticated and anonymous reads instead of relying on a
  // shared browser cookie jar. A session must match in all three code paths.
  const all = [...users,{}]
  await Promise.all(all.map(async ({cookie,slug})=>{
    const headers = cookie?{cookie}:{}
    const expected = slug?[slug]:[]
    const [html,nav,json] = await Promise.all([
      server.get('/saved',{headers}),data(server,'/saved',headers),server.get('/api/records',{headers})
    ])
    assertResponse(html,200,'text/html')
    assertResponse(json,200,'application/json')
    for (const reply of [html,nav,json]) assert.equal(reply.headers.get('cache-control'),privateCache)
    assert.equal(nav.decision,'fresh')
    const text = await html.text()
    assert.deepEqual(snapshot(text).data.initial,expected)
    assert.deepEqual(nav.data.initial,expected)
    assert.deepEqual((await json.json()).picks,expected)
    assert.deepEqual([...text.matchAll(/<li data-slug="([^"]+)"/g)].map(m=>m[1]),expected)
    if (!cookie) assert(text.includes('Your crate is empty'))
  }))
  for (const {cookie} of users) assert(!server.logs().includes(cookie.slice(7)), 'Leaked cookie in logs')
}

async function customers({browser,mark},server) {
  const page = await browser.newPage({viewport:{width:1220,height:720}})
  const mobile = await browser.newPage({viewport:tiny,hasTouch:true})
  const one = watchPage(page,server), two = watchPage(mobile,server)
  await Promise.all([visit(page,server), visit(mobile,server,'/records/melt-index')])
  await page.getByLabel('List view').click()
  await page.keyboard.press('/')
  const query = page.getByLabel('Search records')
  assert(await query.evaluate(el=>el===document.activeElement))
  await page.keyboard.type('Blue')
  await page.waitForURL(url=>url.searchParams.get('q')==='Blue')
  assert.equal(await page.locator('li[data-slug]').count(),1)
  await detailLink(page).focus()
  await page.keyboard.press('Enter')
  await heading(page,title)
  assert((await page.title()).includes(title))
  assert(await page.locator('h1').evaluate(el=>el===document.activeElement))
  await Promise.all([toggle(page,server,'blue-hour',true),toggle(mobile,server,'melt-index',true)])
  const users = await Promise.all([session(page,server,'blue-hour'), session(mobile,server,'melt-index')])
  assert(users[0].cookie!==users[1].cookie)
  await page.goBack()
  await heading(page,'New arrivals')
  assert.equal(await query.inputValue(),'Blue')
  assert.equal(await page.locator('[data-view]').first().getAttribute('data-view'),'list')
  await page.goForward()
  await heading(page,title)
  assert.deepEqual(one.docs,['/'])
  assert(one.nav.includes(target))
  assert.deepEqual(two.docs,['/records/melt-index'])
  assert.equal((await visit(page,server,target)).data.title,title)
  await page.locator('button[data-save="blue-hour"][aria-pressed=true]').waitFor()
  await page.locator('.saved-link').click()
  await heading(page,'Saved picks')
  await toggle(page,server,'blue-hour',false)
  await page.getByText('Your crate is empty').waitFor()
  await verifyReaders(server,[{cookie:users[0].cookie},users[1]])
  await page.goBack()
  await heading(page,title)
  await toggle(page,server,'blue-hour',true)
  await verifyReaders(server,users)
  await Promise.all([one.check(),two.check()])
  await Promise.all([page.close(),mobile.close()])
  mark('Keyboard filter, Link, focus, layout, history, reload and two real browser sessions with separate saves')
  mark('Removing and saving a pick updated HTML, navigation data and API reads without changing the other session')
  return users
}

async function interrupt({browser,mark},server) {
  const page = await browser.newPage()
  const watched = watchPage(page,server)
  await visit(page,server,'/?test=1')
  const slow = page.waitForRequest(r=>r.url()===server.url+'/slow')
  await page.getByRole('link',{name:'Slow route'}).click()
  await slow
  await detailLink(page).click()
  await heading(page,title)
  await wait(1050) // The shop intentionally delays the abandoned route by 900 ms.
  assert.equal(page.url(),server.url+target)
  assert.equal(await page.locator('h1').textContent(),title)
  await page.goBack()
  await heading(page,'New arrivals')
  await page.getByRole('link',{name:'Broken route'}).click()
  await heading(page,'Something went wrong')
  await page.getByRole('link',{name:'Go home'}).click()
  await heading(page,'New arrivals')
  await detailLink(page).click()
  await heading(page,title)
  assert.deepEqual(watched.docs,['/'])
  assert(watched.nav.includes('/broken'))
  await watched.check()
  await page.close()
  mark('Interrupted a slow navigation and recovered from a loader error without reloading the document')
}

async function cache({mark},server,users) {
  const current = await data(server,target)
  assert.equal(current.data.title,title)
  await data(server,'/')
  for (const path of ['/',target]) {
    assert.equal((await data(server,path)).decision,'hit')
    for (const {cookie} of users) {
      const reply = await data(server,path,{cookie})
      assert.equal(reply.decision,'bypass')
      assert.equal(reply.headers.get('cache-control'),privateCache)
    }
  }
  assert.equal((await data(server,target,{'cache-control':'no-cache'})).decision,'bypass')
  const changed = 'Édition <'+randomUUID()+'>'
  async function change(value) {
    const body = {slug:'blue-hour',title:value}
    const result = await server.get('/api/fixture',{method:'POST',
      headers:{'Content-Type':'application/json',Origin:server.url},body:JSON.stringify(body)})
    assertResponse(result,200,'application/json')
    assert.deepEqual(await result.json(),body)
  }
  try {
    await change(changed)
    for (const path of [target,'/']) {
      const reply = await data(server,path)
      assert.equal(reply.decision,'miss')
      const record = path==='/' ? reply.data.records.find(r=>r.slug==='blue-hour') : reply.data
      assert.equal(record.title,changed)
      assert.equal((await data(server,path)).decision,'hit')
    }
    const text = await (await server.get(target)).text()
    assert.equal(snapshot(text).data.title,changed)
    assert(text.includes(changed.replace('<','&lt;').replace('>','&gt;')))
    assert(!server.logs().includes(changed),'Leaked fixture data in logs')
  } finally { await change(title) }
  assert.equal((await data(server,target)).data.title,title)
  mark('Public cache hits, cookie and no-cache bypasses, list and detail invalidation after a real edit and restoration')
}

async function restart(task,env,users) {
  const {start,stop,mark,area,report} = task
  await stop()
  const file = env.BLESS_SHOP_DB
  assert.equal(readFileSync(file).subarray(0,16).toString(),'SQLite format 3\0')
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(file,{readOnly:true})
  try {
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.equal(db.prepare('SELECT count(*) AS n FROM sessions').get().n,2)
    for (const {cookie,slug} of users) {
      const row = db.prepare('SELECT slug FROM picks WHERE session = ?').get(cookie.slice(7))
      assert.equal(row.slug,slug)
    }
  } finally { db.close() }
  const next = await start(env)
  await verifyReaders(next,users)
  await stop()
  mark('Verified the on-disk SQLite database independently and recovered both isolated sessions after restart')

  const clean = await start({BLESS_TEST:'0',BLESS_SHOP_DB:join(area,'second.sqlite')})
  await verifyReaders(clean,users.map(({cookie})=>({cookie})))
  const hidden = await clean.get('/api/fixture',{method:'POST'})
  assertResponse(hidden,404)
  await hidden.text()
  await stop()
  mark('A different empty database had no picks and the test-only mutation was disabled')

  const folder = join(area,'unwritable')
  const isRoot = process.getuid?.()===0
  if (isRoot) writeFileSync(folder,'not a directory')
  else mkdirSync(folder,{mode:0o555})
  try {
    const failed = await start({BLESS_SHOP_DB:join(folder,'shop.sqlite')})
    const error = await failed.get('/')
    assertResponse(error,500,'text/html')
    const text = await error.text()
    publicOnly(text,'database error')
    assert.doesNotMatch(text,/SQLITE|shop\.sqlite|\/unwritable|Error:|\.tsx/i)
    const hint = report.engine==='standalone' ? /writ(?:e|able)|permission|data directory/i : /Check the data source/
    await eventually(()=>hint.test(failed.logs()))
    const asset = await failed.get('/runout.svg')
    assertResponse(asset,200,'image/svg+xml')
    await asset.arrayBuffer()
    await stop()
    if (!isRoot) assert.deepEqual(readdirSync(folder),[])
    if (isRoot) report.skipped = ['Read-only permissions require an unprivileged account']
    mark((isRoot?'Invalid':'Read-only')+' data directory produced a sanitized 500, server diagnostic and working static asset')
  } finally { if (!isRoot) chmodSync(folder,0o755) }
}

await runCase({name:'record-shop',source},async task=>{
  const {area,start,args,mark,report} = task
  const file = join(area,'new data','nested','shop.sqlite')
  const env = {BLESS_TEST:'1',BLESS_SHOP_DB:file}
  const server = await start(env)
  const probe = await server.get('/broken?retry=1')
  assert.equal(probe.status,200,'Run the disposable shop with BLESS_TEST=1')
  assert((await probe.text()).includes('Back on the air'))
  if (!args.origin) assert(!existsSync(file),'Database should open lazily')
  await withoutJS(task,server)
  if (!args.origin) {
    assert(existsSync(file))
    mark('Created a SQLite database in a previously missing nested data directory')
  }
  await apiFailures(task,server)
  const users = await customers(task,server)
  await interrupt(task,server)
  await cache(task,server,users)
  if (args.origin) report.skipped = ['External origin controls startup, database inspection, restart and permissions']
  else await restart(task,env,users)
})
