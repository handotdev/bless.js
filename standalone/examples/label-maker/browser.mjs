import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {openBrowser} from '../../../bench/browser.mjs'
import {visit} from '../../tests/helpers.mjs'
import {root} from '../../../tests/support.mjs'

export async function checkBrowser(server,shots) {
  const browser=await openBrowser()
  const report={chrome:browser.version(),widths:[],noJS:false}
  server.engine='standalone'
  try{
    const plain=await browser.newPage({javaScriptEnabled:false})
    await visit(plain,server,'/',false)
    await plain.getByLabel('Track title').fill(' Côte  ')
    await plain.getByLabel('Artist').fill(' 光 ')
    await plain.getByRole('radio',{name:'B',exact:true}).check()
    await Promise.all([plain.waitForURL(url=>url.searchParams.has('title')),plain.getByRole('button').click()])
    assert.equal(await plain.locator('output strong').textContent(),'Côte')
    assert.equal(await plain.locator('output span').textContent(),'光')
    assert.equal(await plain.locator('output small').textContent(),'Side B')
    await plain.close()
    report.noJS=true
    const axe=readFileSync(join(root,'node_modules/axe-core/axe.min.js'),'utf8')
    for(const width of [1280,390,320]){
      const page=await browser.newPage({viewport:{width,height:860}})
      const errors=[],api=[],docs=[]
      page.setDefaultTimeout(12000)
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',m=>{
        if(['warning','error'].includes(m.type())&&!/Failed to load resource.+422/.test(m.text()))errors.push(m.text().slice(0,140))
      })
      page.on('response',r=>{
        const u=new URL(r.url())
        if(u.origin!==server.url)errors.push('Nonlocal response')
        if(r.request().resourceType()==='document')docs.push(r.status())
        if(u.pathname==='/api/label')api.push(r.status())
      })
      await visit(page,server)
      await page.screenshot({path:join(shots,width+'.png'),fullPage:true})
      await page.addScriptTag({content:axe})
      const issues=await page.evaluate(async()=>(await window.axe.run(document,{runOnly:{type:'tag',
        values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>v.id))
      assert.deepEqual(issues,[])
      const name=page.getByLabel('Track title'),artist=page.getByLabel('Artist')
      const update=page.getByRole('button',{name:'Update label'})
      await name.fill('   ')
      await update.click()
      await page.getByRole('alert').getByText(/Enter a title/).waitFor()
      assert.equal(await page.locator('output strong').textContent(),'Milk Glass')
      await page.getByRole('radio',{name:'A',exact:true}).press('ArrowRight')
      assert(await page.getByRole('radio',{name:'B',exact:true}).isChecked())
      const inputs=[['W'.repeat(12),'M'.repeat(18)],['W'.repeat(32),'M'.repeat(28)],['Café 天空','Alba & Co']]
      for(const [t,a] of inputs) {
        await name.fill(t)
        await artist.fill(a)
        await update.press('Enter')
        await page.waitForFunction(expected=>document.querySelector('output strong')?.textContent===expected,t)
        assert.equal(await page.locator('output span').textContent(),a)
        assert.equal(await page.locator('output small').textContent(),'Side B')
        assert.equal(await page.getByRole('alert').textContent(),'')
        assert.deepEqual(Object.fromEntries(new URL(page.url()).searchParams),{title:t,artist:a,side:'B'})
        const layout=await page.locator('output').evaluate(record=>{
          const disc=record.getBoundingClientRect(),r=disc.width/2,mx=disc.x+r,my=disc.y+r
          const bounds=Array.from(record.children).flatMap(el=>{
            const range=document.createRange()
            range.selectNodeContents(el)
            return Array.from(range.getClientRects()).map(box=>Math.hypot(Math.max(mx-box.left,box.right-mx),
              Math.max(my-box.top,box.bottom-my))/r)
          })
          return {overflow:document.documentElement.scrollWidth>innerWidth,
            radius:Math.max(...bounds),visible:disc.top>=0&&disc.bottom<=innerHeight}
        })
        assert(!layout.overflow&&layout.visible&&layout.radius<=1.01,JSON.stringify({width,layout,t}))
        if(t.length===32)await page.screenshot({path:join(shots,width+'-long.png'),fullPage:true})
      }
      assert.deepEqual(api,[422,200,200,200])
      assert.deepEqual(docs,[200])
      await page.reload()
      await page.waitForSelector('html[data-bless-ready=true]')
      assert.equal(await page.locator('output strong').textContent(),inputs.at(-1)[0])
      assert.deepEqual(docs,[200,200])
      assert.deepEqual(api,[422,200,200,200])
      assert.deepEqual(errors,[])
      report.widths.push({width,api,documents:docs.length,issues,errors})
      await page.close()
    }
    return report
  }finally{await browser.close()}
}
