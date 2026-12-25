import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright'
import { root, evidence, cli, digest, build, serve, explain, eventually, watchErrors, json, text, execute } from './support.mjs'

const stamp = 'BLESS_PRIVATE_6c9a42_fixture'
const shopStamp = 'BLESS_SHOP_SERVER_ONLY_7f4219'
const dataHeader = { Accept:'application/vnd.bless+json' }
const local = process.env.BLESS_TEST_TREE ?? join(root,'.work')
mkdirSync(local,{recursive:true})
const dir = mkdtempSync(join(local,'accept-'))
const reportDir = join(evidence,'integration')
mkdirSync(reportDir,{recursive:true})
const report = { started:new Date(), node:process.version, platform:process.platform, arch:process.arch,
  runtime:process.env.BLESS_TEST_SHA ?? 'working tree',
  engines:process.argv.slice(2).length ? process.argv.slice(2) : ['blood','node'], checks:[], passed:false }
const check = (engine, name, extra={}) => {
  report.checks.push({engine,name,...extra})
  console.log(`  ✓ ${engine.padEnd(5)}  ${name}`)
}
function privateCheck(content, area) {
  const raw = String(content)
  for (const marker of [stamp, shopStamp, 'node:sqlite','node:fs/promises']) {
    if (raw.includes(marker)) throw Error(`Private content found in ${area}`)
  }
}

function copyApp(source, name) {
  const app = join(dir,name)
  mkdirSync(app,{recursive:true})
  for (const entry of ['app','lib','public','tsconfig.json']) {
    if (existsSync(join(source,entry))) cpSync(join(source,entry),join(app,entry),{recursive:true})
  }
  return app
}

function checkFiles(app, target, marker) {
  const directory = join(app,'.bless',target)
  const manifest = json(join(directory,'manifest.json'))
  const run = target === 'dev' && readdirSync(join(app,'.bless')).find(f=>f.startsWith('run-'))
  const out = run ? join(app,'.bless',run,'dev','server') : join(directory,'server')
  assert.ok(readdirSync(out).some(file=>text(join(out,file)).includes(marker)), 'Marker must really be present on the server.')
  assert.ok(!readdirSync(out).some(file=>file.endsWith('.map')), 'Keep dev server maps in memory only')
  for (const asset of manifest.assets) {
    if (target !== 'dev' || asset.kind !== 'asset') privateCheck(readFileSync(join(target==='dev' ? app : directory,asset.file)),asset.path)
    assert.ok(!asset.path.endsWith('.map'))
    if (target !== 'dev' && asset.path.endsWith('.js')) assert.doesNotMatch(text(join(directory,asset.file)),/sourceMappingURL=|catalog\.server\.[tj]s/)
  }
  return manifest
}

async function requestChecks(app, server, engine, dev) {
  const page = await server.get('/')
  assert.equal(page.status,200)
  assert.equal(page.headers.get('x-bless-engine'),engine)
  assert.equal(page.headers.get('x-bless-cache'),'fresh')
  const html = await page.text()
  privateCheck(html,'SSR')
  assert.match(html,/Blue Hour/)
  assert.ok(html.endsWith('</html>'))
  assert.doesNotMatch(html,/<script>window\.blessLeak/)
  const initial = JSON.parse(html.match(/id="__bless" type="application\/json">(.*?)<\/script>/)[1])
  assert.equal(initial.data.records.length,3)
  assert.equal((await (await server.get('/api/proof')).json()).calls,1)
  const manifest = checkFiles(app,dev?'dev':'build',stamp)
  for (const asset of manifest.assets) {
    const response = await server.get(asset.path)
    assert.equal(response.status,200,asset.path)
    const body = await response.text()
    privateCheck(body,asset.path)
    if (asset.path.endsWith('.js')) assert.doesNotMatch(body,/sourceMappingURL=|catalog\.server\.[tj]s/)
    if (!dev) assert.match(response.headers.get('cache-control'),asset.kind==='public'? /must-revalidate/ : /immutable/)
    if (asset.path === manifest.boot && !dev) {
      assert.equal(response.headers.get('content-encoding'),'gzip')
      assert.match(response.headers.get('vary'),/Accept-Encoding/i)
    }
  }
  for (const path of ['/lib/catalog.server.ts','/app/page.tsx','/@fs/lib/catalog.server.ts',
    '/_bless/../app/page.tsx','/_bless/dev-source','/_bless/server/private.js','/.bless/build/manifest.json',
    '/_bless/app.js.map','/app/api/proof/route.ts','/lib/catalog.server.ts?raw','/.env']) {
    const result = await server.get(path)
    assert.equal(result.status,404,path)
    privateCheck(await result.text(),path)
  }
  const data = await server.get('/',{headers:dataHeader})
  assert.equal(data.headers.get('content-type').split(';')[0],'application/json')
  privateCheck(await data.clone().text(),'navigation data')
  assert.deepEqual((await data.json()).data,initial.data)
  const extra = { mode:dev?'dev':'production',assets:manifest.assets.length,privateProbes:11 }
  check(engine,'Single initial load, escaped data and no browser access to source or markers',extra)
  const literal = await server.get('/records/new/?q=modern')
  assert.match(await literal.text(),/<h1>New listing<\/h1>/)
  const dynamic = await server.get('/records/%62lue-hour/?q=city%20view',{headers:{'X-Bless-Route':'forged'}})
  assert.equal(dynamic.headers.get('x-page'),'record')
  assert.deepEqual(dynamic.headers.getSetCookie(),['mode=first; Path=/','color=blue; Path=/'])
  assert.match(await dynamic.text(),/<h1>blue-hour<\/h1><p>city view<\/p>/)
  const special = await server.get('/records/%252F',{headers:dataHeader})
  assert.equal((await special.json()).data.slug,'%2F')
  for (const path of ['/records//blue','/records/%2F','/records/%5c','/records/%ff','/records/%0A','/records/%u','/records/%00']) {
    assert.equal((await server.get(path)).status,400,path)
  }
  const unicode = await server.get('/records/%C3%A9',{headers:dataHeader})
  assert.equal((await unicode.json()).data.slug,'é')
  const redirect = await server.get('/records/redirect',{redirect:'manual'})
  assert.equal(redirect.status,302)
  assert.equal(redirect.headers.get('location'),'/records/blue-hour')
  const apiRedirect = await server.get('/api/proof?mode=redirect',{redirect:'manual'})
  assert.equal(apiRedirect.status,303)
  assert.equal(apiRedirect.headers.get('location'),'/')
  for (const [path, status] of [['/no-page',404],['/records/missing',404],['/records/failed',500],
    ['/records/crash',500],['/records/invalid',500],['/api/proof?mode=error',500]]) {
    const res = await server.get(path)
    assert.equal(res.status,status,path)
    const body = await res.text()
    privateCheck(body,path)
    assert.doesNotMatch(body,/page\.tsx:\d+:\d+|route\.ts:\d+:\d+|--debug/)
    if (!dev) assert.doesNotMatch(body,/app\/.+\.tsx|at (?:load|render)|\/Users\/|file:\/\//)
  }
  if (dev) {
    await eventually(()=>server.logs().includes('app/records/[slug]/page.tsx:9:32'))
    assert.match(server.logs(),/app\/api\/proof\/route\.ts:9:\d+/)
    assert.match(server.logs(),/--debug/)
  } else assert.doesNotMatch(server.logs(),/page\.tsx:\d+:\d+|route\.ts:\d+:\d+|--debug/)
  const method = await server.get('/records/new',{method:'POST'})
  assert.equal(method.status,405)
  assert.match(method.headers.get('allow'),/GET/)
  const disallowed = await server.get('/api/proof',{method:'DELETE'})
  assert.equal(disallowed.status,405)
  assert.match(disallowed.headers.get('allow'),/GET, POST, HEAD, OPTIONS/)
  const head = await server.get('/records/new',{method:'HEAD'})
  assert.equal(head.status,200)
  assert.equal(await head.text(),'')
  const api = await server.get('/api/proof')
  assert.equal(api.headers.get('x-reply'),'two')
  assert.deepEqual(api.headers.getSetCookie(),['first=a; HttpOnly; Path=/','second=b; HttpOnly; Path=/'])
  const post = await server.get('/api/proof',{method:'POST',body:'sample'})
  assert.equal(post.status,201)
  assert.deepEqual(await post.json(),{length:6,first:'s'})
  const reader = (await server.get('/api/proof?mode=stream')).body.getReader()
  assert.equal(Buffer.from((await reader.read()).value).toString(),'first')
  assert.equal(Buffer.from((await reader.read()).value).toString(),'last')
  assert.ok((await reader.read()).done)
  const before = await (await server.get('/api/proof')).json()
  const controller = new AbortController()
  const pending = server.get('/api/proof?mode=abort',{signal:controller.signal})
  await wait(70)
  controller.abort()
  await assert.rejects(pending,{name:'AbortError'})
  await eventually(async()=> (await (await server.get('/api/proof')).json()).cancelled > before.cancelled)
  privateCheck(server.logs(),'server logs')
  check(engine,'Route decoding, status, redirects, multiple cookies, streaming and cancellation',extra)
}

async function cacheProof(server,engine) {
  const read = async(path,headers={}) => {
    const response = await server.get('/archive/'+path,{headers:{...dataHeader,...headers}})
    assert.equal(response.status,200)
    return { decision: response.headers.get('x-bless-cache'), cookie:response.headers.get('set-cookie'), data:(await response.json()).data }
  }
  const burst = await Promise.all(Array.from({length:24},()=>read('slow')))
  assert.equal(burst.filter(r=>r.decision==='miss').length,1)
  assert.equal(new Set(burst.map(item=>item.data.version)).size,1)
  assert.ok(burst.some(r=>r.decision==='coalesced'))
  const hit = await read('slow')
  assert.equal(hit.decision,'hit')
  const different = await read('slow?q=A')
  assert.notEqual(different.data.version,hit.data.version)
  const [a,b] = await Promise.all([read('slow',{ Cookie:'visitor=A' }),read('slow',{ Cookie:'visitor=B' })])
  assert.equal(a.data.visitor,'visitor=A')
  assert.equal(b.data.visitor,'visitor=B')
  assert.equal(a.decision,'bypass')
  assert.equal(b.decision,'bypass')
  assert.equal((await read('slow',{ Authorization:'test-placeholder' })).decision,'bypass')
  assert.equal((await read('slow',{ 'X-Profile':'test-placeholder' })).decision,'bypass')
  const other = await read('slow',{ 'Tenant-Id':'arbitrary-header' })
  assert.equal(other.decision,'bypass')
  assert.equal(other.data.visitor,'arbitrary-header')
  assert.equal((await read('slow',{ 'Cache-Control':'max-age=0' })).decision,'bypass')
  const pair = await Promise.all([read('private'),read('private')])
  assert.notEqual(pair[0].cookie,pair[1].cookie)
  assert.equal(pair[0].decision,'bypass')
  assert.equal((await read('slow')).data.visitor,'anonymous')
  check(engine,'Concurrent public cache coalescing, query keys and private bypass',{readers:burst.length})
}

async function checkRestart(app,server,engine,env) {
  const pid = (await (await server.get('/api/proof')).json()).pid
  const port = Number(new URL(server.url).port)
  const conflict = spawnSync(process.execPath,[cli,'start','--port',String(port),'--engine',engine],{cwd:app,env,timeout:18000,encoding:'utf8'})
  assert.equal(conflict.status,1)
  assert.match(conflict.stderr,/busy|in use/i)
  assert.equal((await server.get('/')).status,200)
  if (engine === 'blood') {
    assert.notEqual(pid,server.pid)
    const parent = Number(execute('ps',['-p',String(pid),'-o','ppid='],root))
    assert.equal(parent,server.pid)
    const before = execute('lsof',['-tiTCP:'+port,'-sTCP:LISTEN'],root)
    process.kill(pid,'SIGKILL')
    const next = await eventually(async()=>{
      const response = await server.get('/api/proof')
      if (!response.ok) return
      const state = await response.json()
      return state.pid !== pid && state.pid
    })
    assert.equal(execute('lsof',['-tiTCP:'+port,'-sTCP:LISTEN'],root),before)
    assert.match(server.logs(),/Restarting/)
    check(engine,'Renderer process restarted behind the same native listener',{old:pid,next,listener:Number(before)})
  } else assert.equal(pid,server.pid)
  await server.stop()
  const again = await serve(app,{engine,env,port})
  try {
    assert.equal((await again.get('/')).status,200)
    assert.notEqual((await (await again.get('/api/proof')).json()).pid,pid)
  } finally { await again.stop() }
  assert.equal(readdirSync(join(app,'.bless')).filter(f=>f.startsWith('run-')).length,0)
  check(engine,'Busy port, no orphan run directories, same-port clean restart')
}

export async function main() {
  let browser
  try {
    const app = copyApp('tests/fixture','typed sample')
    const shop = copyApp('examples/shop','shop')
    build(app)
    build(shop)
    browser = await chromium.launch({channel:'chrome',headless:true})
    report.chrome = browser.version()
    for (const engine of report.engines) {
      const testEnv = { ...process.env, BLESS_TEST:'1', BLESS_SHOP_DB:join(dir,engine+'.sqlite') }
      const server = await serve(app,{engine,env:testEnv})
      try {
        await requestChecks(app,server,engine,false)
        await Promise.all([cacheProof(server,engine), historyProof(app,server,engine,browser), deadlineProof(app,server,engine)])
        await checkRestart(app,server,engine,testEnv)
      } finally { await server.stop() }
      const devApp = copyApp('tests/fixture','editing '+engine)
      const dev = await serve(devApp,{engine,mode:'dev',env:testEnv})
      try {
        await requestChecks(devApp,dev,engine,true)
        await editing(devApp,dev,engine,browser)
      } finally { await dev.stop() }
      const shopServer = await serve(shop,{engine,env:testEnv})
      try {
        await shopChecks(shop,shopServer,engine,browser)
      } finally { await shopServer.stop() }
      await deploymentChecks(shop,engine,testEnv)
    }
    report.passed = true
  } catch (error) {
    report.failure = String(error.message).slice(0,500)
    throw error
  } finally {
    await browser?.close()
    rmSync(dir,{recursive:true,force:true})
    report.finished = new Date()
    const prefix = process.env.BLESS_TEST_SHA ? 'packed-' : ''
    writeFileSync(join(reportDir,prefix+report.engines.join('-')+'.json'),JSON.stringify(report,null,2)+'\n')
  }
}

async function editing(app,server,engine,browser) {
  const tab = await browser.newPage({ viewport:{width:900,height:680} })
  const failures = watchErrors(tab)
  tab.setDefaultTimeout(9000)
  const path = join(app,'app/page.tsx')
  const original = text(path)
  const binary = join(dirname(cli),'bless-'+process.platform+'-'+process.arch)
  const before = digest(binary)
  const heading = str=>tab.getByRole('heading',{name:str,exact:true}).waitFor()
  const edit = code=>writeFileSync(path,code)
  try {
    await tab.goto(server.url)
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    const token = await tab.evaluate(()=>window.proofSession = Math.random())
    assert.equal(await tab.evaluate(()=>window.blessLeak),undefined)
    assert.equal(await tab.locator('li').count(),3)
    assert.ok((await tab.locator('li').last().innerText()).includes('</script>'))
    await tab.getByRole('textbox').fill('blue')
    await tab.waitForFunction(()=>document.querySelectorAll('li').length===1)
    const changed = original.replace('<h1>Records</h1>','<h1>Listening room</h1>')
    const start = performance.now()
    edit(changed)
    await heading('Listening room')
    const editMs = Math.round(performance.now()-start)
    assert.equal(await tab.getByRole('textbox').inputValue(),'blue')
    const pid = async()=> (await (await server.get('/api/proof')).json()).pid
    const processId = await pid()
    const loaded = changed.replace('records: await listRecords()', 'records: (await listRecords()).map(record => ({ ...record, title: record.title + " · new" }))')
    edit(loaded)
    await tab.getByText('Blue Hour · new',{exact:true}).waitFor()
    assert.equal(await pid(),processId)
    assert.equal(await tab.evaluate(()=>window.proofSession),token)
    assert.equal(await tab.getByRole('textbox').inputValue(),'blue')
    check(engine,'Real typed fixture hydrates safely. Compatible component and loader edits preserve session',{editMs})
    const expressions=loaded.replace('export async function load()',`
      const currentRating = () => 2
      enum Rating { Live = currentRating() }
      namespace Points { export const extra = currentRating() }
      class Bonus { constructor(public count = currentRating()) {} }
      export async function load()`)
      .replace('return { records:', 'return { rating: currentRating(), records:')
      .replace('<h1>Listening room</h1>', '<h1>Score {data.rating + Rating.Live + Points.extra + new Bonus().count}</h1>')
    edit(expressions)
    await heading('Score 8')
    assert.equal(await tab.getByRole('textbox').inputValue(),'blue')
    assert.equal(await tab.evaluate(()=>window.proofSession),token)
    edit(loaded)
    await heading('Listening room')
    edit(expressions)
    await heading('Score 8')
    edit(loaded)
    await heading('Listening room')
    assert.equal(await tab.getByRole('textbox').inputValue(),'blue')
    assert.equal(await tab.evaluate(()=>window.proofSession),token)
    check(engine,'Live TypeScript runtime expressions, undo, redo and exact rollback with search state intact')
    // Changing a query and consuming its new shape must be one commit. A
    // separate refresh of the new component against old props loses state.
    const shape=loaded.replace('return { records:', 'return { items:')
      .replace('data.records.filter','data.items.filter').replace('<h1>Listening room</h1>', '<h1>New query</h1>')
    for (const [source,label] of [[shape,'New query'],[loaded,'Listening room']]) {
      edit(source)
      await heading(label)
      assert.equal(await tab.getByRole('textbox').inputValue(),'blue')
      assert.equal(await tab.locator('li').count(),1)
      assert.equal(await tab.evaluate(()=>window.proofSession),token)
      assert.deepEqual(failures,[])
    }
    check(engine,'Changing and reverting the loader shape and component together kept query and focusable results')
    const issue = tab.locator('#__bless_issue')
    edit(loaded.replace('from "react"', 'from "./missing-component"'))
    await issue.waitFor()
    assert.match(server.logs(),/missing-component/)
    assert.match(await issue.innerText(),/app\/page\.tsx:\d+:\d+/)
    assert.match(await issue.innerText(),/import path/)
    assert.doesNotMatch(await issue.innerText(),/missing-component/)
    assert.match(server.logs(),/Check the path|install the dependency/)
    privateCheck(await tab.content(),'dev overlay')
    edit(loaded)
    await issue.waitFor({state:'detached'})
    await heading('Listening room')
    edit(loaded.replace('<h1>Listening room</h1>', '<h1>{String(listRecords())}</h1>'))
    await issue.waitFor()
    assert.match(server.logs(),/Server-only dependency/)
    assert.match(await issue.innerText(),/Move server-only code into load/)
    assert.match(server.logs(),/app\/page.tsx:\d+:\d+/)
    assert.match(server.logs(),/Move the import and its use into load/)
    privateCheck(await (await server.get('/')).text(),'server import refusal')
    edit(loaded)
    await issue.waitFor({state:'detached'})
    await heading('Listening room')

    const bad = join(app,'app/records/[identifier]/page.tsx')
    mkdirSync(dirname(bad),{recursive:true})
    writeFileSync(bad,'export default function Test(){return <h1>Conflict</h1>}')
    await issue.waitFor()
    const conflict = await issue.innerText()
    assert.match(conflict,/\[identifier\]/)
    assert.match(conflict,/\[slug\]/)
    assert.match(conflict,/literal path/)
    rmSync(dirname(bad),{recursive:true,force:true})
    await issue.waitFor({state:'detached'})
    await heading('Listening room')
    edit(loaded.replace('return { records:',`throw new Error("${stamp}")\n  return { records:`))
    await tab.getByText(/load\(\) failed/).waitFor()
    privateCheck(await tab.content(),'loader error')
    privateCheck(server.logs(),'loader error log')
    edit(loaded)
    await heading('Listening room')
    const route = join(app,'app/pop-up')
    const renamed = join(app,'app/open')
    mkdirSync(route)
    writeFileSync(join(route,'page.tsx'),'export default function Pop(){return <main><h1>Open today</h1></main>}')
    await eventually(async()=> (await (await server.get('/pop-up')).text()).includes('Open today'))
    renameSync(route,renamed)
    await eventually(async()=> (await server.get('/pop-up')).status===404 && (await server.get('/open')).status===200)
    rmSync(renamed,{recursive:true,force:true})
    await eventually(async()=> (await server.get('/open')).status===404)
    assert.equal(await pid(),processId)
    assert.equal(digest(binary),before)
    assert.equal(await tab.evaluate(()=>window.proofSession),token)
    assert.deepEqual(failures,[])
    privateCheck(server.logs(),'dev logs')
    check(engine,'Repaired bad imports, private access, route conflict and throwing loader, then added, renamed and removed a route')
  } catch (error) {
    console.error('Dev diagnostic',server.logs().slice(-1600),await tab.locator('body').innerText().catch(()=>''),failures)
    throw error
  } finally { await tab.close() }
}

async function shopChecks(app,server,engine,browser) {
  const manifest = checkFiles(app,'build',shopStamp)
  const page = await browser.newPage({ viewport:{width:1260,height:720} })
  const errors = watchErrors(page)
  const noJS = await browser.newPage({ javaScriptEnabled:false, viewport:{width:390,height:844} })
  const guest = await browser.newPage({ viewport:{width:390,height:844}, hasTouch:true })
  const name = 'Blue Hour'
  const target = '/records/blue-hour'
  const link = page.getByRole('link',{name,exact:true})
  const title = str=>page.getByRole('heading',{level:1,name:str,exact:true}).waitFor()
  const content = async (path,headers={}) => {
    const r = await server.get(path,{headers:{...dataHeader,...headers}})
    assert.equal(r.status,200)
    const raw = await r.text()
    privateCheck(raw,'shop data')
    return { decision:r.headers.get('x-bless-cache'), data:JSON.parse(raw).data }
  }
  page.setDefaultTimeout(7500)
  guest.setDefaultTimeout(7500)
  try {
    for (const path of [target,'/?q=Blue','/']) {
      const r = await noJS.goto(server.url+path)
      assert.equal(r.status(),200)
      assert.equal(r.headers()['x-bless-engine'],engine)
      assert.match(await noJS.innerText('body'),/Blue Hour/)
      assert.equal(await noJS.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
      if (path.includes('?')) assert.equal(await noJS.locator('[data-slug]').count(),1)
    }
    assert.equal((await noJS.goto(server.url+'/records/missing')).status(),404)
    const first = await page.goto(server.url)
    privateCheck(await first.text(),'shop HTML')
    await page.waitForFunction(()=>document.documentElement.dataset.blessReady)
    const session = await page.evaluate(()=>window.shopSession = Math.random())
    await page.getByLabel('List view').click()
    await page.getByLabel('Search records').fill('Blue')
    await page.waitForURL(url=>url.searchParams.get('q')==='Blue')
    assert.equal(await page.evaluate(()=>new URL(location.href).searchParams.get('q')),'Blue')
    assert.equal(await page.locator('li[data-slug]').count(),1)
    const opened = page.context().waitForEvent('page',{timeout:6000})
    await link.click({modifiers:[process.platform==='darwin'?'Meta':'Control']})
    const second = await opened
    await second.waitForLoadState('domcontentloaded')
    assert.equal(new URL(second.url()).pathname,target)
    await second.close()
    assert.equal(new URL(page.url()).pathname,'/')
    await link.focus()
    await page.keyboard.press('Enter')
    await title(name)
    assert.ok((await page.title()).includes(name))
    assert.equal(await page.evaluate(()=>document.activeElement.tagName),'H1')
    await page.getByRole('button',{name:'Save Blue Hour',exact:true}).click()
    await page.getByRole('button',{name:'Remove Blue Hour',exact:true}).waitFor()
    await page.goBack()
    await title('New arrivals')
    assert.equal(await page.getByLabel('Search records').inputValue(),'Blue')
    assert.equal(await page.locator('[data-view]').first().getAttribute('data-view'),'list')
    assert.equal(await page.locator('li[data-slug]').count(),1)
    await page.goForward()
    await title(name)
    assert.equal(await page.evaluate(()=>window.shopSession),session)
    await page.reload()
    await title(name)
    await page.getByRole('button',{name:'Remove Blue Hour'}).waitFor()
    await guest.goto(server.url+target)
    await guest.waitForFunction(()=>document.querySelector('button[data-save="blue-hour"]')?.disabled===false)
    assert.equal(await guest.getByRole('button',{name:'Save Blue Hour'}).getAttribute('aria-pressed'),'false')
    assert.equal(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    const guestPicks = await guest.evaluate(()=>fetch('/api/records').then(r=>r.json()))
    assert.deepEqual(guestPicks.picks,[])
    const picks = await page.evaluate(()=>fetch('/api/records').then(r=>r.json()))
    assert.deepEqual(picks.picks,['blue-hour'])
    check(engine,'JS-off reads, modified and keyboard clicks, focus, layout, query, history, persisted saves and guest isolation')

    await page.goto(server.url)
    await page.waitForFunction(()=>document.documentElement.dataset.blessReady)
    const bottom = page.locator('li[data-slug] a[data-bless-link]').last()
    await bottom.scrollIntoViewIfNeeded()
    const pos = await page.evaluate(()=>scrollY)
    assert.ok(pos>100)
    await bottom.click()
    await page.waitForFunction(()=>location.pathname.startsWith('/records/') && document.querySelector('.shelf')===null)
    assert.equal(await page.evaluate(()=>scrollY),0)
    await page.goBack()
    await title('New arrivals')
    await page.waitForFunction(y=>Math.abs(scrollY-y)<4,pos)
    await page.goto(server.url+'/?test=1')
    await page.waitForFunction(()=>document.documentElement.dataset.blessReady)
    const slow = page.waitForRequest(req=>req.url().endsWith('/slow'))
    await page.getByRole('link',{name:'Slow route'}).click()
    await slow
    await link.click()
    await title('Blue Hour')
    await wait(1050)
    assert.equal(new URL(page.url()).pathname,target)
    assert.equal(await page.locator('h1').textContent(),'Blue Hour')
    await page.goBack()
    await title('New arrivals')
    await page.getByRole('link',{name:'Broken route'}).click()
    await title('Something went wrong')
    await page.getByRole('link',{name:'Go home'}).click()
    await title('New arrivals')
    await link.click()
    await title('Blue Hour')
    const good = await server.get('/broken?retry=1')
    assert.equal(good.status,200)
    assert.match(await good.text(),/Back on the air/)
    const bad = await server.get('/broken')
    assert.equal(bad.status,500)
    assert.doesNotMatch(await bad.text(),/Deliberate|\.tsx|Error:|\.mjs/)
    check(engine,'Deep refresh, scroll restoration, interrupted navigation, recoverable failures and a successful next link')

    const holders = await Promise.all(Array.from({length:8},async(_,i)=>{
      const slug = i%2 ? 'blue-hour' : 'melt-index'
      const save = await server.get('/api/records',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,saved:true})})
      assert.equal(save.status,200)
      const cookie = save.headers.get('set-cookie')
      assert.match(cookie,/HttpOnly/)
      assert.match(cookie,/SameSite=Lax/)
      assert.deepEqual((await save.json()).picks,[slug])
      return {slug,cookie:cookie.split(';')[0]}
    }))
    assert.equal(new Set(holders.map(h=>h.cookie)).size,holders.length)
    await Promise.all(holders.map(async ({slug,cookie})=>{
      const reads = await Promise.all(Array.from({length:5},()=>server.get('/api/records',{headers:{cookie}})))
      for (const read of reads) assert.deepEqual((await read.json()).picks,[slug])
    }))
    assert.equal((await server.get('/api/records',{method:'DELETE'})).status,405)
    const direct = await content(target)
    assert.equal(direct.data.title,'Blue Hour')
    assert.equal((await content(target)).decision,'hit')
    assert.equal((await content('/')).decision,'hit')
    const change = await server.get('/api/fixture',{ method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ slug:'blue-hour',title:'A new title <test>' }) })
    assert.equal(change.status,200)
    const detail = await content(target)
    assert.equal(detail.decision,'miss')
    assert.equal(detail.data.title,'A new title <test>')
    const list = await content('/')
    assert.equal(list.decision,'miss')
    assert.equal(list.data.records[0].title,detail.data.title)
    assert.equal((await content(target)).decision,'hit')
    const secret = '/records/blue-hour?visitor=TRACE_DO_NOT_STORE'
    await content(secret,{cookie:'session=DO_NOT_LOG_THIS'})
    await wait(120)
    const facts = explain(app,secret)
    assert.equal(facts.observed.engine,engine)
    assert.equal(facts.observed.reuse.decision,'bypass')
    assert.match(facts.observed.reuse.reason,/Cookie/)
    assert.equal(facts.build.cache.seconds,60)
    assert.ok(facts.build.serverOnly.some(f=>f.endsWith('catalog.server.ts')))
    assert.equal(facts.build.browser.gzipBytes,manifest.routes.find(r=>r.pattern==='/records/[slug]').js.reduce(
      (total,url)=>total+manifest.assets.find(a=>a.path===url).gzip,0))
    const trace = text(join(app,'.bless/build/requests.json'))
    assert.doesNotMatch(trace+server.logs()+JSON.stringify(facts),/TRACE_DO_NOT_STORE|DO_NOT_LOG_THIS|A new title|BLESS_SHOP_SERVER_ONLY/)
    assert.equal(explain(app,'/records/unvisited').observed,null)
    assert.equal(text(join(app,'.bless/build/requests.json')),trace)
    privateCheck(server.logs(),'shop logs')
    assert.deepEqual(errors,[])
    check(engine,'Eight isolated cookie sessions, public list/detail invalidation, real explain facts and a private no-replay trace')
  } catch (error) {
    console.error('Shop diagnostic',server.logs().slice(-1000),page.url(),await page.locator('body').innerText().then(s=>s.slice(0,350)).catch(()=>''),errors)
    throw error
  } finally { await Promise.all([page.close(),guest.close(),noJS.close()]) }
}

async function historyProof(app,server,engine,browser) {
  const tab = await browser.newPage()
  const errors = watchErrors(tab)
  const visit = async slug => {
    await tab.goto(server.url+'/records/'+slug)
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
  }
  const home = async () => {
    await tab.getByRole('link',{name:'Home'}).click()
    await tab.getByRole('heading',{name:'Records'}).waitFor()
  }
  tab.setDefaultTimeout(5000)
  try {
    await visit('slow')
    const token = await tab.evaluate(()=>window.historyProof = Math.random())
    await home()
    const pending = tab.waitForRequest(request=>request.url().endsWith('/records/slow') && request.resourceType()==='fetch')
    await tab.evaluate(()=>history.back())
    await pending
    await tab.evaluate(()=>history.forward())
    await tab.waitForURL(server.url+'/')
    await wait(700)
    assert.equal(tab.url(),server.url+'/')
    assert.equal(await tab.title(),'Records')
    assert.equal(await tab.locator('h1').innerText(),'Records')
    assert.equal(await tab.locator('#bless').getAttribute('aria-busy'),null)
    assert.equal(await tab.evaluate(()=>window.historyProof),token)
    await visit('return')
    await home()
    await tab.context().addCookies([{name:'redirectBack',value:'yes',url:server.url}])
    await tab.evaluate(()=>history.back())
    await tab.getByRole('heading',{name:'blue-hour'}).waitFor()
    assert.equal(tab.url(),server.url+'/records/blue-hour')
    assert.equal(await tab.title(),'blue-hour')
    assert.equal(await tab.locator('#bless').getAttribute('aria-busy'),null)
    assert.equal(explain(app,'/records/cover.svg').build.kind,'public')
    for (const [name,path] of [['Cover','/records/cover.svg'],['API','/api/proof']]) {
      await visit('blue-hour')
      const kinds = []
      const capture = req => { if (req.url()===server.url+path) kinds.push(req.resourceType()) }
      tab.on('request',capture)
      await tab.getByRole('link',{name}).click()
      await tab.waitForURL(server.url+path)
      tab.off('request',capture)
      assert.deepEqual(kinds,['document'])
    }
    assert.deepEqual(errors,[])
    check(engine,'Slow Back then Forward, redirected Back and single native visits for public and API links')
  } finally { await tab.close() }
}

async function deadlineProof(app,server,engine) {
  const before = (await (await server.get('/api/proof')).json()).cancelled
  const start = performance.now()
  const response = await server.get('/api/proof?mode=stall')
  assert.equal(response.status,504)
  assert.match(await response.text(),/Request timed out/)
  await eventually(async()=> (await (await server.get('/api/proof')).json()).cancelled > before)
  const observed = await eventually(()=>{
    const trace = explain(app,'/api/proof?mode=stall').observed
    return trace?.status===504 && trace.engine===engine && trace
  })
  assert.equal(observed.stoppedAt,'API handler')
  assert.ok(observed.timings.load>8500)
  check(engine,'Nine-second handler deadline aborts stalled work, traces the failed phase, then accepts the next request',
    {ms:Math.round(performance.now()-start),observed})
}

async function deploymentChecks(app,engine,env) {
  const origin = 'https://records.example'
  const server = await serve(app,{engine,env:{...env,BLESS_ORIGIN:origin}})
  try {
    const save = referrer=>server.get('/api/records',{method:'POST',headers:{Origin:referrer,
      'Content-Type':'application/json','X-Forwarded-Proto':'http','X-Forwarded-Host':'ignored.example'},
      body:JSON.stringify({slug:'blue-hour',saved:true})})
    assert.equal((await save('https://other.example')).status,400)
    const response = await save(origin)
    assert.equal(response.status,200)
    assert.match(response.headers.get('set-cookie'),/; Secure/)
    check(engine,'Pinned public origin honors HTTPS cookies and refuses foreign writes on loopback')
  } finally { await server.stop() }
}

await main()
