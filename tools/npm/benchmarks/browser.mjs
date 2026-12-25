import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as pause } from 'node:timers/promises'
import { instrument } from '../../../standalone/lab/frames/observer.mjs'
import { launch } from '../../../standalone/tests/service.mjs'
import { round } from '../../../bench/http.mjs'
import { root, serve, text, watchErrors } from '../../../tests/support.mjs'

// Reuse the original scorecard observer, including both frame waits, and the
// frame study's timestamps. Only the temporary module's relative imports move.
export async function stopwatch() {
  const area = join(root,'.work')
  mkdirSync(area, {recursive:true})
  const dir = mkdtempSync(join(area,'vessel-observer-'))
  try {
    const file = join(dir,'observer.mjs')
    const code = instrument(text(join(root,'bench/browser.mjs'))).replaceAll('from "./','from "../../bench/')
    writeFileSync(file,code + '\nexport { firstPage, search, edit }\n')
    return await import(pathToFileURL(file))
  } finally { rmSync(dir,{recursive:true,force:true}) }
}

export async function editTrial(fixture, driver, browser, edits, variedRound) {
  const { app, env, bin, view } = fixture
  rmSync(join(app,'.vessel'),{recursive:true,force:true})
  const tab = await driver.newPage(browser)
  const {page} = tab
  const original = text(view)
  const documents = []
  page.on('request', req=>{ if (req.resourceType()==='document') documents.push(new URL(req.url()).pathname) })
  let server
  try {
    const start = performance.now()
    server = await serve(app,{bin,env,mode:'dev'})
    const first = await driver.firstPage(tab,{ ...server, engine:'blood' },'/records/blue-hour','blue-hour',start)
    await driver.search(page)
    const identity = await page.evaluate(()=>window.devTrial=crypto.randomUUID())
    await pause(350)
    const samples = []
    for (let i=1;i<=edits;i++) {
      const sample = await driver.edit(page,view,original,first.button,i)
      const { change, arm, first:a, second:b, elapsed } = sample
      const lower = round(Math.max(0,change-arm-.11))
      const upper = round(Math.min(change,elapsed-a-b)+.11)
      assert(lower<=upper && upper<=elapsed+.11)
      samples.push({ ...sample, lower, upper })
      // Rotate the display phase in a second, paired schedule from the frame lab.
      await pause(variedRound === undefined ? 120 : 95 + ((variedRound*17 + i*23) % 51))
    }
    assert.deepEqual(documents,['/records/blue-hour'])
    assert.equal(identity,await page.evaluate(()=>window.devTrial))
    assert.deepEqual(tab.errors,[])
    const rebuilds = [...server.logs().matchAll(/Updated in (\d+) ms/g)].map(m=>Number(m[1]))
    assert(rebuilds.length>=edits)
    return { verifiedMs:first.verifiedMs, interactiveMs:first.interactiveMs, rebuilds, samples }
  } finally {
    try { await server?.stop() } finally {
      writeFileSync(view,original)
      await tab.context.close()
    }
  }
}

export async function wireTrial(fixture,browser) {
  const {app,env,bin,exe,run} = fixture
  const file = join(app,'app/page.tsx')
  renameSync(join(app,'app'),join(app,'mixed'))
  mkdirSync(join(app,'app'))
  writeFileSync(file,'export default function Page() { return <h1>Hello</h1> }')
  try {
    run('npm',['run','build','--','--standalone'])
    const results = {}
    for (const mode of ['blood','standalone']) {
      const server = mode === 'blood' ? await serve(app,{bin,env}) : await launch(exe,{cwd:env.HOME})
      const page = await browser.newPage()
      const errors = watchErrors(page)
      try {
        const request = await page.goto(server.url+'/')
        assert.equal(request.status(),200)
        const html = await request.text()
        assert.match(html,/<h1>Hello<\/h1>/)
        if (html.includes('id="__bless"')) await page.locator('html[data-bless-ready="true"]').waitFor()
        assert.equal(await page.textContent('h1'),'Hello')
        const scripts = await page.evaluate(()=>performance.getEntriesByType('resource')
          .filter(e=>new URL(e.name).pathname.endsWith('.js'))
          .map(e=>({ url:new URL(e.name).pathname, bytes:e.encodedBodySize, decoded:e.decodedBodySize })))
        assert.deepEqual(errors,[])
        results[mode] = { htmlBytes:Buffer.byteLength(html), scripts, jsBytes:scripts.reduce((n,s)=>n+s.bytes,0) }
      } finally {
        await page.close()
        await server.stop()
      }
    }
    return results
  } finally {
    rmSync(join(app,'app'),{recursive:true})
    renameSync(join(app,'mixed'),join(app,'app'))
  }
}
