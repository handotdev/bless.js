// Same external browser for a relocated local executable or a remote
// scratch container. No Node dependencies exist in the serving process.
import assert from 'node:assert/strict'
import {parseArgs} from 'node:util'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {chmodSync,mkdtempSync,readdirSync,rmSync} from 'node:fs'
import {launch} from '../tests/service.mjs'
import {openBrowser} from '../../bench/browser.mjs'
import {watchErrors} from '../../tests/support.mjs'
import {checkHTTP} from '../examples/label-maker/http.mjs'
import {checkBrowser} from '../examples/label-maker/browser.mjs'
import {area,save,copy,stamp,digest,print,make} from './shared.mjs'

const {values:{app,binary,origin,out}}=parseArgs({options:Object.fromEntries(
  ['app','binary','origin','out'].map(k=>[k,{type:'string'}]))})
assert(['crate','starter','label-maker','landing'].includes(app)&&Boolean(origin)!==Boolean(binary))
if(origin)assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/)
const scratch=mkdtempSync(join(tmpdir(),'vessel-app-'))
const empty=make(join(scratch,'empty'))
const report={app,started:stamp(),passed:false,cases:[],driver:digest(import.meta.filename)}
const mark=s=>{report.cases.push(s);console.log('✓',app,s)}
let s,browser
try{
  if(binary){
    report.sha256=digest(binary)
    const file=copy(binary,join(scratch,'private','Renamed app Ω'))
    chmodSync(file,0o555)
    chmodSync(join(scratch,'private'),0o555)
    s=await launch(file,{cwd:empty})
  }
  const url=origin??s.url
  if(app==='label-maker'){
    report.http=await checkHTTP(url,'standalone')
    mark('Server-side Zod, invalid input, escaping and legacy navigation')
    const path=make(join(area,'screens',scratch.split('/').at(-1)))
    report.interaction=await checkBrowser({url,engine:'standalone'},path)
    mark('Forms with and without JS, hydrated submissions, axe and reload')
  }else{
    browser=await openBrowser()
    report.chrome=browser.version()
    const first=app==='crate'?'/crate?q=i':'/'
    const title=app==='crate'?'My crate.':app==='starter'?'Hello, world.':'React framework, built with Blood'
    const mobile=await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:812}})
    const res=await mobile.goto(url+first,{waitUntil:'load'})
    assert.equal(res.status(),200)
    const visible=(await mobile.locator('body').innerText()).replace(/\s+/g,' ')
    assert(visible.includes(title),visible.slice(0,128))
    if(app==='crate')assert(visible.indexOf('Melt Index')>=0&&visible.indexOf('Melt Index')<visible.indexOf('After Rain')&&!visible.includes('Blue Hour'))
    assert(await mobile.evaluate(()=>document.styleSheets.length>0&&document.documentElement.scrollWidth<=innerWidth+1))
    await mobile.close()
    mark('Server-rendered mobile page with JavaScript disabled')
    const p=await browser.newPage({reducedMotion:'reduce'})
    const errors=watchErrors(p),docs=[],nav=[]
    p.on('response',r=>{
      const req=r.request(),u=new URL(r.url())
      if(u.origin!==url||r.status()>=400)errors.push(u.pathname+' '+r.status())
      if(req.resourceType()==='document')docs.push(u.pathname)
      if(req.headers().accept==='application/vnd.vessel+json')nav.push(u.pathname)
    })
    await p.goto(url+first,{waitUntil:'load'})
    await p.waitForSelector('html[data-bless-ready=true]')
    const identity=await p.evaluate(()=>window.__visit=crypto.randomUUID())
    if(app==='starter'){
      const star=p.getByRole('button',{name:/Add a star/})
      await star.click()
      await star.click()
      await p.getByText('✦ 2',{exact:true}).waitFor()
      if(await p.locator('.afterglow').count()){
        assert.equal(await p.locator('.brand svg path').count(),2)
        assert.equal(await p.locator('.afterglow i').count(),2)
        await p.waitForFunction(()=>{
          const canvas=document.querySelector('.afterglow canvas')
          if(!canvas||!canvas.width||!canvas.height)return false
          const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
          return pixels.some((value,i)=>i%4===3 && value>0)
        })
        await p.getByRole('button',{name:'Switch to light mode'}).click()
        assert.equal(await p.locator('.starter').getAttribute('data-theme'),'light')
        assert.equal(await p.evaluate(()=>localStorage.getItem('vessel-theme')),'light')
        await p.getByText('✦ 2',{exact:true}).waitFor()
        mark('Afterglow canvas, SVG brand, state updates and persistent theme')
      }else{
        // The archived starter still downloads its brand as an image.
        assert(await p.locator('img').first().evaluate(el=>el.naturalWidth>0))
        mark('Downloaded logo and two hook updates')
      }
    }else if(app==='crate'){
      const q=p.getByRole('searchbox')
      await q.fill('Blue')
      await p.getByText('Blue Hour',{exact:false}).waitFor()
      assert.equal(new URL(p.url()).searchParams.get('q'),'Blue')
      await p.getByRole('link',{name:'Back to the starter'}).click()
      await p.waitForURL(url+'/')
      await p.getByRole('button',{name:/Add a star/}).click()
      await p.getByText('✦ 1',{exact:true}).waitFor()
      await p.goBack()
      await p.waitForURL(url+'/crate?q=Blue')
      await p.getByText('Blue Hour',{exact:false}).waitFor()
      assert(nav.includes('/'))
      mark('SQLite order, live search, client navigation and browser history')
    }else{
      await p.locator('#heroStart-Terminal').click()
      assert((await p.locator('#heroStart-panel code').innerText()).includes('create-vessel'))
      await p.locator('#intro a[href="/docs"]').click()
      await p.waitForURL(url+'/docs')
      const node=p.locator('#start .engines button').nth(1)
      await node.click()
      assert.equal(await node.getAttribute('aria-pressed'),'true')
      await p.goBack()
      await p.waitForURL(url+'/')
      await p.getByRole('link',{name:'Open the full example'}).click()
      await p.waitForURL(url+'/example')
      await p.locator('#album').click()
      await p.locator('#shelf button[aria-pressed=true]').filter({hasText:'After Rain'}).waitFor()
      assert(nav.includes('/docs')&&nav.includes('/example'))
      mark('Starter command, docs tabs, Back, JSON navigation and record picker')
    }
    assert.equal(await p.evaluate(()=>window.__visit),identity)
    assert.deepEqual(docs,[first.split('?')[0]])
    assert.deepEqual(errors,[])
    Object.assign(report,{nav,docs})
    await p.close()
  }
  assert.deepEqual(readdirSync(empty),[])
  report.passed=true
}catch(e){
  report.error=e.message.slice(0,1000)
  throw e
}finally{
  await browser?.close()
  await s?.stop()
  if(binary)chmodSync(join(scratch,'private'),0o755)
  rmSync(scratch,{recursive:true,force:true})
  save(out,print({...report,ended:stamp()}))
}
