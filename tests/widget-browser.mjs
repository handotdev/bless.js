// Real browser inputs, repeated roots, optional props and a native POST
// alongside independent controls. This fixture runs on all three transports.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { text, watchErrors } from './support.mjs'

const title = 'Rain </script> & snow'
export function addWidgets(app, sdk) {
  const directory = join(app,'app/story')
  mkdirSync(directory,{recursive:true})
  const put = (file,code)=>writeFileSync(join(directory,file),code)
  put('style.css','article > aside > button { color: rgb(27, 39, 61) }')
  put('layout.tsx',`import type {ReactNode} from 'react'
    import './style.css'
    export default function Frame({children}:{children:ReactNode}) {
      return <main><h1>Reading room</h1>{children}</main>
    }`)
  put('star.tsx',`import {useId, useState} from 'react'
    import { useHydrated } from '${sdk}'
    export function Star({title}:{title:string}) {
      const [saved,set] = useState(false)
      const ready = useHydrated()
      return <button disabled={!ready} id={useId()} data-vessel-root="user" title={title} onClick={()=>set(!saved)}>{saved?'Saved':'Save'}</button>
    }`)
  put('page.tsx',`import {useId, useState} from 'react'
    import {useHydrated as useReady, type PageProps, type ActionContext} from '${sdk}'
    import {Star as SaveStory} from './star'
    export function load() {
      return { title:${JSON.stringify(title)}, count:3, body:'ARTICLE_DATA', unused:'NOT_A_WIDGET_PROP',
        meta:{} as {note?:string} }
    }
    export function action({formData}:ActionContext) {
      if (!formData.get('query')) return {error:'Enter a word.'}
    }
    function Counter(props:{start:number, note?:string}) {
      const [count, change] = useState(props.start)
      return <button id={useId()} data-ready={useReady()} data-note={'note' in props?'set':'absent'} onClick={()=>change(count+1)}>Likes {count}</button>
    }
    export default function Story({data,actionData}:PageProps<typeof load, typeof action>) {
      return <article>
        <title>Article</title>
        <h2>ARTICLE_SHELL {data.title}</h2>
        <section><Counter start={data.count} note={data.meta.note}/></section>
        <p>{data.body}</p>
        <aside><SaveStory title={data.title}/></aside>
        <div><Counter start={4}/></div>
        <form method="post"><input name="query"/><button>Find</button></form>
        {actionData && <p role="alert">{actionData.error}</p>}
      </article>
    }`)
}

export function checkWidgetGraph(work,manifest,mixed) {
  const route = manifest.routes.find(r=>r.pattern==='/story')
  assert.deepEqual(route.widgets,['Counter','SaveStory','Counter'])
  assert.equal(route.browser.islands,3)
  assert(route.browser.action)
  assert.equal(!!manifest.boot,mixed)
  assert.equal(!!manifest.index,mixed)
  assert.equal(route.browser.modules.length>0,mixed)
  assert(!route.js.includes(manifest.boot))
  const scripts = manifest.assets.filter(a=>a.path.endsWith('.js'))
  const direct = scripts.filter(a=>route.js.includes(a.path))
  assert.equal(direct.length,route.js.length)
  if (!mixed) assert.equal(scripts.length,direct.length)
  for (const asset of direct)
    assert.doesNotMatch(text(join(work,asset.file)),/ARTICLE_|NOT_A_WIDGET_PROP|Enter a word|application\/vnd\.(?:bless|vessel)\+json|Reading room/)
  return route
}

export async function checkWidgets(server,route,chrome,mixed) {
  const url=server.url+'/story'
  let wire=0
  for (const path of route.js) {
    const asset=await server.get(path,{headers:{'Accept-Encoding':'gzip'}})
    assert.equal(asset.status,200)
    assert(asset.headers.has('content-length'))
    wire+=Number(asset.headers.get('content-length'))
    await asset.arrayBuffer()
  }
  assert.equal(wire,route.wire,'vessel explain did not match JS response sizes')
  const body=await (await server.get('/story')).text()
  assert.match(body,/<title>Article<\/title>.*<\/head>/)
  assert.match(body,/<main><h1>Reading room<\/h1><article><h2>ARTICLE_SHELL/)
  assert.match(body,/<p>ARTICLE_DATA<\/p>/)
  assert.doesNotMatch(body,/NOT_A_WIDGET_PROP|Rain <\/script>/)
  const state=JSON.parse(body.match(/id="__bless" type="application\/json">([^<]+)<\/script>/)[1])
  assert.deepEqual(state,{islands:[[['start',3],['note']],[['title',title]],[['start',4]]]})
  const invalid=await server.get('/story',{method:'POST',body:new URLSearchParams({query:''}),headers:{origin:server.url}})
  assert.equal(invalid.status,422)
  assert.match(await invalid.text(),/<p role="alert">Enter a word.<\/p>/)
  if (!chrome) return
  const tab=await chrome.newPage()
  tab.setDefaultTimeout(6000)
  const errors=watchErrors(tab), scripts=new Set()
  tab.on('request',r=>{if (r.resourceType()==='script') scripts.add(new URL(r.url()).pathname)})
  const {promise, resolve}=Promise.withResolvers()
  try {
    await tab.route('**/*.js',async request=>{await promise;await request.continue()})
    await tab.goto(url,{waitUntil:'commit'})
    const controls=tab.locator('[data-vessel-root] > button')
    await tab.locator('form').waitFor()
    const ids=await controls.evaluateAll(items=>{
      window.controls=items
      window.heading=document.querySelector('h2')
      return items.map(b=>b.id)
    })
    assert.equal(new Set(ids).size,3)
    assert.deepEqual(await controls.allTextContents(),['Likes 3','Save','Likes 4'])
    assert.equal(await controls.first().getAttribute('data-ready'),'false')
    assert(await controls.nth(1).isDisabled())
    assert(await tab.locator('form button').isEnabled())
    assert.equal(await controls.nth(1).getAttribute('title'),title)
    assert.equal(await controls.nth(1).evaluate(b=>getComputedStyle(b).color),'rgb(27, 39, 61)')
    await controls.first().focus()
    resolve()
    await tab.locator('html[data-bless-ready="true"]').waitFor()
    await tab.locator('article > section > button[data-ready="true"]').waitFor()
    await tab.locator('article > aside > button:enabled').waitFor()
    assert(await controls.first().evaluate(b=>b===document.activeElement))
    assert.deepEqual(scripts,new Set(route.js))
    for (const index of [0,2,1,0]) await controls.nth(index).click()
    assert.deepEqual(await controls.allTextContents(),['Likes 5','Saved','Likes 5'])
    assert.equal(await controls.first().getAttribute('data-note'),'set')
    assert.equal(await controls.last().getAttribute('data-note'),'absent')
    assert.deepEqual(await controls.evaluateAll(items=>items.map(b=>b.id)),ids)
    assert(await controls.evaluateAll(items=>items.every((b,i)=>b===window.controls[i]) && document.querySelector('h2')===window.heading))
    if (mixed) {
      await tab.goto(server.url+'/start')
      await tab.locator('html[data-bless-ready="true"]').waitFor()
      await tab.evaluate(()=>window.incoming=true)
      await tab.getByText('Story').click()
      await tab.waitForURL(url)
      assert(await tab.evaluate(()=>window.incoming))
      assert.equal(await controls.count(),0)
      assert(await tab.locator('article > aside > button').isEnabled())
      assert.equal(await tab.locator('article > section > button').getAttribute('data-ready'),'true')
      await tab.locator('article > section > button').click()
      assert.equal(await tab.locator('article > section > button').innerText(),'Likes 4')
      await tab.goBack()
      await tab.getByText('Story').waitFor()
      assert(await tab.evaluate(()=>window.incoming))
    }
    assert.deepEqual(errors,[])
  } finally {resolve();await tab.close()}
}
