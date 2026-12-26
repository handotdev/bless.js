// Run with node tests/routing-browser.mjs using the same Chrome as the other browser checks.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { chromium } from 'playwright'
import { command, json, root, serve, text, watchErrors } from './support.mjs'

function fixture(dir) {
  function put(file, body) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), body)
  }
  put('tsconfig.json', text(join(root, 'tests/fixture/tsconfig.json')))
  put('vessel.config.json', JSON.stringify({
    redirects: [{ source: '/old/[...path]', destination: '/docs/[...path]#intro' }]
  }))
  put('app/layout.tsx', `
    import { Link } from 'blessjs'
    import './base.css'
    export default function Layout({children}: {children: React.ReactNode}) {
      return <main><nav>
        <Link href="/">Home</Link>
        <Link href="/docs/caf%C3%A9/start">Guide</Link>
        <Link href="/missing">Missing</Link>
        <Link href="/docs/broken">Broken</Link>
        <Link href="/old/new/path?q=1">Old guide</Link>
      </nav>{children}</main>
    }
  `)
  put('app/base.css', 'h1 { color: rgb(16, 16, 16) } main { min-height: 3000px }')
  put('app/page.tsx', `
    import { useState } from 'react'
    export default function Home() {
      const [failed, setFailed] = useState(false)
      if (failed) throw Error('expected client render failure')
      return <><h1>Welcome</h1><button onClick={() => setFailed(true)}>Crash</button></>
    }
  `)
  put('app/docs/[...parts]/page.tsx', `
    import type { LoadContext, PageProps } from 'blessjs'
    import './guide.css'
    export function generateStaticParams() { return [{ parts: ['café', 'start'] }] }
    export function load({params}: LoadContext<never, 'parts'>) {
      if (params.parts[0] === 'broken') throw Error('private loader error')
      return params.parts.join(' / ')
    }
    export default function Guide({data}: PageProps<typeof load>) { return <h1 id="intro">{data}</h1> }
  `)
  put('app/docs/[...parts]/guide.css', 'h1 { color: rgb(90, 10, 30) }')
  for (const [name, heading] of [['404','Custom missing'], ['error','Custom failure']]) {
    put('app/' + name + '.tsx', `
      import type { ErrorPageProps } from 'blessjs'
      export default function Status({data}: ErrorPageProps) { return <h1>${heading} {data.status}</h1> }
    `)
  }
}

const ready = page => page.locator('html[data-bless-ready="true"]').waitFor()
const click = (page, name) => page.getByRole('link', { name, exact: true }).click()
const heading = (page, name) => page.getByRole('heading', { name, exact: true }).waitFor()

async function checkServer(browser, dir) {
  const server = await serve(dir, { engine: 'node' })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(7000)
    const errors = watchErrors(page)
    const documents = []
    page.on('request', req => { if (req.resourceType() === 'document') documents.push(req.url()) })
    await page.goto(server.url)
    await ready(page)
    async function visit(link, path, title, status) {
      const [response] = await Promise.all([
        page.waitForResponse(res => res.url() === server.url + path && res.request().resourceType() === 'fetch'),
        click(page, link)
      ])
      assert.equal(response.status(), status)
      assert.doesNotMatch(await response.text(), /private loader error/)
      await heading(page, title)
      assert.equal(page.url(), server.url + path)
    }
    // The loader fails before the predicted Guide script finishes. The
    // server's error page must render without waiting for that script.
    const { routes, assets, index } = json(join(dir, '.bless/build/manifest.json'))
    const guide = routes.find(route => route.pattern === '/docs/[...parts]')
    const map = json(join(dir, '.bless/build', assets.find(a => a.path === index).file))
    assert.equal(map.find(item => item.pattern === '/').css, undefined, 'omit common layout styles')
    const css = guide.browser.css.at(-1)
    assert.deepEqual(map.find(item => item.pattern === guide.pattern).css, [css])
    const color = () => page.locator('h1').evaluate(el => getComputedStyle(el).color)
    const script = server.url + guide.browser.modules.at(-1)
    const gate = Promise.withResolvers()
    await page.route(script, async route => {
      await gate.promise
      await route.continue()
    }, { times: 1 })
    try {
      await Promise.all([
        page.waitForRequest(script),
        visit('Broken', '/docs/broken', 'Custom failure 500', 500)
      ])
    } finally { gate.resolve() }
    assert.equal(await color(), 'rgb(16, 16, 16)', 'a failed route cannot activate predicted styles')
    await page.goBack()
    await heading(page, 'Welcome')
    const target = '/docs/caf%C3%A9/start'
    const hold = Promise.withResolvers()
    let requests = 0
    page.on('request', request => { if (request.url() === server.url + css) requests++ })
    await page.route(server.url + target, async route => {
      await hold.promise
      await route.continue()
    }, { times: 1 })
    await page.getByRole('link', { name: 'Guide', exact: true }).hover()
    assert.equal(requests, 0)
    const incoming = page.waitForResponse(server.url + target)
    try {
      await Promise.all([page.waitForRequest(server.url + css), click(page, 'Guide')])
      await page.waitForFunction(href => [...document.querySelectorAll('link[data-bless-css]')]
        .some(link => link.getAttribute('href') === href && link.sheet), css)
      assert.equal(await color(), 'rgb(16, 16, 16)', 'downloaded styles cannot change the current page')
      await page.emulateMedia({ media: 'print' })
      assert.equal(await color(), 'rgb(16, 16, 16)')
      await page.emulateMedia({ media: 'screen' })
    } finally { hold.resolve() }
    assert.equal((await incoming).status(), 200)
    await heading(page, 'café / start')
    assert.equal(await color(), 'rgb(90, 10, 30)')
    assert.equal(requests, 1)
    await visit('Missing', '/missing', 'Custom missing 404', 404)
    await visit('Broken', '/docs/broken', 'Custom failure 500', 500)
    await page.goBack()
    await heading(page, 'Custom missing 404')
    await page.goBack()
    await heading(page, 'café / start')
    await page.goBack()
    await heading(page, 'Welcome')
    assert.deepEqual(errors, [])
    await page.getByRole('button', { name: 'Crash' }).click()
    await heading(page, 'Custom failure 500')
    await click(page, 'Home')
    await heading(page, 'Welcome')
    assert.deepEqual(documents, [server.url + '/'])
    await click(page, 'Old guide')
    await heading(page, 'new / path')
    await ready(page)
    assert.equal(page.url(), server.url + '/docs/new/path?q=1#intro')
    assert.deepEqual(errors.filter(message => !message.includes('expected client render failure')), [])
    await page.close()
  } finally { await server.stop() }
}

async function checkScroll(browser, dir) {
  const server = await serve(dir, { engine: 'node' })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(7000)
    const scrolled = y => page.waitForFunction(y => scrollY === y, y)
    await page.goto(server.url)
    await ready(page)
    await page.evaluate(() => scrollTo(0, 900))
    await page.reload()
    await ready(page)
    await scrolled(900)
    // The position of an earlier page also survives a refresh of the current one.
    await page.getByRole('link', { name: 'Guide', exact: true }).evaluate(link => link.click())
    await heading(page, 'café / start')
    await scrolled(0)
    await page.reload()
    await ready(page)
    await page.goBack()
    await heading(page, 'Welcome')
    await scrolled(900)
    await page.goto('data:text/html,<h1>Another site</h1>')
    await page.goBack()
    await ready(page)
    await scrolled(900)
    // Scrolling before the browser script runs takes priority.
    const gate = Promise.withResolvers()
    await page.route('**/*.js', async route => {
      await gate.promise
      await route.continue()
    })
    await page.reload({ waitUntil: 'commit' })
    await heading(page, 'Welcome')
    await page.evaluate(() => scrollTo(0, 1500))
    gate.resolve()
    await ready(page)
    await scrolled(1500)
    await page.unroute('**/*.js')
    // A new visit in the same tab starts at the top.
    await page.goto(server.url + '/docs/caf%C3%A9/start')
    await ready(page)
    await scrolled(0)
    await page.close()
  } finally { await server.stop() }
}

async function checkStatic(browser, dist) {
  // Serve exported bytes only. There is no JSON navigation endpoint.
  const files = new Set(readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name)))
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    let file = join(dist, path)
    if (!files.has(file)) file = join(file, 'index.html')
    if (!files.has(file)) return res.writeHead(404).end()
    res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' :
      file.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8')
    res.end(readFileSync(file))
  })
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const origin = 'http://127.0.0.1:' + server.address().port
    const page = await browser.newPage()
    page.setDefaultTimeout(7000)
    const errors = watchErrors(page)
    const requests = []
    page.on('request', req => {
      if (['document','fetch'].includes(req.resourceType())) requests.push([req.resourceType(), req.url()])
    })
    await page.goto(origin)
    await ready(page)
    await click(page, 'Guide')
    await heading(page, 'café / start')
    await ready(page)
    await click(page, 'Home')
    await heading(page, 'Welcome')
    await ready(page)
    assert.deepEqual(requests, ['/', '/docs/caf%C3%A9/start', '/'].map(path => ['document', origin + path]))
    assert.deepEqual(errors, [])
    await page.close()
  } finally { server.closeAllConnections(); server.close() }
}

mkdirSync(join(root, '.work'), { recursive: true })
const dir = mkdtempSync(join(root, '.work/routing-browser-'))
let browser
try {
  fixture(dir)
  command(dir, ['export'])
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' })
  await checkServer(browser, dir)
  await checkScroll(browser, dir)
  await checkStatic(browser, join(dir, 'dist'))
  console.log('Verified server navigation, custom error recovery, redirects, scroll restoration and hydrated static links')
} finally {
  await browser?.close()
  rmSync(dir, { recursive: true, force: true })
}
