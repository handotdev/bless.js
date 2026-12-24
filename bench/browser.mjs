import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { gzipSync } from "node:zlib"
import { chromium } from "playwright"
import { appPath } from "./fixture.mjs"
import { round, validateHTML } from "./http.mjs"
import { clean, withServer } from "./system.mjs"

export async function openBrowser() {
  return chromium.launch({ channel: "chrome", headless: true, args: ["--disable-background-networking"] })
}

export async function newPage(browser) {
  const context = await browser.newContext({
    viewport: { width: 1024, height: 900 }, deviceScaleFactor: 1,
    extraHTTPHeaders: { "accept-encoding": "identity" }
  })
  const page = await context.newPage()
  const errors = []
  const responses = []
  page.on("response", response => responses.push(response))
  page.on("pageerror", error => errors.push(error.message))
  page.on("console", message => {
    if (message.type() === "error" && !message.text().includes("404 (Not Found)")) errors.push(message.text())
    if (message.type() === "warning" && /hydrat|did not match/i.test(message.text())) errors.push(message.text())
  })
  page.on("request", request => {
    if (!request.url().startsWith("http://127.0.0.1:")) errors.push("Non-local browser request")
  })
  return { context, page, errors, responses }
}

// A server-rendered button alone cannot pass. Wait for a real state update.
// Retry at display cadence so a click made before hydration isn't counted.
async function interactive(page, slug, navigate) {
  return page.evaluate(async ({ slug, navigate }) => {
    const start = performance.now()
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
    if (navigate) document.querySelector("main a").click()
    while (performance.now() - start < 25000) {
      const main = document.querySelector("main")
      if (main?.dataset.record !== slug || main.querySelectorAll("li").length !== 12) {
        await frame()
        continue
      }
      const button = main.querySelector("button")
      const prior = button.textContent
      button.click()
      await frame()
      if (button.isConnected && button.textContent !== prior && /^Picks [1-9]/.test(button.textContent)) {
        return { button: button.textContent, serial: main.dataset.serial, ms: performance.now() - start }
      }
    }
    throw new Error("No interactive control with the expected route and tracks")
  }, { slug, navigate })
}

async function firstPage(tab, server, path, slug, start) {
  const { page } = tab
  const response = await page.goto(server.url + path, { waitUntil: "commit", timeout: 45000 })
  assert.equal(response.status(), 200)
  if (server.engine !== "next") assert.equal(response.headers()["x-bless-engine"], server.engine)
  // Both timings refer to a single first request. Don't warm the server with an HTTP readiness poll.
  const [document, control] = await Promise.all([
    response.body().then(buffer => {
      const html = buffer.toString()
      const serial = validateHTML(html, slug)
      return { html, serial, verifiedMs: round(performance.now() - start) }
    }),
    interactive(page, slug, false).then(value => ({ ...value, interactiveMs: round(performance.now() - start) }))
  ])
  assert.equal(document.serial, control.serial, "Hydration must retain server data")
  await page.waitForLoadState("load")
  const textAndStyle = await page.evaluate(() => {
    const style = selector => getComputedStyle(document.querySelector(selector))
    const main = document.querySelector("main")
    return {
      text: main.innerText.replace(main.dataset.serial, "<uuid>").replace(/Picks \d+/, "Picks <count>"),
      layout: document.querySelector("header").innerText,
      font: style("h1").font, paper: style("body").backgroundColor, button: style("button").backgroundColor
    }
  })
  assert.equal(textAndStyle.paper, "rgb(250, 246, 236)", "Stylesheet was not applied")
  assert.equal(textAndStyle.button, "rgb(172, 34, 21)")
  assert.equal(textAndStyle.layout, "FREQUENCY FM")
  assert.equal(textAndStyle.font.includes("Georgia"), true)
  return { ...document, ...control, textAndStyle }
}

async function search(page) {
  await page.getByRole("textbox", { name: "Search" }).fill("blue")
  await page.waitForFunction(() => document.querySelectorAll("li").length === 1)
  assert.equal(await page.locator("li").textContent(), "Blue Hour")
}

const gzip = input => gzipSync(input, { level: 6 }).length

async function capture(responses) {
  const resources = []
  for (const response of responses) {
    const path = new URL(response.url()).pathname
    const type = response.request().resourceType()
    const contentType = response.headers()["content-type"] || ""
    const script = type === "script" || /(?:java|ecma)script/.test(contentType)
    if (!(script || ["document", "stylesheet", "fetch", "xhr"].includes(type))) continue
    assert.equal(response.status(), 200, "Unexpected status on " + path)
    const encoding = response.headers()["content-encoding"] || "identity"
    assert.equal(encoding, "identity", "Browser response compression differed on " + path)
    const bytes = await response.body()
    resources.push({ path, type, script, bytes: bytes.length, gzip: gzip(bytes), encoding })
  }
  const scripts = resources.filter(resource => resource.script)
  const jsGzip = scripts.reduce((total, resource) => total + resource.gzip, 0)
  const jsBytes = scripts.reduce((total, resource) => total + resource.bytes, 0)
  return { resources, jsGzip, jsBytes }
}

function inlineScripts(html) {
  const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, attrs, code]) => code && !/\bsrc=|type=["']application\/json/.test(attrs))
    .map(([, , code]) => code)
  const source = scripts.join("\n")
  return { count: scripts.length, bytes: Buffer.byteLength(source), gzip: source ? gzip(source) : 0 }
}

export async function browserTrial(browser, server, { detail, screenshot, start, prepared } = {}) {
  const tab = prepared ?? await newPage(browser)
  try {
    const { page, responses } = tab
    const slug = detail ? "blue-hour" : "index"
    const path = detail ? "/records/blue-hour" : "/"
    const target = detail ? "index" : "blue-hour"
    const first = await firstPage(tab, server, path, slug, start ?? performance.now())
    if (screenshot) await page.screenshot({ path: screenshot })
    await search(page)
    await page.waitForLoadState("networkidle")
    const split = responses.length
    assert.equal(responses.some(r => new URL(r.url()).pathname === (detail ? "/" : "/records/blue-hour")),
      false, "Navigation destination fetched ahead of click")
    const nav = await interactive(page, target, true)
    assert.notEqual(nav.serial, first.serial, "Navigation did not load a fresh route")
    assert.equal(new URL(page.url()).pathname, detail ? "/" : "/records/blue-hour")
    await page.waitForTimeout(120)
    assert.equal(responses.filter(r => r.request().resourceType() === "document").length, 1,
      "Expected a client navigation")
    const initial = await capture(responses.slice(0, split))
    const navigation = await capture(responses.slice(split))
    assert.ok(initial.jsGzip > 0, "Expected external JavaScript")
    assert.ok(navigation.resources.some(r => ["fetch", "xhr"].includes(r.type)), "No navigation data fetched")
    assert.deepEqual(tab.errors, [])
    return {
      slug, textAndStyle: first.textAndStyle,
      ...(start == null ? {} : { button: first.button }),
      verifiedMs: first.verifiedMs, interactiveMs: first.interactiveMs, serial: first.serial,
      initial, inline: inlineScripts(first.html), navMs: round(nav.ms), navigation
    }
  } finally { await tab.context.close() }
}

async function edit(page, file, original, button, n) {
  const heading = "Listening room " + String(n).padStart(2, "0")
  const changed = original.replace("<h1>Listening room</h1>", "<h1>" + heading + "</h1>")
  assert.notEqual(changed, original)
  // Arm the observer before the write. One paint opportunity lies between the two frames.
  await page.evaluate(heading => {
    window.benchRepaint = new Promise(resolve => {
      const observer = new MutationObserver(() => {
        if (document.querySelector("h1")?.textContent !== heading) return
        observer.disconnect()
        requestAnimationFrame(() => requestAnimationFrame(() => resolve({
          heading: document.querySelector("h1")?.textContent,
          query: document.querySelector("input")?.value,
          button: document.querySelector("button")?.textContent,
          matches: document.querySelectorAll("li").length
        })))
      })
      observer.observe(document.body, { subtree: true, characterData: true, childList: true })
      setTimeout(() => { observer.disconnect(); resolve(null) }, 12000)
    })
  }, heading)
  const start = performance.now()
  writeFileSync(file, changed)
  const after = await page.evaluate(() => window.benchRepaint)
  const ms = round(performance.now() - start)
  assert.deepEqual(after, { heading, query: "blue", button, matches: 1 }, "Edit timed out, reloaded or lost state")
  return ms
}

export async function devTrial(browser, engine, edits) {
  clean(engine)
  const tab = await newPage(browser)
  const file = join(appPath(engine), "app/view.tsx")
  const original = readFileSync(file, "utf8")
  try {
    return await withServer(engine, "dev", async server => {
      const first = await firstPage(tab, server, "/records/blue-hour", "blue-hour", server.start)
      await search(tab.page)
      await tab.page.waitForTimeout(350) // settle the initial HMR connection
      const editsMs = []
      for (let i = 1; i <= edits; i++) {
        editsMs.push(await edit(tab.page, file, original, first.button, i))
        await tab.page.waitForTimeout(120)
      }
      assert.deepEqual(tab.errors, [])
      return {
        engine, readyMs: server.readyMs, verifiedMs: first.verifiedMs, interactiveMs: first.interactiveMs,
        textAndStyle: first.textAndStyle, editsMs, argv: server.argv, log: server.log().slice(-1000)
      }
    })
  } finally {
    if (readFileSync(file, "utf8") !== original) writeFileSync(file, original)
    await tab.context.close()
  }
}
