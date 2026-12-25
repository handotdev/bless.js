import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { watchErrors } from '../../../tests/support.mjs'

// Count all delivered scripts in a new browser context. Keep inline content
// separate because the document can be compressed as one response.
export async function visit(browser,url,control,javaScriptEnabled) {
  const context=await browser.newContext({javaScriptEnabled})
  const page=await context.newPage()
  const errors=watchErrors(page)
  const visits=[], scripts=new Set()
  page.setDefaultTimeout(9000)
  page.on('request',r=>{
    if (r.resourceType()==='script') scripts.add(new URL(r.url()).href)
  })
  page.on('response',r=>{
    if (r.request().isNavigationRequest()) visits.push(r.request().method()+' '+r.status())
  })
  try {
    const response=await page.goto(url+'/',{waitUntil:'networkidle'})
    assert.equal(response.status(),200)
    const html=await response.text()
    const check=async (title,n)=>{
      assert.equal(await page.locator('main h1').innerText(),'Blue Hour')
      assert.equal(await page.locator('form button').innerText(),title)
      assert.equal(await page.locator('strong').innerText(),String(n))
    }
    await check('Save',0)
    const markup=(await page.locator('main').innerHTML()).replaceAll(/ data-vessel-root="\d+"/g,'')
    const observed=await page.evaluate(()=>{
      const item=e=>({url:e.name,bytes:e.encodedBodySize,decoded:e.decodedBodySize})
      return {assets:performance.getEntriesByType('resource').map(item),
        document:item(performance.getEntriesByType('navigation')[0])}
    })
    const resources=observed.assets.filter(file=>scripts.has(file.url)||new URL(file.url).pathname.endsWith('.js'))
    // With scripting disabled Chrome can preload a script while exposing
    // zero body sizes. Verify behavior and record the requests separately.
    const requested=[...scripts].map(name=>new URL(name).pathname).sort()
    const js=javaScriptEnabled ? resources.map(file=>{
      const asset=new URL(file.url)
      assert.equal(asset.origin,url)
      assert(file.bytes>0 && file.decoded>0)
      return {path:asset.pathname,bytes:file.bytes,decoded:file.decoded}
    }).sort((a,b)=>a.path.localeCompare(b.path))
      : null
    if (javaScriptEnabled) {
      for (const script of scripts) assert(resources.some(file=>file.url===script))
      assert.equal(observed.document.decoded,Buffer.byteLength(html))
    }
    const inline=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
      .filter(([,attrs])=>!/\bsrc\s*=/i.test(attrs)).map(([,attrs,body])=>
        ({bytes:Buffer.byteLength(body),json:/type="application\/json"/.test(attrs)}))
    if (control) {
      assert.equal(await page.locator('aside button').innerText(),'Count 0')
      if(javaScriptEnabled) {
        await page.locator('aside button').click()
        assert.equal(await page.locator('aside button').innerText(),'Count 1')
      }
    }
    for (const [title,count] of [['Remove',1],['Save',0]]) {
      await Promise.all([page.waitForEvent('load'),page.locator('form button').click()])
      assert.deepEqual(visits.slice(-2),['POST 303','GET 200'],page.url()+' '+visits.join(', '))
      await check(title,count)
    }
    assert.deepEqual(visits,['GET 200','POST 303','GET 200','POST 303','GET 200'])
    assert.deepEqual(errors,[])
    return {javaScriptEnabled,visits,markup:createHash('sha256').update(markup).digest('hex'),
      requested,js,jsBytes:js?.reduce((n,r)=>n+r.bytes,0) ?? null,inline,
      htmlBytes:Buffer.byteLength(html),encodedHTML:javaScriptEnabled?observed.document.bytes:null}
  } finally { await context.close() }
}
