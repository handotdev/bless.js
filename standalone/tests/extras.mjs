import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, chmodSync, copyFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { launch } from './service.mjs'
import { hash } from './stress.mjs'

const {values:{app,binary,origin,out}}=parseArgs({options:{
  app:{type:'string'},binary:{type:'string'},origin:{type:'string'},out:{type:'string'}
}})
assert(['starter','docs','landing'].includes(app))
assert(Boolean(binary)!==Boolean(origin))
if(origin)assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/)
const work=mkdtempSync(join(tmpdir(),'bless-ui-'))
const report={app,at:new Date(),passed:false,cases:[],requests:0}
const check=label=>{report.cases.push(label);console.log('✓',app,label)}
let server,browser
try {
  if(binary) {
    const file=join(work,'relocated app Ω')
    copyFileSync(resolve(binary),file)
    chmodSync(file,0o555)
    chmodSync(work,0o555)
    report.sha256=hash(file)
    server=await launch(file,{cwd:tmpdir()})
  }
  const url=server?.url??origin
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
  report.chrome=browser.version()
  const errors=[],documents=[],data=[]
  const context=async javaScriptEnabled=>{
    const c=await browser.newContext({javaScriptEnabled,viewport:javaScriptEnabled?{width:1340,height:925}:{width:391,height:844}})
    await c.route('**/*',route=>{
      const u=new URL(route.request().url())
      if(u.origin===url) {report.requests++;return route.continue()}
      errors.push('nonlocal request '+u.origin)
      return route.abort()
    })
    const p=await c.newPage()
    p.setDefaultTimeout(6000)
    p.on('pageerror',err=>errors.push(err.message))
    p.on('console',e=>{if(e.type()==='error'||/hydration failed/i.test(e.text())) errors.push(e.text().slice(0,150))})
    p.on('response',r=>{
      if (r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)
      if(javaScriptEnabled) {
        if(r.request().resourceType()==='document')documents.push(new URL(r.url()).pathname)
        if(r.request().headers().accept==='application/vnd.bless+json')data.push(new URL(r.url()).pathname)
      }
    })
    return p
  }
  const first=await context(false)
  const entry=app==='docs'?'/listen':'/'
  const titles=app==='starter'?['Hello, world.']:app==='docs'?['Blue Hour']:
    ['React framework, built with Blood','The fastest React framework']
  const res=await first.goto(url+entry)
  assert.equal(res.status(),200)
  const visible=(await first.locator('body').innerText()).replace(/\s+/g,' ')
  report.matched=titles.find(title=>visible.includes(title))
  assert(report.matched,'Expected the landing or starter heading to be visible without JavaScript')
  assert(await first.evaluate(()=>document.styleSheets.length>0))
  assert(await first.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await first.context().close()
  check('Mobile document and styles with JavaScript disabled')
  const page=await context(true)
  await page.goto(url)
  const stamp=randomUUID()
  await page.evaluate(id=>{window.__visit=id},stamp)
  if(app==='starter') {
    const star=page.getByRole('button',{name:/Add a star/})
    await star.click()
    await star.click()
    await page.getByText('✦ 2',{exact:true}).waitFor()
    assert.equal((await page.locator('img').first().evaluate(img=>img.naturalWidth))>0,true)
    check('Starter hydrated and kept both clicks')
  } else if(app==='docs') {
    await page.getByRole('button',{name:'Search guides'}).click()
    await page.getByLabel('Search the guide').fill('Routing')
    await page.keyboard.press('Enter')
    await page.waitForURL(url+'/routing')
    await page.goBack()
    await page.waitForURL(url+'/')
    assert(data.includes('/routing'))
    check('Search, keyboard navigation to a guide, JSON data and Back')
  } else {
    const choices=page.getByRole('group',{name:'Choose a benchmark'})
    const select=choices.locator('button[aria-pressed=false]').first()
    const name=await select.textContent()
    await select.click()
    assert.equal(await choices.locator('button[aria-pressed=true]').textContent(),name)
    await page.getByRole('link',{name:'Get started'}).first().click()
    await page.waitForURL(url+'/docs')
    const node=page.getByRole('button',{name:'Node.js',exact:true})
    await node.click()
    assert.equal(await node.getAttribute('aria-pressed'),'true')
    await page.goBack()
    await page.waitForURL(url+'/')
    await page.getByRole('link',{name:'Open page'}).click()
    await page.waitForURL(url+'/example')
    await page.getByRole('button',{name:/Next record/}).click()
    await page.getByRole('heading',{name:'After Rain'}).waitFor()
    assert(data.includes('/docs')&&data.includes('/example'))
    check('Benchmark selector, Get started, runtime tabs, Back and an interactive example')
  }
  assert.equal(await page.evaluate(()=>window.__visit),stamp)
  assert.deepEqual(documents,['/'])
  if(app==='docs') {
    await page.goto(url+'/listen')
    await page.getByRole('button',{name:/Next record/}).click()
    await page.getByRole('heading',{name:'Melt Index'}).waitFor()
    check('Loaded the player directly and switched records after hydration')
  }
  assert.deepEqual(errors,[])
  report.data=data
  if(binary)assert.equal(readdirSync(work).length,1)
  report.passed=true
} finally {
  await browser?.close()
  await server?.stop()
  chmodSync(work,0o700)
  rmSync(work,{recursive:true,force:true})
  if(out)writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
}
