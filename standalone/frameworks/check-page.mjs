// Exercise the standalone report over file://, with no web server or network.
import assert from 'node:assert/strict'
import {readFileSync,existsSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {root,evidence,area,stamp,save,digest,label,text,print,json} from '../vessel/shared.mjs'
import {prepare,render} from './results.mjs'

const tag=label(process.argv[2]),data=prepare()
const dir=join(area,'screens',tag)
const html=join(import.meta.dirname,'results.html')
assert(text(html)===render(data))
const source=pathToFileURL(html).href,report=join(evidence,'charts',tag+'.json')
assert(!existsSync(report)&&!existsSync(dir))
mkdirSync(dir,{recursive:true})
const r={tag,started:stamp(),html:digest(html),test:digest(import.meta.filename),axe:json(join(root,'node_modules/axe-core/package.json')).version,
  problems:[],views:[],filters:0,pairs:0,comparisons:0,setups:0,deadlines:0,passed:false}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
try{
  r.chrome=browser.version()
  const axe=readFileSync(join(root,'node_modules/axe-core/axe.min.js'),'utf8')
  for(const [width,key] of [[1360,'desktop'],[390,'mobile'],[320,'narrow']]){
    const p=await browser.newPage({viewport:{width,height:1000}})
    p.setDefaultTimeout(8000)
    p.on('request',req=>{if(!req.url().startsWith(source)&&!req.url().startsWith('data:'))r.problems.push(req.url())})
    p.on('pageerror',err=>r.problems.push(err.message))
    p.on('console',m=>{if(m.type()==='error')r.problems.push(m.text().slice(0,160))})
    await p.goto(source)
    await p.evaluate(()=>document.fonts.ready)
    await p.addScriptTag({content:axe})
    const links=await p.locator('a').evaluateAll(links=>links.map(a=>a.href))
    for(const path of links)if(path.startsWith('file:'))assert(existsSync(fileURLToPath(path)),path)
    assert.equal(await p.locator('#work').inputValue(),'http-ssr-32')
    await p.screenshot({path:join(dir,key+'.png')})
    await p.locator('[data-group="dev"]').focus()
    await p.keyboard.press('Enter')
    assert.equal(await p.locator('#metric').inputValue(),'paint')
    await p.selectOption('#peer','node')
    await p.waitForURL('**/results.html#dev-edit/paint/node')
    const issue=()=>p.evaluate(async()=>(await axe.run(document)).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]))
    const issues=await issue()
    if(issues.length)r.problems.push({width,issues})
    for(const q of data.panels){
      await p.locator('[data-group="'+q.group+'"]').click()
      if(q.id!==await p.locator('#work').inputValue())await p.selectOption('#work',q.id)
      assert.equal(await p.locator('#title').innerText(),q.name)
      assert.equal(await p.locator('#ranking .row').count(),q.rows.length)
      assert.equal(await p.locator('#rows tr').count(),q.rows.length)
      assert((await p.locator('#raw').getAttribute('href')).includes(q.tag))
      assert.equal(await p.locator('#deadlineBox').isVisible(),q.group==='arrival')
      assert.equal(await p.locator('#paired').isVisible(),!!q.rounds)
      if(q.rounds&&!await p.locator('#paired').evaluate(e=>e.open))await p.locator('#roundLabel').click()
      for(const m of q.metrics){
        if(m!==await p.locator('#metric').inputValue())await p.selectOption('#metric',m)
        const values=await p.evaluate(()=>({
          scores:Array.from(document.querySelectorAll('.val'),e=>Number(e.firstChild.textContent.replaceAll(',',''))),
          overflow:document.documentElement.scrollWidth-window.innerWidth,
          table:document.querySelectorAll('#head th').length
        }))
        const sorted=q.rows.map(x=>x[m].median).sort((a,b)=>m==='rate'?b-a:a-b)
        assert(values.scores.every((x,i)=>Math.abs(x-sorted[i])<=0.5001))
        assert.equal(values.table,q.metrics.length+1)
        if(values.overflow>0)r.problems.push({width,panel:q.id,m,overflow:values.overflow})
        r.filters++
      }
      for(const arm of q.rows.filter(x=>x.id!=='vessel')){
        assert.equal(await p.locator('#peer').isDisabled(),q.rows.length===2)
        if(arm.id!==await p.locator('#peer').inputValue())await p.selectOption('#peer',arm.id)
        assert.equal(await p.locator('#peer').inputValue(),arm.id)
        assert((await p.locator('#take').innerText()).includes(data.names[arm.id][0]))
        if(q.deadlines){
          for(const {ms} of q.deadlines.vessel.misses){
            await p.selectOption('#budget',String(ms))
            const values=await p.locator('.verdict').evaluateAll(cards=>cards.map(card=>
              ['h4','strong','.late','p:nth-child(4)','.tail'].map(k=>card.querySelector(k).textContent)))
            assert.equal(values.length,2)
            for(const [index,id] of ['vessel',arm.id].entries()){
              const [name,percent,total,issued,slow]=values[index]
              const detail=q.deadlines[id],miss=detail.misses.find(m=>m.ms===ms)
              const parse=str=>Number.parseFloat(str.replaceAll(',',''))
              assert(name.startsWith(data.names[id][0]))
              assert(Math.abs(parse(percent)-100*(detail.count-miss.late)/detail.count)<.000051)
              assert.equal(parse(total),miss.late)
              assert.equal(parse(issued),miss.atSend)
              assert(Math.abs(parse(slow.split('averaged ')[1])-detail.tail.end)<.000501)
            }
            assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
            r.deadlines++
          }
        }
        if(q.rounds){
          const rows=await p.locator('#byRoundBody tr').evaluateAll(rs=>rs.map(tr=>Array.from(tr.cells,c=>c.innerText)))
          const metric=q.metrics.length,key=q.metrics.at(-1)
          const compare=q.rounds[arm.id]
          assert.equal(rows.length,compare.length)
          for(const [i,cols] of rows.entries()){
            const v=q.rounds.vessel[i],b=compare[i]
            const parse=s=>Number(s.replaceAll(',',''))
            const eps=key==='rate'?0.00501:['cpu','rss'].includes(key)?0.000501:0.00000501
            assert(Math.abs(parse(cols[1])-v[metric])<eps)
            assert(Math.abs(parse(cols[2])-b[metric])<eps)
            assert.equal(cols[0],String(i+1))
            const leader=v[metric]===b[metric]?'Tie':(v[metric]>b[metric])===(key==='rate')?'Vessel':data.names[arm.id][0]
            assert(cols[4].startsWith(leader))
            assert(cols[5].startsWith(v[0]<b[0]?'Vessel':data.names[arm.id][0]))
            r.comparisons++
          }
        }
        r.pairs++
      }
      const alt=q.rows.map(b=>b.id).filter(id=>['two','four','eight','vessel-group'].includes(id))
      assert.equal(await p.locator('#setup').isVisible(),alt.length>0)
      for(const base of alt){
        const metric=q.metrics[0],b=q.rows.find(x=>x.id===base)
        if(metric!==await p.locator('#metric').inputValue())await p.selectOption('#metric',metric)
        await p.selectOption('#setup',base)
        const other=['node-group','node','vessel'].find(id=>q.rows.some(x=>x.id===id))
        if(other!==await p.locator('#peer').inputValue())await p.selectOption('#peer',other)
        await p.waitForURL('**/results.html#'+[q.id,metric,other,base].join('/'))
        assert.equal(await p.locator('#setup').inputValue(),base)
        assert.equal(await p.locator('#peer option[value="'+base+'"]').count(),0)
        const target=data.names[base][0]
        assert((await p.locator('#compareLabel').innerText()).includes(target))
        assert((await p.locator('.primary .name').innerText()).includes(target))
        assert((await p.locator('#take').innerText()).includes(target))
        const value=await p.locator('#number').evaluate(el=>Number(el.firstChild.textContent.replaceAll(',','')))
        assert(Math.abs(value-b[metric].median)<0.5001)
        if(q.rounds){
          const wins=q.rounds[base].filter((a,i)=>metric==='rate'?a[1]>q.rounds[other][i][1]:a[1]<q.rounds[other][i][1])
          assert((await p.locator('#roundNote').innerText()).startsWith(target+' led in '+wins.length+' of '))
          assert.equal((await p.locator('#byRoundHead th').allTextContents())[1],target)
          assert.equal((await p.locator('#roundStrip .win').count()),wins.length)
        }
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
        r.setups++
      }
      if(alt.length)await p.selectOption('#setup','vessel')
      r.views.push([width,q.id,q.metrics.length])
    }
    if(data.panels.some(q=>q.id==='arrival-burst')){
      await p.goto(source+'#arrival-burst/end95/node')
      await p.reload()
      await p.addScriptTag({content:axe})
      assert.equal(await p.locator('#budget').inputValue(),'1')
      await p.locator('#budget').focus()
      // On macOS the arrows open a native popup. Type the visible value.
      await p.keyboard.press('2')
      assert.equal(await p.locator('#budget').inputValue(),'2')
      assert((await p.locator('#deadlineHelp').innerText()).includes('within 2 ms'))
      await p.selectOption('#budget','1')
      assert.equal(await p.locator('#budget').inputValue(),'1')
      assert((await p.locator('#deadlineHelp').innerText()).includes('within 1 ms'))
      assert(existsSync(fileURLToPath(await p.locator('#deadlineHelp a').evaluate(a=>a.href))))
      const deadlineIssues=await issue()
      if(deadlineIssues.length)r.problems.push({width,deadlineIssues})
      await p.locator('#deadlineBox').screenshot({path:join(dir,key+'-deadlines.png')})
    }
    if(data.panels.some(q=>q.id==='replicas-ssr-32')){
      await p.goto(source+'#replicas-ssr-32/rate/node-group/four')
      await p.reload()
      await p.addScriptTag({content:axe})
      assert.equal(await p.locator('#setup').inputValue(),'four')
      assert.equal(await p.locator('#peer').inputValue(),'node-group')
      const replicaIssues=await issue()
      if(replicaIssues.length)r.problems.push({width,replicaIssues})
      await p.locator('.card').screenshot({path:join(dir,key+'-replicas.png')})
      await p.selectOption('#work','large-ssr-32')
      assert.equal(await p.locator('#setup').inputValue(),'vessel')
      assert.equal(await p.locator('#setup').isVisible(),true)
      await p.locator('[data-group="http"]').click()
      assert.equal(await p.locator('#setup').isVisible(),false)
    }
    await p.goto(source+'#http-ssr-32/end95/next')
    await p.reload()
    await p.addScriptTag({content:axe})
    assert.equal(await p.locator('#metric').inputValue(),'end95')
    assert.equal(await p.locator('#peer').inputValue(),'next')
    await p.locator('#roundLabel').focus()
    await p.keyboard.press('Enter')
    assert.equal(await p.locator('#byRoundBody tr').count(),data.rounds)
    assert((await p.locator('#roundNote').innerText()).includes('Removing one round'))
    await p.locator('#paired').screenshot({path:join(dir,key+'-rounds.png')})
    await p.locator('#fileList summary').click()
    const tableIssues=await issue()
    if(tableIssues.length)r.problems.push({width,tableIssues})
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
    await p.close()
  }
  assert.deepEqual(r.problems,[])
  r.passed=true
}finally{
  await browser.close()
  r.ended=stamp()
  save(report,print(r))
  console.log(tag,r.views.length,'views',r.filters,'metrics',r.pairs,'comparisons',r.problems.length,'problems')
}
