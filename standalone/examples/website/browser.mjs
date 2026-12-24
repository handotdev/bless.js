// Exercise the exact executable, including chart links from individual rows.
import assert from 'node:assert/strict'
import {join,resolve} from 'node:path'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {openBrowser} from '../../../bench/browser.mjs'
import {watchErrors} from '../../../tests/support.mjs'
import {runServer} from '../../frameworks/server.mjs'
import {artifacts,copy,digest,json,make,hash,root,text} from '../../vessel/shared.mjs'
import {readings} from './data.mjs'

const widths=[1360,1024,920,768,390,320]
const format=(n,p,unit)=>(p?n.toFixed(p):Math.round(n).toLocaleString('en-US'))+(unit?' '+unit:'')
async function view(browser,url,width,gallery,input,home){
  const p=await browser.newPage({viewport:{width,height:width>800?980:870},reducedMotion:'reduce',acceptDownloads:true})
  const failures=watchErrors(p),requests=[],figures={},scans=[]
  const scan=async name=>{
    if(!await p.evaluate(()=>typeof window.axe==='object'))await p.addScriptTag({content:text(join(root,'node_modules/axe-core/axe.min.js'))})
    const issues=await p.evaluate(async()=>(await axe.run(document)).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]))
    if(issues.length)console.log('Check',name,width,JSON.stringify(issues).slice(0,700))
    scans.push({name,issues})
  }
  const standard=width===1360
  p.on('request',r=>{
    const file=new URL(r.url())
    if(['data:','blob:'].includes(file.protocol))return
    if(file.origin!==url)failures.push(file.hostname)
    requests.push(file.pathname)
  })
  p.on('response',r=>{if(r.status()>=400)failures.push([new URL(r.url()).pathname,r.status()])})
  p.setDefaultTimeout(16000)
  const shot=async(name,loc)=>{
    const path=join(gallery,name+'-'+width+'.png')
    await (loc??p).screenshot({path,animations:'disabled'})
    figures[name]=digest(path)
  }
  const fits=async()=>{
    const layout=await p.evaluate(()=>{
      const list=[...document.querySelectorAll('#table .measure-switch button, #table td div, #table small, #table th, #table .matrix, #table h2')]
      return {width:document.documentElement.scrollWidth,overflows:list.filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1)
        .map(el=>[el.tagName,el.innerText.slice(0,30),el.clientWidth,el.scrollWidth])}
    })
    assert(layout.width<=width,'Page exceeds viewport of '+width+' at '+new URL(p.url()).pathname)
    assert.deepEqual(layout.overflows,[],width+'px '+JSON.stringify(layout.overflows))
  }
  const verify=async rate=>{
    const rows=input.metrics.filter(m=>m.rate===rate)
    const table=p.locator('#table')
    await table.locator('table[aria-label="'+(rate?'Requests per second':'Time by workload')+'"]').waitFor()
    assert.deepEqual(await table.locator('tbody td code').allTextContents(),
      rows.flatMap(m=>m.numbers.map(n=>format(n,m.places,m.unit))))
    assert.deepEqual(await table.locator('tbody a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),rows.map(m=>m.link))
    assert.equal(await table.locator('button[aria-pressed="true"]').innerText(),rate?'Throughput':'Timings')
    await fits()
  }
  try{
    const response=await p.goto(url,{waitUntil:'load'})
    assert.equal(response.status(),200)
    const html=await response.text()
    assert(html.includes('built with Blood')&&html.includes('33,388')&&html.includes('39,921'))
    assert(!/create-bless|blessjs|The fastest React framework|Earlier alpha/.test(html))
    await p.evaluate(()=>document.fonts.ready)
    await p.locator('#heroStart-Terminal').click()
    const pkg=json(join(artifacts,'packages/manifest.json')).generator
    assert.equal(await p.locator('#heroStart-panel code').innerText(),'npx --yes ./'+pkg.name+' my-app')
    if(standard){
      const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#intro a[download]').click()])
      assert.equal(d.suggestedFilename(),pkg.name)
      const target=join(home,pkg.name)
      await d.saveAs(target)
      assert.equal(digest(target),pkg.sha256)
    }
    assert(!requests.includes('/results.html')&&!requests.includes('/benchmarks.json'))
    const table=p.locator('#table')
    await verify(true)
    await table.scrollIntoViewIfNeeded()
    await shot('rate',table)
    await scan('rate')
    const timings=table.getByRole('button',{name:'Timings'})
    await timings.focus()
    await p.keyboard.press('Enter')
    await verify(false)
    await p.keyboard.press('t')
    await p.waitForFunction(()=>localStorage.getItem('vessel-theme')==='light')
    await shot('time',table)
    await scan('time')
    if(standard){
      const [d]=await Promise.all([p.waitForEvent('download'),table.locator('a[download]').click()])
      const file=join(home,'table.json')
      await d.saveAs(file)
      assert.equal(d.suggestedFilename(),'benchmarks.json')
      assert.deepEqual(json(file),input)
    }
    await table.getByRole('button',{name:'Throughput'}).click()
    await verify(true)
    await table.locator('tbody a').first().click()
    await p.locator('#ranking [role=listitem]').first().waitFor()
    assert.equal(await p.locator('#work').inputValue(),'http-ssr-32')
    assert.equal(await p.locator('#metric').inputValue(),'rate')
    assert.equal(await p.locator('#peer').inputValue(),'next')
    assert((await p.locator('#ranking').innerText()).includes('33,388'))
    await fits()
    await p.goto(url+'/benchmarks',{waitUntil:'load'})
    const article=p.locator('article')
    assert((await article.innerText()).includes('39,921'))
    assert(!(await article.innerText()).includes('five trials'))
    await fits()
    if(standard||width===390)await shot('guide')
    await scan('guide')
    await p.goto(url+'/docs',{waitUntil:'load'})
    await fits()
    await scan('docs')
    assert.deepEqual(failures,[])
    return {width,figures,responses:requests.length,errors:failures,scans}
  }finally{await p.close()}
}
export async function exercise(binary,gallery,sizes=widths){
  const input=readings()
  const tmp=mkdtempSync(join(tmpdir(),'vessel-web-run-'))
  const browser=await openBrowser()
  try{
    const home=make(join(tmp,'home')),dir=make(join(tmp,'empty')),exe=copy(binary,join(tmp,'site'))
    const result={binary:digest(exe),chrome:browser.version(),views:[],report:input.report.sha256,
      axe:json(join(root,'node_modules/axe-core/package.json')).version}
    await runServer({id:'vessel',home,dir,exe},async({url})=>{
      const get=async path=>{
        const res=await fetch(url+path)
        assert.equal(res.status,200,path)
        return res
      }
      assert.equal(hash(Buffer.from(await (await get('/results.html')).arrayBuffer())),input.report.sha256)
      assert.deepEqual(await (await get('/benchmarks.json')).json(),input)
      for(const page of ['start','deployment','benchmarks','routing','example','docs']){
        const body=await (await get('/'+page)).text()
        assert(body.includes('Vessel')&&!/create-bless|blessjs|\.bless\/build/.test(body),page)
      }
      const motion=await browser.newPage({viewport:{width:1360,height:900},reducedMotion:'no-preference'})
      const motionErrors=watchErrors(motion)
      try{
        await motion.goto(url+'/#benchmarks')
        await motion.locator('#motion[aria-label="Pause motion"]').waitFor({timeout:12000})
        await motion.locator('#replay').click()
        await motion.locator('#status').filter({hasText:'Replaying'}).waitFor({timeout:8000})
        await motion.locator('#status').filter({hasText:'Next.js took'}).waitFor({timeout:15000})
        const expected=input.metrics.find(m=>m.key==='build').numbers
        result.replay=await motion.locator('#rows output').allTextContents()
        assert.deepEqual(result.replay,[expected[0],expected[2]].map(x=>x.toFixed(3)+' s'))
        await motion.locator('#motion').click()
        await motion.locator('#motion[aria-label="Play motion"]').waitFor({timeout:8000})
        assert.deepEqual(motionErrors,[])
      }finally{await motion.close()}
      const noJS=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:870}})
      try{
        await noJS.goto(url)
        assert((await noJS.locator('#table').innerText()).includes('33,388'))
        await noJS.locator('#table a[href="/benchmarks"]').click()
        assert((await noJS.locator('article').innerText()).includes('39,921'))
        result.noJS=true
      }finally{await noJS.close()}
      for(const width of sizes){
        result.views.push(await view(browser,url,width,gallery,input,home))
        console.log('Verified',width)
      }
    })
    return result
  }finally{await browser.close();rmSync(tmp,{recursive:true,force:true})}
}
if(process.argv[1]===import.meta.filename){
  const [app,dest,...sizes]=process.argv.slice(2)
  const result=await exercise(resolve(app),make(resolve(dest)),sizes.length?sizes.map(Number):widths)
  console.log(result.views.length,result.chrome,result.binary)
}
