// Production wire and browser coverage for React's actual Suspense protocol.
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { command, eventually, json, root, serve, text } from './support.mjs'
import { testSDK } from './test-sdk.mjs'
import { inspectTrace } from '../packages/blessjs/src/trace.mjs'

const dir = mkdtempSync(join(root,'.work/page-stream-'))
const app = join(dir,'library')
const env = { ...process.env, VESSEL_RUNTIME_CACHE:join(dir,'cache'), npm_config_offline:'true' }
const output = join(app,'.vessel/build')
const privateError = 'PRIVATE_RENDER_EXCEPTION'
let browser

function prepare() {
  mkdirSync(join(app,'app/about'), {recursive:true})
  const bin = testSDK(app)
  copyFileSync(join(root,'tests/fixture/tsconfig.json'),join(app,'tsconfig.json'))
  const put = (file, source) => writeFileSync(join(app, 'app',file),source)
  mkdirSync(join(app,'app/list'))
  const guide = text(join(app,'node_modules/vessel-react/README.md'))
  put('list/page.tsx',guide.split('## Stream slower data with Suspense')[1].split('```tsx\n')[1].split('```')[0])
  put('layout.tsx',`
    import type {ReactNode} from 'react'
    import './page.css'
    export default function Layout({children}:{children:ReactNode}) {
      return <article>{children}</article>
    }
  `)
  put('page.css','h1{color:rgb(128, 42, 20)}')
  put('error.tsx','export default function ErrorPage(){return <main>Unable to open this shelf</main>}')
  put('about/page.tsx',`
    import {Link} from 'vessel-react'
    export default function About() { return <Link href="/?case=back">Library</Link> }
  `)
  put('page.tsx',`
    import { Suspense, use, useId, useState } from 'react'
    import { Link, type LoadContext, type PageProps } from 'vessel-react'
    export const stream = true
    export function load({request,headers,nonce}:LoadContext) {
      headers.set('X-Library','shelf')
      headers.set('Vary','Accept-Language')
      if (nonce) headers.set('Content-Security-Policy', "script-src 'self' 'nonce-" + nonce + "'")
      const name = new URL(request.url).searchParams.get('case')
      const book = new Promise<string>((resolve,reject) => {
        const timer = setTimeout(() => name === 'late' ? reject(Error('${privateError}')) : resolve('Moonrise'), 520)
        request.signal.addEventListener('abort', () => {
          clearTimeout(timer)
          reject(request.signal.reason)
        }, {once:true})
      })
      return { name, title:'Café 🌊', book, value:Promise.resolve('</script><b id="unsafe">Hi</b>') }
    }
    function Book({book}:{book:Promise<string>}) {
      const id = useId()
      const [n,set] = useState(0)
      const title = use(book)
      return <section><label htmlFor={id}>Search</label><input id={id}/>
        <button onClick={()=>set(n+1)}>{title} {n}</button></section>
    }
    export default function Page({data}:PageProps<typeof load>) {
      const id = useId()
      if (data.name === 'early') throw Error('${privateError}')
      return <main><title>{data.title}</title><meta name="description" content="Vessel books"/>
        <h1 id={id}>{data.title}</h1><Link href="/about">About</Link>
        <Suspense fallback={<p>Opening the book</p>}><Book book={data.book} /></Suspense>
      </main>
    }
  `)
  return bin
}

async function wire(server, id) {
  const guide = await (await server.get('/list')).text()
  assert.match(guide,/Reading list/)
  assert.match(guide,/Finding a book/)
  assert.match(guide,/Moonrise/)
  const route = '/?case=stream'
  const res = await server.get(route)
  assert.equal(res.status,200)
  assert.equal(res.headers.get('x-library'),'shelf')
  assert.match(res.headers.get('vary'),/Accept-Language/)
  assert.match(res.headers.get('vary'),/Accept\b/)
  assert.match(res.headers.get('cache-control'),/private, no-store/)
  assert.equal(res.headers.get('content-length'),null)
  const nonce = res.headers.get('content-security-policy').match(/'nonce-([^']+)'/)[1]
  const reader = res.body.getReader()
  let head = ''
  while (!head.includes('Opening the book')) {
    const part = await reader.read()
    assert.ok(!part.done,head.slice(0,800))
    head += Buffer.from(part.value).toString()
  }
  assert.match(head,/<head>.*<title>Café 🌊<\/title>.*<meta name="description".*<\/head>/)
  assert.match(head,/stylesheet/)
  assert.doesNotMatch(head,/Moonrise|__bless|<b id="unsafe">/)
  const first = performance.now()
  let tail = ''
  while (true) {
    const part = await reader.read()
    if (part.done) break
    tail += Buffer.from(part.value).toString()
  }
  assert.ok(performance.now() - first > 180,'the response was buffered')
  assert.match(tail,/Moonrise/)
  assert.match(tail,/<\/body><\/html>$/)
  assert.doesNotMatch(tail,/<b id="unsafe">/)
  for (const script of (head+tail).matchAll(/<script\b[^>]*>/g))
    assert.ok(script[0].includes('nonce="'+nonce+'"'),script[0])
  const state = JSON.parse(tail.match(/id="__bless"[^>]*>([^<]+)<\/script>/)[1])
  assert.deepEqual(state.deferred,['book','value'])
  assert.equal(state.data.book,'Moonrise')
  assert.equal(state.data.value,'</script><b id="unsafe">Hi</b>')
  if (id) {
    const reply = await eventually(() => inspectTrace(output,id,route)?.reply)
    assert.equal(reply.streamed,true)
    assert.equal(reply.bodyBytes,Buffer.byteLength(head+tail))
  }
  const again = await server.get(route, {method:'HEAD'})
  assert.equal(again.status,200)
  assert.equal(await again.text(),'')
  assert.ok(!again.headers.get('content-security-policy').includes(nonce))
  const data = await server.get(route, {headers:{Accept:'application/vnd.vessel+json'}})
  assert.deepEqual((await data.json()).data,state.data)
  const early = await server.get('/?case=early')
  assert.equal(early.status,500)
  const message = await early.text()
  assert.match(message,/Unable to open this shelf/)
  assert.ok(!message.includes(privateError))
  const late = await server.get('/?case=late')
  assert.equal(late.status,200)
  let received = ''
  await assert.rejects(async () => {
    for await (const bytes of late.body) received += Buffer.from(bytes).toString()
  })
  assert.match(received,/Opening the book/)
  assert.ok(!received.includes(privateError))
  if (id) await eventually(() => inspectTrace(output,id,'/?case=late')?.interrupted)
  const cancelled = await server.get('/?case=cancel')
  await cancelled.body.cancel()
  if (id) await eventually(() => inspectTrace(output,id,'/?case=cancel')?.interrupted)
  assert.equal((await server.get('/about')).status,200)
  assert.ok(!server.logs().includes(privateError))
}

async function interactive(server) {
  const tab = await browser.newPage()
  tab.setDefaultTimeout(7500)
  const errors = []
  tab.on('pageerror', error => errors.push(error.message))
  tab.on('console', msg => {
    if (['warning','error'].includes(msg.type()) && !/Failed to load resource/.test(msg.text())) errors.push(msg.text())
  })
  try {
    await tab.goto(server.url+'/?case=browser',{waitUntil:'commit'})
    await tab.getByText('Opening the book').waitFor()
    const initial = await tab.locator('h1').getAttribute('id')
    await tab.locator('html[data-bless-ready="true"]').waitFor()
    await tab.getByRole('button',{name:'Moonrise 0'}).click()
    await tab.getByRole('button',{name:'Moonrise 1'}).waitFor()
    assert.equal(await tab.locator('h1').getAttribute('id'),initial)
    assert.equal(await tab.title(),'Café 🌊')
    assert.equal(await tab.locator('#unsafe').count(),0)
    assert.equal(await tab.locator('h1').evaluate(el=>getComputedStyle(el).color),'rgb(128, 42, 20)')
    await tab.getByLabel('Search').fill('coffee')
    await tab.getByRole('link',{name:'About'}).click()
    await tab.getByRole('link',{name:'Library'}).click()
    await tab.getByRole('button',{name:'Moonrise 0'}).waitFor()
    assert.deepEqual(errors,[])
  } finally { await tab.close() }
}

try {
  const bin = prepare()
  command(app,['build'],env,bin)
  const {id,routes} = json(join(output,'manifest.json'))
  const home = routes.find(r=>r.pattern === '/' && !r.special)
  assert.equal(home.stream,true)
  assert.equal(home.delivery.mode,'full')
  assert.throws(() => command(app,['build','--standalone','--offline'],env,bin), /Streaming HTML in app\/(?:list\/)?page.tsx/)
  assert.throws(() => command(app,['export'],env,bin), /streaming HTML/)
  if (process.argv.includes('--browser'))
    browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {channel:'chrome'})
  for (const engine of ['blood','node']) for (const mode of ['start','dev']) {
    const server = await serve(app, { engine,mode,bin,env })
    try {
      await wire(server, mode === 'start' ? id : undefined)
      if (browser) await interactive(server)
      console.log(engine,mode,'verified early HTML, Suspense, cache policy, nonce, errors, cancellation' + (browser ? ' and hydration' : ''))
    } catch (error) { console.error(server.logs()); throw error }
    finally { await server.stop() }
  }
} finally {
  await browser?.close()
  rmSync(dir,{recursive:true,force:true})
}
