import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { studies } from '../examples/docs/lib/studies.ts'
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

async function checkGuideMenus(page, origin) {
  const initial = page.viewportSize()
  await page.locator('a.next').click()
  await page.waitForURL(origin + '/routing')
  await page.locator('a.back').click()
  await page.waitForURL(origin + '/start')
  await page.setViewportSize({ width: 320, height: 700 })
  assert.ok(await page.locator('#part-1 pre').evaluate(el => el.scrollWidth <= el.clientWidth))
  const menus = page.locator('.guideMenus')
  const picker = menus.locator('.guidePicker summary')
  const outline = menus.locator('details:last-child summary')
  await picker.press('Enter')
  assert.equal(await menus.locator('.guides a:visible').count(), chapters.length)
  assert.equal(await menus.locator('.guides [aria-current]').getAttribute('href'), '/start')
  await page.keyboard.press('Escape')
  assert.equal(await menus.locator('details[open]').count(), 0)
  assert.ok(await picker.evaluate(button => document.activeElement === button))
  await outline.click()
  await menus.locator('a[href="#upgrade"]').click()
  await page.waitForURL(origin + '/start#upgrade')
  assert.equal(await menus.locator('details[open]').count(), 0)
  await page.waitForFunction(() => {
    const heading = document.querySelector('#upgrade h2').getBoundingClientRect()
    return heading.top >= document.querySelector('.guideMenus').getBoundingClientRect().bottom &&
      heading.bottom <= innerHeight
  })
  await picker.click()
  await menus.locator('a[href="/data"]').click()
  await page.waitForURL(origin + '/data')
  await page.locator('#load-and-action').waitFor()
  assert.equal(await menus.locator('details[open]').count(), 0)
  await page.setViewportSize({width: 960, height: 700})
  assert.ok(await picker.isHidden())
  assert.ok(await outline.isVisible())
  assert.equal(await page.locator('aside [aria-current]').getAttribute('href'), '/data')
  await page.setViewportSize(initial)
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
      const sidebar = rect('main aside')
      return matches((sidebar.width ? sidebar : rect('.guideMenus')).left, rect('#topbar .brand').left) &&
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
    const routing = await page.locator('.signals .route-card').boundingBox()
    const shipping = await page.locator('.signals .ship-card').boundingBox()
    if (width <= 800) assert.ok(shipping.y >= routing.y + routing.height, 'Shipping should follow routing on mobile')
    else assert.ok(shipping.x < routing.x && shipping.y === routing.y, 'Shipping should sit left of routing on desktop')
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

async function checkDisclosure(summary) {
  const state = () => summary.evaluate(button => {
    const arrow = getComputedStyle(button, '::after')
    return {
      open: button.parentElement.open,
      height: button.getBoundingClientRect().height,
      marker: getComputedStyle(button).listStyleType,
      icon: arrow.maskImage,
      direction: arrow.transform,
      duration: arrow.transitionDuration
    }
  })
  const before = await state()
  assert.ok(before.height >= 44)
  assert.equal(before.marker, 'none')
  assert.notEqual(before.icon, 'none')
  assert.equal(before.duration, '0s', 'Reduced motion should disable the chevron animation')
  await summary.press('Enter')
  const after = await state()
  assert.equal(after.open, !before.open)
  assert.notEqual(after.direction, before.direction)
  await summary.press('Space')
  assert.equal((await state()).open, before.open)
}

async function checkSelectArrows(page) {
  const issues = await page.locator('main select:visible').evaluateAll(fields => fields.filter(field => {
    const style = getComputedStyle(field)
    const arrow = getComputedStyle(field.parentElement, '::after')
    const inset = parseFloat(arrow.marginInlineEnd)
    return style.appearance !== 'none' || arrow.maskImage === 'none' || arrow.pointerEvents !== 'none' ||
      arrow.gridArea !== style.gridArea || inset < 10 ||
      parseFloat(style.paddingInlineEnd) < inset + parseFloat(arrow.width) + 6
  }).map(field => field.id || field.value))
  assert.deepEqual(issues, [], 'Dropdown chevrons need a clear inset and space for the selected value on ' + page.url())
}

async function checkBenchmarks(page, origin) {
  await page.goto(origin + '/')
  await page.locator('html[data-bless-ready=true]').waitFor()
  const home = page.locator('#benchmarks')
  assert.equal(await home.locator('.trial').count(), 5)
  for (const id of ['vessel', 'next', 'start', 'router', 'astro', 'nuxt', 'svelte']) {
    assert.equal(await home.locator('[data-metric="latency"] [data-series="' + id + '"]').count(), 1)
  }
  assert.equal(await home.locator('[data-series="vite"], [data-series="default"], .cloudFinding').count(), 0)
  assert.equal(await home.locator('.benchmarkHeading a[href="/benchmarks"]').count(), 1)
  const token = await page.evaluate(() => window.benchmarkSession = Math.random())
  await home.getByRole('link', { name: 'See all benchmarks' }).click()
  await page.waitForURL(origin + '/benchmarks')
  await page.getByRole('heading', { level: 1, name: 'Benchmarks' }).waitFor()
  assert.equal(await page.locator('main nav, main [role="tablist"]').count(), 0)
  assert.equal(await page.locator('main .trial').count(), 31)
  assert.equal(await page.locator('main .trial:visible').count(), 13)
  assert.equal(await page.locator('#part-2[open]').count(), 0)
  await page.locator('#linux-18 > summary').click()
  const latestTest = page.locator('#linux-18 select').first()
  await latestTest.selectOption('api')
  assert.ok(await page.locator('#linux-18 tbody tr').count() >= 7)
  await page.locator('#alpha-18 > summary').click()
  const mac = page.locator('#alpha-18')
  const [category, task, field] = await mac.locator('select').all()
  assert.equal(await category.locator('option').count(), 5)
  await category.selectOption('Browser')
  await task.selectOption('browser')
  await field.selectOption('1')
  assert.ok((await mac.locator('[aria-live]').textContent()).includes('HTML size'))
  await category.selectOption('Builds and startup')
  assert.equal(await field.inputValue(), '0')
  await task.selectOption('build')
  await field.selectOption('1')
  const buildCsv = page.waitForEvent('download')
  await mac.getByRole('button', {name: 'Download this test (CSV)'}).click()
  const buildFile = await buildCsv
  assert.equal(buildFile.suggestedFilename(), 'vessel-alpha-18-build.csv')
  const source = await (await page.request.get(origin + '/benchmarks-alpha-18.json')).json()
  const lines = (await readFile(await buildFile.path(), 'utf8')).trim().split(/\r?\n/)
  const builds = source.tests.find(t => t.id === 'build').configurations
  assert.equal(lines.length, 1 + Object.keys(builds).length * source.rounds)
  assert.ok(lines[1].endsWith(',' + builds.vessel.rounds[0].join(',')))
  await category.selectOption('Vessel routes')
  assert.equal(await mac.locator('tbody tr').count(), 2)
  await category.selectOption('Personalized lists')
  assert.equal(await mac.locator('tbody tr').count(), 2)
  await page.locator('#dev-18 > summary').click()
  for (const link of await page.locator('.benchmarkJump a').all()) {
    assert.equal(await page.locator(await link.getAttribute('href')).count(), 1)
  }
  assert.equal(await page.locator('#topbar [aria-current]').innerText(), 'Benchmarks')
  await checkSelectArrows(page)
  await checkDisclosure(page.locator('#methodology details > summary').first())
  await checkDisclosure(page.locator('#cloud-method summary'))
  const cloud = page.locator('#cloud')
  await cloud.locator(':scope > summary').click()
  await page.locator('#builds a[href="#sizes"]').click()
  const size = page.getByRole('combobox', { name: 'Size comparison' })
  assert.equal(await size.inputValue(), 'darwin')
  assert.equal(await page.locator('#sizes tbody td').nth(3).innerText(), '0.588')
  await size.selectOption('blue-hour')
  assert.equal(await page.locator('#sizes tbody td').first().innerText(), '73.789')
  await page.locator('#sizes > summary').click()
  await page.locator('#builds a[href="#sizes"]').click()
  await size.waitFor()
  await checkSelectArrows(page)
  await cloud.getByRole('combobox', { name: 'Cloud test' }).selectOption('expanded')
  const measure = cloud.getByRole('combobox', { name: 'Cloud measure' })
  assert.ok(await measure.isDisabled())
  assert.equal(await cloud.locator('tbody tr').count(), 3)
  await cloud.getByRole('combobox', { name: 'Cloud test' }).selectOption('registered')
  await measure.selectOption('vessel')
  for (const [key, wins] of [['arm64', '16 / 16'], ['x64', '14 / 14']]) {
    await cloud.getByRole('combobox', { name: 'Server group' }).selectOption(key)
    assert.equal(await cloud.locator('[data-cloud-peer="next"] td').nth(2).textContent(), wins)
  }
  const tests = page.locator('#part-2')
  await checkDisclosure(tests.locator(':scope > summary'))
  await tests.locator(':scope > summary').press('Enter')
  await checkDisclosure(page.locator('#part-2 > details > summary'))
  const test = tests.getByRole('combobox', { name: 'Server test' })
  const clients = tests.getByRole('combobox', { name: 'Clients at once' })
  const os = tests.getByRole('combobox', { name: 'Operating system' })
  assert.equal(await test.locator('option').count(), 7)
  assert.equal(await os.inputValue(), 'Linux')
  await page.locator('#part-2 > details > summary').click()
  const rounds = tests.getByRole('button', { name: /^Round \d+$/ })
  assert.equal(await rounds.count(), 12)
  await test.selectOption('shop')
  assert.equal(await rounds.count(), 16)
  await clients.selectOption('1')
  await tests.getByRole('button', { name: 'Round 16' }).click()
  assert.match(await tests.locator('.footnote').first().textContent(), /Round 16 of 16 · 1 client/)
  const received = page.waitForEvent('download')
  await tests.getByRole('button', { name: 'Download all rounds (CSV)' }).click()
  const csv = await received
  assert.match(csv.suggestedFilename(), /linux-shop-1-client\.csv$/)
  const rows = (await readFile(await csv.path(), 'utf8')).trim().split('\r\n')
  const raw = await (await page.request.get(origin + '/benchmarks.json')).json()
  const study = raw.studies.find(s => s.key === 'linux-shop' && s.clients === 1)
  assert.equal(rows.length, 1 + study.rounds * study.series.length)
  const row = study.series[0]
  assert.deepEqual(rows[1].split(',').slice(6).map(Number), [study.warmup, study.samples,
    row.rate[0], row.median[0], row.end[0], row.tail[0], row.first[0], row.cpu[0], row.rss[0]])
  await test.selectOption('wave')
  assert.equal(await tests.getByRole('button', { name: 'Median', exact: true }).getAttribute('aria-pressed'), 'true')
  assert.equal(await os.inputValue(), 'macOS')
  assert.ok(await os.isDisabled())
  assert.ok(await clients.isDisabled())
  assert.equal(await clients.inputValue(), '32')
  await checkSelectArrows(page)
  for (const { path, topic, download } of studies) {
    await page.locator('#history a[href="' + path + '"]').click()
    await page.waitForURL(origin + path)
    await page.getByRole('heading', { level: 1, name: topic }).waitFor()
    assert.equal(await page.locator('main a[download]').first().getAttribute('href'), download)
    assert.equal(await page.evaluate(() => window.benchmarkSession), token)
    if (path === '/benchmarks/alpha-15') {
      await checkDisclosure(page.locator('#cloud details > summary').first())
      const cloud = page.getByRole('combobox', { name: 'Server group' })
      assert.equal(await page.locator('#cloud td').nth(1).innerText(), '5.78')
      await cloud.selectOption('A-arm64')
      assert.match(await page.locator('#cloud .footnote').innerText(), /AWS · ARM64 · 9 pairs/)
      await page.getByRole('combobox', { name: 'Server test' }).selectOption('shop')
      assert.equal(await page.locator('#server .workload tbody tr').count(), 5)
      assert.equal(await page.locator('#server .workload td').first().innerText(), '3.47')
      await page.locator('#server details > summary').first().click()
      await page.getByRole('button', { name: 'Round 16' }).click()
      await checkSelectArrows(page)
      assert.equal(await page.getByRole('button', { name: 'Round 16' }).getAttribute('aria-pressed'), 'true')
    }
    await page.locator('.studyBack').click()
    await page.waitForURL(origin + '/benchmarks#history')
    await page.waitForFunction(() => {
      const rect = document.getElementById('history').getBoundingClientRect()
      return rect.top >= 0 && rect.top < innerHeight
    })
  }
  await page.locator('.benchmarkDownloads a[href="/#benchmarks"]').click()
  await page.waitForURL(origin + '/#benchmarks')
  await page.waitForFunction(() => {
    const heading = document.querySelector('#benchmarks h2')?.getBoundingClientRect()
    return heading && heading.top >= 0 && heading.bottom <= innerHeight
  })
  // Let the homepage icons finish loading before the next direct navigation.
  await page.waitForLoadState('networkidle')
  assert.equal(await page.evaluate(() => window.benchmarkSession), token)
  await page.goto(origin + '/benchmarks#part-1')
  await page.locator('html[data-bless-ready=true] details#part-1[open] td').first().waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#navToggle').click()
  await page.locator('#phoneNav a[href="/start"]').click()
  await page.waitForURL(origin + '/start')
  await page.locator('#navToggle').click()
  await page.locator('#phoneNav a[href="/benchmarks"]').click()
  await page.waitForURL(origin + '/benchmarks')
  assert.equal(await page.locator('#phoneNav [aria-current]').textContent(), 'Benchmarks')
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.waitForLoadState('networkidle')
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
    const summary = page.locator('main details > summary:visible').first()
    if (await summary.count()) await checkDisclosure(summary)
    await page.waitForFunction(() => {
      const art = document.querySelector('.report-art')
      return art.width === Math.round(art.getBoundingClientRect().width * Math.min(devicePixelRatio, 3))
    })
    for (const width of [390, 1220]) {
      await page.setViewportSize({ width, height: 840 })
      await checkSelectArrows(page)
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
      const active = chapters.some(c => c.path === path) ? ['Documentation']
        : path.startsWith('/benchmarks') ? ['Benchmarks'] : path === '/changelog' ? ['Changelog'] : []
      for (const menu of ['#topbar', '#phoneNav']) {
        assert.deepEqual(await page.locator(menu + ' a:not(.brand)').evaluateAll(links =>
          links.map(a => [a.textContent, a.getAttribute('href')])), [
          ['Documentation', '/start'], ['Benchmarks', '/benchmarks'], ['Changelog', '/changelog'],
          ['GitHub', 'https://github.com/handotdev/vessel']
        ], path)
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
      if (path === '/' || path.startsWith('/benchmarks')) {
        await page.locator('main details').evaluateAll(details => details.forEach(d => { d.open = true }))
        // The connection table is indexed by client count. Its row labels need no framework logo.
        if (path === '/benchmarks') {
          assert.deepEqual(await page.locator('#stress-18 th[scope="row"]').allTextContents(), ['32', '64', '128', '256'])
          assert.equal(await page.locator('#downloads a[href="/benchmarks-stress-18.json"][download]').count(), 1)
        }
        // SDK changes, static exports and package sizes also use non-framework row labels.
        const labels = page.locator('.result[data-series], [data-engine], .facts th[scope="row"]:not(#release th, #static-export th, #package-versions th, #stress-18 th)')
        const marks = await labels.evaluateAll(rows => rows.map(row => {
          const logo = row.querySelector('.frameworkLogo[aria-hidden="true"]')
          if (!logo || !logo.offsetWidth || !logo.offsetHeight) return null
          if (!logo.querySelector('svg') && getComputedStyle(logo).backgroundImage === 'none') return null
          return logo.dataset.brand
        }))
        assert.ok(marks.length && marks.every(Boolean), 'Missing benchmark logo on ' + path)
        if (path === '/') assert.deepEqual(new Set(marks), new Set(['vessel', 'start', 'router', 'next', 'svelte', 'nuxt', 'astro']))
      }
      if (path === '/start') {
        assert.equal(await page.locator('aside a[href="/deployment"], #part-5 a[href="/deployment"]').count(), 2)
        assert.equal(await page.locator('aside nav[aria-label="Guide"] a').count(), chapters.length)
        assert.equal(await page.locator('#part-1 a[href="/migration"]').count(), 1)
        assert.equal(await page.locator('a.next').getAttribute('href'), '/routing')
        assert.ok(await page.locator('#part-1 pre').evaluate(el => el.scrollWidth <= el.clientWidth))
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
      ['#part-1 a[href="/migration"]', '/migration', 'Migration'],
      ['a.next', '/routing', 'Routing'],
      ['a.next', '/data', 'Data & forms'],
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
        await page.locator('#part-5').getByRole('button', { name: 'Default', exact: true }).click()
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
    await page.goto(origin + '/start')
    await page.locator('html[data-bless-ready="true"]').waitFor()
    await checkGuideMenus(page, origin)
    await checkBenchmarks(page, origin)
    await checkReports(page, origin)
    assert.deepEqual(errors, [])
    console.log(`Chrome hydrated ${paths.length} pages, changed records and navigated to guides and releases without reloading`)
  } finally { await browser.close() }
}
