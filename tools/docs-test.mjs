// Test a complete example app using only the public listings. Also exercise
// the documentation site itself with and without JavaScript on both engines.
import { checkDocsSdk, docs as src, vessel as bin } from './docs-sdk.mjs'
import './docs-sync.mjs'
import { chapters } from '../examples/docs/lib/contents.ts'
import { releases } from '../examples/docs/lib/releases.server.ts'
import { chromium } from 'playwright'
import { mkdirSync, existsSync, writeFileSync, mkdtempSync, rmSync, cpSync, symlinkSync } from 'node:fs'
import { join,dirname } from 'node:path'
import { root,evidence,build,serve,json,text,watchErrors,explain,digest,eventually } from '../tests/support.mjs'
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
  const listings={
    'app/page.tsx':files.page,
    'app/records/[slug]/page.tsx':files.record,
    'lib/catalog.server.ts':files.catalog,
    'app/weather/[city]/page.tsx':files.weather,
    'app/hello/[name]/page.tsx':files.hello,
    'app/api/records/route.ts':files.api,
    'app/docs/[...slug]/page.tsx':files.catchAll,
    'app/plain/page.tsx':files.plain,
    'app/about/page.tsx':files.vote,
    'app/preferences/page.tsx':files.preferences,
    'vessel.config.json':JSON.stringify({...JSON.parse(files.routing),...JSON.parse(files.budget)}),
  }
  for(const [file,source] of Object.entries(listings)) put(file,source)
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
    await tab.goto(server.url+'/about')
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await tab.getByRole('button',{name:'Votes 0'}).click()
    await tab.getByRole('button',{name:'Votes 1'}).waitFor()
    check('Compiled the published HTML, action, island and budget examples. Saved a cookie without JS and updated an isolated counter.')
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
async function checkCharts(tab,{metrics,frameworks,headline}) {
  const section=tab.locator('#benchmarks')
  assert.equal(await section.locator('a[download]').getAttribute('href'),'/benchmarks.json')
  assert.equal(await section.locator('button,[role="button"],[role="tab"],[role="tablist"]').count(),0)
  assert.equal(await section.locator('.lead .trial').getAttribute('data-metric'),'latency')
  for(const [selector,reduction] of [['.lead',headline.reduction],
    ['[data-metric="cpu"]',headline.cpuReduction],['[data-metric="memory"]',headline.memoryReduction]]) {
    assert.ok((await section.locator(selector).innerText()).includes(reduction.toFixed(1)+'%'),selector)
  }
  assert.equal(await section.getByRole('group',{name:'Initial JavaScript'}).count(),0)
  const browserGroup=section.getByRole('group',{name:'Browser',exact:true})
  assert.deepEqual(await browserGroup.locator('.trial:visible').evaluateAll(rows=>rows.map(row=>row.dataset.metric)),
    ['initial-form','initial-control',...metrics.filter(m=>m.group==='Browser').map(m=>m.key)])
  const forms=browserGroup.locator('[data-metric^="initial-"]')
  assert.deepEqual(await forms.locator('.result code').allTextContents(),['0 B','136,735 B','70,447 B','137,040 B'])
  for(const target of ['/benchmarks#delivery','/benchmarks#part-7','/rendering']) {
    assert.equal(await browserGroup.locator('a[href="'+target+'"]').count(),1)
  }
  const charts=section.locator('.trial:visible:not([data-metric^="initial-"])')
  assert.equal(metrics.length,13)
  assert.deepEqual(await charts.evaluateAll(rows=>rows.map(row=>row.dataset.metric)),metrics.map(m=>m.key))
  // The homepage shows one React Router series. Only the full report compares both adapters.
  const rows=metrics.flatMap(m=>m.values
    .filter(row=>row.id!=='router' || !m.values.some(r=>r.id==='router-node'))
    .map(({id,value,version})=>({version:'v'+(version??frameworks[id].version), value:format(value,m.precision)+' '+m.unit})))
  const codes=await charts.locator('.result code:visible').allTextContents()
  assert.deepEqual(codes.map(s=>s.trim().replace(/\s+/g,' ')),rows.map(r=>r.value))
  assert.deepEqual(await charts.locator('.result small:visible').allTextContents(),rows.map(r=>r.version))
  const colors=await charts.locator('.result:not([data-series="vessel"]) b').evaluateAll(
    bars=>bars.map(b=>getComputedStyle(b).backgroundColor))
  assert.deepEqual(new Set(colors),new Set(['rgb(149, 135, 144)']))
}
// Compare the same round across servers before taking the median. A ratio
// of two medians can give a different answer.
async function readEveryPair(tab,engine,studies) {
  const workload=tab.getByRole('combobox',{name:'Workload'})
  const clients=tab.getByRole('combobox',{name:'Clients'})
  const measurement=tab.getByRole('combobox',{name:'Measurement'})
  const compare=tab.getByRole('combobox',{name:'Compare with'})
  await tab.getByRole('button',{name:'Median',exact:true}).click()
  let combinations=0,changes=0
  for (const {key,clients:count,rounds,series} of studies) {
    await workload.selectOption(key)
    if(count!==32) await clients.selectOption(String(count))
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
        const cells=await tab.locator('details tbody td:last-child').allTextContents()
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
    assert.deepEqual(await tab.locator('#resources nav a').allTextContents(),['Documentation','Changelog','GitHub','Back to top'])
    await shot('guide')
    const token=await tab.evaluate(()=>window.guideSession=Math.random())
    await tab.locator('#heroStart-Terminal').click()
    assert.equal(await tab.locator('#command-Terminal').getAttribute('aria-selected'),'true')
    await tab.locator('#heroStart-Terminal').press('ArrowLeft')
    assert.equal(await tab.locator('#command-Agent').getAttribute('aria-selected'),'true')
    await tab.locator('#theme').click()
    await tab.waitForFunction(()=>!document.documentElement.classList.contains('night'))
    const features=tab.locator('#features article')
    assert.deepEqual(await features.locator('h3').allTextContents(),['Run on Blood.','Hydrate just the heart.','Server-side by default.','Ship one executable.','File-based routing.'])
    assert.equal(await tab.locator('#features .react-card p').innerText(),'A single button can run React while the rest of the page stays HTML.')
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
    const trials=await (await tab.request.get(server.url+'/benchmarks.json')).json()
    await checkCharts(tab,trials)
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
    await tab.getByRole('heading',{name:'Data & privacy',level:1}).waitFor()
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
      if(path==='benchmarks') {
        assert.equal(await tab.locator('.madeWith').innerText(),'Made with Vessel')
        assert.equal(await tab.locator('#part-1 td').first().innerText(),'42,130')
        assert.deepEqual(await tab.locator('#delivery tbody tr td:first-of-type').allTextContents(),['0','136,735','70,447','137,040'])
        const rate=tab.locator('#requests td').first()
        assert.equal(await rate.innerText(),'27,820')
        await tab.getByRole('button',{name:'Repeat',exact:true}).click()
        assert.equal(await rate.innerText(),'21,164')
        await tab.getByRole('button',{name:'1 client',exact:true}).click()
        assert.equal(await rate.innerText(),'7,125')
        await tab.getByRole('button',{name:'First run',exact:true}).click()
        assert.equal(await rate.innerText(),'8,297')
        assert.equal(await tab.locator('#package a[download]').getAttribute('href'),'/delivery.json')
        check(engine+' showed both browser payloads and switched between release trials')
        const study=(key,n)=>trials.studies.find(row=>row.key===key&&row.clients===n)
        const view=tab.locator('[data-engine="vessel"] strong')
        const heading=tab.getByRole('heading',{name:'Explore the trials'})
        await heading.evaluate(h=>h.scrollIntoView())
        const latency=study('linux',32).series.find(row=>row.id==='vessel').median
        assert.equal(await view.innerText(),format(median(latency),3)+' ms')
        assert.equal(await tab.getByRole('combobox',{name:'Compare with'}).inputValue(),'next')
        await shot('trials')
        const third=tab.getByRole('button',{name:'Round 3',exact:true})
        await third.click()
        assert.equal(await view.innerText(),format(latency[2],3)+' ms')
        await tab.getByRole('combobox',{name:'Workload'}).selectOption('static')
        await tab.getByRole('combobox',{name:'Clients'}).selectOption('1')
        await tab.getByRole('combobox',{name:'Measurement'}).selectOption('end')
        await third.click()
        const changed=study('static',1)
        assert.equal(await view.innerText(),format(changed.series.find(row=>row.id==='vessel').end[2],3)+' ms')
        assert.equal(await tab.locator('[data-engine]').count(),changed.series.length)
        await tab.locator('summary').click()
        assert.equal(await tab.locator('details tbody tr').count(),changed.rounds)
        await clean('/benchmarks · expanded')
        await readEveryPair(tab,engine,trials.studies)
        check(engine+' reproduced the median and an individual trial from the published measurements')
      }
      await tab.locator('a.next').click()
    }
    await tab.waitForURL(server.url+'/')
    assert.equal(await tab.evaluate(()=>window.guideSession),guideToken)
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
      await checkCharts(tab,trials)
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
      await tab.getByRole('button',{name:'Round 4'}).click()
      await clean('/benchmarks · '+width)
      const widths=await tab.locator('#delivery .table-scroll,#requests .table-scroll')
        .evaluateAll(rows=>rows.map(row=>row.scrollWidth<=row.clientWidth))
      assert.deepEqual(widths,[true,true,true],'Release tables should fit at '+width+'px')
      await tab.getByRole('heading',{name:'Explore the trials'}).evaluate(h=>h.scrollIntoView())
      if(width===390) await shot('trials-mobile')
      await tab.locator('header').getByRole('link',{name:'Vessel home'}).click()
      await tab.waitForURL(server.url+'/')
      await tab.getByRole('link',{name:'Read the docs'}).click()
      await tab.waitForURL(server.url+'/start')
      await tab.waitForFunction(()=>document.activeElement?.tagName==='H1' && window.scrollY===0)
      await clean('/start · '+width)
      await tab.evaluate(()=>window.scrollTo(0,0))
      if(width===390) await shot('start-mobile')
      await tab.locator('aside a[href="/migration"]').click()
      await tab.waitForURL(server.url+'/migration')
      await checkPrompts(prompts,true)
      await clean('/migration · manual copy · '+width)
      await tab.locator('aside a[href="/cache"]').click()
      await tab.getByRole('heading',{level:1,name:'Caching'}).waitFor()
      await tab.locator('header').getByRole('link',{name:'Vessel home'}).click()
      await tab.waitForURL(server.url+'/')
    }
    assert.deepEqual(issues,[])
    const plain=await browser.newPage({javaScriptEnabled:false,viewport:{width:375,height:844}})
    for (const path of ['','docs','example','changelog',...sections,'listen']) {
      const r=await plain.goto(server.url+'/'+path)
      assert.equal(r.status(),200)
      assert.equal(await plain.locator('h1').count(),1)
      if(path==='') {
        await checkCharts(plain,trials)
        assert.ok(await plain.locator('#resources a[href="/changelog"]').isVisible())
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
    assert.equal((await plain.goto(server.url+'/unknown')).status(),404)
    await plain.close()
    check(engine+' served the live example, changelog and all '+sections.length+' guides with hydration, keyboard navigation, mobile layout and JS-off reads')
  } finally { await tab.close(); await server.stop() }
}
try {
  mkdirSync(out,{recursive:true})
  if(audit)assert.equal(digest(axe),'29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c')
  browser=await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME,headless:true} : {channel:'chrome',headless:true})
  report.chrome=browser.version()
  checkDocsSdk()
  symlinkSync(join(src,'node_modules'),join(scratch,'node_modules'),'dir')
  copyDocs()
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
