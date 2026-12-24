// Test a complete example app using only the public listings. Also exercise
// the documentation site itself with and without JavaScript on both engines.
import { linkArchivedSdk } from './docs-fixture.mjs'
import './docs-sync.mjs'
import { chromium } from 'playwright'
import { mkdirSync, existsSync, writeFileSync, mkdtempSync, rmSync, cpSync } from 'node:fs'
import { join,dirname } from 'node:path'
import { root,evidence,build,serve,json,text,watchErrors,explain,digest } from '../tests/support.mjs'
import assert from 'node:assert/strict'

const out=join(evidence,'docs')
const scratch=mkdtempSync(join(root,'.work/manual-'))
const src=join(root,'examples/docs')
const docs=join(scratch,'docs')
const demo=join(scratch,'demo')
const axe=join(root,'node_modules/axe-core/axe.min.js')
const audit=existsSync(axe)
assert.ok(audit,'Run npm ci from the repository to install the pinned accessibility engine.')
const report={start:new Date(),engines:['blood','node'],audit:audit?'axe-core 4.14.1':'unavailable',checks:[],screenshots:[],issues:[],passed:false}
const sections=['start','routing','data','cache','debugging','deployment','benchmarks','from-next']
const check=(name,extra={})=>{report.checks.push({name,...extra});console.log('  ✓ '+name)}
const files=json(join(src,'lib/snippets.json'))
function put(file,contents) {
  mkdirSync(dirname(join(demo,file)),{recursive:true})
  writeFileSync(join(demo,file),contents+'\n')
}
function copyDocs() {
  for(const file of ['app','public','lib','tsconfig.json']) cpSync(join(src,file),join(docs,file),{recursive:true})
}
let browser
async function examples() {
  const listings={
    'app/page.tsx':files.page,
    'app/records/[slug]/page.tsx':files.record,
    'lib/catalog.server.ts':files.catalog,
    'app/weather/[city]/page.tsx':files.weather,
    'app/api/records/route.ts':files.api,
  }
  for(const [file,source] of Object.entries(listings)) put(file,source)
  put('tsconfig.json',text(join(src,'tsconfig.json')))
  linkArchivedSdk(demo, join(root, 'packages/blessjs'))
  build(demo)
  const server=await serve(demo)
  const tab=await browser.newPage()
  const errors=watchErrors(tab)
  tab.setDefaultTimeout(6500)
  try {
    await tab.goto(server.url)
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await tab.getByLabel('Search records').fill('blue')
    assert.equal(await tab.locator('li').count(),1)
    await tab.getByText('Blue Hour').click()
    await tab.getByRole('heading',{name:'Blue Hour'}).waitFor()
    const data=await server.get('/records/blue-hour')
    assert.equal(data.headers.get('x-bless-cache'),'hit')
    assert.equal((await server.get('/records/missing')).status,404)
    await tab.getByText('All records').click()
    await tab.getByRole('heading',{name:'Records'}).waitFor()
    const weather=await tab.goto(server.url+'/weather/Oslo?units=F')
    assert.equal(weather.headers()['x-example'],'weather')
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await tab.getByRole('heading',{name:'Oslo (F)'}).waitFor()
    await tab.getByRole('button',{name:'Save city'}).click()
    await tab.getByRole('button',{name:'Saved'}).waitFor()
    await tab.getByRole('link',{name:'Home'}).click()
    await tab.getByRole('heading',{name:'Records'}).waitFor()
    const api=await server.get('/api/records?q=Blue')
    assert.deepEqual(await api.json(),{q:'Blue',records:['Blue Hour']})
    assert.equal(explain(demo,'/weather/Oslo?units=F').observed.engine,'blood')
    assert.deepEqual(errors,[])
    check('The five guide files compile together. Filtering, detail cache, 404, weather, API and request trace checked.',
      {files:Object.keys(listings)})
  } finally { await tab.close(); await server.stop() }
}
// Reconstruct every pair from the original HTTP blocks. In particular, the
// five-round p95 ratio and the median within-round ratio can disagree.
async function readEveryPair(tab,engine,label) {
  const {http}=json(join(root,'evidence/bench',label,'run.json'))
  const workload=tab.getByRole('combobox',{name:'Workload'})
  const clients=tab.getByRole('combobox',{name:'Clients'})
  const measurement=tab.getByRole('combobox',{name:'Measurement'})
  const metric={
    first:r=>r.ttfb.p95,median:r=>r.ttfb.p50,tail:r=>r.ttfb.p99,end:r=>r.complete.p95,
    rate:r=>r.okPerSecond,cpu:r=>1000*r.cost.cpuMs/r.count,rss:r=>r.cost.rssMiB
  }
  const compare=(shown,expected)=>{
    if(Math.abs(expected)<0.05) assert.equal(shown,'≈0%')
    else {
      assert.match(shown,/^[+−][\d,]+\.\d%$/)
      const n=Number(shown.slice(0,-1).replaceAll(',','').replace('−','-'))
      assert.ok(Math.abs(n-expected)<=0.050001,shown+' compared with '+expected)
    }
  }
  await tab.getByRole('button',{name:'Median'}).click()
  await tab.getByLabel('VesselJS only').uncheck()
  let combinations=0
  for (const count of [1,32]) {
    await clients.selectOption(String(count))
    for (const key of ['ssr','json','static','wave','hit','miss']) {
      await workload.selectOption(key)
      const rows=http.filter(row=>row.workload===key&&row.concurrency===count)
      assert.equal(rows.length,15)
      for (const [name,value] of Object.entries(metric)) {
        await measurement.selectOption(name)
        const differences=Array.from({length:5},(_,i)=>{
          const read=id=>value(rows.find(row=>row.index===i&&row.engine===id))
          return (read('blood')-read('node'))*100/read('node')
        })
        const cells=await tab.locator('details tbody td:last-child').allTextContents()
        assert.equal(cells.length,5)
        cells.forEach((s,i)=>compare(s,differences[i]))
        const [wins,middle]=await tab.locator('[data-pairs] strong').allTextContents()
        assert.equal(wins,differences.filter(v=>name==='rate'?v>0:v<0).length+' of 5')
        compare(middle,differences.sort((x,y)=>x-y)[2])
        combinations++
      }
    }
  }
  assert.equal(combinations,84)
  check(engine+' verified paired directions, medians and every displayed round change',{combinations,changes:combinations*5})
}
async function site(engine) {
  const server=await serve(docs,{engine})
  const tab=await browser.newPage({viewport:{width:1440,height:960}})
  const issues=watchErrors(tab)
  tab.setDefaultTimeout(6500)
  tab.on('request',r=>{if(!r.url().startsWith(server.url+'/'))issues.push('External request')})
  const clean=async path=>{
    await tab.evaluate(()=>document.fonts.ready)
    assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' overflow')
    assert.equal(await tab.locator('main h1').count(),1,path)
    if(audit && engine==='blood') {
      if(!await tab.evaluate(()=>!!window.axe)) await tab.addScriptTag({path:axe})
      const found=await tab.evaluate(async()=>(await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>({
        id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target),sample:v.nodes[0].failureSummary})))
      report.scans=(report.scans??0)+1
      report.issues.push(...found.map(v=>({path,...v})))
    }
  }
  const shot=async name=>{
    if(engine!=='blood')return
    await tab.screenshot({path:join(out,name+'.jpg'),quality:94,scale:'css',animations:'disabled'})
    report.screenshots.push(name+'.jpg')
  }
  try {
    const response=await tab.goto(server.url)
    assert.equal(response.status(),200)
    assert.equal(response.headers()['x-bless-engine'],engine)
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await tab.waitForSelector('.loader',{state:'detached'})
    // The text fades in after the introduction. Audit the fully visible page.
    await tab.waitForFunction(()=>getComputedStyle(document.querySelector('#home .wrap')).opacity==='1')
    await clean('/')
    assert.equal(await tab.locator('#home canvas.hero').count(),1)
    assert.equal(await tab.locator('.madeWith').innerText(),'Made with VesselJS')
    assert.deepEqual(await tab.locator('#resources nav a').allTextContents(),['Documentation','GitHub','Back to top'])
    await shot('guide')
    const token=await tab.evaluate(()=>window.guideSession=Math.random())
    await tab.locator('#heroStart-Terminal').click()
    assert.equal(await tab.locator('#command-Terminal').getAttribute('aria-selected'),'true')
    await tab.locator('#heroStart-Terminal').press('ArrowLeft')
    assert.equal(await tab.locator('#command-Agent').getAttribute('aria-selected'),'true')
    await tab.locator('#theme').click()
    await tab.waitForFunction(()=>!document.documentElement.classList.contains('night'))
    const features=tab.locator('#features article')
    assert.deepEqual(await features.locator('h3').allTextContents(),['Run on Blood.','Write React.','Typed loaders.','Ship one file.Experimental','File-based routing.'])
    await features.first().scrollIntoViewIfNeeded()
    await features.locator('img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())))
    await tab.getByRole('button',{name:/After Rain/}).click()
    assert.match(await tab.locator('.fascia output').innerText(),/After Rain/)
    await tab.locator('#example').evaluate(el=>el.scrollIntoView())
    await shot('example')
    await tab.getByRole('button',{name:'View code'}).click()
    assert.match(await tab.locator('#player-code .watch').textContent(),/data.records\[1\].*After Rain/)
    await tab.keyboard.press('Escape')
    assert.equal(await tab.locator('.switch').getAttribute('aria-expanded'),'false')
    const trials=await (await tab.request.get(server.url+'/benchmarks.json')).json()
    assert.equal(await tab.locator('#benchmarks a[download]').getAttribute('href'),'/benchmarks.json')
    const cells=await tab.locator('.trial .result code').allTextContents()
    const ordered=trials.metrics.toSorted((a,b)=>Number(b.key==='ssr')-Number(a.key==='ssr'))
    assert.deepEqual(cells.map(c=>parseFloat(c.replaceAll(',',''))),ordered.flatMap(row=>row.numbers))
    await tab.getByRole('link',{name:'Read the docs'}).click()
    await tab.waitForURL(server.url+'/docs')
    assert.equal(await tab.evaluate(()=>window.guideSession),token)
    assert.equal(await tab.evaluate(()=>document.documentElement.classList.contains('night')),false)
    await tab.getByRole('button',{name:'Node.js'}).click()
    assert.match(await tab.locator('#start pre').innerText(),/--engine node/)
    assert.match(await tab.locator('#production pre').innerText(),/--engine node/)
    await clean('/docs')
    await tab.getByRole('link',{name:'Build your first dynamic route'}).click()
    await tab.waitForURL(server.url+'/start')
    assert.equal(await tab.evaluate(()=>window.guideSession),token)
    await tab.goto(server.url+'/example')
    await clean('/example')
    await tab.goto(server.url+'/listen')
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    const guideToken=await tab.evaluate(()=>window.guideSession=Math.random())
    await clean('/listen')
    await tab.getByRole('button',{name:'Next record'}).click()
    assert.equal(await tab.locator('.player h2').innerText(),'Melt Index')
    await tab.keyboard.press('Control+k')
    await tab.getByRole('textbox',{name:'Search the guide'}).fill('privacy')
    await tab.keyboard.press('Enter')
    await tab.getByRole('heading',{name:'Data & privacy',level:1}).waitFor()
    assert.equal(await tab.evaluate(()=>document.activeElement.tagName),'H1')
    await tab.getByRole('button',{name:'Search guides'}).click()
    await clean('/data · search dialog')
    await tab.keyboard.press('ArrowDown')
    await tab.keyboard.press('Enter')
    await tab.getByRole('heading',{name:'Routing',level:1}).waitFor()
    assert.equal(tab.url(),server.url+'/routing')
    await tab.getByRole('link',{name:'Guide',exact:true}).click()
    for(const path of sections) {
      await tab.waitForURL(server.url+'/'+path)
      await tab.waitForFunction(path=>document.querySelector('aside [aria-current]')?.getAttribute('href')==='/'+path,path)
      await clean('/'+path)
      if (path==='start') {
        await shot('quick-start')
        assert.equal(await tab.locator('.terminal').first().locator('pre').innerText(),'npx create-vessel-app@latest my-app\ncd my-app\nnpm run dev')
      }
      if(path==='data') assert.equal(await tab.locator('#part-3 pre').innerText(),files.crate)
      if(path==='benchmarks') {
        assert.equal(await tab.locator('td').first().innerText(),json(join(src,'lib/numbers.json')).rows[0][1])
        const all=json(join(src,'lib/trials.json'))
        const view=tab.locator('[data-engine="blood"] strong')
        const heading=tab.getByRole('heading',{name:'Explore the trials'})
        await heading.evaluate(h=>h.scrollIntoView())
        const results=all.series.filter(r=>r.engine==='blood'&&r.clients===32&&r.load==='ssr')
        const expected=results.map(r=>r.first).sort((a,b)=>a-b)[2].toFixed(3)+' ms'
        assert.equal(await view.innerText(),expected)
        await shot('trials')
        await tab.getByRole('button',{name:'Round 3'}).click()
        assert.equal(await view.innerText(),results.find(r=>r.round===3).first.toFixed(3)+' ms')
        await tab.getByRole('combobox',{name:'Clients'}).selectOption('1')
        await tab.getByRole('combobox',{name:'Workload'}).selectOption('static')
        await tab.getByRole('combobox',{name:'Measurement'}).selectOption('end')
        await tab.getByLabel('VesselJS only').check()
        const changed=all.series.find(r=>r.engine==='blood'&&r.clients===1&&r.load==='static'&&r.round===3)
        assert.equal(await view.innerText(),changed.end.toFixed(3)+' ms')
        assert.equal(await tab.locator('[data-engine]').count(),2)
        await tab.locator('summary').click()
        assert.equal(await tab.locator('details tbody tr').count(),5)
        await clean('/benchmarks · expanded')
        await readEveryPair(tab,engine,all.run)
        check(engine+' reproduced the median and an individual trial from the archived HTTP blocks')
      }
      await tab.locator('a.next').click()
    }
    await tab.waitForURL(server.url+'/')
    assert.equal(await tab.evaluate(()=>window.guideSession),guideToken)
    for (const width of [390,320]) {
      await tab.setViewportSize({width,height:844})
      await clean('/ · '+width)
      if(width===390) await shot('guide-mobile')
      await tab.locator('#navToggle').click()
      await tab.locator('#phoneNav a[href="/docs"]').click()
      await tab.waitForURL(server.url+'/docs')
      await clean('/docs · '+width)
      await tab.goto(server.url+'/benchmarks#part-2')
      await tab.waitForURL(server.url+'/benchmarks#part-2')
      await tab.getByRole('button',{name:'Round 4'}).click()
      await clean('/benchmarks · '+width)
      await tab.getByRole('heading',{name:'Explore the trials'}).evaluate(h=>h.scrollIntoView())
      if(width===390) await shot('trials-mobile')
      await tab.locator('header').getByRole('link',{name:'VesselJS home'}).click()
      await tab.waitForURL(server.url+'/')
      await tab.getByRole('link',{name:'Read the docs'}).click()
      await tab.getByRole('link',{name:'Build your first dynamic route'}).click()
      await tab.waitForURL(server.url+'/start')
      await tab.waitForFunction(()=>document.activeElement?.tagName==='H1' && window.scrollY===0)
      await clean('/start · '+width)
      await tab.evaluate(()=>window.scrollTo(0,0))
      if(width===390) await shot('start-mobile')
      await tab.getByRole('button',{name:'Search guides'}).click()
      await tab.getByRole('textbox',{name:'Search the guide'}).fill('cache')
      await tab.getByRole('dialog').getByRole('link',{name:/Caching/}).click()
      await tab.getByRole('heading',{level:1,name:'Caching'}).waitFor()
      await tab.locator('header').getByRole('link',{name:'VesselJS home'}).click()
      await tab.waitForURL(server.url+'/')
    }
    assert.deepEqual(issues,[])
    const plain=await browser.newPage({javaScriptEnabled:false,viewport:{width:375,height:844}})
    for (const path of ['','docs','example',...sections,'listen']) {
      const r=await plain.goto(server.url+'/'+path)
      assert.equal(r.status(),200)
      assert.equal(await plain.locator('h1').count(),1)
      assert.ok(await plain.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path)
    }
    assert.equal((await plain.goto(server.url+'/unknown')).status(),404)
    await plain.close()
    check(engine+' served the live example and all eight guides with hydration, keyboard search, mobile layout and JS-off reads')
  } finally { await tab.close(); await server.stop() }
}
try {
  mkdirSync(out,{recursive:true})
  if(audit)assert.equal(digest(axe),'29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c')
  browser=await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME,headless:true} : {channel:'chrome',headless:true})
  report.chrome=browser.version()
  copyDocs()
  build(docs)
  report.build=json(join(docs,'.bless/build/manifest.json')).id
  await examples()
  for (const engine of report.engines) await site(engine)
  assert.deepEqual(report.issues,[])
  report.passed=true
} catch(error) {
  report.failure=error.message.slice(0,450)
  throw error
} finally {
  await browser?.close()
  rmSync(scratch,{recursive:true,force:true})
  report.finished=new Date()
  writeFileSync(join(out,'review.json'),JSON.stringify(report,null,2)+'\n')
}
