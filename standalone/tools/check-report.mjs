// Exercise the final HTML file directly, including every selector and the
// small-screen table. A report must make no network requests.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {root,json,digest} from '../../tests/support.mjs'
const [label='dashboard-'+Date.now()]=process.argv.slice(2)
assert.match(label,/^[a-z0-9-]+$/)
const here=join(root,'standalone')
const html=join(here,'bench/results.html'),report=join(here,'evidence',label+'.json')
const src=join(here,'evidence/bench/results.json'),data=json(src)
const pageUrl=pathToFileURL(html).href
const screenshots=join(root,'.work',label)
const problems=[]
const result={started:new Date(),source:digest(import.meta.filename),html:digest(html),data:digest(src),passed:false,
  axe:json(join(root,'node_modules/axe-core/package.json')).version,views:[],selectors:0,problems}
assert(data.passed)
mkdirSync(screenshots)
writeFileSync(report,'',{flag:'wx'})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
try{
  result.chrome=browser.version()
  const text=readFileSync(join(root,'node_modules/axe-core/axe.min.js'),'utf8')
  for(const width of [1360,390,320]){
    const page=await browser.newPage({viewport:{width,height:900}})
    page.setDefaultTimeout(5000)
    page.on('request',req=>{if(req.url()!==pageUrl&&!req.url().startsWith('data:'))problems.push('Unexpected external resource')})
    page.on('pageerror',e=>problems.push(e.message))
    page.on('console',m=>{if(m.type()==='error')problems.push(m.text().slice(0,180))})
    await page.goto(pageUrl)
    await page.evaluate(()=>document.fonts.ready)
    await page.addScriptTag({content:text})
    assert.equal(await page.locator('#total').textContent(),data.totals.requests.toLocaleString('en-US')+' timed requests')
    const check=async(tab,n)=>{
      const x=await page.evaluate(()=>{
        const t=id=>document.getElementById(id)
        return {rows:t('detail').querySelectorAll('tbody tr').length,
          traces:t('chart').children.length,summary:t('insight').innerText,overflow:document.documentElement.scrollWidth>innerWidth,
          href:t('evidence').href,text:document.querySelector('main').innerText}
      })
      assert.equal(x.rows,n,tab+' data table')
      assert.equal(x.traces,n,tab+' plot')
      assert.equal(x.overflow,false,tab+' at '+width)
      assert(x.summary.length>10)
      assert.doesNotMatch(x.text,/\b(NaN|undefined|null|Infinity)\b/)
      assert(existsSync(fileURLToPath(x.href)),x.href)
    }
    for(const [tab,n] of [['http',3],['cold',3],['build',2],['dev',2],['engine',3],['size',7],['soak',4]]){
      await page.locator('button[data-tab="'+tab+'"]').click()
      await check(tab,n)
      if(tab!=='http')assert.equal(new URL(page.url()).hash,'#'+tab)
      await page.screenshot({path:join(screenshots,tab+'-'+width+'.png'),fullPage:true})
      const found=await page.evaluate(async()=>(await window.axe.run(document,{runOnly:{type:'tag',
        values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>({
          rule:v.id,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})))
      if(found.length)problems.push({tab,width,found})
      result.views.push({tab,width,issues:found.length})
      if(width!==1360)continue
      const choose=async(id,value)=>{
        await page.selectOption('#'+id,String(value))
        result.selectors++
      }
      const options=id=>page.locator('#'+id+' option').evaluateAll(list=>list.map(n=>n.value))
      if(tab==='http'){
        for(const job of await options('job')){
          await choose('job',job)
          for(const type of await options('workload')){
            await choose('workload',type)
            for(const c of [1,32]){
              await choose('c',c)
              const records=data.rows.filter(r=>r.job===job&&r.clients===c&&r.workload===type)
              await check('http',records.length)
              const actual=await page.locator('#detail tbody tr').evaluateAll(rows=>rows.map(r=>r.children[1].innerText))
              assert.deepEqual(actual.sort(),records.map(r=>Math.round(r.rate.median).toLocaleString('en-US')).sort())
            }
          }
        }
        for(const key of await options('metric'))await choose('metric',key)
      }else if(tab==='size'){
        for(const item of data.sizes){
          await choose('app',item.app)
          await choose('target',item.target)
          await check('size',7)
          const values=await page.locator('#detail tbody tr').evaluateAll(list=>list.map(r=>Number(r.children[1].textContent.replaceAll(',',''))))
          assert.equal(values.reduce((sum,n)=>sum+n,0),item.bytes)
          assert.equal(Math.max(...values),Math.max(item.host,item.assets,item.server,item.compressed,item.licenses,item.routes))
        }
      }else if(tab==='engine'){
        for(const stage of await options('stage'))for(const q of await options('quantile')){
          await choose('stage',stage)
          await choose('quantile',q)
          await check('engine',3)
          const values=await page.locator('#chart strong').allTextContents()
          const times=data.experiments.engines.times
          assert.deepEqual(values,['v8','jitless','quickjs'].map(k=>times[k][stage][q].median.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1})))
        }
      }else{
        for(const id of await page.locator('select').evaluateAll(list=>list.map(el=>el.id))){
          for(const val of await options(id))await choose(id,val)
        }
      }
    }
    for(const link of await page.locator('a').evaluateAll(a=>a.map(l=>l.href)))assert(existsSync(fileURLToPath(link)))
    await page.goBack()
    await page.locator('button[data-tab="size"][aria-pressed="true"]').waitFor()
    await check('size',7)
    await page.goto(pageUrl+'#engine')
    await page.locator('button[data-tab="engine"][aria-pressed="true"]').waitFor()
    await check('engine',3)
    await page.close()
  }
  assert.deepEqual(problems,[])
  result.passed=true
  console.log('Verified',result.views.length,'views and',result.selectors,'selector changes')
}finally{
  await browser.close()
  result.finished=new Date()
  writeFileSync(report,JSON.stringify(result,null,2)+'\n')
}
