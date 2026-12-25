import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { chapters, command, quickStart } from '../examples/docs/lib/contents.ts'

async function checkOutline(page) {
  const links = page.locator('.outline a')
  const active = page.locator('.outline a[aria-current="location"]')
  async function expectSection(id) {
    await page.locator(`.outline a[aria-current="location"][href="#${id}"]`).waitFor()
    assert.equal(await active.count(), 1)
    assert.equal(await active.innerText(), await page.locator('#' + id + ' > h2').innerText())
  }
  await expectSection('part-1')
  const initial = page.url()
  await page.locator('#part-2').evaluate(section => window.scrollBy(0, section.getBoundingClientRect().top - 90))
  await expectSection('part-2')
  assert.equal(page.url(), initial)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expectSection('part-3')
  await page.evaluate(() => window.scrollTo(0, 0))
  await expectSection('part-1')
  await links.nth(1).click()
  await expectSection('part-2')
  assert.equal(page.url(), initial + '#part-2')
  await page.evaluate(() => window.scrollTo(0, 0))
  await expectSection('part-1')
  assert.equal(page.url(), initial + '#part-2')
  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 1440, height: 1450 })
  await links.last().click()
  await expectSection('part-3')
  await links.nth(1).click()
  await expectSection('part-2')
  await page.setViewportSize(viewport)
}

async function checkDocsLayout(page, path) {
  const initial = page.viewportSize()
  for (const width of [390, 820, 1024, 1101, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const aligned = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector)?.getBoundingClientRect()
      const header = rect('#topbar')
      const outline = rect('main .outline')
      const right = outline?.width ? outline : rect('main article')
      const matches = (a, b) => Math.abs(a - b) < 1
      return matches(rect('main aside').left, rect('#topbar .brand').left) &&
        matches(right.right, header.right) &&
        document.documentElement.scrollWidth <= innerWidth
    })
    assert.ok(aligned, `${path} should align with the topbar at ${width}px`)
  }
  await page.setViewportSize(initial)
}

// Delay the external modules so hydration cannot hide a blank first frame.
async function checkHero(browser, origin, width, theme, deviceScaleFactor = 1) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor, reducedMotion: 'reduce' })
  await page.addInitScript(value => localStorage.setItem('bless-theme', value), theme)
  const gate = Promise.withResolvers()
  await page.route('**/*.js', async route => {
    await gate.promise
    await route.continue()
  })
  try {
    await page.goto(origin + '/', { waitUntil: 'commit' })
    await page.locator('#hero-frame').waitFor({ state: 'attached' })
    const frame = await page.evaluateHandle(() => {
      const canvas = document.querySelector('canvas.hero')
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
      if (document.documentElement.dataset.blessReady || !pixels.some((v, i) => i % 4 !== 3 && v > 200)) {
        throw new Error('Missing first hero frame before hydration')
      }
      const resets = []
      const observer = new MutationObserver(events => resets.push(...events.map(e => e.attributeName)))
      observer.observe(canvas, { attributes: true, attributeFilter: ['width','height'] })
      return { canvas, url: canvas.toDataURL(), observer, resets }
    })
    gate.resolve()
    await page.locator('html[data-bless-ready="true"]').waitFor()
    const unchanged = await page.evaluate(async first => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      first.observer.disconnect()
      const canvas = document.querySelector('canvas.hero')
      return canvas === first.canvas && canvas.toDataURL() === first.url
    }, frame)
    assert.ok(unchanged, 'Hero changed during hydration in ' + theme + ' mode')
    assert.deepEqual(await frame.evaluate(first => first.resets), [], 'Still frame was redrawn during hydration')
    await page.keyboard.press('t')
    await page.waitForFunction(first => first.canvas.toDataURL() !== first.url, frame, { timeout: 5000 })
    await page.setViewportSize({ width: width - 40, height: 900 })
    await page.waitForFunction(first => first.canvas.width === Math.round(innerWidth * Math.min(devicePixelRatio, 3)), frame, { timeout: 5000 })
    const still = await page.evaluateHandle(() => document.querySelector('canvas.hero').toDataURL())
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.waitForFunction(value => document.querySelector('canvas.hero').toDataURL() !== value, still, { timeout: 5000 })
  } finally {
    gate.resolve()
    await page.close()
  }
}

// The landing page and the report index should never need a late network font swap.
async function checkEmbeddedFonts(page) {
  const fonts = await page.evaluate(() => ({
    loaded: [...document.fonts].filter(face => face.status === 'loaded').map(face => face.family).sort(),
    requests: performance.getEntriesByType('resource').filter(entry => entry.name.includes('.woff2')).map(entry => entry.name)
  }))
  assert.deepEqual(fonts, { loaded: ['Inter', 'Paper Mono', 'Sora'], requests: [] }, page.url())
}

async function checkReports(page, origin) {
  const archive = origin + '/benchmark-reports'
  // Decode each theme's icons before another toggle or navigation can cancel them.
  const checkMarks = () => page.locator('[data-report-brand]').evaluateAll(async marks => {
    const icons = new Set(marks.map(mark => {
      const style = getComputedStyle(mark)
      return mark.dataset.reportBrand === 'vessel' ? style.maskImage : style.backgroundImage
    }))
    for (const icon of icons) {
      if (!icon.startsWith('url(')) throw new Error('Missing report logo')
      const image = new Image()
      image.src = icon.slice(5, -2)
      await image.decode()
    }
  })
  await page.goto(origin + '/start')
  await page.locator('html[data-bless-ready="true"] #theme').waitFor()
  if (await page.locator('html.night').count()) await page.locator('#theme').click()
  await page.goto(archive)
  const reports = await page.locator('main a').evaluateAll(links => links.map(link => link.href))
  assert.ok(reports.includes(archive + '/launch.html'))
  for (const url of [archive, ...reports]) {
    if (url !== archive) await page.goto(url)
    await page.evaluate(() => document.fonts.ready)
    if (url === archive) await checkEmbeddedFonts(page)
    assert.equal(await page.locator('html.light .report-brand').innerText(), 'Vessel', url)
    await page.waitForFunction(() => {
      const art = document.querySelector('.report-art')
      return art.width === Math.round(art.getBoundingClientRect().width * Math.min(devicePixelRatio, 3))
    })
    for (const width of [390, 1220]) {
      await page.setViewportSize({ width, height: 840 })
      assert.ok(await page.evaluate(() => {
        const left = selector => document.querySelector(selector).getBoundingClientRect().left
        return document.documentElement.scrollWidth <= innerWidth && left('main') === left('.report-topbar')
      }), url + ' at ' + width + 'px')
    }
    await page.locator('#theme').click()
    assert.equal(await page.locator('html.night').count(), 1, url)
    await checkMarks()
    await page.keyboard.press('t')
    assert.equal(await page.locator('html.light').count(), 1, url)
    await checkMarks()
  }
}

export async function checkBrowser(origin, paths, boot) {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome', headless: true })
  try {
    await checkHero(browser, origin, 1440, 'dark')
    await checkHero(browser, origin, 390, 'light')
    await checkHero(browser, origin, 390, 'dark', 2)
    const page = await browser.newPage({ reducedMotion: 'reduce' })
    page.setDefaultTimeout(10000)
    await page.route(url => url.origin !== origin, route => route.abort())
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
    const startedOn = new WeakMap()
    let redirectingBookmark = null
    page.on('request', req => startedOn.set(req, page.url()))
    page.on('requestfailed', req => {
      // The inline /start bookmark redirect can cancel its own boot script.
      // The destination still has to hydrate using the same script below.
      if (startedOn.get(req) === redirectingBookmark && req.url() === origin + boot &&
          req.failure().errorText === 'net::ERR_ABORTED') return
      errors.push(`${req.url()} ${req.failure().errorText} (from ${startedOn.get(req)} to ${page.url()})`)
    })
    page.on('response', res => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()) })
    async function checkBrand(path) {
      assert.equal(await page.locator('head link[rel="canonical"]').getAttribute('href'), 'https://vesseljs.com' + path)
      assert.equal(await page.locator('head meta[property="og:url"]').getAttribute('content'), 'https://vesseljs.com' + path)
      assert.equal(await page.locator('head meta[name="twitter:title"]').getAttribute('content'), await page.title())
      const labels = page.locator('#topbar .brand, #resources .brand, .madeWith strong')
      assert.deepEqual(await labels.allTextContents(), ['Vessel', 'Vessel', 'Vessel'], path)
      const active = chapters.some(c => c.path === path) ? ['Documentation'] : path === '/changelog' ? ['Changelog'] : []
      for (const menu of ['#topbar', '#phoneNav']) {
        assert.deepEqual(await page.locator(menu + ' [aria-current="page"]').allTextContents(), active, path)
      }
      const github = page.locator('nav a[href^="https://github.com/"]')
      assert.deepEqual(await github.evaluateAll(links => links.map(a => getComputedStyle(a).textDecorationLine)),
        ['none', 'none', 'none'], path)
      assert.equal(await page.getByRole('link', { name: 'Vessel home', exact: true }).count(), 2, path)
    }

    // Finish on the homepage for the interactive checks below.
    for (const path of [...paths].reverse()) {
      const response = await page.goto(origin + path)
      assert.equal(response.status(), 200, path)
      await page.locator('html[data-bless-ready="true"] main h1').waitFor()
      await checkBrand(path)
      assert.ok(await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all([...document.images].map(img => {
          img.loading = 'eager'
          return img.decode()
        }))
        const styles = [...document.querySelectorAll('link[data-bless-css]')]
        return styles.length && styles.every(link => link.sheet?.cssRules.length)
      }), 'Missing styles on ' + path)
      assert.equal(await page.locator('.guideBar, [aria-label="Search guides"], dialog[aria-label="Find a guide"]').count(), 0, path)
      if (['/start', '/migration', '/deployment'].includes(path)) await checkDocsLayout(page, path)
      if (path === '/cache') await checkOutline(page)
      if (path === '/' || path === '/benchmarks') {
        const labels = page.locator('.result[data-series], [data-engine], .facts th[scope="row"]')
        const marks = await labels.evaluateAll(rows => rows.map(row => {
          const logo = row.querySelector('.frameworkLogo[aria-hidden="true"]')
          if (!logo || !logo.offsetWidth || !logo.offsetHeight) return null
          if (!logo.querySelector('svg') && getComputedStyle(logo).backgroundImage === 'none') return null
          return logo.dataset.brand
        }))
        assert.ok(marks.length && marks.every(Boolean), 'Missing benchmark logo on ' + path)
        if (path === '/') assert.deepEqual(new Set(marks), new Set(['vessel', 'start', 'router', 'next']))
      }
      if (path === '/start') {
        assert.equal(await page.locator('aside a[href="/deployment"], #part-5 a[href="/deployment"]').count(), 2)
        assert.equal(await page.locator('aside nav[aria-label="Guide"] a').count(), chapters.length)
        assert.equal(await page.locator('#part-1 a[href="/migration"]').count(), 1)
      }
      if (path === '/deployment') {
        assert.equal(await page.locator('#export pre').innerText(), 'npm run export')
        assert.match(await page.locator('#vercel').innerText(), /Root Directory.*package\.json/)
        assert.match(await page.locator('#vercel').innerText(), /Dockerfile\.vercel/)
        assert.match(await page.locator('#vercel').innerText(), /Container preset/)
        assert.match(await page.locator('#cloudflare-pages pre').innerText(), /pages deploy \.\/dist$/)
        for (const id of ['export', 'vercel', 'netlify', 'cloudflare-pages', 'render', 'railway']) {
          const heading = await page.locator('section#' + id + ' h2').innerText()
          assert.equal(await page.locator(`.outline a[href="#${id}"]`).innerText(), heading)
          assert.equal(await page.locator(`article section:first-of-type a[href="#${id}"]`).count(), 1)
        }
      }
      if (path === '/') {
        await checkEmbeddedFonts(page)
        const readings = await page.locator('.clock, .multiplier').evaluateAll(nodes => nodes.map(node => {
          const style = getComputedStyle(node)
          return style.fontFamily.includes('Paper Mono') && style.fontVariantNumeric === 'tabular-nums'
        }))
        assert.deepEqual(readings, [true, true])
      }
    }

    const starters = ['#heroStart', '#command']
    for (const id of starters) {
      assert.deepEqual(await page.locator(id + ' [role="tab"]').allTextContents(), ['Agent', 'Terminal'])
      assert.equal(await page.locator(id + '-Agent').getAttribute('aria-selected'), 'true')
      assert.equal(await page.locator(id + ' code').innerText(), 'Start a Vessel app via https://vesseljs.com/start.md')
    }
    await page.locator('#heroStart-Terminal').click()
    for (const id of starters) assert.equal(await page.locator(id + ' code').innerText(), command)
    await page.locator('#heroStart-Terminal').press('ArrowLeft')
    assert.equal(await page.locator('#command-Agent').getAttribute('aria-selected'), 'true')
    await page.getByRole('button', { name: /After Rain/ }).click()
    assert.match(await page.locator('.fascia output').innerText(), /After Rain/)
    await page.getByRole('button', { name: 'View code' }).click()
    assert.match(await page.locator('#player-code .watch').textContent(), /data.records\[1\].*After Rain/)
    await page.keyboard.press('Escape')
    const token = await page.evaluate(() => window.guideSession = Math.random())
    for (const [selector, path, heading] of [
      ['.readDocs', '/start', 'Quick start'],
      ['a.next', '/migration', 'Migration'],
      ['a.next', '/routing', 'Routing'],
      ['a.next', '/data', 'Data & privacy'],
      ['#topbar .brand', '/', 'The fastest React framework'],
      ['#topbar a[href="/changelog"]', '/changelog', 'Changelog']
    ]) {
      const [response] = await Promise.all([
        page.waitForResponse(r => r.url() === origin + path && r.request().headers().accept === 'application/vnd.vessel+json'),
        page.locator(selector).click()
      ])
      assert.equal(response.status(), 200, path)
      assert.match(response.headers()['content-type'], /^application\/json\b/)
      await page.getByRole('heading', { level: 1, name: heading, exact: true }).waitFor()
      await checkBrand(path)
      if (path === '/start') {
        const steps = page.locator('#part-1 pre')
        assert.equal(await steps.innerText(), quickStart)
        await page.locator('#part-1').getByRole('button', { name: 'Node.js', exact: true }).click()
        assert.equal(await steps.innerText(), quickStart + ' -- --engine node')
        assert.match(await page.locator('#part-5 pre').innerText(), /npm start -- --engine node$/)
        await page.locator('#part-5').getByRole('button', { name: 'Blood', exact: true }).click()
        assert.equal(await steps.innerText(), quickStart)
      }
      assert.equal(await page.evaluate(() => window.guideSession), token, 'Full reload on ' + path)
    }
    const release = page.locator('main article').nth(4)
    const anchor = await release.getAttribute('id')
    async function expectReleaseInView() {
      await page.waitForURL(origin + '/changelog#' + anchor)
      assert.equal(await page.locator('html[data-bless-ready="true"] article:target').getAttribute('id'), anchor)
      await page.waitForFunction(() => {
        const heading = document.querySelector('article:target h2').getBoundingClientRect()
        return heading.top >= 0 && heading.bottom <= innerHeight
      })
      await page.waitForLoadState('networkidle')
    }
    await release.locator('h2 a').click()
    await expectReleaseInView()
    assert.equal(await page.evaluate(() => window.guideSession), token)
    await page.reload()
    await expectReleaseInView()
    await page.goto(origin + '/from-next')
    await page.waitForURL(origin + '/migration#nextjs')
    await page.locator('html[data-bless-ready="true"] #nextjs').waitFor()
    assert.equal(await page.locator('aside [aria-current="page"]').getAttribute('href'), '/migration')
    await page.locator('.outline a[aria-current="location"][href="#frameworks"]').waitFor()
    assert.equal(await page.locator('#nextjs').innerText(), 'Next.js')
    for (const [hash, target] of Object.entries({
      start: '/start#start', installation: '/start#installation', production: '/start#production',
      routes: '/routing', loaders: '/data#loaders', debugging: '/debugging',
      runtime: '/deployment#part-2', standalone: '/deployment#part-4'
    })) {
      redirectingBookmark = target.startsWith('/start#') ? null : origin + '/start#' + hash
      await page.goto(origin + '/docs#' + hash, { waitUntil: 'commit' })
      await page.waitForURL(origin + target)
      await page.locator('html[data-bless-ready="true"] main h1').waitFor()
      redirectingBookmark = null
      const id = target.split('#')[1]
      if (id) assert.equal(await page.locator('#' + id).count(), 1, hash)
    }
    await checkReports(page, origin)
    assert.deepEqual(errors, [])
    console.log(`Chrome hydrated ${paths.length} pages, changed records and navigated to guides and releases without reloading`)
  } finally { await browser.close() }
}
