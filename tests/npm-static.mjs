import assert from 'node:assert/strict'
import { mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { command, explain, json, serve, text, watchErrors } from './support.mjs'
import { launch } from '../standalone/tests/service.mjs'

function put(app, file, source) {
  const path = join(app, 'app', file)
  mkdirSync(dirname(path), {recursive:true})
  writeFileSync(path, source)
}
const hello = 'export default function Page() { return <h1>Hello</h1> }'

export function addViews(app) {
  put(app, 'plain/page.tsx', hello)
  put(app, 'info/layout.tsx', `import type { ReactNode } from 'react'
    export default function Layout({children}: {children: ReactNode}) {
      return <article>{children}</article>
    }`)
  put(app, 'info/page.tsx', `import './style.css'
    export default () => <><title>About Vessel</title><h1 className="brand">About</h1><a href="/counter">Open counter</a></>`)
  put(app, 'info/style.css', '.brand {color: rgb(18, 52, 86)}')
  put(app, 'counter/layout.tsx', `import { useState, type ReactNode } from 'react'
    import { Link } from 'vessel-react'
    export default function Layout({children}: {children: ReactNode}) {
      const [count,set] = useState(0)
      return <main><button onClick={() => set(count+1)}>Count {count}</button>
        <Link href="/info">Details</Link>{children}</main>
    }`)
  put(app, 'counter/page.tsx', hello)
  put(app, 'opt-in/page.tsx', '"use client";\nexport const prerender = true\n' + hello)
}

function noScripts(html) {
  assert.doesNotMatch(html, /<script|modulepreload|__bless|\.js["?]/i)
  assert.match(html, /^<!doctype html>/i)
}

export async function checkViews(server, dev = false) {
  for (const path of ['/plain','/info','/counter','/opt-in','/hello/Emi']) {
    const response = await server.get(path)
    assert.equal(response.status, 200, path)
    const html = await response.text()
    if (dev || !['/plain','/info'].includes(path)) {
      assert.match(html, /<script id="__bless"/, path)
      assert.match(html, /type="module"/, path)
    } else noScripts(html)
    if (path === '/info') {
      assert.match(html, /<title>About Vessel<\/title>.*<\/head>/)
      assert.match(html, /<article><h1 class="brand">About/)
      assert.match(html, /rel="stylesheet"/)
    }
  }
  if (dev || !process.argv.includes('--browser')) return
  const { chromium } = await import('playwright')
  const browser = await chromium.launch(process.env.CHROME ? { executablePath:process.env.CHROME } : {channel:'chrome'})
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    const errors = watchErrors(page)
    const scripts = []
    page.on('request', req => { if (req.resourceType() === 'script') scripts.push(req.url()) })
    await page.goto(server.url + '/plain')
    assert.equal(await page.textContent('h1'), 'Hello')
    await page.goto(server.url + '/info')
    const color = () => page.locator('article h1').evaluate(x=>getComputedStyle(x).color)
    assert.equal(await color(), 'rgb(18, 52, 86)')
    assert.equal(await page.title(), 'About Vessel')
    assert.deepEqual(scripts, [])
    await page.getByText('Open counter').click()
    await page.locator('html[data-bless-ready="true"]').waitFor()
    await page.getByRole('button').click()
    await page.getByText('Count 1').waitFor()
    assert(scripts.length > 0)
    // Inbound client navigation still resolves the HTML-only page's modules.
    await page.evaluate(() => { window.testNavigation = 'same document' })
    await page.getByText('Details').click()
    await page.waitForURL('**/info')
    await page.locator('article h1').waitFor()
    assert.equal(await color(), 'rgb(18, 52, 86)')
    assert.equal(await page.evaluate(()=>window.testNavigation), 'same document')
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}

export async function checkAllStatic({ app, bin, env, cache, run }) {
  const directory = join(app, '.vessel/build')
  assert.match(command(app, ['explain','/plain'], env, bin), /HTML only · 0 B JS/)
  assert.equal(explain(app, '/plain', env, bin).build.browser.wireBytesWithGzip, 0)
  assert(explain(app, '/counter', env, bin).build.browser.wireBytesWithGzip > 0)
  renameSync(join(app, 'app'), join(env.HOME, 'mixed'))
  renameSync(join(app, 'dist'), join(env.HOME, 'executable'))
  put(app, 'page.tsx', 'export const prerender = true\n' + hello)
  put(app, 'topics/[name]/page.tsx', "export function generateStaticParams(){ return [{name:'vessel'}] }\n" + hello)
  put(app, 'layout.tsx', `import './style.css'
    export default function Layout({children}: {children: React.ReactNode}) {return <article>{children}</article>}`)
  put(app, 'style.css', 'h1 {color: navy}')
  const offline = {...env, VESSEL_RUNTIME_CACHE:cache, npm_config_offline:'true'}
  const pkg = json(join(app,'package.json'))
  if (pkg.scripts.export) {
    await run('npm', ['run','export'], app)
    noScripts(text(join(app,'dist/index.html')))
    noScripts(text(join(app,'dist/topics/vessel/index.html')))
    assert(!readdirSync(join(app,'dist'), {recursive:true}).some(name=>name.endsWith('.js')))
    renameSync(join(app, 'dist'), join(env.HOME, 'site'))
  }
  await run(process.execPath, [bin, 'build', '--standalone', '--offline'], app, offline)
  const manifest = json(join(directory,'manifest.json'))
  assert.equal(manifest.boot, null)
  assert.equal(manifest.index, null)
  assert.equal(manifest.routes.length, 2)
  for (const route of manifest.routes) assert.deepEqual(route.browser.modules, [])
  assert(!manifest.assets.some(a=>a.kind === 'asset' && a.path.endsWith('.js')))
  assert(!readdirSync(join(directory,'client')).some(name=>name.endsWith('.js')))
  const css = manifest.routes[0].browser.css[0]
  assert(css)
  for (const mode of ['blood','node','standalone']) {
    const server = mode === 'standalone'
      ? await launch(join(app,'dist/my-app'), {cwd:env.HOME})
      : await serve(app, { bin, env, engine:mode })
    try {
      for (const path of ['/', '/topics/vessel']) {
        const response = await server.get(path)
        assert.equal(response.status, 200)
        const html = await response.text()
        noScripts(html)
        assert.match(html, /<article><h1>Hello<\/h1><\/article>/)
      }
      assert.equal((await server.get(css)).status, 200)
    } finally { await server.stop() }
  }
  console.log('Verified HTML-only pages, mixed navigation, CSS, layouts and zero generated JS for a static site')
}
