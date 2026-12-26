// Exercise the installed development client, including edits where the
// module and the loader return value must become visible in the same commit.
import assert from 'node:assert/strict'
import { renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { chromium } from 'playwright'
import { text, watchErrors } from './support.mjs'

export async function checkRefresh(app, server) {
  const file = join(app, 'app/counter/page.tsx')
  const original = text(file)
  const save = source => writeFileSync(file, source)
  const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME} : {channel:'chrome'})
  const page = await browser.newPage()
  page.setDefaultTimeout(8000)
  const errors = watchErrors(page)
  const documents = [], events = []
  page.on('request', request=>{
    if (request.resourceType()==='document') documents.push(request.url())
  })
  page.on('response', response=>{
    if (new URL(response.url()).pathname==='/_bless/dev')
      response.json().then(event=>events.push(event)).catch(()=>{})
  })
  const title = value => page.getByRole('heading',{name:value,exact:true}).waitFor()
  try {
    await page.goto(server.url+'/counter')
    await page.locator('html[data-bless-ready="true"]').waitFor()
    await page.getByRole('button').click()
    await page.getByText('Count 1').waitFor()
    const token = await page.evaluate(()=>window.refreshIdentity=crypto.randomUUID())
    const first = original.replace('Hello','First edit')
    for (const [code,heading] of [[first,'First edit'], [original,'Hello'], [first,'First edit']]) {
      save(code)
      await title(heading)
    }
    // A previously retired URL must register again on an exact undo.
    assert(events.some(event=>event.hint?.modules.length))
    for (const {hint} of events) if (hint) {
      for (const url of hint.modules) assert.match(url,/^\/_bless\/[a-z\d-]+\.js$/i)
    }
    // The filename was never an authorized browser module.
    save('import { hidden } from "./private.server"\n' + first.replace('First edit','{hidden}'))
    const issue = page.locator('#__bless_issue')
    await issue.waitFor()
    assert.doesNotMatch(await issue.innerText(),/private\.server|hidden/)
    const loaded = `export function load() { return {record: {label: "Server value"}} }
      export default function Page({data}: {data: ReturnType<typeof load>}) { return <h1>{data.record.label}</h1> }`
    save(loaded)
    await title('Server value')
    await issue.waitFor({state:'detached'})
    const changed = loaded.replaceAll('record', 'article').replace('Server value','New data shape')
    save(changed)
    await title('New data shape')
    // First truncate, then simulate an editor that writes via atomic rename.
    save('')
    await pause(12)
    save(loaded)
    await title('Server value')
    writeFileSync(file + '.tmp',original)
    renameSync(file + '.tmp',file)
    await title('Hello')
    // The rename itself can trigger a rebuild while leaving a stale watch
    // on the replaced inode. Verify a later ordinary save still arrives.
    save(first)
    await title('First edit')
    save(original)
    await title('Hello')
    await page.getByText('Count 1').waitFor()
    assert.equal(await page.evaluate(()=>window.refreshIdentity),token)
    assert.deepEqual(documents,[server.url+'/counter'])
    assert.deepEqual(errors,[])
    console.log('Verified stateful edits, undo, server boundary recovery, loader shape changes, truncation and atomic save')
  } finally {
    if (text(file)!==original) save(original)
    await browser.close()
  }
}
