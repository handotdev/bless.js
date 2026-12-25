// Test the exported report, including the controls, without any script runtime.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { getReport } from '../tools/npm/benchmarks/report/data.mjs'
import { root, watchErrors } from './support.mjs'

const name=process.argv.includes('--packed')?'vessel-report':'vessel-report-dev'
const file=join(root,'.work',name)
const url=pathToFileURL(file+'.html').href
const report=getReport()
const chrome=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'chrome'})
try {
  for (const width of [1344,390,320]) {
    const page=await chrome.newPage({javaScriptEnabled:false,offline:true,viewport:{width,height:880}})
    page.setDefaultTimeout(4000)
    const requests=[],errors=watchErrors(page)
    page.on('request',r=>requests.push(r.url()))
    await page.goto(url)
    assert.equal(await page.locator('script').count(),0)
    assert.equal(await page.getByRole('heading',{level:1}).innerText(),'What does a form cost?')
    assert.deepEqual(await page.locator('nav a').evaluateAll(links=>links.map(a=>a.hash)),
      report.charts.map(c=>'#'+c.id))
    function fit() {
      return page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
        [...document.querySelectorAll('th,td,label')].every(e=>e.scrollWidth<=e.clientWidth+1))
    }
    assert(await fit())
    if (process.argv.includes('--screenshots') && width>=390)
      await page.screenshot({path:file+'-'+width+'.png',fullPage:true})
    for (const chart of report.charts) {
      const group=page.locator('#'+chart.id)
      const active=group.locator('.panel:visible')
      await group.scrollIntoViewIfNeeded()
      for (const [index,data] of chart.panels.entries()) {
        const radio=group.getByRole('radio',{name:data.label,exact:true})
        if (index) {
          const current=group.getByRole('radio',{checked:true})
          await current.focus()
          await page.keyboard.press('ArrowRight')
        }
        assert(await radio.isChecked())
        assert.equal(await active.count(),1)
        assert.equal(await active.locator('caption').textContent(),chart.title+' · '+data.label)
        const values=await active.locator('tbody tr').evaluateAll(items=>items.map(tr=>[...tr.cells].map(cell=>cell.textContent)))
        assert.deepEqual(values,data.rows.map(r=>[r.name,String(r.primary),String(r.extra)]))
        const ratios=await active.locator('.track i').evaluateAll(items=>items.map(item=>
          item.getBoundingClientRect().width/item.parentElement.getBoundingClientRect().width))
        ratios.forEach((value,i)=>assert(Math.abs(value-parseFloat(data.rows[i].bar.width)/100)<.002))
        await active.locator('summary').click()
        assert(await active.locator('details p').isVisible())
        assert(await fit(),chart.id+' at '+width)
        await active.locator('summary').click()
      }
      await group.locator('label').first().click()
      assert(await group.getByRole('radio').first().isChecked())
    }
    await page.emulateMedia({media:'print'})
    assert.equal(await page.locator('table:visible').count(),report.charts.flatMap(c=>c.panels).length)
    assert.deepEqual(requests,[url])
    assert.deepEqual(errors,[])
    console.log('Offline HTML at',width,'verified every comparison, text value, bar size and print view')
    await page.close()
  }
  // Enable scripting only in fresh tabs for the existing local audit tool.
  // It is never added to the exported page.
  if (process.argv.includes('--audit')) {
    for (const width of [1344,390]) {
      const page=await chrome.newPage({offline:true,viewport:{width,height:880}})
      await page.goto(url)
      await page.addScriptTag({path:join(root,'node_modules/axe-core/axe.min.js')})
      const choices=Math.max(...report.charts.map(c=>c.panels.length))
      for (let state=0;state<choices;state++) {
        for (const chart of report.charts) {
          if (!chart.panels[state]) continue
          const group=page.locator('#'+chart.id)
          if (state) {
            await group.locator('label').nth(state).click()
            await group.locator('summary:visible').click()
          }
          assert(await group.getByRole('radio',{name:chart.panels[state].label,exact:true}).isChecked())
        }
        const found=await page.evaluate(async()=>(await window.axe.run(document,{
          runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}
        })).violations.map(v=>({id:v.id,count:v.nodes.length,target:v.nodes[0].target,summary:v.nodes[0].failureSummary})))
        assert.deepEqual(found,[])
      }
      console.log('Checked all display options with axe at',width)
      await page.close()
    }
  }
} finally {
  await chrome.close()
}
