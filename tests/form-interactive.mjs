import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { root, text } from './support.mjs'
import { draftPage, checkPrivateFields } from './form-access.mjs'

const marker = 'VESSEL_WRITE_PRIVATE_42'
const route = '/studio/blue?from=shelf'

export function interactiveForms(app, sdk) {
  function put(file,body) {
    const path = join(app,file)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,body.replaceAll("'blessjs'", "'"+sdk+"'"))
  }
  mkdirSync(join(app,'public'),{recursive:true})
  copyFileSync(join(root,'examples/docs/public/favicon.ico'),join(app,'public/favicon.ico'))
  put('lib/notes.server.ts',`
    import { DatabaseSync } from 'node:sqlite'
    function open() {
      const db = new DatabaseSync(process.env.SHELF_DB!, {timeout:1500})
      db.exec("CREATE TABLE IF NOT EXISTS changes (slug TEXT, title TEXT, author TEXT)")
      return db
    }
    export function write(slug:string,title:string) {
      const db=open()
      try { db.prepare("INSERT INTO changes VALUES (?,?,?)").run(slug,title,'${marker}') }
      finally { db.close() }
    }
    export function titles(slug:string) {
      const db=open()
      try { return db.prepare("SELECT title FROM changes WHERE slug=? ORDER BY rowid").all(slug).map(r=>String(r.title)) }
      finally { db.close() }
    }
  `)
  put('app/studio/layout.tsx',`
    import {useState,type ReactNode} from 'react'
    export default function Frame({children}: {children:ReactNode}) {
      const [view, change] = useState('Grid')
      return <div><button id="view" onClick={()=>change('List')}>{view}</button>{children}</div>
    }`)
  put('app/studio/[slug]/page.tsx',`
    import { useState } from 'react'
    import { Link, type ActionContext, type LoadContext, type PageProps } from 'blessjs'
    import { titles, write } from '../../../lib/notes.server'
    export function load({params, request}:LoadContext<'slug'>) {
      return {slug: params.slug, method: request.method, notes: titles(params.slug),
        member: request.headers.get('cookie')?.includes('demo=member') ?? false}
    }
    export async function action({params,formData,request,headers}:ActionContext<'slug'>) {
      if (request.method !== 'POST') throw Error('wrong method')
      if (formData.get('intent')==='inspect') return {
        error:formData.get('title')+' / '+formData.getAll('tag').join(','),
        hint:await request.text()
      }
      headers.set('CDN-Cache-Control','public')
      headers.set('Vercel-CDN-Cache-Control','public')
      if (formData.get('intent')==='go') return new Response(null, {status:303,headers:{location:'/studio/end?ok=1'}})
      if (formData.get('intent')==='private') throw new Response('${marker}',{status:401})
      if (formData.get('intent')==='fail') throw Error('${marker}')
      const title = formData.get('title')?.trim()
      if(!title) return {error:'Please enter a title', hint:formData.get('hint') ?? ''}
      if (formData.get('intent')!=='write') return {error:'Wrong submitter',hint:''}
      const tags = formData.getAll('tag')
      if (tags.join('/')!=='a/b') return {error:'Expected repeated fields',hint:''}
      await new Promise(resolve=>setTimeout(resolve,120))
      write(params.slug,title)
      headers.append('Set-Cookie','demo=member; Path=/; HttpOnly')
      headers.append('Set-Cookie','view=grid; Path=/; HttpOnly')
    }
    export default function Studio({data,actionData,pending}: PageProps<typeof load, typeof action>) {
      const [count, set] = useState(0)
      return <main>
        <h1>{data.slug}</h1><span id="method">{data.method}</span>
        <b id="member">{data.member?'yes':'no'}</b>
        <button id="counter" onClick={()=>set(count+1)}>Stars {count}</button>
        <form method="post" id="notes">
          <input aria-label="title" name="title"/>
          <input type="hidden" name="tag" value="a"/>
          <input type="hidden" name="tag" value="b"/>
          <input type="hidden" name="hint" value={'<script>should stay text</script>'}/>
          <button id="add" name="intent" value="write">{pending?'Adding':'Add'}</button>
          <button id="go" name="intent" value="go">Finish</button>
          <button id="native" formMethod="get" name="read" value="true">Read</button>
          {actionData && <p role="alert">{actionData.error} {actionData.hint}</p>}
        </form>
        <input type="hidden" form="notes" name="setAttribute" value="named"/>
        <input type="hidden" form="notes" name="removeAttribute" value="named"/>
        <ol>{data.notes.map((title,i)=><li key={i}>{title}</li>)}</ol>
        <Link href="/">Shelf</Link>
      </main>
    }`)
  // Deliberately mutate the render input. The two siblings, the loader's
  // original object, other responses and the hydration bytes must not alias.
  put('app/isolation/page.tsx',`
    import type {PageProps} from 'blessjs'
    const original={n:1}
    export const cache = { seconds:60 } as const
    export async function load() {
      await new Promise(resolve=>setTimeout(resolve,20))
      return {left:original,right:original}
    }
    export default function Isolation({data}:PageProps<typeof load>){
      const prior=data.left.n++
      return <h1>{[prior,data.left.n,data.right.n].join('/')}</h1>
    }`)
  put('app/total/page.tsx',`
    import {titles} from '../../lib/notes.server'
    import type {PageProps} from 'blessjs'
    export const cache = { seconds:60 } as const
    export function load() { return {count:titles('blue').length, label:'Shelf '.repeat(300)} }
    export default function Total({data}:PageProps<typeof load>){return <h1>{data.count}</h1>}`)
  put('app/drafts/[owner]/page.tsx',draftPage)
  put('app/start/page.tsx',`
    import {Link} from 'blessjs'
    export default function Start(){return <><Link href="${route}">Studio</Link><Link href="/story">Story</Link><Link href="/drafts/blue">My draft</Link></>}`)
}

export function checkBoundary(work, manifest) {
  const page = manifest.routes.find(r=>r.pattern==='/studio/[slug]')
  assert(page.loader && page.browser.action && page.js.length)
  assert.deepEqual(manifest.routes.find(r=>r.pattern==='/').js,[])
  assert.deepEqual(manifest.routes.find(r=>r.pattern==='/drafts/[owner]').js,[])
  for (const entry of manifest.assets.filter(a=>a.path.endsWith('.js'))) {
    const source=text(join(work,entry.file))
    checkPrivateFields(source)
    assert.doesNotMatch(source,new RegExp(marker+'|notes\\.server|INSERT INTO changes|node:sqlite|Wrong submitter'))
  }
}

export async function checkPosts(server, packed, cache=true) {
  const accept = packed ? 'application/vnd.vessel+json' : 'application/vnd.bless+json'
  const post=(intent,title,path=route,extra={})=>server.get(path,{method:'POST',redirect:'manual',
    headers:{origin:server.url,...extra},body:new URLSearchParams([['intent',intent],['title',title],['tag','a'],['tag','b']])})
  if (cache) {
    const read=async headers=>{
      const response=await server.get('/isolation',{headers})
      const body=await response.text()
      assert.equal(response.status,200)
      assert.match(body,/<h1>1\/2\/1<\/h1>/)
      const state=JSON.parse(body.match(/<script id="__bless" type="application\/json">([^<]*)<\/script>/)[1])
      assert.deepEqual(state.data,{left:{n:1},right:{n:1}})
      return response.headers.get('x-bless-cache')
    }
    const shared=await Promise.all(Array.from({length:8},()=>read({})))
    assert.equal(shared.filter(v=>v==='miss').length,1)
    assert(shared.every(v=>['miss','hit','coalesced'].includes(v)))
    assert.equal(await read({cookie:'owner=a'}),'bypass')
    assert.equal(await read({cookie:'owner=b'}),'bypass')
    assert.equal(await read({}),'hit')
  }
  const denied = await post('write','wrong','/total')
  assert.equal(denied.status,405)
  assert(!denied.headers.get('allow').includes('POST'))
  const invalid = await post('write','','/studio/blue',{accept})
  assert.equal(invalid.status,422)
  assert.match(invalid.headers.get('cache-control'),/no-store/)
  const state = await invalid.json()
  assert.equal(state.actionData.error,'Please enter a title')
  assert.equal(state.data.method,'GET')
  assert.equal(state.data.slug,'blue')
  assert.deepEqual(state.data.notes,[])
  const inspected = await post('inspect','Blue + 雪','/studio/blue',{accept})
  assert.equal(inspected.status,422)
  assert.deepEqual((await inspected.json()).actionData,{
    error:'Blue + 雪 / a,b',
    hint:'intent=inspect&title=Blue+%2B+%E9%9B%AA&tag=a&tag=b'
  })
  for (const [intent,status] of [['private',401],['fail',500]]) {
    const response=await post(intent,'test')
    assert.equal(response.status,status)
    assert(!(await response.text()).includes(marker))
  }
  const total = async (count,hit) => {
    const response = await server.get('/total')
    assert.match(await response.text(),new RegExp('<h1>'+count+'</h1>'))
    if (cache) assert.equal(response.headers.get('x-bless-cache'),hit)
    // The action must retire the compressed JSON along with the loader data.
    const nav = await server.get('/total',{headers:{accept,'accept-encoding':'gzip'}})
    assert.equal(nav.status,200)
    assert.deepEqual((await nav.json()).data,{count,label:'Shelf '.repeat(300)})
    if (cache) assert.equal(nav.headers.get('x-bless-cache'),'hit')
    if (['node','blood'].includes(nav.headers.get('x-bless-engine')))
      assert.equal(nav.headers.get('content-encoding'),'gzip')
  }
  await total(0,'miss')
  await total(0,'hit')
  const saved = await post('write','A+B & C')
  for (const response of [invalid,saved]) {
    assert.equal(response.headers.get('cache-control'),'private, no-store')
    assert.equal(response.headers.get('cdn-cache-control'),null)
    assert.equal(response.headers.get('vercel-cdn-cache-control'),null)
  }
  assert.equal(saved.status,303)
  assert.equal(saved.headers.get('location'),route)
  assert.equal(saved.headers.getSetCookie().length,2)
  await total(1,'miss')
  const fresh=await server.get(route,{headers:{accept}})
  assert.deepEqual((await fresh.json()).data.notes,['A+B & C'])
}

export async function checkInteractive(server,chrome) {
  const tab=await chrome.newPage()
  const errors=[],posts=[]
  tab.setDefaultTimeout(7000)
  tab.on('pageerror',e=>errors.push(e.message))
  tab.on('console',e=>{if (e.type()==='error' && !e.text().includes('422')) errors.push(e.text()+' '+e.location().url)})
  tab.on('request',q=>{if (q.method()==='POST') posts.push(q.url())})
  try {
    await tab.goto(server.url+'/start')
    await tab.locator('html[data-bless-ready="true"]').waitFor()
    await tab.evaluate(()=>window.testDoc='first')
    await tab.getByText('Studio').click()
    await tab.waitForURL(server.url+route)
    await tab.locator('#view').click()
    await tab.locator('#counter').click()
    assert(await tab.locator('form').evaluate(f=>f.setAttribute instanceof HTMLInputElement))
    await tab.locator('#add').click()
    await tab.getByRole('alert').waitFor()
    assert.equal(await tab.getByRole('alert').innerText(),'Please enter a title <script>should stay text</script>')
    assert.equal(await tab.locator('#method').innerText(),'GET')
    assert.equal(await tab.locator('#counter').innerText(),'Stars 1')
    assert.equal(await tab.evaluate(()=>window.testDoc),'first')
    await tab.getByLabel('title').fill('Second record')
    await tab.locator('#add').evaluate(button=>{
      // A form-associated control shadows the method even when it lives
      // outside the React tree. Scope it to submission because the browser
      // driver's own visibility checks call element.getAttribute().
      const field=document.createElement('input')
      field.type='hidden'
      field.name='getAttribute'
      field.setAttribute('form','notes')
      document.body.append(field)
      try {
        if (button.form.getAttribute!==field) throw Error('Expected a named control')
        button.click()
        button.click()
      } finally {field.remove()}
    })
    await tab.locator('form[aria-busy="true"] #add').waitFor()
    assert.equal(await tab.locator('#add').innerText(),'Adding')
    await tab.getByText('Second record',{exact:true}).waitFor()
    assert.equal(await tab.locator('li').count(),2)
    assert.equal(await tab.getByRole('alert').count(),0)
    assert.equal(await tab.locator('#member').textContent(),'yes')
    assert.equal(await tab.locator('form').evaluate(f=>Element.prototype.getAttribute.call(f,'aria-busy')),null)
    assert.equal(await tab.locator('#counter').innerText(),'Stars 1')
    assert.equal(await tab.locator('#view').innerText(),'List')
    assert.equal(await tab.evaluate(()=>window.testDoc),'first')
    assert.equal(posts.length,2)
    await tab.locator('#go').click()
    await tab.waitForURL(server.url+'/studio/end?ok=1')
    assert.equal(await tab.locator('h1').innerText(),'end')
    assert.equal(await tab.locator('#counter').innerText(),'Stars 0')
    assert.equal(await tab.locator('#view').innerText(),'List')
    assert.equal(await tab.evaluate(()=>window.testDoc),'first')
    assert.equal(posts.length,3)
    await tab.goBack()
    await tab.getByText('Second record',{exact:true}).waitFor()
    assert.equal(posts.length,3)
    await tab.locator('#native').click()
    await tab.waitForURL(/read=true/)
    assert.equal(await tab.evaluate(()=>window.testDoc),undefined)
    assert.equal(posts.length,3)
    assert.deepEqual(errors,[])
  } finally { await tab.close() }
}
