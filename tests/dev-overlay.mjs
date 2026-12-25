// Run with node tests/dev-overlay.mjs. All edits stay inside a disposable app.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { build, eventually, json, root, serve, text, watchErrors } from './support.mjs'

const app = `import { useState } from "react"
export default function Page() {
  const [draft, setDraft] = useState("")
  const title = "First edit"
  if (draft === "crash") throw Error("Render failed")
  return <main>
    <h1>{title}</h1>
    <textarea aria-label="Draft" value={draft} onChange={e => setDraft(e.target.value)} />
    <button onClick={() => { throw Error("Click failed") }}>Throw</button>
    <button onClick={() => Promise.reject(Error("Save failed"))}>Save</button>
  </main>
}`
const broken = app.replace('"First edit"', ';')
const loader = `export function load() { throw Error("PRIVATE_LOADER_MESSAGE") }
export default function Page() { return <h1>Recovered</h1> }`
const button = (target, name) => target.getByRole('button', { name, exact: true })
const dialog = page => page.getByRole('dialog')
const ready = page => page.locator('html[data-bless-ready="true"]').waitFor()
const guard = /PRIVATE_LOADER_MESSAGE|PRIVATE_QUERY|file:\/\//

async function tab(browser, denied = false) {
  const page = await browser.newPage({
    reducedMotion: 'reduce',
    viewport: denied ? { width: 360, height: 640 } : { width: 1280, height: 800 }
  })
  page.setDefaultTimeout(6500)
  // Never touch the system clipboard, including the legacy copy fallback.
  await page.addInitScript(blocked => {
    document.execCommand = () => false
    Object.defineProperty(navigator, 'clipboard', { value: {
      async writeText(value) {
        if (blocked) throw new DOMException('Clipboard blocked', 'NotAllowedError')
        window.copied = value
      }
    } })
  }, denied)
  return page
}

async function copy(page, name = 'Copy error') {
  await page.evaluate(() => { window.copied = null })
  await button(dialog(page), name).click()
  const details = await eventually(() => page.evaluate(() => window.copied))
  assert.doesNotMatch(details, guard)
  return details
}

async function development(browser, dir, engine) {
  const edit = contents => writeFileSync(join(dir, 'app/page.tsx'), contents)
  const editLoader = contents => writeFileSync(join(dir, 'app/failure/page.tsx'), contents)
  edit(broken)
  editLoader(loader)
  const server = await serve(dir, { engine, mode: 'dev' })
  const page = await tab(browser)
  const phone = await tab(browser, true)
  const errors = watchErrors(page)
  try {
    const url = server.url + '/?token=PRIVATE_QUERY'
    // On the first build there is no previous manifest or client bundle.
    assert.equal((await page.goto(url)).status(), 500)
    assert.match(await copy(page), /app\/page\.tsx:4:\d+/)
    edit(app)
    await page.getByRole('heading', { name: 'First edit' }).waitFor()
    await ready(page)
    const draft = page.getByLabel('Draft')
    await draft.fill('unsaved text')
    await draft.evaluate(el => { window.original = el; el.setSelectionRange(2, 7) })
    const restored = () => eventually(() => draft.evaluate(el =>
      el === window.original && el === document.activeElement && el.value === 'unsaved text' &&
      el.selectionStart === 2 && el.selectionEnd === 7))
    edit(broken)
    await dialog(page).waitFor()
    assert.ok(await dialog(page).evaluate(el => el.matches(':modal')))
    const details = await copy(page)
    const location = await copy(page, 'Copy location')
    assert.match(location, /^app\/page\.tsx:4:\d+$/)
    assert.ok(details.includes(location))
    assert.equal(await dialog(page).getByRole('region', { name: 'Code excerpt' }).locator('mark').textContent(), ';')
    await page.keyboard.press('Escape')
    await button(page, 'Show errors').waitFor()
    await restored()
    await button(page, 'Show errors').click()
    await dialog(page).waitFor()

    // A full document during the broken build has no previous React tree.
    assert.equal((await phone.goto(url)).status(), 500)
    await dialog(phone).waitFor()
    assert.ok(await dialog(phone).evaluate(el => {
      const rect = el.getBoundingClientRect()
      return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight
    }))
    await button(dialog(phone), 'Copy error').click()
    const manual = dialog(phone).getByLabel('Error details')
    await manual.waitFor()
    assert.equal(await manual.inputValue(), details)
    assert.ok(await manual.evaluate(el => el.selectionStart === 0 && el.selectionEnd === el.value.length))
    edit(app.replace('First edit', 'Second edit'))
    for (const view of [page, phone]) {
      await view.getByRole('heading', { name: 'Second edit' }).waitFor()
      await view.locator('#__bless_issue').waitFor({ state: 'detached' })
    }
    await restored()

    const failure = await page.goto(server.url + '/failure?token=PRIVATE_QUERY')
    assert.equal(failure.status(), 500)
    assert.doesNotMatch(await failure.text(), guard)
    assert.match(await copy(page), /app\/failure\/page\.tsx/)
    editLoader(loader.replace('throw Error("PRIVATE_LOADER_MESSAGE")', 'return null'))
    await page.getByRole('heading', { name: 'Recovered' }).waitFor()
    assert.equal((await page.goto(server.url + '/missing')).status(), 404)
    assert.equal(await dialog(page).count(), 0)
    assert.deepEqual(errors, [])

    await page.goto(url)
    await ready(page)
    await button(page, 'Throw').click()
    await dialog(page).getByText(/^app\/page\.tsx:9:\d+$/).waitFor()
    const excerpt = dialog(page).getByRole('region', { name: 'Code excerpt' })
    await excerpt.waitFor()
    assert.equal((await excerpt.locator('.fault .num').textContent()).trim(), '9')
    assert.match(await excerpt.innerText(), /throw Error\("Click failed"\)/)
    assert.match(await copy(page), /Click failed[\s\S]*app\/page\.tsx:9:\d+[\s\S]*Call stack/)
    assert.match(await copy(page, 'Copy location'), /^app\/page\.tsx:9:\d+$/)
    await button(dialog(page), 'Minimize error').click()
    await button(page, 'Show errors').waitFor()
    await button(page, 'Save').click()
    assert.match(await copy(page), /Unhandled rejection[\s\S]*Save failed/)
    await button(dialog(page), 'Next error').click()
    await dialog(page).getByRole('heading', { name: 'Click failed' }).waitFor()
    await button(dialog(page), 'Previous error').click()
    await dialog(page).getByRole('heading', { name: 'Save failed' }).waitFor()
    await page.keyboard.press('ArrowRight')
    await dialog(page).getByRole('heading', { name: 'Click failed' }).waitFor()
    await page.reload()
    await ready(page)
    assert.equal(await page.locator('#__bless_issue').count(), 0)
    assert.equal(await button(page, 'Show errors').count(), 0)
    await draft.fill('crash')
    assert.match(await copy(page), /Render failed/)
    edit(app.replace('First edit', 'Render recovered').replace('draft === "crash"', 'false'))
    await page.getByRole('heading', { name: 'Render recovered' }).waitFor()
    assert.equal(await page.locator('#__bless_issue').count(), 0)
    assert.deepEqual(errors.filter(message => !/(Click|Save|Render) failed/.test(message)), [])

    // A browser exception is application-controlled text, including its stack.
    await page.evaluate(() => {
      const error = new Error('<img src=x onerror=bad()>\nFailed at ' + location.href)
      error.stack = 'at fn (file:///private/server.mjs:1:2)\n    at ' + location.origin + '/_bless/../secret.js:2:2'
      window.dispatchEvent(new ErrorEvent('error', { error }))
    })
    const report = await copy(page)
    assert.match(report, /<img src=x onerror=bad\(\)>/)
    assert.doesNotMatch(report, /secret\.js|private\/server/)
    assert.equal(await dialog(page).locator('img').count(), 0)
    assert.equal(await button(dialog(page), 'Copy location').count(), 0)
  } finally {
    await Promise.all([page.close(), phone.close(), server.stop()])
  }
}

async function production(browser, dir) {
  build(dir)
  const manifest = json(join(dir, '.bless/build/manifest.json'))
  for (const asset of manifest.assets) {
    if (asset.path.endsWith('.js')) assert.doesNotMatch(text(join(dir, '.bless/build', asset.file)), /__bless_issue|Copy error|Show errors/)
  }
  const server = await serve(dir, { engine: 'node' })
  try {
    const page = await tab(browser)
    const failure = await page.goto(server.url + '/failure')
    assert.equal(failure.status(), 500)
    assert.doesNotMatch(await failure.text(), /PRIVATE_LOADER_MESSAGE|__bless_issue|app\/failure|_bless\/dev/)
    assert.equal(await dialog(page).count(), 0)
    await page.close()
  } finally { await server.stop() }
}

mkdirSync(join(root, '.work'), { recursive: true })
const dir = mkdtempSync(join(root, '.work/overlay-'))
let browser
try {
  mkdirSync(join(dir, 'app/failure'), { recursive: true })
  writeFileSync(join(dir, 'app/page.tsx'), app)
  writeFileSync(join(dir, 'app/failure/page.tsx'), loader)
  writeFileSync(join(dir, 'tsconfig.json'), text(join(root, 'tests/fixture/tsconfig.json')))
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' })
  await production(browser, dir)
  for (const engine of ['node', 'blood']) await development(browser, dir, engine)
  console.log('Verified dev dialogs, clipboard fallback, focus, draft recovery and production exclusion')
} finally {
  await browser?.close()
  rmSync(dir, { recursive: true, force: true })
}
