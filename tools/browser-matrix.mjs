// Optional, offline after Playwright's local Firefox and WebKit downloads.
// Test the packaged starter and the production shop outside this checkout.
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { root, digest, json, text, build, serve, execute, evidence } from '../tests/support.mjs'
import { editInputs } from './starter-inputs.mjs'

const browsers=['firefox','webkit'], engines=['blood','node']
const out=join(evidence,'integration','browsers.json')
const {framework,generator}=json('artifacts/manifest.json')
const shopSource=createHash('sha256')
for(const dir of ['app','lib','public']){
  const source=join('examples/shop',dir)
  for (const file of readdirSync(source,{recursive:true}).sort()){
    const path=join(source,file)
    if (statSync(path).isFile()) shopSource.update(dir+'/'+file).update('\0').update(readFileSync(path))
  }
}
const proof={
  shop:shopSource.digest('hex'),
  driver:json('node_modules/playwright/package.json').version,
  runtime:framework.sha256, generator:generator.sha256, test:digest('tools/browser-matrix.mjs'), inputTest:digest('tools/starter-inputs.mjs')
}
const expectations=['starter','edit','undo','rootInputs','search','list','focus','save','back','forward','reload','separateSession','jsOff','touch']
function audit(report) {
  assert.ok(report.passed)
  assert.deepEqual(report.proof,proof)
  assert.equal(report.playwrightBrowsers.length,browsers.length)
  assert.deepEqual(report.playwrightBrowsers.map(b=>b.name),browsers)
  assert.equal(report.rows.length,browsers.length*engines.length)
  for (const engine of engines) for (const name of browsers) {
    const row=report.rows.find(r=>r.browser===name&&r.engine===engine)
    assert.deepEqual(row.issues,[])
    assert.deepEqual(row.steps,expectations)
    assert.ok(row.version && row.productionBuild)
    assert.ok(row.navigation>=3)
  }
  console.log('Verified '+report.rows.length+' browser and adapter combinations on '+proof.runtime.slice(0,12))
}
if (process.argv.includes('--audit')) {
  audit(json('evidence/integration/browsers.json'))
} else {
  await exercise()
}

async function exercise() {
  process.env.PLAYWRIGHT_BROWSERS_PATH=join(root,'.work/browsers')
  const pw=await import('playwright')
  const versions=json(join(root,'node_modules/playwright-core/browsers.json')).browsers
  const dir=realpathSync(mkdtempSync('/tmp/bless-matrix-'))
  const env={
    PATH:[dirname(process.execPath),'/usr/bin','/bin','/usr/sbin','/sbin','/usr/local/bin'].join(':'),
    HOME:join(dir,'home'), LANG:'en_US.UTF-8',npm_config_cache:join(root,'.work/npm'),npm_config_offline:'true',
    npm_config_userconfig:'/dev/null',npm_config_ignore_scripts:'true',npm_config_update_notifier:'false'
  }
  const report={started:new Date(),proof,node:process.version,platform:process.platform+'-'+process.arch,
    playwrightBrowsers:versions.filter(b=>browsers.includes(b.name)),rows:[],passed:false}
  const save=()=>writeFileSync(out,JSON.stringify(report,null,2)+'\n')
  const app=join(dir,'A new project'), shop=join(app,'shop'), bin=join(app,'node_modules/blessjs/bin/bless.mjs')
  const browserList=[]
  try {
    mkdirSync(env.HOME)
    mkdirSync(dirname(out),{recursive:true})
    execute(process.execPath,[join(root,'tools/create.mjs'),app,'--offline'],dir,env)
    assert.equal(digest(join(app,'vendor/blessjs.tgz')),proof.runtime)
    assert.equal(realpathSync(bin),bin)
    for (const file of framework.files) {
      assert.equal(digest(join(app,'node_modules/blessjs',file)),digest(join(root,'packages/blessjs',file)))
    }
    for (const item of ['app','lib','public','tsconfig.json']) cpSync(join(root,'examples/shop',item),join(shop,item),{recursive:true})
    build(shop,env,bin)
    const source=join(app,'app/page.tsx')
    const starter=text(source)
    const changed=starter.replace('Hello','New')
    assert.notEqual(starter,changed)
    for (const name of browsers) {
      const instance=await pw[name].launch({headless:true,env:{...env,TMPDIR:dir}})
      browserList.push({name,instance})
    }
    for (const engine of engines) {
      const views=browserList.map(({name,instance})=>{
        const row={engine,browser:name,version:instance.version(),steps:[],issues:[],navigation:0}
        report.rows.push(row)
        return {instance,row}
      })
      const dev=await serve(app,{mode:'dev',engine,env,bin})
      try {
        for (const view of views) {
          const tab=view.tab=await page(view,dev.url)
          await open(tab,dev,'/',engine)
          const add=tab.getByRole('button',{name:/Add a star/})
          await add.click()
          await add.click()
          await tab.getByText('✦ 2',{exact:true}).waitFor()
          await tab.evaluate(()=>window._visit='same document')
          view.row.steps.push('starter')
        }
        for(const [kind,code,heading] of [['edit',changed,'New, world.'],['undo',starter,'Hello, world.']]){
          writeFileSync(source,code)
          for(const {tab,row} of views){
            await tab.getByRole('heading',{name:heading,exact:true}).waitFor()
            assert.equal(await tab.title(),heading+' · Vessel')
            assert.equal(await tab.locator('button span').innerText(),'✦ 2')
            assert.equal(await tab.evaluate(()=>window._visit),'same document')
            row.steps.push(kind)
          }
        }
        await editInputs(views.map(v=>v.tab),starter,(file,data)=>writeFileSync(join(app,file),data))
        for(const {tab,row} of views) {
          assert.equal(await tab.evaluate(()=>window._visit),'same document')
          row.steps.push('rootInputs')
          await tab.close()
        }
      } finally { await dev.stop() }
      writeFileSync(source,starter)
      const server=await serve(shop,{engine,bin,env:{...env,BLESS_SHOP_DB:join(dir,engine+'.sqlite')}})
      try {
        for(const view of views){
          await catalog(view,server)
          assert.deepEqual(view.row.issues,[])
          console.log(engine,view.row.browser,view.row.version,view.row.steps.length+' steps')
          save()
        }
      } finally { await server.stop() }
    }
    report.passed=true
    audit(report)
  } catch (error) {
    report.passed=false
    report.failure=error.message.replaceAll(dir,'<clean-room>').slice(0,500)
    throw error
  } finally {
    await Promise.allSettled(browserList.map(({instance})=>instance.close()))
    report.finished=new Date()
    save()
    rmSync(dir,{recursive:true,force:true})
  }
}

async function page({instance,row},origin,options={}) {
  const tab=await instance.newPage(options)
  tab.setDefaultTimeout(8000)
  tab.on('pageerror',err=>row.issues.push(err.message.slice(0,300)))
  tab.on('console',msg=>{
    if(['warning','error'].includes(msg.type())) row.issues.push(msg.text().slice(0,300))
  })
  tab.on('request',request=>{
    if(!request.url().startsWith(origin+'/')) row.issues.push('External request')
  })
  tab.on('response',response=>{
    const r=response.request()
    if(response.status()>=400) row.issues.push(response.status()+' '+new URL(r.url()).pathname)
    if(r.headers().accept==='application/vnd.bless+json' && response.status()===200) row.navigation++
  })
  return tab
}

async function open(tab,server,path,engine,hydrate=true){
  const res=await tab.goto(server.url+path)
  assert.equal(res.status(),200)
  assert.equal(res.headers()['x-bless-engine'],engine)
  if (hydrate) await tab.waitForFunction(()=>document.documentElement.dataset.blessReady==='true')
  assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
}

async function catalog(view,server){
  const {row}=view
  const pickup='[data-save="blue-hour"]'
  const tab=await page(view,server.url)
  await open(tab,server,'/',row.engine)
  row.productionBuild=await tab.evaluate(()=>JSON.parse(document.getElementById('__bless').textContent).build)
  await tab.waitForSelector(pickup+':enabled')
  await tab.evaluate(()=>window._visit='kept')
  const input=tab.getByLabel('Search records')
  await tab.keyboard.press('/')
  assert.ok(await input.evaluate(el=>el===document.activeElement))
  await tab.keyboard.type('Blue')
  await tab.waitForFunction(()=>document.querySelectorAll('li[data-slug]').length===1)
  assert.equal(new URL(tab.url()).searchParams.get('q'),'Blue')
  row.steps.push('search')
  await tab.getByLabel('List view').click()
  await tab.waitForSelector('ul[data-view="list"]')
  row.steps.push('list')
  const link=tab.getByRole('link',{name:'Blue Hour',exact:true})
  await link.press('Enter')
  await tab.waitForSelector('main h1:focus')
  assert.match(await tab.title(),/Blue Hour/)
  row.steps.push('focus')
  await tab.locator(pickup).click()
  await tab.waitForSelector(pickup+'[aria-pressed="true"]')
  await tab.waitForFunction(()=>document.querySelector('.counter').textContent==='1')
  row.steps.push('save')
  await tab.goBack()
  await tab.waitForSelector('ul[data-view="list"]')
  assert.equal(await input.inputValue(),'Blue')
  assert.equal(await tab.locator('li[data-slug]').count(),1)
  row.steps.push('back')
  await tab.goForward()
  await tab.waitForSelector('main h1:focus')
  assert.equal(await tab.evaluate(()=>window._visit),'kept')
  row.steps.push('forward')
  await tab.reload()
  await tab.waitForSelector(pickup+'[aria-pressed="true"]')
  row.steps.push('reload')
  const other=await page(view,server.url)
  await open(other,server,'/saved',row.engine)
  await other.getByText('Your crate is empty').waitFor()
  assert.equal(await other.locator('li[data-slug]').count(),0)
  row.steps.push('separateSession')
  const plain=await page(view,server.url,{javaScriptEnabled:false})
  await plain.context().addCookies(await tab.context().cookies())
  await open(plain,server,'/saved',row.engine,false)
  await plain.getByRole('link',{name:'Blue Hour',exact:true}).click()
  await plain.getByRole('heading',{name:'Blue Hour'}).waitFor()
  assert.equal(await plain.locator('ol li').count(),6)
  row.steps.push('jsOff')
  // Firefox supports a narrow touch viewport but has no isMobile mode.
  const phone=await page(view,server.url,{viewport:{width:390,height:844},hasTouch:true,
    ...(row.browser==='webkit'?{isMobile:true}:{})})
  await open(phone,server,'/',row.engine)
  await phone.getByRole('combobox',{name:'Filter by genre'}).selectOption('Jazz')
  await phone.getByLabel('Search records').fill('Sato')
  // The full-sleeve target is the title link's stretched pseudo-element.
  const sleeve=phone.locator('.sleeve')
  await sleeve.scrollIntoViewIfNeeded()
  const {x,y,width,height}=await sleeve.boundingBox()
  const point=[x+width/2,y+height/2]
  assert.equal(await phone.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('a')?.getAttribute('href'),point),'/records/blue-hour')
  await phone.touchscreen.tap(...point)
  await phone.getByRole('heading',{name:'Blue Hour'}).waitFor()
  await phone.goBack()
  await phone.waitForSelector('ul[data-view="grid"]')
  assert.equal(await phone.getByLabel('Search records').inputValue(),'Sato')
  assert.equal(await phone.getByRole('combobox',{name:'Filter by genre'}).inputValue(),'Jazz')
  row.steps.push('touch')
  for(const p of [tab,other,plain,phone]) await p.close()
}
