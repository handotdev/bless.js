import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { buildApp, compiler } from '../packages/blessjs/src/build.mjs'
import { checkBudgets } from '../packages/blessjs/src/delivery.mjs'
import { describe, formatExplanation } from '../packages/blessjs/src/explain.mjs'
import { readConfig, readRouting } from '../packages/blessjs/src/routing-config.mjs'
import { root, text, digest } from './support.mjs'

function fixture(t) {
  mkdirSync(join(root,'.work'),{recursive:true})
  const app=mkdtempSync(join(root,'.work/limits-'))
  t.after(()=>rmSync(app,{recursive:true,force:true}))
  function put(file,body) {
    mkdirSync(dirname(join(app,file)),{recursive:true})
    writeFileSync(join(app,file),body)
  }
  put('tsconfig.json',text('tests/fixture/tsconfig.json'))
  const limit = maxInitialJsBytes => put('vessel.config.json',JSON.stringify({maxInitialJsBytes}))
  return {app,put,limit}
}

test('initial JS budgets accept zero and exact dynamic patterns without enabling routing',t=>{
  const {app,limit,put}=fixture(t)
  for (const value of [false, true, '0', -1, null, [], {}, 1.5, 1e17,
    {'/a':'0'}, {'/b':false}, {'/':-1}, {'page':4}, {'//abc':2}, {'/a?x':0}, {'/a#b':0}]) {
    limit(value)
    assert.throws(()=>readConfig(app),/maxInitialJsBytes/)
  }
  for (const value of [0,1050,{'/':0,'/notes/[slug]':100,'*':429}]) {
    limit(value)
    assert.equal(readRouting(app),undefined)
    assert.deepEqual(readConfig(app).budget,typeof value==='number' ? {'*':value} : value)
  }
  put('vessel.config.json','{"trailingSlash":"always","maxInitialJsBytes":0}')
  assert.deepEqual(readConfig(app),{routing:{trailingSlash:'always',redirects:[]},budget:{'*':0}})
})

test('budgets charge gzip only where delivered, with exact overrides and typo protection',()=>{
  const route={pattern:'/read/[slug]',kind:'page',delivery:{reason:'test'},js:['small','large','raw']}
  const assets=new Map([['small',{bytes:100,gzip:40}],['large',{bytes:3000,gzip:1212,compressed:'large.gz'}],['raw',{bytes:1500}]])
  checkBudgets([route],assets,{'*':0,'/read/[slug]':2812})
  assert.equal(route.maxInitialJsBytes,2812)
  assert.throws(()=>checkBudgets([route],assets,{'*':2811}),/2812 B.*1 B over/)
  assert.throws(()=>checkBudgets([route],assets,{'/read/typo':1}),/no matching page/)
  assert.throws(()=>checkBudgets([{kind:'api',pattern:'/foo'}],assets,{'/foo':0}),/no matching page/)
})

test('explain agrees with actual JS files and a failed budget preserves the last build',async t=>{
  const {app,limit,put}=fixture(t)
  put('app/page.tsx','export default ()=><main>Hello</main>')
  put('app/news/[slug]/page.tsx',`import { useState } from 'react'
    function Vote() { const [v,set]=useState(0); return <button onClick={()=>set(v+1)}>{v}</button> }
    export default function Page(){return <article><p>Hello</p><div><Vote/></div></article>}`)
  put('app/edit/page.tsx','"use client"; export default ()=><main>Editor</main>')
  limit({'*':250000,'/':0})
  const {manifest}=await buildApp(app)
  const output=join(app,'.bless/build')
  const html=describe(app,'/')
  assert.equal(html.build.browser.mode,'html')
  assert.equal(html.build.browser.maxInitialJsBytes,0)
  assert.match(formatExplanation(html),/Budget +0 \/ 0 B/)
  const full=describe(app,'/edit')
  assert.equal(full.build.browser.mode,'full')
  assert.match(full.build.browser.reason,/use client/)
  const detail=describe(app,'/news/abc')
  assert.match(formatExplanation(detail),/Hydrate +Vote only/)
  const browser=detail.build.browser
  assert.equal(browser.mode,'islands')
  assert.equal(browser.index,null)
  assert.deepEqual(browser.widgets,['Vote'])
  const scripts=manifest.routes.find(r=>r.pattern==='/news/[slug]').js
  const bytes=manifest.assets.filter(a=>scripts.includes(a.path)).reduce((n,a)=>n+(a.compressed?a.gzip:a.bytes),0)
  assert.equal(browser.wireBytesWithGzip,bytes)
  const manifestPath=join(output,'manifest.json')
  const before=digest(manifestPath)
  limit({'/news/[slug]':bytes-1})
  let packaged=false
  await assert.rejects(buildApp(app,async()=>{packaged=true}),error=>{
    assert.match(error.message,/maxInitialJsBytes/)
    assert.match(error.message,/\/news\/\[slug\].*1 B over/)
    return true
  })
  assert.equal(packaged,false)
  assert.equal(digest(manifestPath),before)
  assert.deepEqual(readdirSync(join(app,'.bless')),['build'])
  limit(0)
  const dev=compiler(app,join(app,'.bless/dev'),true)
  try {
    const live=await dev.run()
    assert(live.routes.every(r=>r.js.length && !r.browser.islands))
  } finally {await dev.dispose()}
})
