// Test the two downloads from the server. Install what Chrome received in a
// fresh directory with no sibling dependencies. Use the commands in the UI.
import assert from 'node:assert/strict'
import {realpathSync,mkdtempSync,existsSync,rmSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {openBrowser} from '../../bench/browser.mjs'
import {watchErrors} from '../../tests/support.mjs'
import {runServer} from '../frameworks/server.mjs'
import {area,evidence,artifacts,label,make,copy,save,json,print,digest,stamp,hash} from './shared.mjs'
import {location,proof,published} from './release.mjs'
import {inspectPack,packageEnv,bundles} from './pack.mjs'
import {command} from './apps.mjs'

const [tag,run='local',part='all']=process.argv.slice(2)
const local=run==='local'
const src=local?artifacts:location(run)
const pkg=json(join(proof(local?published().tag:run),'release.json')).pack
const {generator,framework}=inspectPack(pkg,local?join(artifacts,'packages'):bundles(pkg))
const report=join(evidence,'site',label(tag)+'.json')
assert(!existsSync(report)&&['all','layout'].includes(part))
const tmp=realpathSync(mkdtempSync(join(process.platform==='darwin'?'/private/tmp':tmpdir(),'vessel-web-')))
const gallery=make(join(area,'site',tag))
const exe=copy(join(src,'darwin-arm64/landing'),join(tmp,'renamed-web'))
const runlog={tag,run,part,driver:digest(import.meta.filename),started:stamp(),exe:digest(exe),views:[],passed:false}
const download=make(join(tmp,'starter'))
const home=make(join(tmp,'home')),dir=make(join(tmp,'empty'))
const pkgEnv=packageEnv(home)
const expected='npx --yes ./'+generator.name+' my-app'
const api='application/vnd.vessel+json'
let browser

async function view(s,width){
  const p=await browser.newPage({viewport:{width,height:width>800?920:870},reducedMotion:'reduce',acceptDownloads:true})
  const errors=watchErrors(p),docs=[],links=[],failed=[]
  p.on('request',r=>{
    const u=new URL(r.url())
    if(u.protocol==='data:'||u.protocol==='blob:')return
    if(u.origin!==s.url)failed.push(u.hostname)
    if(r.resourceType()==='document')docs.push(u.pathname)
    if(r.headers().accept===api)links.push(u.pathname)
  })
  p.on('response',r=>{if(r.status()>=400)failed.push([new URL(r.url()).pathname,r.status()])})
  p.setDefaultTimeout(25000)
  const shots={}
  const shot=async name=>{
    const file=join(gallery,name+'-'+width+'.png')
    await p.screenshot({path:file,animations:'disabled'})
    shots[name]=digest(file)
  }
  const fit=async()=>{
    const actual=await p.evaluate(()=>document.documentElement.scrollWidth)
    assert(actual<=width,width+'px viewport has a '+actual+'px document')
  }
  try{
    const response=await p.goto(s.url,{waitUntil:'load'})
    assert.equal(response.status(),200)
    const html=await response.text()
    assert(html.includes('built with Blood')&&html.includes('Blue Hour'))
    assert(!/create-bless|blessjs|The fastest React framework/.test(html))
    await p.evaluate(()=>document.fonts.ready)
    const h=await p.locator('#content').innerText()
    assert.equal(h.replace(/\s+/g,' '),'React framework, built with Blood')
    assert.equal(await p.locator('#field-title').innerText(),'From a page to an executable.')
    if(width<=920)assert.equal(await p.locator('.madeWith').evaluate(el=>getComputedStyle(el).position),'static')
    await shot('hero')
    await fit()
    await p.locator('#heroStart-Terminal').click()
    assert.equal(await p.locator('#heroStart-panel code').innerText(),expected)
    await p.keyboard.press('t')
    await p.waitForFunction(()=>localStorage.getItem('vessel-theme')==='light')
    await shot('light')
    await fit()
    if(part==='all'&&width===1360){
      const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#intro a[download]').click()])
      assert.equal(d.suggestedFilename(),generator.name)
      const file=join(download,generator.name)
      await d.saveAs(file)
      assert.equal(digest(file),generator.sha256)
      runlog.download=generator.sha256
      const sample=await p.request.get(s.url+'/record-picker.zip')
      assert.equal(sample.status(),200)
      const data=await sample.body()
      save(join(download,'sample.zip'),data)
      runlog.sample=hash(data)
    }
    await p.locator('#album').click()
    await p.locator('#shelf button[aria-pressed=true]').filter({hasText:'After Rain'}).waitFor()
    await p.locator('#cli').click()
    assert((await p.locator('#explain').textContent()).includes('hook'))
    await p.locator('#intro a[href="/docs"]').click()
    await p.waitForURL(s.url+'/docs')
    await p.locator('#start h1').waitFor()
    await shot('docs')
    await fit()
    const guide=await p.locator('.documentation article').innerText()
    assert(guide.includes(expected)&&guide.includes('npm run build -- --standalone')&&guide.includes('embeds V8'))
    assert(!/QuickJS|blessjs|create-bless/.test(guide))
    await p.locator('#start .engines button').nth(1).click()
    await p.getByText('npm run dev -- --engine node',{exact:false}).first().waitFor()
    assert.deepEqual(docs,['/'])
    assert(links.includes('/docs'),JSON.stringify(links))
    assert.deepEqual(failed,[])
    assert.deepEqual(errors,[])
    runlog.views.push({width,docs,links,shots})
    console.log('Landing, picker, navigated docs',width)
  }finally{await p.close()}
}
async function trySample(){
  for(let d=download;;d=dirname(d)){
    assert(!existsSync(join(d,'node_modules')))
    if(d===dirname(d))break
  }
  const app=join(download,'my-app')
  const cmd=(...args)=>command(app,pkgEnv,...args)
  const output=command(download,pkgEnv,'npx',...expected.split(' ').slice(1))
  assert.match(output,/Vessel is ready/)
  assert.equal(digest(join(app,'vendor/vesseljs.tgz')),framework.sha256)
  cmd('npm','run','check')
  cmd('npm','run','build','--','--standalone')
  const binary=join(app,'dist/my-app')
  runlog.starter=digest(binary)
  const visit=async(example=false)=>{
    await runServer({id:'vessel',dir,home,exe:binary},async s=>{
      const p=await browser.newPage()
      const errors=watchErrors(p)
      try{
        await p.goto(s.url+(example?'/example':'/'),{waitUntil:'load'})
        await p.getByRole('button',{name:example?/Next record/:/Add a star/}).click()
        await p.getByText(example?'After Rain':'✦ 1',{exact:true}).waitFor()
        assert.deepEqual(errors,[])
      }finally{await p.close()}
    })
  }
  await visit()
  const members=cmd('unzip','-Z','-1','../sample.zip').trim().split('\n')
  assert.equal(members.length,7)
  for(const file of members)assert(/^(?:app\/example\/[\w-]+\.(?:tsx|css)|public\/sleeves\/[\w-]+\.svg)$/.test(file))
  cmd('unzip','-n','../sample.zip')
  cmd('npm','run','build','--','--standalone')
  runlog.withSample=digest(binary)
  assert.notEqual(runlog.starter,runlog.withSample)
  await visit(true)
  console.log('Downloaded creator, installed SDK, hook and sample',runlog.starter)
}
try{
  browser=await openBrowser()
  runlog.chrome=browser.version()
  await runServer({id:'vessel',home,dir,exe},async s=>{
    for(const width of [1360,1024,390,320])await view(s,width)
    for(const path of ['start','deployment','benchmarks','routing','example']){
      const response=await fetch(s.url+'/'+path)
      assert.equal(response.status,200,path)
      const html=await response.text()
      assert(html.includes('Vessel')&&!/create-bless|blessjs|\.bless\/build/.test(html),path)
    }
  })
  if(part==='all')await trySample()
  runlog.passed=true
}catch(e){
  runlog.error=(e.cause?.stack??e.stack).replaceAll(tmp,'<isolated>').slice(0,2000)
  throw e
}finally{
  await browser?.close()
  runlog.ended=stamp()
  save(report,print(runlog))
  rmSync(tmp,{recursive:true,force:true})
}
