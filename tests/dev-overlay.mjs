// Run with node tests/dev-overlay.mjs. All edits stay inside a disposable app.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { testSDK } from './test-sdk.mjs'
import { build, eventually, json, root, serve, text, watchErrors } from './support.mjs'

const app = `import { useState } from "react"
export default function Page() {
  const [draft, setDraft] = useState("")
  const title = "First edit"
  if (draft === "crash") throw Error("Render failed")
  return <main>
    <h1>{title}</h1>
    <textarea aria-label="Draft" value={draft} onChange={e => setDraft(e.target.value)} />
    <button title="${'Long line '.repeat(15)}" onClick={() => { throw Error("Click failed") }}>Throw</button>
    <button onClick={() => Promise.reject(Error("Save failed"))}>Save</button>
  </main>
}
import './styles.css'
import '../theme/inside.module.css'
import '../../shared/base.css'
`
const broken = app.replace('"First edit"', ';')
const loader = `export function load() { throw Error("PRIVATE_LOADER_MESSAGE") }
export default function Page() { return <h1>Recovered</h1> }`
const button = (target, name) => target.getByRole('button', { name, exact: true })
const dialog = page => page.getByRole('dialog')
const ready = page => page.locator('html[data-bless-ready="true"]').waitFor()
const guard = /PRIVATE_LOADER_MESSAGE|PRIVATE_ACTION_MESSAGE|PRIVATE_DRAFT|PRIVATE_QUERY|file:\/\//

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

async function checkWrapping(page, wrapped) {
  await dialog(page).getByText(/^app\/page\.tsx:9:\d+$/).filter({ visible: true }).waitFor()
  const excerpt = dialog(page).getByRole('region', { name: 'Code excerpt' })
  const wrap = button(dialog(page), 'Wrap lines')
  await excerpt.waitFor()
  const check = async expected => {
    assert.equal(await wrap.getAttribute('aria-pressed'), String(expected))
    assert.equal(await excerpt.evaluate(el => el.scrollWidth > el.clientWidth), !expected)
  }
  const code = await excerpt.textContent()
  await check(wrapped)
  await wrap.click()
  await check(!wrapped)
  assert.equal(await excerpt.textContent(), code)
  return excerpt
}

const vote = `export function action() { throw Error("PRIVATE_ACTION_MESSAGE") }
export default function Vote() {
  return <form method="post"><h1>Choose</h1>
    <input name="title" aria-label="Title" /><button>Choose</button>
  </form>
}`

async function actionRecovery(browser, dir, server) {
  const page = await tab(browser)
  const phone = await tab(browser)
  const file = join(dir,'app/vote/page.tsx')
  const errors = [watchErrors(page), watchErrors(phone)]
  const requests = []
  const url = server.url + '/vote?token=PRIVATE_QUERY'
  try {
    for (const view of [page,phone]) {
      await view.goto(url)
      await ready(view)
      view.on('request', r => {
        if (r.url() === url) requests.push([view === phone ? 'native' : 'enhanced',r.method()])
      })
      await view.getByLabel('Title').fill('PRIVATE_DRAFT')
    }
    // A failed enhanced action should leave uncontrolled values and focus intact.
    const response = page.waitForResponse(r => r.url() === url && r.request().method() === 'POST')
    await button(page,'Choose').click()
    const result = await response
    assert.equal(result.status(), 500)
    assert.doesNotMatch(await result.text(), guard)
    assert.match(await copy(page), /action\(\) failed[\s\S]*app\/vote\/page\.tsx|app\/vote\/page\.tsx[\s\S]*action\(\) failed/)
    await page.keyboard.press('Escape')
    await eventually(() => button(page,'Choose').evaluate(el => document.activeElement === el))
    assert.equal(await page.getByLabel('Title').inputValue(),'PRIVATE_DRAFT')
    // Bypass the submit event, as with a native submission before hydration.
    const failed = phone.waitForResponse(r => r.url() === url && r.request().method() === 'POST')
    await phone.locator('form').evaluate(form => form.submit())
    const native = await failed
    assert.equal(native.status(),500)
    assert.doesNotMatch(await native.text(), guard)
    await dialog(phone).waitFor()
    assert.match(await copy(phone), /Form action failed/)
    const recovered = phone.waitForResponse(r => r.url() === url && r.request().isNavigationRequest())
    writeFileSync(file, vote.replace('throw Error("PRIVATE_ACTION_MESSAGE")','return').replace('>Choose</h1>', '>Fixed</h1>'))
    const document = await recovered
    assert.equal(document.request().method(),'GET')
    assert.equal(document.status(),200)
    for (const view of [page,phone]) {
      await view.getByRole('heading',{name:'Fixed'}).waitFor()
      await view.locator('#__bless_issue').waitFor({state:'detached'})
    }
    assert.deepEqual(requests.filter(([,method]) => method === 'POST'),[['enhanced','POST'],['native','POST']])
    assert.equal(await page.getByLabel('Title').inputValue(),'PRIVATE_DRAFT')
    assert.deepEqual(errors.flat(),[])
  } finally {
    await Promise.all([page.close(),phone.close()])
  }
}

const styles = ['app/styles.css','theme/inside.module.css','../shared/base.css','../shared/tokens.css']
function resetStyles(dir) {
  for (const name of styles) writeFileSync(join(dir,name),name.endsWith('base.css') ? '@import "./tokens.css";' : '')
}

async function styleEdits(page, dir, restored) {
  const draft = page.getByLabel('Draft')
  let i = 0
  for (const name of styles) {
    const file = join(dir,name)
    for (const atomic of [false,true,false]) {
      const key = '--edit' + ++i
      const source = name.endsWith('base.css') ? '@import "./tokens.css";' : ''
      writeFileSync(atomic ? file+'.new' : file, source + ' :root { '+key+': yes }')
      if (atomic) renameSync(file+'.new',file)
      await eventually(async () => {
        const value = await draft.evaluate((el,k) => getComputedStyle(el).getPropertyValue(k).trim(), key)
        assert.equal(value, 'yes', name + ' did not refresh after ' + (atomic ? 'rename' : 'write') + ' ' + key)
        return true
      })
      await restored()
    }
  }
  // The old file watch cannot observe this recreation. The parent watch
  // must survive a failed build even though it is outside the app.
  const shared = join(dir,'../shared/tokens.css')
  rmSync(shared)
  await dialog(page).waitFor()
  writeFileSync(shared,':root { --back: yes }')
  await dialog(page).waitFor({state:'hidden'})
  await eventually(() => draft.evaluate(el => getComputedStyle(el).getPropertyValue('--back').trim() === 'yes'))
  await restored()
}

async function development(browser, dir, engine, bin) {
  const edit = contents => writeFileSync(join(dir, 'app/page.tsx'), contents)
  const editLoader = contents => writeFileSync(join(dir, 'app/failure/page.tsx'), contents)
  edit(broken)
  editLoader(loader)
  resetStyles(dir)
  writeFileSync(join(dir,'app/vote/page.tsx'), vote)
  const server = await serve(dir, { engine, mode: 'dev', bin })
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
    await styleEdits(page, dir, restored)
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
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
    await page.locator('main').evaluate(el => { el.dataset.theme = 'light' })
    await button(page, 'Throw').click()
    const excerpt = await checkWrapping(page, false)
    assert.equal(await dialog(page).evaluate(el => getComputedStyle(el).colorScheme), 'light')
    assert.equal((await excerpt.locator('.fault .num').textContent()).trim(), '9')
    assert.match(await excerpt.innerText(), /throw Error\("Click failed"\)/)
    const stack = dialog(page).locator('summary').filter({ hasText: /Call stack/ })
    assert.match(await stack.textContent(), /\d+/)
    await stack.click()
    assert.match(await dialog(page).locator('ol li').first().innerText(), /app\/page\.tsx:9:\d+/)
    const framework = dialog(page).locator('details details')
    assert.equal(await framework.evaluate(el => el.open), false)
    await framework.locator('summary').click()
    await framework.locator('li').first().waitFor()
    assert.match(await copy(page), /Click failed[\s\S]*app\/page\.tsx:9:\d+[\s\S]*Call stack/)
    assert.match(await copy(page, 'Copy location'), /^app\/page\.tsx:9:\d+$/)

    await phone.goto(url)
    await ready(phone)
    await button(phone, 'Throw').click()
    await checkWrapping(phone, true)
    await button(dialog(page), 'Minimize error').click()
    await button(page, 'Show errors').waitFor()
    await button(page, 'Save').click()
    assert.match(await copy(page), /Unhandled rejection[\s\S]*Save failed/)
    await button(dialog(page), 'Next error').click()
    await dialog(page).getByRole('heading', { name: 'Click failed' }).waitFor()
    const status = dialog(page).getByRole('status')
    assert.match(await status.textContent(), /2 of 2. Click failed/)
    assert.ok(await status.evaluate(el => el.offsetHeight <= 1))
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
    await actionRecovery(browser, dir, server)
  } finally {
    await Promise.all([page.close(), phone.close(), server.stop()])
  }
}

async function production(browser, dir, bin) {
  build(dir, process.env, bin)
  const output = bin ? '.vessel/build' : '.bless/build'
  const manifest = json(join(dir, output, 'manifest.json'))
  for (const asset of manifest.assets) {
    if (asset.path.endsWith('.js')) assert.doesNotMatch(text(join(dir, output, asset.file)), /__bless_issue|Copy error|Show errors/)
  }
  const server = await serve(dir, { engine: 'node', bin })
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
const workspace = mkdtempSync(join(root, '.work/overlay-'))
const dir = join(workspace,'site')
let browser
try {
  mkdirSync(join(dir, 'app/failure'), { recursive: true })
  mkdirSync(join(dir, 'theme'))
  mkdirSync(join(workspace, 'shared'))
  resetStyles(dir)
  writeFileSync(join(dir, 'app/page.tsx'), app)
  writeFileSync(join(dir, 'app/css.d.ts'), text(join(root, 'packages/blessjs/src/css.d.ts')))
  writeFileSync(join(dir, 'app/failure/page.tsx'), loader)
  writeFileSync(join(dir, 'tsconfig.json'), text(join(root, 'tests/fixture/tsconfig.json')))
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' })
  const bin = process.argv.includes('--packed') ? testSDK(dir) : undefined
  mkdirSync(join(dir,'app/vote'))
  writeFileSync(join(dir,'app/vote/page.tsx'), vote)
  await production(browser, dir, bin)
  for (const engine of ['node', 'blood']) await development(browser, dir, engine, bin)
  console.log('Verified local and workspace CSS edits, dev dialogs, clipboard fallback, focus, draft recovery, safe action recovery and production exclusion')
} finally {
  await browser?.close()
  rmSync(workspace, { recursive: true, force: true })
}
