// Rehearse START-HERE with npm's actual working directories and interrupts.
// The standalone run keeps the user's catalog database untouched. An optional
// starter run uses the fresh my-app created by archive-check in a Git export.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { dirname, join } from 'node:path'
import { createServer } from 'node:net'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { digest, evidence, eventually, execute, json, root, text, watchErrors } from '../tests/support.mjs'

const starter=process.argv.includes('--with-starter')
if (starter) {
  assert.ok(!existsSync(join(root,'.git')),'Use tools/archive-check.mjs for the full rehearsal')
  assert.equal(digest('my-app/vendor/blessjs.tgz'),json('artifacts/manifest.json').framework.sha256)
}
const guide=text('START-HERE.md')
const commands=['npm run shop','npm run inspect -- /records/blue-hour','npx create-vessel-app@latest my-app',
  'npm run dev','npm run explain --','npm run docs',
  'npm run --silent inspect -- /records/blue-hour --json','npm run docker:smoke -- --https']
for (const command of commands) assert.ok(guide.includes(command),'Missing command · '+command)
const scratch=mkdtempSync(join(root,'.work/tour-'))
const output=join(evidence,'clean')
mkdirSync(output,{recursive:true})
const env={HOME:scratch,PATH:[dirname(process.execPath),'/usr/local/bin','/usr/bin','/bin'].join(':'),
  LANG:'en_US.UTF-8',npm_config_userconfig:'/dev/null',npm_config_cache:join(root,'.work/npm'),
  npm_config_offline:'true',BLESS_SHOP_DB:join(scratch,'tour.sqlite')}
const report={started:new Date(),guide:digest('START-HERE.md'),node:process.version,engine:'blood',
  starter,commands:[],checks:[],passed:false}
const pass=title=>{console.log('  ✓ '+title);report.checks.push(title)}
const active=new Set()
let browser
async function listen(args,preferred,cwd=root) {
  const probe=createServer()
  try {
    probe.listen(preferred,'127.0.0.1')
    await once(probe,'listening')
  } catch(e) {
    if (e.code!=='EADDRINUSE') throw e
    // No interference with an existing local process. Record any deviation.
    if (args.includes('--port')) args[args.indexOf('--port')+1]='0'
    else args.push('--','--port','0')
  } finally {
    if (probe.listening) await new Promise(resolve=>probe.close(resolve))
  }
  report.commands.push('npm '+args.join(' '))
  const proc=spawn('npm',args,{cwd,env,detached:true,stdio:['ignore','pipe','pipe']})
  let log=''
  const collect=s=>{ log=(log+s).slice(-3600) }
  proc.stdout.on('data',collect)
  proc.stderr.on('data',collect)
  const exited=once(proc,'exit')
  const signal=name=>{
    try { process.kill(-proc.pid,name); return true }
    catch(e) { if(e.code==='ESRCH')return false; throw e }
  }
  const stop=async()=>{
    if(!active.delete(stop)) return
    signal('SIGINT')
    const timer=setTimeout(()=>signal('SIGKILL'),7000).unref()
    try {
      const [code,sig]=await exited
      await eventually(()=>!signal(0),8000)
      assert.ok(code===0||code===130||sig==='SIGINT',log)
    } finally {clearTimeout(timer)}
  }
  active.add(stop)
  const url=await Promise.race([
    eventually(()=>log.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0],15000),
    exited.then(()=>{throw Error('Startup failed · '+log)})
  ])
  assert.match(log,/· blood/)
  if (!args.includes('0')) assert.equal(url,'http://127.0.0.1:'+preferred)
  return {url,stop}
}
try {
  browser=await chromium.launch({channel:'chrome',headless:true})
  report.chrome=browser.version()
  const tab=await browser.newPage()
  const errors=watchErrors(tab)
  tab.setDefaultTimeout(8000)
  const open=async url=>{
    const reply=await tab.goto(url)
    assert.equal(reply.status(),200)
    assert.equal(reply.headers()['x-bless-engine'],'blood')
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
  }
  const shop=await listen(['run','shop'],3000)
  await open(shop.url)
  const search=tab.getByLabel('Search records')
  await search.fill('Blue')
  await tab.getByLabel('List view').click()
  await tab.waitForSelector('ul[data-view="list"]')
  const link=tab.getByRole('link',{name:'Blue Hour',exact:true})
  await link.click()
  await tab.getByRole('heading',{name:'Blue Hour'}).waitFor()
  await tab.locator('[data-save="blue-hour"]').click()
  await tab.waitForSelector('[data-save="blue-hour"][aria-pressed="true"]')
  await tab.goBack()
  await tab.waitForSelector('ul[data-view="list"]')
  assert.equal(await search.inputValue(),'Blue')
  assert.equal(await tab.locator('li[data-slug]').count(),1)
  pass('Blue search, list view, save, Back, one matching record and layout intact')
  const inspect=()=>execute('npm',['run','--silent','inspect','--','/records/blue-hour','--json'],root,env)
  report.commands.push(commands[1])
  const explanation=execute('npm',['run','inspect','--','/records/blue-hour'],root,env)
  assert.match(explanation,/app\/records\/\[slug\]\/page.tsx/)
  assert.match(explanation,/LAST REQUEST .*blood/)
  assert.match(explanation,/catalog.server.ts/)
  const before=JSON.parse(inspect())
  assert.equal(before.observed.status,200)
  assert.equal(before.observed.engine,'blood')
  assert.equal(before.observed.reuse.decision,'miss')
  assert.equal(before.build.cache.seconds,60)
  report.firstVisit={kind:before.observed.kind,reuse:before.observed.reuse}
  await link.click()
  await tab.getByRole('heading',{name:'Blue Hour'}).waitFor()
  await tab.waitForSelector('[data-save="blue-hour"][aria-pressed="true"]')
  report.commands.push(commands[6])
  const last=await eventually(()=>{
    const value=JSON.parse(inspect())
    return value.observed?.at!==before.observed.at && value
  })
  assert.equal(last.observed.reuse.decision,'bypass')
  assert.match(last.observed.reuse.reason,/cookie/i)
  report.returnVisit={kind:last.observed.kind,reuse:last.observed.reuse}
  pass('Readable and JSON explanations describe both visits and the cookie bypass')
  if (starter) {
    const dir=join(root,'my-app')
    const dev=await listen(['run','dev','--','--port','3001'],3001,dir)
    await open(dev.url)
    const add=tab.getByRole('button',{name:/Add a star/})
    await add.click()
    await add.click()
    assert.match(await add.innerText(),/2/)
    const page=join(dir,'app/page.tsx')
    writeFileSync(page,text(page).replace('Hello','Welcome'))
    await tab.getByRole('heading',{name:'Welcome, world.'}).waitFor()
    assert.equal(await tab.title(),'Welcome, world. · Vessel')
    assert.match(await add.innerText(),/2/)
    await dev.stop()
    report.commands.push('npm run build')
    execute('npm',['run','build'],dir,env)
    const prod=await listen(['start','--','--port','3001'],3001,dir)
    await open(prod.url)
    assert.equal(await tab.title(),'Welcome, world. · Vessel')
    await add.click()
    assert.match(await add.innerText(),/1/)
    await prod.stop()
    pass('Generated app on the second port, two stars, edit heading and title, interrupt, build, start production and interact')
  }
  const docs=await listen(['run','docs'],3100)
  await open(docs.url+'/docs')
  await tab.waitForURL(docs.url+'/start')
  await tab.getByRole('heading',{name:'Quick start',exact:true}).waitFor()
  await tab.getByRole('link',{name:'Add your first route',exact:true}).click()
  await tab.waitForURL(docs.url+'/start#part-3')
  await tab.locator('#part-3').getByRole('heading',{name:'Add your first route'}).waitFor()
  pass('Follow the docs redirect and open the first route in Quick start while the shop is still running')
  await open(docs.url+'/benchmarks#part-2')
  await tab.locator('#part-2 > details > summary').click()
  await tab.getByRole('combobox',{name:'Compare with'}).selectOption('start')
  await tab.getByRole('combobox',{name:'Workload'}).selectOption('ssr')
  const metric=tab.locator('[data-engine="vessel"] strong')
  const fresh=await metric.innerText()
  await tab.getByRole('combobox',{name:'Workload'}).selectOption({label:'Small SVG'})
  const poster=await metric.innerText()
  assert.notEqual(fresh,poster)
  assert.equal(await tab.locator('[data-engine]').count(),5)
  assert.equal(await tab.locator('[data-peer]').getAttribute('data-engine'),'start')
  report.explorer={fresh,poster}
  pass('Compare fresh pages with small static files in the benchmark explorer')
  assert.deepEqual(errors,[])
  await docs.stop()
  await shop.stop()
  pass('Ctrl-C drained every npm process group')
  report.passed=true
} catch(error) {
  report.failure=error.message.slice(0,400)
  throw error
} finally {
  await browser?.close()
  const stopped=await Promise.allSettled([...active].map(stop=>stop()))
  report.finished=new Date()
  writeFileSync(join(output,'tour.json'),JSON.stringify(report,null,2)+'\n')
  rmSync(scratch,{recursive:true,force:true})
  for(const item of stopped) if(item.status==='rejected') console.error(item.reason)
}
