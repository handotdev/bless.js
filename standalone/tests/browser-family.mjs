// Additional real-browser check using the same packed files as the release.
import assert from 'node:assert/strict'
import {chmodSync,copyFileSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {root,json,digest} from '../../tests/support.mjs'
import {launch} from './service.mjs'

process.env.PLAYWRIGHT_BROWSERS_PATH??=join(root,'.work/browsers')
const {firefox,webkit}=await import('playwright')
const {visit,watchPage}=await import('./helpers.mjs')
const [label='browser-'+Date.now(),release='final']=process.argv.slice(2)
for(const v of [label,release])assert.match(v,/^[a-z0-9-]+$/)
const target=process.platform+'-'+process.arch
const report=join(root,'standalone/evidence',label+'.json')
const ledger=json(join(root,'standalone/evidence','release-'+release,'release.json'))
assert(ledger.passed)
writeFileSync(report,'',{flag:'wx'})
const dir=mkdtempSync(join(root,'.work/browser-family-'))
const proof={started:new Date(),target,source:digest(import.meta.filename),framework:ledger.framework,
  playwright:json(join(root,'node_modules/playwright/package.json')).version,rows:[],passed:false}
const save=()=>writeFileSync(report,JSON.stringify(proof,null,2)+'\n')
const cases={
  async starter({page,view,server}){
    await visit(page,server)
    const button=page.getByRole('button',{name:/Add a star/})
    await button.click()
    await button.press('Enter')
    await button.getByText('✦ 2',{exact:true}).waitFor()
    assert.equal(view.docs.length,1)
    return ['initial SSR','hydration','two state changes']
  },
  async 'dynamic-hello'({page,view,server,browser}){
    const name='Käthe 東京 '+randomUUID().slice(0,7),note='海 </script> & “hello” '+randomUUID()
    const path='/hello/'+encodeURIComponent(name)+'?'+new URLSearchParams({note})
    const plain=await browser.newPage({javaScriptEnabled:false})
    const a=await visit(plain,server,path,false)
    assert.equal(await plain.locator('main p').textContent(),note)
    assert.equal(await plain.locator('main h1').textContent(),'Hello, '+name)
    assert.equal(await plain.locator('main output').textContent(),a.data.id)
    await plain.close()
    const b=await visit(page,server,path)
    assert.notEqual(a.data.id,b.data.id)
    await page.locator('main button').click()
    await page.getByRole('button',{name:'Stars 1'}).waitFor()
    assert.equal(await page.locator('main output').textContent(),b.data.id)
    assert.equal(view.docs.length,1)
    assert.deepEqual(view.nav,[])
    return ['Unicode and escaping without JS','fresh UUID','hydrated hook kept ID']
  },
  async 'record-shop'({page,view,server,browser,name}){
    await visit(page,server)
    const search=page.getByLabel('Search records')
    await page.keyboard.press('/')
    assert(await search.evaluate(el=>el===document.activeElement))
    await page.keyboard.type('Blue')
    await page.waitForURL(url=>url.searchParams.get('q')==='Blue')
    await page.getByLabel('List view').click()
    await page.waitForSelector('ul[data-view="list"]')
    await page.getByRole('link',{name:'Blue Hour',exact:true}).press('Enter')
    await page.waitForSelector('main h1:focus')
    const saved=page.locator('button[data-save="blue-hour"]')
    await saved.click()
    await page.waitForSelector('button[data-save="blue-hour"][aria-pressed=true]')
    await page.waitForFunction(()=>document.querySelector('.counter').textContent==='1')
    await page.goBack()
    await page.getByRole('heading',{name:'New arrivals'}).waitFor()
    await page.waitForSelector('ul[data-view="list"]')
    assert.equal(await search.inputValue(),'Blue')
    await page.goForward()
    await page.waitForSelector('main h1:focus')
    assert.deepEqual(view.docs,['/'])
    assert(view.nav.includes('/records/blue-hour'))
    const savedView=await browser.newPage({javaScriptEnabled:false})
    await savedView.context().addCookies(await page.context().cookies())
    await visit(savedView,server,'/saved',false)
    await savedView.getByRole('link',{name:'Blue Hour',exact:true}).waitFor()
    await savedView.close()
    const other=await browser.newPage({hasTouch:true,viewport:{width:390,height:844},...(name==='webkit'?{isMobile:true}:{})})
    const guest=watchPage(other,server)
    await visit(other,server,'/saved')
    await other.getByText('Your crate is empty').waitFor()
    await visit(other,server,'/')
    await other.getByRole('combobox',{name:'Filter by genre'}).selectOption('Jazz')
    await other.getByLabel('Search records').fill('Sato')
    await other.waitForFunction(()=>document.querySelectorAll('li[data-slug]').length===1)
    const sleeve=other.locator('.sleeve')
    await sleeve.scrollIntoViewIfNeeded()
    const {x,y,width,height}=await sleeve.boundingBox()
    const point=[x+width/2,y+height/2]
    assert.equal(await other.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('a')?.getAttribute('href'),point),'/records/blue-hour')
    await other.touchscreen.tap(...point)
    await other.getByRole('heading',{name:'Blue Hour'}).waitFor()
    assert(await other.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await guest.check()
    await other.close()
    return ['keyboard search','client navigation','focus','SQLite pick','Back and Forward','list state','saved SSR without JS','guest isolation','genre filter','touch on cover']
  }
}
try{
  for(const [name,engine] of Object.entries({firefox,webkit})){
    const home=join(dir,name)
    mkdirSync(home)
    const instance=await engine.launch({headless:true,env:{PATH:process.env.PATH,LANG:'en_US.UTF-8',HOME:home,TMPDIR:home}})
    try{
      for(const [app,test] of Object.entries(cases)){
        const row={name,version:instance.version(),app,passed:false}
        proof.rows.push(row)
        const exe=join(home,app+' Ω')
        copyFileSync(join(root,'standalone/artifacts',release,target,app),exe)
        chmodSync(exe,0o555)
        row.sha256=digest(exe)
        assert.equal(row.sha256,ledger.builds.find(b=>b.name===app&&b.target===target).sha256)
        const server=await launch(exe,{cwd:home,env:{BLESS_SHOP_DB:join(home,'shop.sqlite')}})
        server.engine='standalone'
        try{
          const page=await instance.newPage()
          const view=watchPage(page,server)
          row.checks=await test({page,view,server,browser:instance,name})
          await view.check()
          row.navigation=view.nav.length
          await page.close()
          assert.equal(digest(exe),row.sha256)
        }finally{await server.stop()}
        row.passed=true
        save()
        console.log('Passed',name,app)
      }
    }finally{await instance.close()}
  }
  proof.passed=true
}catch(error){proof.error=error.message.replaceAll(dir,'<work>').slice(0,800);throw error}
finally{proof.finished=new Date();save();rmSync(dir,{recursive:true,force:true})}
