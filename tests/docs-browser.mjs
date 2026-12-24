import assert from 'node:assert/strict'
import { chromium } from 'playwright'

export async function checkBrowser(origin, paths) {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome', headless: true })
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' })
    page.setDefaultTimeout(10000)
    await page.route(url => url.origin !== origin, route => route.abort())
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
    page.on('requestfailed', req => errors.push(req.url() + ' ' + req.failure().errorText))
    page.on('response', res => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()) })

    // Finish on the homepage for the interactive checks below.
    for (const path of [...paths].reverse()) {
      const response = await page.goto(origin + path)
      assert.equal(response.status(), 200, path)
      await page.locator('html[data-bless-ready="true"] main h1').waitFor()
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

    await page.getByRole('button', { name: /After Rain/ }).click()
    assert.match(await page.locator('.fascia output').innerText(), /After Rain/)
    await page.getByRole('button', { name: 'View code' }).click()
    assert.match(await page.locator('#player-code .watch').textContent(), /data.records\[1\].*After Rain/)
    await page.keyboard.press('Escape')
    const token = await page.evaluate(() => window.guideSession = Math.random())
    for (const [selector, path, heading] of [
      ['.readDocs', '/docs', 'Get started.'],
      ['article a[href="/start"]', '/start', 'Quick start'],
      ['a.next', '/routing', 'Routing']
    ]) {
      const [response] = await Promise.all([
        page.waitForResponse(r => r.url() === origin + path && r.request().headers().accept === 'application/vnd.bless+json'),
        page.locator(selector).click()
      ])
      assert.equal(response.status(), 200, path)
      assert.match(response.headers()['content-type'], /^application\/json\b/)
      await page.getByRole('heading', { level: 1, name: heading, exact: true }).waitFor()
      assert.equal(await page.evaluate(() => window.guideSession), token, 'Full reload on ' + path)
    }
    assert.deepEqual(errors, [])
    console.log(`Chrome hydrated ${paths.length} pages, changed records and navigated three links without reloading`)
  } finally { await browser.close() }
}
