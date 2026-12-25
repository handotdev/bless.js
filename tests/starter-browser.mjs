// Run with node tests/npm-install.mjs --browser after packing the installer.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { watchErrors } from './support.mjs'

async function checkRefresh(browser, url, width, theme) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' })
  const errors = watchErrors(page)
  const ready = page.locator('html[data-bless-ready="true"]')
  const gate = Promise.withResolvers()
  try {
    await page.goto(url)
    await ready.waitFor()
    if (theme === 'light') await page.getByRole('button', { name: 'Switch to light mode' }).click()

    // Hold the application modules so hydration can't hide a missing first paint.
    await page.route('**/*.js', async route => {
      await gate.promise
      await route.continue()
    })
    await page.reload({ waitUntil: 'commit' })
    await page.locator('h1').waitFor()
    assert(await page.locator('header button').isDisabled())
    assert(await page.getByRole('button', { name: /Add a star/ }).isDisabled())
    assert(await page.locator('header a').first().isEnabled())
    const first = await page.evaluate(async () => {
      await document.fonts.ready
      const canvas = document.querySelector('.afterglow canvas')
      const sun = canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height * .6, 1, 1)
      return {
        hydrated: !!document.documentElement.dataset.blessReady,
        theme: document.querySelector('.starter').dataset.theme,
        fonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family).sort(),
        requests: performance.getEntriesByType('resource').filter(e => e.name.endsWith('.woff2')).length,
        painted: sun.data[3] === 255
      }
    })
    assert.deepEqual(first, { hydrated: false, theme, fonts: ['Inter', 'PlexMono', 'Sora'], requests: 0, painted: true })
    const before = await page.screenshot()
    gate.resolve()
    await ready.waitFor()
    assert.ok(before.equals(await page.screenshot()), 'The starter changed during hydration in ' + theme + ' mode')

    await page.getByRole('button', { name: /Add a star/ }).click()
    assert.equal(await page.locator('.afterglow i').count(), 1)
    const still = await page.evaluateHandle(() => document.querySelector('canvas').toDataURL())
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.waitForFunction(image => document.querySelector('canvas').toDataURL() !== image, still)
    assert.deepEqual(errors, [])
  } finally {
    gate.resolve()
    await page.close()
  }
}

export async function checkStarter(url) {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' })
  try {
    await checkRefresh(browser, url, 1440, 'dark')
    await checkRefresh(browser, url, 390, 'light')
    console.log('Verified desktop and mobile starter refreshes before and after hydration')
  } finally {
    await browser.close()
  }
}
