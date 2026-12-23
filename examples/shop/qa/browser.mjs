// Run from examples/shop against a loopback server with a disposable shop DB.
// Optional .work/axe.min.js is pinned and checked before being used.
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { chromium } from "playwright"

const [engine = "blood", port = "3169"] = process.argv.slice(2)
assert.ok(["blood", "node"].includes(engine) && /^\d+$/.test(port) && Number(port) <= 65535)
const base = `http://127.0.0.1:${port}`
const output = `.work/qa-${engine}`
mkdirSync(output, { recursive: true })
const appHash = createHash("sha256")
for (const dir of ["app", "lib", "public"]) {
  for (const file of readdirSync(dir, { recursive: true }).sort()) {
    const path = dir + "/" + file
    if (statSync(path).isFile()) appHash.update(path).update("\0").update(readFileSync(path))
  }
}
const axe = existsSync(".work/axe.min.js")
if (axe) assert.equal(createHash("sha256").update(readFileSync(".work/axe.min.js")).digest("hex"),
  "29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c", "Use the pinned axe-core 4.14.1 bundle")

const browser = await chromium.launch({ channel: "chrome", headless: true })
const checks = [], issues = [], audits = [], images = []
const report = { run: new Date().toISOString(), engine, chrome: browser.version(), node: process.version,
  sourceSHA256: appHash.digest("hex"), checks, issues, audits, images }

async function page(options = {}) {
  const tab = await browser.newPage(options)
  tab.setDefaultTimeout(7000)
  tab.on("pageerror", error => issues.push(error.message))
  tab.on("console", message => {
    if (["error", "warning"].includes(message.type())) issues.push(message.text())
  })
  tab.on("request", request => {
    if (!request.url().startsWith(base + "/")) issues.push("Unexpected external request")
  })
  return tab
}

async function open(tab, path) {
  const response = await tab.goto(base + path)
  assert.equal(response.status(), 200, path)
  assert.equal(response.headers()["x-bless-engine"], engine)
  await tab.evaluate(() => document.fonts.ready)
  assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} overflows`)
}

async function shot(tab, name, fullPage = false) {
  const file = engine + "-" + name + ".jpg"
  await tab.screenshot({ path: output + "/" + file, fullPage, scale: "css", quality: 92, animations: "disabled" })
  images.push(file)
}

async function tabTo(tab, selector) {
  for (let i = 0; i < 22; i++) {
    if (await tab.evaluate(s => document.activeElement.matches(s), selector)) return
    await tab.keyboard.press("Tab")
  }
  assert.fail("Tab did not reach " + selector)
}

async function review() {
  for (const width of [1440, 390, 320]) {
    const mobile = width < 600
    const tab = await page({ viewport: { width, height: mobile ? 844 : 950 }, hasTouch: mobile, isMobile: mobile })
    for (const path of ["/", "/records/blue-hour", "/saved", "/?q=zzzzz"]) {
      await open(tab, path)
      await tab.waitForFunction(() => document.querySelector(".counter")?.textContent === "0")
      if (path === "/") {
        assert.equal(await tab.locator("li[data-slug]").count(), 12)
        await tab.evaluate(() => Promise.all([...document.images].map(image => {
          image.loading = "eager"
          return image.decode()
        })))
        if (width === 1440) await shot(tab, "catalog")
        if (width === 390) await shot(tab, "phone")
      }
      if (path === "/records/blue-hour" && width === 1440) await shot(tab, "blue-hour", true)
      if (path === "/saved" && width === 390) await shot(tab, "empty")
      if (!axe) continue
      await tab.addScriptTag({ path: ".work/axe.min.js" })
      const audit = await tab.evaluate(async () => {
        const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]
        const result = await window.axe.run(document, { runOnly: { type: "tag", values: tags } })
        return { axe: result.testEngine.version, passes: result.passes.length,
          violations: result.violations.map(item => item.id), incomplete: result.incomplete.map(item => item.id) }
      })
      audits.push({ path, width, ...audit })
      assert.deepEqual(audit.violations, [], path + " at " + width)
    }
    await tab.close()
  }
  checks.push("12 sleeves decoded, no page overflow at 1440, 390 and 320 CSS px")
}

async function keyboard() {
  const tab = await page()
  const pickup = '[data-save="blue-hour"]'
  await open(tab, "/")
  await tab.waitForSelector(pickup + ":enabled")
  await tab.keyboard.press("Tab")
  assert.ok(await tab.locator(".skip:focus-visible").count())
  await tab.keyboard.press("Enter")
  await tab.waitForFunction(() => document.activeElement.matches("#content"))
  await tab.keyboard.press("/")
  await tab.keyboard.type("Blue")
  await tab.waitForFunction(() => document.querySelectorAll("li[data-slug]").length === 1)
  assert.equal(new URL(tab.url()).searchParams.get("q"), "Blue")
  // A fragment navigation followed by replaceState creates two entries for
  // the same pathname, each with its own catalog query.
  await tab.goBack()
  await tab.waitForFunction(() => document.querySelectorAll("li[data-slug]").length === 12)
  assert.equal(await tab.getByLabel("Search records").inputValue(), "")
  await tab.goForward()
  await tab.waitForFunction(() => document.querySelectorAll("li[data-slug]").length === 1)
  assert.equal(await tab.getByLabel("Search records").inputValue(), "Blue")
  checks.push("Native skip link and same-path query restoration after replaceState")
  await tabTo(tab, '[aria-label="List view"]')
  await tab.keyboard.press("Space")
  await tab.waitForSelector('ul[data-view="list"]')
  await tabTo(tab, 'a[href="/records/blue-hour"]')
  await tab.keyboard.press("Enter")
  await tab.waitForSelector("main h1:focus")
  assert.match(await tab.title(), /Blue Hour/)
  await tabTo(tab, pickup)
  await tab.keyboard.press("Space")
  await tab.waitForSelector(pickup + '[aria-pressed="true"]')
  await tab.goBack()
  await tab.waitForSelector('ul[data-view="list"]')
  assert.equal(await tab.getByLabel("Search records").inputValue(), "Blue")
  assert.equal(await tab.locator("li[data-slug]").count(), 1)
  await tab.goForward()
  await tab.waitForSelector("main h1:focus")
  await tab.reload()
  await tab.waitForSelector(pickup + '[aria-pressed="true"]')
  checks.push("Tab and Enter, keyboard search, list view, heading focus, Back, Forward and save across reload")

  const stranger = await page()
  await open(stranger, "/saved")
  await stranger.getByText("Your crate is empty").waitFor()
  assert.equal(await stranger.locator("li[data-slug]").count(), 0)
  await stranger.close()

  const plain = await page({ javaScriptEnabled: false })
  await plain.context().addCookies(await tab.context().cookies())
  await open(plain, "/saved")
  await plain.getByRole("link", { name: "Blue Hour", exact: true }).waitFor()
  await open(plain, "/")
  await plain.getByLabel("Search records").fill("Sato")
  await plain.getByLabel("Search records").press("Enter")
  await plain.waitForURL("**/?q=Sato")
  assert.equal(await plain.locator("li[data-slug]").count(), 1)
  await plain.getByRole("link", { name: "Blue Hour", exact: true }).click()
  await plain.getByRole("heading", { name: "Blue Hour" }).waitFor()
  assert.equal(await plain.locator("ol li").count(), 6)
  await plain.close()
  checks.push("Second session empty, JavaScript-disabled saved list, search and tracklist")
  await open(tab, "/saved")
  await tab.getByRole("button", { name: "Remove Blue Hour" }).click()
  await tab.getByText("Your crate is empty").waitFor()
  checks.push("Removal and empty saved view")
  await tab.close()
}

async function touch() {
  const tab = await page({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await open(tab, "/")
  await tab.waitForSelector('[data-save="blue-hour"]:enabled')
  await tab.getByRole("combobox", { name: "Filter by genre" }).selectOption("Jazz")
  assert.equal(await tab.locator("li[data-slug]").count(), 3)
  await tab.getByLabel("Search records").fill("Sato")
  assert.equal(await tab.locator("li[data-slug]").count(), 1)
  const { x, y, width, height } = await tab.locator(".sleeve").boundingBox()
  await tab.touchscreen.tap(x + width / 2, y + height / 2)
  await tab.getByRole("heading", { name: "Blue Hour" }).waitFor()
  await tab.goBack()
  await tab.waitForSelector('ul[data-view="grid"]')
  assert.equal(await tab.getByRole("combobox", { name: "Filter by genre" }).inputValue(), "Jazz")
  assert.equal(await tab.getByLabel("Search records").inputValue(), "Sato")
  await tab.getByLabel("Search records").fill("ZZZZ")
  await tab.getByRole("link", { name: "Clear all filters" }).tap()
  assert.equal(await tab.locator("li[data-slug]").count(), 12)
  checks.push("Touch emulation, genre selection, sleeve hit area and empty search recovery")
  await tab.close()
}

try {
  await review()
  await keyboard()
  await touch()
  assert.deepEqual(issues, [])
  console.log(engine, checks, audits.length, "axe scans")
  writeFileSync(output + "/report.json", JSON.stringify(report, null, 2) + "\n")
} finally {
  await browser.close()
}
