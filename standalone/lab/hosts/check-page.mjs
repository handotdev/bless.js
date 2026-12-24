import assert from 'node:assert/strict'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {chromium} from 'playwright'
import {root,json,digest} from '../../../tests/support.mjs'
import {checkPage} from './report.mjs'

const label=process.argv[2]
assert(label&&/^[a-z0-9-]+$/.test(label))
const base=join(root,'standalone/evidence/bench')
const dir=join(base,'release-hosts'),out=join(base,label+'.json')
const folder=join(root,'.work',label)
const file=join(dir,'index.html'),src=join(dir,'summary.json'),data=json(src)
checkPage(data)
const url=pathToFileURL(file).href
const result={started:new Date(),source:digest(import.meta.filename),data:digest(src),html:digest(file),
  axe:json(join(root,'node_modules/axe-core/package.json')).version,views:[],problems:[],passed:false}
mkdirSync(folder)
writeFileSync(out,'',{flag:'wx'})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
try{
  result.chrome=browser.version()
  const axe=readFileSync(join(root,'node_modules/axe-core/axe.min.js'),'utf8')
  for(const width of [1360,390,320]){
    const p=await browser.newPage({viewport:{width,height:900}})
    p.setDefaultTimeout(10000)
    p.on('request',r=>{if(r.url()!==url&&!r.url().startsWith('data:'))result.problems.push('External request')})
    p.on('pageerror',e=>result.problems.push(e.message))
    p.on('console',m=>{if(m.type()==='error')result.problems.push(m.text().slice(0,200))})
    await p.goto(url)
    await p.evaluate(()=>document.fonts.ready)
    await p.addScriptTag({content:axe})
    const links=await p.locator('a').evaluateAll(links=>links.map(a=>a.href))
    for(const path of links)assert(existsSync(fileURLToPath(path)),path)
    await p.screenshot({path:join(folder,'host-'+width+'.png'),fullPage:true})
    const issues=await p.evaluate(async()=>(await axe.run(document)).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]))
    if(issues.length)result.problems.push({width,issues})
    const set=async(id,v)=>{await p.selectOption('#'+id,{value:v})}
    for(const [workload,clients] of data.test.lanes){
      const lane=q=>q.workload===workload&&q.clients===clients
      const rows=data.test.arms.map(arm=>data.rows.find(r=>lane(r)&&r.arm===arm))
      await set('work',workload+'-'+clients)
      const summary=await p.evaluate(()=>({text:document.querySelector('main').innerText,
        values:Array.from(document.querySelectorAll('#hostchart strong'),n=>n.innerText),
        count:document.querySelectorAll('tbody tr').length}))
      assert.equal(summary.count,rows.length)
      assert.doesNotMatch(summary.text,/\b(undefined|NaN|null|Infinity)\b/)
      assert.deepEqual(summary.values,rows.flatMap(r=>[
        r.rate.median.toLocaleString('en-US',{maximumFractionDigits:0}),
        r.cpu.median.toLocaleString('en-US',{maximumFractionDigits:1,minimumFractionDigits:1})]))
      for(const pair of data.matches.filter(lane)){
        await set('candidate',pair.arm)
        await set('base',pair.control)
        const state=await p.evaluate(()=>({
          focus:document.querySelector('#hostchart .featured').dataset.arm,
          base:document.querySelector('#hostchart .reference').dataset.arm,
          text:document.getElementById('insight').innerText,
          overflow:document.documentElement.scrollWidth>innerWidth}))
        assert.equal(state.focus,pair.arm)
        assert.equal(state.base,pair.control)
        assert.equal(state.overflow,false)
        for(const metric of [pair.speed,pair.cpu])
          assert(state.text.includes(metric.median.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+'×'))
        assert(state.text.includes(pair.wins+' of '+data.test.rounds+' paired rounds'))
        result.views.push({width,workload,clients,arm:pair.arm,reference:pair.control})
      }
    }
    await p.close()
  }
  assert.deepEqual(result.problems,[])
  assert.equal(result.views.length,data.matches.length*3)
  result.passed=true
  console.log('Verified offline page in',result.views.length,'views')
}finally{
  await browser.close()
  result.finished=new Date()
  writeFileSync(out,JSON.stringify(result,null,2)+'\n')
}
