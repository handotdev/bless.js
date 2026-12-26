// Test a complete example app using only the public listings. Also exercise
// the documentation site itself with and without JavaScript on both engines.
import { checkDocsSdk, docs as src, vessel as bin } from './docs-sdk.mjs'
import './docs-sync.mjs'
import { verifyLatest } from './verify-benchmarks.mjs'
import { studies as history } from '../examples/docs/lib/studies.ts'
import { chapters } from '../examples/docs/lib/contents.ts'
import { guide } from '../examples/docs/lib/guides.server.ts'
import { releases } from '../examples/docs/lib/releases.server.ts'
import { chromium } from 'playwright'
import { mkdirSync, existsSync, writeFileSync, mkdtempSync, rmSync, cpSync, symlinkSync } from 'node:fs'
import { join,dirname } from 'node:path'
import { root,evidence,build,serve,json,text,watchErrors,explain,digest,eventually,cli } from '../tests/support.mjs'
import { testSDK } from '../tests/test-sdk.mjs'
import assert from 'node:assert/strict'

const out=join(evidence,'docs')
const scratch=mkdtempSync(join(root,'.work/manual-'))
const docs=join(scratch,'docs')
const demo=join(scratch,'demo')
const axe=join(root,'node_modules/axe-core/axe.min.js')
const audit=existsSync(axe)
assert.ok(audit,'Run npm ci from the repository to install the pinned accessibility engine.')
const report={start:new Date(),engines:['blood','node'],audit:audit?'axe-core 4.14.1':'unavailable',checks:[],screenshots:[],issues:[],passed:false}
const sections=chapters.map(chapter=>chapter.path.slice(1))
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
  // Test the candidate listings independently of the docs site's pinned SDK.
  // With --packed, the snippets use the public package name verbatim.
  const packed=process.argv.includes('--packed')
  const bin=packed ? testSDK(demo) : cli
  const listings={
    'app/page.tsx':files.page,
    'app/records/[slug]/page.tsx':files.record,
    'lib/catalog.server.ts':files.catalog,
    'app/weather/page.tsx':files.weatherIndex,
    'app/weather/[city]/page.tsx':files.weather,
    'app/weather/layout.tsx':files.weatherLayout,
    'app/hello/[name]/page.tsx':files.hello,
    'app/api/records/route.ts':files.api,
    'app/docs/[...slug]/page.tsx':files.catchAll,
    'app/plain/page.tsx':files.plain,
    'app/about/page.tsx':files.vote,
    'app/preferences/page.tsx':files.preferences,
    'app/upload/page.tsx':files.upload,
    'app/reading/page.tsx':files.stream,
    'vessel.config.json':JSON.stringify({...JSON.parse(files.routing),...JSON.parse(files.budget)}),
  }
  for(const [file,source] of Object.entries(listings)) put(file,packed ? source : source.replaceAll('vessel-react','blessjs'))
  put('tsconfig.json',text(join(src,'tsconfig.json')))
  build(demo,process.env,bin)
  const server=await serve(demo,{bin})
  const tab=await browser.newPage()
  const errors=watchErrors(tab)
  tab.setDefaultTimeout(6500)
  try {
    for(const [path,mode] of [['/plain','html'],['/about','islands'],['/preferences','html'],['/','full']]) {
      const delivery=explain(demo,path,process.env,bin).build.browser
      assert.equal(delivery.mode,mode,path)
      if(mode==='html') {
        assert.equal(delivery.wireBytesWithGzip,0)
        assert.doesNotMatch(await (await server.get(path)).text(),/<script\b/i)
      }
    }
    const plain=await browser.newPage({javaScriptEnabled:false})
    try {
      await plain.goto(server.url+'/preferences')
      await plain.getByRole('button',{name:'Use list'}).click()
      await plain.getByRole('heading',{name:'Current view: list'}).waitFor()
      await plain.reload()
      assert.equal(await plain.locator('h1').innerText(),'Current view: list')
    } finally { await plain.close() }
    await tab.goto(server.url+'/preferences')
    const request=guide('/data').sections.find(s=>s.id==='without-form').examples[0].source
    const post=await tab.evaluate(request + `.then(response=>({
      redirect:response.redirected,type:response.headers.get('content-type'),status:response.status
    }))`)
    assert.equal(post.status,200)
    assert.equal(post.redirect,true)
    assert.match(post.type,/^text\/html/)
    assert.equal(await tab.locator('h1').innerText(),'Current view: grid')
    await tab.reload()
    assert.equal(await tab.locator('h1').innerText(),'Current view: list')
    // The preferences cookie bypasses the public cache. Start the catalog example with a clean session.
    const personalized=await tab.goto(server.url+'/records/blue-hour')
    assert.equal(personalized.headers()['x-bless-cache'],'bypass')
    await tab.context().clearCookies()
    await tab.goto(server.url+'/about')
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await tab.getByRole('button',{name:'Votes 0'}).click()
    await tab.getByRole('button',{name:'Votes 1'}).waitFor()
    check('Compiled the published HTML, action, island and budget examples. Verified form and fetch submissions, cookie persistence without JS and an isolated counter.')
    await tab.goto(server.url+'/upload')
    await tab.getByLabel('Note').setInputFiles({name:'sample.txt',mimeType:'text/plain',buffer:Buffer.from('After the rain')})
    await tab.getByRole('button',{name:'Count words'}).click()
    await tab.getByText('Words: 3',{exact:true}).waitFor()
    await tab.goto(server.url+'/reading')
    await tab.getByText('Moonrise',{exact:true}).waitFor()
    check('Submitted a text file and rendered a deferred book from the guide examples.')
    await tab.goto(server.url)
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await tab.getByLabel('Search records').fill('blue')
    assert.equal(await tab.locator('li').count(),1)
    await tab.getByText('Blue Hour').click()
    await tab.getByRole('heading',{name:'Blue Hour'}).waitFor()
    assert.match(await (await server.get('/hello/Emi')).text(), /Hello, Emi/)
    const data=await server.get('/records/blue-hour')
    assert.equal(data.headers.get('x-bless-cache'),'hit')
    assert.equal((await server.get('/records/missing')).status,404)
    await tab.getByText('All records').click()
    await tab.getByRole('heading',{name:'Records'}).waitFor()
    const weatherIndex=await server.get('/weather')
    assert.equal(weatherIndex.status,200)
    assert.match(await weatherIndex.text(),/<h1>Weather<\/h1>/)
    const weather=await tab.goto(server.url+'/weather/Oslo?units=F')
    assert.equal(weather.headers()['x-example'],'weather')
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await tab.getByRole('heading',{name:'Oslo (F)'}).waitFor()
    await tab.getByRole('button',{name:'Save city'}).click()
    await tab.getByRole('button',{name:'Saved'}).waitFor()
    const cities=await tab.getByRole('navigation',{name:'Cities'}).elementHandle()
    await tab.getByRole('link',{name:'Tokyo'}).click()
    await tab.getByRole('heading',{name:'Tokyo (F)'}).waitFor()
    assert.ok(await cities.evaluate(node=>node.isConnected),'Keep the weather layout mounted')
    await cities.dispose()
    await tab.getByRole('link',{name:'Home'}).click()
    await tab.getByRole('heading',{name:'Records'}).waitFor()
    const api=await server.get('/api/records?q=Blue')
    assert.deepEqual(await api.json(),{q:'Blue',records:['Blue Hour']})
    const redirect=await server.get('/old/guides/routing?q=blue',{redirect:'manual'})
    assert.equal(redirect.status,308)
    assert.equal(redirect.headers.get('location'),'/docs/guides/routing?q=blue')
    const destination=await server.get(redirect.headers.get('location'))
    assert.equal(destination.status,200)
    assert.match(await destination.text(),/<h1>guides \/ routing<\/h1>/)
    assert.equal((await server.get('/docs')).status,404)
    assert.equal(explain(demo,'/weather/Oslo?units=F',process.env,bin).observed.engine,'blood')
    assert.deepEqual(errors,[])
    check('Guide files compile together. Filtering, detail cache, 404, weather, API, catch-all redirect and request trace checked.',
      {files:Object.keys(listings)})
  } finally { await tab.close(); await server.stop() }
}
const format=(value,places)=>value.toLocaleString('en-US',{minimumFractionDigits:places,maximumFractionDigits:places})
const signed=value=>Math.abs(value)<0.05?'≈0%':(value>0?'+':'−')+format(Math.abs(value),1)+'%'
function median(values) {
  const sorted=values.toSorted((a,b)=>a-b)
  return (sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2
}
async function checkCharts(tab,{metrics,frameworks,headline,cloud,sizes},full=false,latest) {
  const section=tab.locator(full?'.benchmarkPage':'#benchmarks')
  assert.equal(await section.locator('[role="tab"],[role="tablist"],.benchmarkNav').count(),0)
  assert.equal(await section.locator('.lead .trial').getAttribute('data-metric'),'latency')
  assert.ok((await section.locator('.lead').innerText()).includes(Math.abs((full ? latest.headline : headline).reduction).toFixed(1)+'%'))
  const keys=locator=>locator.locator('.trial').evaluateAll(rows=>rows.map(row=>row.dataset.metric))
  if(full) {
    const downloads=await section.locator('a[download]').evaluateAll(links=>links.map(a=>a.getAttribute('href')))
    assert.deepEqual([...new Set(downloads)],[
      '/benchmarks-linux-18.json','/benchmarks-alpha-18.json','/benchmarks-stress-18.json','/benchmarks-dev-18.json',
      '/benchmarks-linux-17.json','/benchmarks-alpha-17.json','/benchmarks-dev-17.json','/benchmarks-alpha-16.json',
      '/benchmarks.json','/delivery.json','/benchmark-cloud.json',
    ])
    assert.deepEqual(await keys(section.locator('#current')),['latency','cpu','memory'])
    assert.deepEqual(await keys(section.locator('#browser')),['js','click','paint','resident','initial-form','initial-control'])
    assert.deepEqual(await keys(section.locator('#development')),['build','build-size','startup','edit'])
    assert.deepEqual(await keys(section.locator('#machines')),['cloud-p50','cloud-p95'])
    assert.deepEqual(await keys(section.locator('#server')),['latency','cpu','memory','median','rss','js','click','html','nav','paint','resident','build','build-size','startup','edit','rebuild'])
    assert.deepEqual(await section.locator('.trial:visible').evaluateAll(rows=>rows.map(row=>row.dataset.metric)),
      ['latency','cpu','memory','js','click','initial-form','initial-control','build','build-size','startup','edit','cloud-p50','cloud-p95'])
    for(const reduction of [headline.cpuReduction,headline.memoryReduction])
      assert.ok((await section.locator('#part-1').textContent()).includes(reduction.toFixed(1)+'%'))
    const forms=section.locator('#browser [data-metric^="initial-"]')
    assert.deepEqual(await forms.locator('.result code').allTextContents(),['0 B','136,735 B','70,447 B','137,040 B'])
    for(const target of ['/data#forms','/rendering#islands'])
      assert.equal(await section.locator('#delivery a[href="'+target+'"]').count(),1)
    assert.deepEqual(await section.locator('#history a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),history.map(s=>s.path))
  } else {
    assert.equal(await section.locator('a[download],button,[role="button"]').count(),0)
    assert.equal(await section.getByRole('link',{name:'See all benchmarks'}).getAttribute('href'),'/benchmarks')
    assert.deepEqual(await keys(section),['latency','memory','js','build','edit'])
  }
  const archive=full ? section.locator('#machines,#server') : section
  const charts=archive.locator('.trial')
  assert.equal(metrics.length,full?15:5)
  if(full) {
    for(const m of latest.metrics) {
      const current=section.locator('#current,#browser,#development').locator('[data-metric="'+m.key+'"]')
      assert.deepEqual(await current.locator('.result code').allTextContents(),m.values.map(row=>format(row.value,m.precision)+' '+m.unit))
      assert.deepEqual(await current.locator('.result small').allTextContents(),m.values.map(row=>'v'+row.version))
    }
  }
  const builds=sizes?.find(p=>p.id==='darwin')
  const servers=cloud?.registered.cells.find(c=>c.key==='all').servers
  const all=full?[...metrics,
    {key:'build-size',unit:'MB',precision:2,values:builds.rows.map(row=>({id:row.id,value:row.values[3]/1e6}))},
    ...['p50','p95'].map(field=>({key:'cloud-'+field,unit:'ms',precision:2,
      values:servers.map(row=>({id:row.id,value:row[field]}))})),
  ]:metrics
  const shown=(await keys(archive)).filter(key=>!key.startsWith('initial-')).map(key=>all.find(m=>m.key===key))
  const rows=shown.flatMap(m=>m.values
    .filter(row=>(row.id!=='router'||!m.values.some(r=>r.id==='router-node'))&&(full||row.id!=='pages'))
    .sort((a,b)=>a.value-b.value)
    .map(({id,value,version})=>({version:'v'+(version??frameworks[id].version), value:format(value,m.precision)+' '+m.unit})))
  const codes=await charts.locator('.result code').allTextContents()
  assert.deepEqual(codes.map(s=>s.trim().replace(/\s+/g,' ')),rows.map(r=>r.value))
  assert.deepEqual(await charts.locator('.result small').allTextContents(),rows.map(r=>r.version))
  // Chart descriptions can wrap independently. Rows in side-by-side charts
  // should still start on the same baseline.
  const aligned=await section.locator('.trials').evaluateAll(groups=>groups.every(group=>{
    const charts=[...group.querySelectorAll(':scope > .trial')]
    return charts.every((chart,i)=>{
      if(!i || !chart.offsetWidth || chart.offsetTop!==charts[i-1].offsetTop) return true
      const first=el=>el.querySelector('.result').getBoundingClientRect().top
      return Math.abs(first(chart)-first(charts[i-1]))<1
    })
  }))
  assert.ok(aligned,'First result rows should line up')
  const issues=await section.locator('.trial .result b').evaluateAll(bars=>bars.flatMap(b=>{
    const dark=b.closest('.lead')||!document.documentElement.classList.contains('light')
    const color=b.closest('[data-series="vessel"]') ?
      (dark?'rgb(255, 100, 121)':'rgb(182, 17, 64)') : (dark?'rgb(149, 135, 144)':'rgb(120, 109, 117)')
    const width=b.parentElement.getBoundingClientRect().width*parseFloat(b.style.width)/100
    return getComputedStyle(b).backgroundColor===color && Math.abs(width-b.getBoundingClientRect().width)<0.1 ?
      []:[b.closest('.trial').dataset.metric]
  }))
  assert.deepEqual(issues,[], 'Bars should show their actual lengths and theme colors immediately')
}
// Compare the same round across servers before taking the median. A ratio
// of two medians can give a different answer.
async function readEveryPair(tab,engine,studies) {
  const task=tab.getByRole('combobox',{name:'Server test'})
  const os=tab.getByRole('combobox',{name:'Operating system'})
  const clients=tab.getByRole('combobox',{name:'Clients at once'})
  const measurement=tab.getByRole('combobox',{name:'Measurement'})
  const compare=tab.getByRole('combobox',{name:'Compare with'})
  await tab.getByRole('button',{name:'Median',exact:true}).click()
  let combinations=0,changes=0
  for (const {key,clients:count,rounds,series} of studies) {
    const platform=key.startsWith('linux')?'Linux':'macOS'
    await task.selectOption(['ssr','linux'].includes(key)?'page':key.replace(/^linux-/,''))
    if(await os.inputValue()!==platform) await os.selectOption(platform)
    if(await clients.inputValue()!==String(count)) await clients.selectOption(String(count))
    assert.deepEqual(await tab.locator('#part-2 .facts tbody td:first-of-type').allTextContents(),
      series.map(row=>format(median(row.median),2)),key+' '+count)
    assert.deepEqual(await tab.locator('#part-2 .facts tbody td:nth-of-type(3)').allTextContents(),
      series.map(row=>format(median(row.rate),0)),key+' '+count)
    const vessel=series.find(row=>row.id==='vessel')
    const peers=series.filter(row=>row.id!=='vessel')
    assert.ok(vessel && peers.length && rounds>0,key)
    // Exercise every peer for p95 completion and all six measures for one peer.
    const baseline=peers.find(row=>row.id==='next')??peers[0]
    for(const peer of peers) {
      if(peers.length>1) await compare.selectOption(peer.id)
      const measures=peer===baseline?['first','median','end','tail','cpu','rss']:['end']
      for(const name of measures) {
        await measurement.selectOption(name)
        const label=[key,count,peer.id,name].join(' ')
        assert.equal(vessel[name].length,rounds,label)
        assert.equal(peer[name].length,rounds,label)
        const deltas=vessel[name].map((value,i)=>(value/peer[name][i]-1)*100)
        const wins=deltas.filter(n=>n<0).length
        const cells=await tab.locator('#part-2 details tbody td:last-child').allTextContents()
        assert.deepEqual(cells,deltas.map(signed),label)
        assert.deepEqual(await tab.locator('[data-pairs] strong').allTextContents(),
          [wins+' of '+rounds,signed(median(deltas))],label)
        combinations++
        changes+=rounds
      }
    }
  }
  check(engine+' verified paired directions, medians and round changes against the download',{combinations,changes})
}
async function site(engine) {
  const server=await serve(docs,{engine,bin})
  const tab=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'no-preference'})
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
  // Capture after any native disclosure animation so the next section is also in place.
  const settle=locator=>locator.evaluate(async el=>{
    await new Promise(resolve=>requestAnimationFrame(resolve))
    await Promise.allSettled(el.getAnimations({subtree:true}).filter(a=>a instanceof CSSTransition).map(a=>a.finished))
  })
  // Exercise the real copy handler without touching the system clipboard.
  const checkPrompts=async (prompts,denied=false)=>{
    await tab.evaluate(blocked=>{
      window.copied=null
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
        async writeText(value) {
          if(blocked) throw new DOMException('Clipboard blocked','NotAllowedError')
          window.copied=value
        }
      }})
    },denied)
    assert.equal(await tab.locator('article select, article [role="combobox"]').count(),0)
    for(const {id,prompt} of prompts) {
      const section=tab.locator('#'+id)
      const label=id==='agent'?'Migration prompt':'Follow-up prompt'
      await section.getByRole('button',{name:'Copy '+label.toLowerCase(),exact:true}).press('Enter')
      if(denied) {
        const manual=section.getByRole('textbox',{name:label,exact:true})
        await manual.waitFor()
        assert.equal(await manual.inputValue(),prompt)
        await eventually(()=>manual.evaluate(el=>el===document.activeElement &&
          el.selectionStart===0 && el.selectionEnd===el.value.length))
      } else {
        await section.getByText('Copied',{exact:true}).waitFor()
        assert.equal(await tab.evaluate(()=>window.copied),prompt)
      }
    }
  }
  const checkHome=async()=>assert.deepEqual(await tab.evaluate(()=>
    ['#home header','#home h1','#heroStart'].filter(selector=>{
      const el=document.querySelector(selector)
      if(!el)return true
      for(let node=el;node;node=node.parentElement)if(getComputedStyle(node).opacity!=='1')return true
      const {x,y,width,height}=el.getBoundingClientRect()
      return !el.contains(document.elementFromPoint(x+width/2,y+height/2))
    })
  ),[],'Homepage content hidden or covered on load')
  try {
    const response=await tab.goto(server.url,{waitUntil:'domcontentloaded'})
    assert.equal(response.status(),200)
    assert.equal(response.headers()['x-bless-engine'],engine)
    await checkHome()
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await checkHome()
    await clean('/')
    assert.equal(await tab.locator('#home canvas.hero').count(),1)
    assert.equal(await tab.locator('.madeWith').innerText(),'Made with Vessel')
    assert.deepEqual(await tab.locator('#resources nav a').allTextContents(),['Documentation','Benchmarks','Changelog','GitHub','Back to top'])
    await shot('guide')
    const token=await tab.evaluate(()=>window.guideSession=Math.random())
    await tab.locator('#heroStart-Terminal').click()
    assert.equal(await tab.locator('#command-Terminal').getAttribute('aria-selected'),'true')
    await tab.locator('#heroStart-Terminal').press('ArrowLeft')
    assert.equal(await tab.locator('#command-Agent').getAttribute('aria-selected'),'true')
    await tab.locator('#theme').click()
    await tab.waitForFunction(()=>!document.documentElement.classList.contains('night'))
    const features=tab.locator('#features article')
    assert.deepEqual(await features.locator('h3').allTextContents(),['Run on Blood','Hydrate just the heart','Server-side by default','Ship one executable','File-based routing'])
    assert.equal(await tab.locator('#features .react-card p').innerText(),'React for the button. HTML for the rest.')
    assert.equal(await tab.locator('#features .ship-card p').innerText(),'Bundle your app with Blood and V8. Run it without installing Node.js.')
    assert.equal(await tab.locator('#features .rack-card p').innerText(),'Load data and submit forms without browser JavaScript.')
    assert.equal(await tab.locator('#features .rack-card code').innerText(),'Native form　→　0 B JS')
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
    const results=async path=>await (await tab.request.get(server.url+path)).json()
    const trials=await results('/benchmarks.json')
    const latest=verifyLatest(await results('/benchmarks-alpha-18.json'),await results('/benchmarks-dev-18.json'),await results('/benchmarks-linux-18.json'))
    await checkCharts(tab,latest)
    await tab.locator('#benchmarks').evaluate(el=>el.scrollIntoView())
    await shot('benchmark-highlights')
    const migration=await tab.request.get(server.url+'/migration',{headers:{Accept:'application/vnd.vessel+json'}})
    assert.equal(migration.status(),200)
    const prompts=(await migration.json()).data.sections.filter(s=>s.prompt)
    assert.deepEqual(prompts.map(s=>s.id),['agent','continue'])
    const markdown=await tab.request.get(server.url+'/migration.md')
    assert.equal(markdown.status(),200)
    assert.match(markdown.headers()['content-type'],/^text\/markdown\b/)
    const instructions=await markdown.text()
    for(const {prompt} of prompts) assert.ok(instructions.includes(prompt))
    await tab.getByRole('link',{name:'Read the docs'}).click()
    await tab.waitForURL(server.url+'/start')
    assert.equal(await tab.evaluate(()=>window.guideSession),token)
    assert.equal(await tab.evaluate(()=>document.documentElement.classList.contains('night')),false)
    await tab.locator('#part-1').getByRole('button',{name:'Node.js'}).click()
    assert.match(await tab.locator('#part-1 pre').innerText(),/--engine node/)
    assert.match(await tab.locator('#part-5 pre').innerText(),/--engine node/)
    await clean('/start')
    assert.equal(await tab.evaluate(()=>window.guideSession),token)
    await tab.goto(server.url+'/example')
    await clean('/example')
    const previous=await server.get('/from-next',{redirect:'manual'})
    assert.equal(previous.status,308)
    assert.equal(previous.headers.get('location'),'/migration#nextjs')
    const migrated=await tab.goto(server.url+'/from-next')
    assert.equal(migrated.status(),200)
    await tab.waitForURL(server.url+'/migration#nextjs')
    await tab.locator('#frameworks #nextjs').waitFor()
    await tab.getByRole('heading',{level:1,name:'Migration'}).waitFor()
    assert.equal(await tab.locator('a[href*="/from-next"]').count(),0)
    check(engine+' redirected the former Next.js guide to its migration section')
    await tab.goto(server.url+'/listen')
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    const guideToken=await tab.evaluate(()=>window.guideSession=Math.random())
    await clean('/listen')
    await tab.getByRole('button',{name:'Next record'}).click()
    assert.equal(await tab.locator('.player h2').innerText(),'Melt Index')
    await tab.locator('#topbar a[href="/start"]').click()
    await tab.locator('aside a[href="/data"]').press('Enter')
    await tab.getByRole('heading',{name:'Data & forms',level:1}).waitFor()
    assert.equal(await tab.evaluate(()=>document.activeElement.tagName),'H1')
    await tab.locator('aside a[href="/routing"]').press('Enter')
    await tab.getByRole('heading',{name:'Routing',level:1}).waitFor()
    assert.equal(tab.url(),server.url+'/routing')
    await tab.locator('aside a[href="/start"]').click()
    for(const path of sections) {
      await tab.waitForURL(server.url+'/'+path)
      await tab.waitForFunction(path=>document.querySelector('aside [aria-current]')?.getAttribute('href')==='/'+path,path)
      await clean('/'+path)
      if (path==='start') {
        assert.equal(await tab.locator('.madeWith').innerText(),'Made with Vessel')
        await shot('quick-start')
        assert.equal(await tab.locator('.terminal').first().locator('pre').innerText(),'npx create-vessel-app@latest my-app\ncd my-app\nnpm run dev')
      }
      if(path==='migration') {
        await tab.getByRole('heading',{name:'Migration',level:1}).waitFor()
        const notes=tab.locator('#frameworks')
        assert.equal(await notes.locator('a[href="/routing#catch-all"]').count(),1)
        const details=await notes.innerText()
        for(const part of ['[[...slug]]','route.ts','generateStaticParams()']) assert.ok(details.includes(part),part)
        await checkPrompts(prompts)
        check(engine+' copied the migration and follow-up prompts without a framework selector')
      }
      if(path==='routing') {
        assert.equal(await tab.locator('#catch-all pre').innerText(),files.catchAll)
        assert.equal(await tab.locator('#redirects pre').innerText(),files.routing)
      }
      if(path==='data') assert.equal(await tab.locator('#part-3 pre').innerText(),files.crate)
      if(path==='deployment') {
        const comparison=tab.getByRole('table',{name:'Routing support by build'})
        const catchAll=comparison.getByRole('row').filter({hasText:'[...slug]'})
        assert.deepEqual(await catchAll.getByRole('cell').allTextContents(),['Yes','Listed paths','No'])
      }
      if (path==='start') {
        assert.equal(await tab.locator('a.next').getAttribute('href'),'/routing')
        await tab.locator('#part-1 a[href="/migration"]').click()
      } else await tab.locator('a.next').click()
    }
    await tab.waitForURL(server.url+'/')
    assert.equal(await tab.evaluate(()=>window.guideSession),guideToken)
    await tab.locator('#benchmarks .benchmarkHeading a').click()
    await tab.waitForURL(server.url+'/benchmarks')
    await tab.locator('#history').waitFor()
    await clean('/benchmarks')
    await checkCharts(tab,trials,true,latest)
    await shot('benchmarks')
    await tab.locator('#linux-18 > summary').click()
    await settle(tab.locator('#linux-18'))
    await tab.locator('#linux-18').evaluate(el=>el.scrollIntoView())
    await shot('compare-linux')
    await tab.locator('#linux-18 > summary').click()
    await settle(tab.locator('#linux-18'))
    await tab.locator('#browser').evaluate(el=>el.scrollIntoView())
    await shot('browser-results')
    await tab.locator('#machines').evaluate(el=>el.scrollIntoView())
    await shot('benchmarks-cloud')
    await tab.locator('#development').evaluate(el=>el.scrollIntoView())
    await shot('benchmarks-builds')
    {
      assert.equal(await tab.locator('.madeWith').innerText(),'Made with Vessel')
      await tab.locator('#part-1 > summary').click()
      await tab.locator('#browser-bytes > summary').click()
      await tab.locator('#requests > summary').click()
      assert.equal(await tab.locator('#part-1 td').nth(2).innerText(),'22,939')
      assert.deepEqual(await tab.locator('#browser-bytes tbody tr td:first-of-type').allTextContents(),['0','136,735','70,447','137,040'])
      const rate=tab.locator('#requests td').first()
      assert.equal(await rate.innerText(),'10,098')
      await tab.getByRole('combobox',{name:'Run',exact:true}).selectOption('1')
      assert.equal(await rate.innerText(),'9,747')
      await tab.getByRole('combobox',{name:'Concurrent readers'}).selectOption('1')
      assert.equal(await rate.innerText(),'3,625')
      await tab.getByRole('combobox',{name:'Run',exact:true}).selectOption('0')
      assert.equal(await rate.innerText(),'3,167')
      assert.equal(await tab.locator('#package dl dd').count(),4)
      check(engine+' showed both browser payloads and switched between release trials')
      const study=(key,n)=>trials.studies.find(row=>row.key===key&&row.clients===n)
      await tab.locator('#part-2 > summary').click()
      await tab.locator('#part-2 > details > summary').click()
      const view=tab.locator('[data-engine="vessel"] strong')
      const heading=tab.locator('#part-2 > summary')
      await heading.evaluate(h=>h.scrollIntoView())
      const latency=study('linux',32).series.find(row=>row.id==='vessel').median
      assert.equal(await view.innerText(),format(median(latency),3)+' ms')
      assert.equal(await tab.getByRole('combobox',{name:'Compare with'}).inputValue(),'next')
      await shot('trials')
      const third=tab.getByRole('button',{name:'Round 3',exact:true})
      await third.click()
      assert.equal(await third.getAttribute('aria-pressed'),'true')
      assert.equal(await tab.locator('#part-2 .facts td').nth(2).innerText(),format(study('linux',32).series[0].rate[2],0))
      assert.equal(await view.innerText(),format(latency[2],3)+' ms')
      await tab.getByRole('combobox',{name:'Server test'}).selectOption('static')
      await tab.getByRole('combobox',{name:'Operating system'}).selectOption('macOS')
      await tab.getByRole('combobox',{name:'Clients at once'}).selectOption('1')
      await tab.getByRole('combobox',{name:'Measurement'}).selectOption('end')
      await third.click()
      const changed=study('static',1)
      assert.equal(await view.innerText(),format(changed.series.find(row=>row.id==='vessel').end[2],3)+' ms')
      assert.equal(await tab.locator('[data-engine]').count(),changed.series.length)
      await tab.locator('#part-2 details details summary').click()
      assert.equal(await tab.locator('#part-2 details tbody tr').count(),changed.rounds)
      await clean('/benchmarks · expanded')
      await readEveryPair(tab,engine,trials.studies)
      check(engine+' reproduced the median and an individual trial from the published measurements')
    }
    for(const item of history) {
      await tab.locator('#history a[href="'+item.path+'"]').click()
      await tab.waitForURL(server.url+item.path)
      await tab.getByRole('heading',{level:1,name:item.topic}).waitFor()
      await clean(item.path)
      assert.equal(await tab.locator('#topbar [aria-current]').innerText(),'Benchmarks')
      assert.deepEqual(await tab.locator('main a[download]').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),
        [item.download,item.cloudDownload].filter(Boolean))
      assert.equal(await tab.evaluate(()=>window.guideSession),guideToken)
      await tab.locator('.studyBack').click()
      await tab.waitForURL(server.url+'/benchmarks#history')
      await tab.waitForFunction(()=>document.querySelector('#history').getBoundingClientRect().top<innerHeight)
    }
    check(engine+' opened every historical study and returned to the history row')
    await tab.locator('#topbar a[href="/changelog"]').click()
    await tab.waitForURL(server.url+'/changelog')
    await clean('/changelog')
    assert.deepEqual(await tab.locator('main article').evaluateAll(items=>items.map(item=>item.id)),releases.map(r=>'v'+r.version))
    await shot('changelog')
    await tab.locator('header').getByRole('link',{name:'Vessel home'}).click()
    await tab.waitForURL(server.url+'/')
    for (const width of [390,320]) {
      await tab.setViewportSize({width,height:844})
      await clean('/ · '+width)
      await checkCharts(tab,latest)
      if(width===390) await shot('guide-mobile')
      await tab.locator('#navToggle').click()
      await tab.locator('#phoneNav a[href="/changelog"]').click()
      await tab.waitForURL(server.url+'/changelog')
      await tab.getByRole('heading',{level:1,name:'Changelog'}).waitFor()
      await clean('/changelog · '+width)
      if(width===390) await shot('changelog-mobile')
      await tab.locator('#navToggle').click()
      await tab.locator('#phoneNav a[href="/start"]').click()
      await tab.waitForURL(server.url+'/start')
      await clean('/start · '+width)
      await tab.goto(server.url+'/benchmarks#part-2')
      await tab.waitForURL(server.url+'/benchmarks#part-2')
      await tab.locator('html[data-bless-ready=true] #part-2 > details > summary').click()
      await tab.getByRole('button',{name:'Round 4'}).click()
      await tab.locator('#cloud > summary').click()
      await tab.locator('#sizes > summary').click()
      await tab.locator('#browser-bytes > summary').click()
      await tab.locator('#requests > summary').click()
      await clean('/benchmarks · '+width)
      const widths=await tab.locator('#browser-bytes .table-scroll,#requests .table-scroll')
        .evaluateAll(rows=>rows.map(row=>row.scrollWidth<=row.clientWidth))
      assert.deepEqual(widths,[true,true,true],'Release tables should fit at '+width+'px')
      const tablesFit=()=>tab.locator('.workload .table-scroll:visible').evaluateAll(tables=>
        tables.length>0 && tables.every(table=>table.scrollWidth<=table.clientWidth))
      assert.ok(await tablesFit(),'Workload table should fit at '+width+'px')
      assert.ok(await tab.locator('#part-2').getByRole('rowheader').first().isVisible())
      await tab.locator('#linux-18 > summary').click()
      await tab.locator('#alpha-18 > summary').click()
      await tab.locator('#dev-18 > summary').click()
      await settle(tab.locator('#dev-18'))
      const currentTables=tab.locator('#linux-18 .table-scroll,#alpha-18 .table-scroll,#dev-18 .table-scroll')
      assert.deepEqual(await currentTables.evaluateAll(rows=>rows.map(row=>row.scrollWidth<=row.clientWidth)),[true,true,true])
      const together=await tab.locator('[data-session] table:visible tbody tr').evaluateAll(rows=>rows.every(row=>{
        const values=[...row.querySelectorAll('td')]
        return values.length===3 && values.every(td=>td.offsetTop===values[0].offsetTop && td.scrollWidth<=td.clientWidth+1)
      }))
      assert.ok(together,'Median and both endpoints should fit on one line at '+width)
      await clean('/benchmarks comparison · '+width)
      await tab.locator('#linux-18').evaluate(h=>h.scrollIntoView())
      if(width===390) await shot('compare-linux-mobile')
      await tab.locator('#alpha-18').evaluate(h=>h.scrollIntoView())
      if(width===390) await shot('compare-mac-mobile')
      await tab.locator('#current').evaluate(h=>h.scrollIntoView())
      if(width===390) await shot('benchmarks-mobile')
      await tab.locator('#part-2 > summary').evaluate(h=>h.scrollIntoView())
      if(width===390) await shot('trials-mobile')
      for(const item of history) {
        await tab.locator('#history a[href="'+item.path+'"]').click()
        await tab.waitForURL(server.url+item.path)
        await clean(item.path+' · '+width)
        if(item.cloudDownload) {
          await tab.getByRole('combobox',{name:'Server test'}).selectOption('static')
          assert.ok(await tablesFit(),'Cloud and local study tables should fit at '+width+'px')
        }
        await tab.locator('.studyBack').click()
        await tab.waitForURL(server.url+'/benchmarks#history')
      }
      await tab.locator('header').getByRole('link',{name:'Vessel home'}).click()
      await tab.waitForURL(server.url+'/')
      await tab.getByRole('link',{name:'Read the docs'}).click()
      await tab.waitForURL(server.url+'/start')
      await tab.waitForFunction(()=>document.activeElement?.tagName==='H1' && window.scrollY===0)
      await clean('/start · '+width)
      await tab.evaluate(()=>window.scrollTo(0,0))
      if(width===390) await shot('start-mobile')
      await tab.locator('.guidePicker summary').click()
      await tab.locator('.guidePicker a[href="/migration"]').click()
      await tab.waitForURL(server.url+'/migration')
      await checkPrompts(prompts,true)
      await clean('/migration · manual copy · '+width)
      await tab.locator('.guidePicker summary').click()
      await tab.locator('.guidePicker a[href="/cache"]').click()
      await tab.getByRole('heading',{level:1,name:'Caching'}).waitFor()
      await tab.locator('header').getByRole('link',{name:'Vessel home'}).click()
      await tab.waitForURL(server.url+'/')
    }
    assert.deepEqual(issues,[])
    const plain=await browser.newPage({javaScriptEnabled:false,viewport:{width:375,height:844}})
    for (const path of ['','docs','example','changelog','benchmarks',...history.map(s=>s.path.slice(1)),...sections,'listen']) {
      const r=await plain.goto(server.url+'/'+path)
      assert.equal(r.status(),200)
      assert.equal(await plain.locator('h1').count(),1)
      if(path==='') {
        await checkCharts(plain,latest)
        assert.ok(await plain.locator('#resources a[href="/changelog"]').isVisible())
      }
      if(path==='benchmarks') await checkCharts(plain,trials,true,latest)
      if(path.startsWith('benchmarks/')) {
        assert.ok(await plain.locator('.studyHighlights').isVisible())
        assert.ok(await plain.locator('main a[download]').first().isVisible())
        assert.equal(await plain.locator('select:visible').count(),0)
      }
      if(path==='changelog') {
        assert.equal(await plain.locator('main article').count(),releases.length)
        assert.ok(await plain.locator('main article').last().isVisible())
      }
      if(path==='migration') {
        for(const {id,prompt} of prompts) assert.ok((await plain.locator('#'+id).textContent()).includes(prompt))
        assert.equal(await plain.locator('article a[href="/migration.md"]').count(),1)
      }
      assert.ok(await plain.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path)
    }
    // The compact navigation must work before hydration and without scripts.
    await plain.setViewportSize({width:320,height:700})
    await plain.goto(server.url+'/start')
    assert.ok(await plain.locator('#part-1 pre').evaluate(el=>el.scrollWidth<=el.clientWidth))
    const menus=plain.locator('.guideMenus')
    await menus.locator('.guidePicker summary').click()
    await menus.locator('a[href="/data"]').click()
    await plain.waitForURL(server.url+'/data')
    await menus.locator('details:last-child summary').click()
    await menus.locator('a[href="#forms"]').click()
    await plain.waitForURL(server.url+'/data#forms')
    assert.ok(await plain.locator('#forms h2').evaluate(el=>el.getBoundingClientRect().top<innerHeight))
    assert.equal((await plain.goto(server.url+'/unknown')).status(),404)
    await plain.close()
    check(engine+' served the live example, changelog, benchmarks, historical studies and all '+sections.length+' guides with hydration, keyboard navigation, mobile layout and JS-off reads')
  } finally { await tab.close(); await server.stop() }
}
try {
  mkdirSync(out,{recursive:true})
  if(audit)assert.equal(digest(axe),'29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c')
  browser=await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME,headless:true} : {channel:'chrome',headless:true})
  report.chrome=browser.version()
  checkDocsSdk()
  copyDocs()
  symlinkSync(join(src,'node_modules'),join(docs,'node_modules'),'dir')
  build(docs,process.env,bin)
  report.build=json(join(docs,'.vessel/build/manifest.json')).id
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
