// Compare build metadata to the resources seen from a cold browser context.
// Encoded and decoded body counts omit protocol headers.
import { chromium } from 'playwright'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { serve, watchErrors } from '../tests/support.mjs'

export async function checkBrowser(directory,path,facts){
  const result={id:facts.build.id,path,cases:[]}
  const chrome=await chromium.launch({channel:'chrome',headless:true})
  result.chrome=chrome.version()
  try {
    for (const engine of ['blood','node']) {
      const server=await serve(directory,{engine})
      try {
        const tab=await chrome.newPage()
        const errors=watchErrors(tab)
        const responses=[]
        tab.on('response',r=>responses.push(r))
        tab.setDefaultTimeout(8000)
        const document=await tab.goto(server.url+path)
        assert.equal(document.status(),200)
        assert.equal(document.headers()['x-bless-engine'],engine)
        await tab.getByRole('button',{name:'Save Blue Hour'}).waitFor()
        const expected=facts.build.browser
        await tab.waitForFunction(index=>performance.getEntriesByName(location.origin+index).length===1,expected.index.url)
        const {build,resources}=await tab.evaluate(()=>({
          build:JSON.parse(document.getElementById('__bless').textContent).build,
          resources:performance.getEntriesByType('resource').map(r=>[new URL(r.name).pathname,r.encodedBodySize,r.decodedBodySize])
        }))
        assert.equal(build,result.id)
        const requests=[]
        const js=[],css=[]
        for(const r of responses){
          const url=new URL(r.url())
          assert.equal(url.origin,server.url)
          const name=url.pathname
          const type=r.request().resourceType()
          if(type==='script') js.push(name)
          else if(type==='stylesheet') css.push(name)
          else if(name!==expected.index.url) continue
          const timing=resources.filter(([p])=>p===name)
          assert.equal(timing.length,1,name)
          const [,wire,decoded]=timing[0]
          const bytes=await r.body()
          assert.ok(!bytes.includes('BLESS_SHOP_SERVER_ONLY_'))
          assert.equal(r.status(),200)
          assert.equal(bytes.length,decoded)
          assert.equal(Number(r.headers()['content-length']),wire)
          const gzip=gzipSync(bytes,{level:6}).length
          const entry=type==='script'?expected.chunks.find(chunk=>chunk.url===name):
            name===expected.index.url?expected.index:null
          if(type==='script') assert.ok(entry,'Unreported script '+name)
          if(entry){
            assert.equal(decoded,entry.bytes)
            assert.equal(gzip,entry.gzip)
            assert.equal(wire,entry.wireWithGzip??entry.wireBytesWithGzip)
          }
          requests.push({name,type,wire,decoded,gzip,encoding:r.headers()['content-encoding']??'identity',
            sha256:createHash('sha256').update(bytes).digest('hex')})
        }
        assert.deepEqual(js.sort(),expected.chunks.map(c=>c.url).sort())
        assert.deepEqual(css.sort(),expected.css.slice().sort())
        assert.ok(requests.some(r=>r.name===expected.index.url))
        const total=field=>requests.filter(r=>r.type==='script').reduce((sum,r)=>sum+r[field],0)
        assert.equal(total('wire'),expected.wireBytesWithGzip)
        assert.equal(total('gzip'),expected.gzipBytes)
        assert.deepEqual(errors,[])
        result.cases.push({engine,jsWire:total('wire'),jsGzip:total('gzip'),requests:requests.sort((a,b)=>a.name.localeCompare(b.name))})
        await tab.close()
      } finally { await server.stop() }
    }
  } finally { await chrome.close() }
  assert.deepEqual(result.cases[0].requests,result.cases[1].requests)
  return result
}
