// Build the documented upload page in an actual packed app. Both native
// submission and hydrated fetch must send real multipart bytes exactly once.
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { command, json, root, serve, text } from './support.mjs'
import { testSDK } from './test-sdk.mjs'

const dir = mkdtempSync(join(root,'.work/upload-'))
const app = join(dir,'notes')
const env = { ...process.env, VESSEL_RUNTIME_CACHE:join(dir,'cache'), npm_config_offline:'true' }
let browser

async function checkHTTP(server) {
  const post = (form, origin = server.url) => server.get('/', {method:'POST', headers:{origin}, body:form, redirect:'manual'})
  const good = new FormData()
  good.append('note', new File(['Hello blue world'], 'blue.txt'))
  const response = await post(good)
  assert.equal(response.status,303)
  assert.equal(response.headers.get('location'),'/?words=3')
  assert.match(response.headers.get('cache-control'),/no-store/)
  assert.equal((await post(good,'https://wrong.example')).status,403)
  const large = new FormData()
  large.append('note',new File([new Uint8Array(1024*1024)],'big.txt'))
  assert.equal((await post(large)).status,413)
  const bad = await post(new URLSearchParams('note=name'))
  assert.equal(bad.status,422)
  assert.match(await bad.text(),/Choose a nonempty text file/)
}

async function checkBrowser(server, javaScriptEnabled) {
  const page = await browser.newPage({javaScriptEnabled})
  page.setDefaultTimeout(8000)
  const errors = [], posts = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', q => { if (q.method() === 'POST') posts.push(q) })
  try {
    await page.goto(server.url)
    if (javaScriptEnabled) await page.locator('html[data-bless-ready="true"]').waitFor()
    const input = page.getByLabel('Note')
    const submit = page.getByRole('button',{name:'Count words'})
    const upload = async (name, buffer) => {
      await input.setInputFiles({name, mimeType:'text/plain', buffer})
      const response = page.waitForResponse(r => r.request().method() === 'POST')
      await submit.click()
      return response
    }
    const invalid = await upload('large.txt', Buffer.alloc(65537))
    assert.equal(invalid.status(),422)
    await page.getByRole('alert').waitFor()
    if (javaScriptEnabled) {
      assert.match(await input.inputValue(),/large.txt$/)
      assert.equal(invalid.request().resourceType(),'fetch')
    } else assert.equal(invalid.request().resourceType(),'document')
    const accepted = await upload('valid.txt',Buffer.from('Hello\nVessel\t東京 🌿'))
    assert.equal(accepted.status(),303)
    await page.getByText('Words: 4').waitFor()
    assert.equal(new URL(page.url()).search,'?words=4')
    await page.reload()
    await page.getByText('Words: 4').waitFor()
    assert.equal(posts.length,2)
    for (const post of posts) assert.match(post.headers()['content-type'],/^multipart\/form-data; boundary=/)
    assert.deepEqual(errors,[])
  } finally { await page.close() }
}

try {
  mkdirSync(join(app,'app'), {recursive:true})
  const bin = testSDK(app)
  const guide = text(join(app,'node_modules/vessel-react/README.md'))
  const sample = guide.split('## Read a file in a page action')[1].split('```tsx\n')[1].split('```')[0]
  copyFileSync(join(root,'tests/fixture/tsconfig.json'),join(app,'tsconfig.json'))
  writeFileSync(join(app,'app/page.tsx'),sample)
  command(app,['build'],env,bin)
  const manifest = join(app,'.vessel/build/manifest.json')
  const {id,routes} = json(manifest)
  assert.equal(routes[0].browser.multipart,true)
  assert.throws(() => command(app,['build','--standalone','--offline'],env,bin), /Multipart actions in app\/page.tsx/)
  assert.equal(json(manifest).id,id)
  if (process.argv.includes('--browser'))
    browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {channel:'chrome'})
  for (const engine of ['blood','node']) for (const mode of ['start','dev']) {
    const server = await serve(app, { engine,mode,bin,env })
    try {
      await checkHTTP(server)
      if (browser) {
        await checkBrowser(server,true)
        if (mode === 'start') await checkBrowser(server,false)
      }
      console.log(engine,mode,'verified multipart forms, errors, redirects and upload limits' + (browser ? ' in Chrome' : ''))
    } catch (error) { console.error(server.logs()); throw error }
    finally { await server.stop() }
  }
} finally {
  await browser?.close()
  rmSync(dir,{recursive:true,force:true})
}
