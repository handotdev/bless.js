import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { command, quickStart } from '../examples/docs/lib/contents.ts'

// Delay the external modules so hydration cannot hide a blank first frame.
async function checkHero(browser, origin, width, theme) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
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
      return canvas.toDataURL()
    })
    gate.resolve()
    await page.locator('html[data-bless-ready="true"]').waitFor()
    const unchanged = await page.evaluate(async first => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return document.querySelector('canvas.hero').toDataURL() === first
    }, frame)
    assert.ok(unchanged, 'Hero changed during hydration in ' + theme + ' mode')
  } finally {
    gate.resolve()
    await page.close()
  }
}

export async function checkBrowser(origin, paths) {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome', headless: true })
  try {
    await checkHero(browser, origin, 1440, 'dark')
    await checkHero(browser, origin, 390, 'light')
    const page = await browser.newPage({ reducedMotion: 'reduce' })
    page.setDefaultTimeout(10000)
    await page.route(url => url.origin !== origin, route => route.abort())
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
    page.on('requestfailed', req => errors.push(req.url() + ' ' + req.failure().errorText))
    page.on('response', res => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()) })
    async function checkBrand(path) {
      const name = path === '/' ? 'Vessel' : 'VesselJS'
      const labels = page.locator('#topbar .brand, #resources .brand, .madeWith strong')
      assert.deepEqual(await labels.allTextContents(), [name, name, name], path)
      assert.equal(await page.getByRole('link', { name: name + ' home', exact: true }).count(), 2, path)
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
      if (path === '/') {
        // All three faces must render the first screen without a late network font swap.
        const fonts = await page.evaluate(() => ({
          loaded: [...document.fonts].filter(face => face.status === 'loaded').map(face => face.family).sort(),
          requests: performance.getEntriesByType('resource').filter(entry => entry.name.includes('.woff2')).map(entry => entry.name)
        }))
        assert.deepEqual(fonts, { loaded: ['Inter', 'PlexMono', 'Sora'], requests: [] })
      }
    }

    const starters = ['#heroStart', '#command']
    for (const id of starters) {
      assert.deepEqual(await page.locator(id + ' [role="tab"]').allTextContents(), ['Agent', 'Terminal'])
      assert.equal(await page.locator(id + '-Agent').getAttribute('aria-selected'), 'true')
      assert.equal(await page.locator(id + ' code').innerText(), 'Start a Vessel app using https://vesseljs.com/docs')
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
      ['.readDocs', '/docs', 'Get started.'],
      ['article a[href="/start"]', '/start', 'Quick start'],
      ['a.next', '/routing', 'Routing'],
      ['#topbar .brand', '/', /The fastest/]
    ]) {
      const [response] = await Promise.all([
        page.waitForResponse(r => r.url() === origin + path && r.request().headers().accept === 'application/vnd.bless+json'),
        page.locator(selector).click()
      ])
      assert.equal(response.status(), 200, path)
      assert.match(response.headers()['content-type'], /^application\/json\b/)
      await page.getByRole('heading', { level: 1, name: heading, exact: true }).waitFor()
      await checkBrand(path)
      if (path === '/docs') {
        const steps = page.locator('#start pre')
        assert.equal(await steps.innerText(), quickStart)
        await page.getByRole('button', { name: 'Node.js', exact: true }).click()
        assert.equal(await steps.innerText(), quickStart + ' -- --engine node')
        assert.match(await page.locator('#production pre').innerText(), /npm start -- --engine node$/)
        await page.getByRole('button', { name: 'Blood', exact: true }).click()
        assert.equal(await steps.innerText(), quickStart)
      }
      assert.equal(await page.evaluate(() => window.guideSession), token, 'Full reload on ' + path)
    }
    assert.deepEqual(errors, [])
    console.log(`Chrome hydrated ${paths.length} pages, changed records and navigated four links without reloading`)
  } finally { await browser.close() }
}
