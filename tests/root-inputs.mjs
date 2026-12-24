// Imports need not live under app/. Keep the React tree mounted when either
// graph changes and do not trigger loaders for unrelated files in the root.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright'
import { build, evidence, eventually, json, root, serve, text, watchErrors } from './support.mjs'

const dir = mkdtempSync(join(process.env.BLESS_TEST_TREE ?? join(root,'.work'),'root-inputs-'))
const report = { started:new Date(), runtime:process.env.BLESS_TEST_SHA ?? 'working tree', checks:[], passed:false }
const marker = 'BLESS_ROOT_NOTE_7d215ae2'
const put = (file,contents) => writeFileSync(join(dir,file),contents)
const data = title => JSON.stringify({title,privateNote:marker})
const theme = name => '@import "./palette.css"; :root { --theme: '+name+' }'
const sheet = name => '.play { --side: '+name+' }'
const page = `import { useState } from "react"
import type { PageProps } from "blessjs"
import "../theme.css"
import styles from "../player.module.css"
import record from "../record.json"

export async function load() { return { title: record.title } }
export default function Page({ data }: PageProps<typeof load>) {
  const [n,setN] = useState(0)
  return <main><h1>{data.title}</h1>
    <button className={styles.play} onClick={() => setN(n + 1)}>Play {n}</button>
  </main>
}`
let browser
async function exercise(engine) {
  put('app/page.tsx',page)
  put('theme.css',theme('paper'))
  put('palette.css',':root { --ink: blue }')
  put('player.module.css',sheet('front'))
  put('record.json',data('Blue'))
  const server = await serve(dir,{engine,mode:'dev'})
  const tab = await browser.newPage()
  const errors = watchErrors(tab)
  const visits = []
  const mark = name => {
    report.checks.push({engine,name})
    console.log('  ✓ '+engine+'  '+name)
  }
  try {
    tab.setDefaultTimeout(4500)
    const response = await tab.goto(server.url)
    assert.equal(response.headers()['x-bless-engine'],engine)
    assert.ok(!(await response.text()).includes(marker))
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await tab.getByRole('button',{name:'Play 0'}).click()
    const token = await tab.evaluate(()=>window.retained = Math.random())
    const observed = () => tab.evaluate(()=>{
      const button=document.querySelector('button')
      const val=name=>getComputedStyle(button).getPropertyValue(name).trim()
      return [val('--theme'),val('--ink'),val('--side'),document.querySelector('h1')?.textContent,button.textContent,window.retained]
    })
    const expect = async (...state)=>{
      await eventually(async()=>{assert.deepEqual(await observed(),[...state,'Play 1',token]); return true})
      visits.push(state)
    }
    await expect('paper','blue','front','Blue')
    put('theme.css',theme('dark'))
    await expect('dark','blue','front','Blue')
    put('record.json',data('Hour'))
    await expect('dark','blue','front','Hour')
    assert.ok(!(await (await server.get('/')).text()).includes(marker))
    mark('Root stylesheet and server-only JSON update the mounted page independently')
    put('palette.next',':root { --ink: red }')
    renameSync(join(dir,'palette.next'),join(dir,'palette.css'))
    await expect('dark','red','front','Hour')
    put('player.module.css',sheet('back'))
    await expect('dark','red','back','Hour')
    put('player.module.css',sheet('front'))
    await expect('dark','red','front','Hour')
    mark('Transitive CSS, atomic replacement, CSS module edit and exact undo retain the button')
    const replacement=engine+'-replacement.json'
    put('app/page.tsx',page.replace('../record.json','../'+replacement))
    await tab.locator('#__bless_issue').waitFor()
    assert.ok(!server.logs().includes(marker))
    // The replacement is not in either successful graph yet. A save of its
    // *existing* name must recover even if the first write was incomplete.
    const prior = server.logs().length
    put(replacement,'{')
    await eventually(()=>server.logs().slice(prior).includes(replacement))
    put(replacement,data('Repaired'))
    await tab.locator('#__bless_issue').waitFor({state:'detached'})
    await expect('dark','red','front','Repaired')
    // Wait for the complete edit before testing a file with no consumers.
    await wait(100)
    const revision=()=>json(join(dir,'.bless/dev/manifest.json')).id
    const last=revision()
    put('record.json',data('Old input'))
    put('draft.json',data('Unrelated'))
    await wait(280)
    assert.equal(revision(),last)
    assert.deepEqual(errors,[])
    mark('A missing then invalid input recovers on save. Retired and unused JSON trigger no extra build')
    // Replace the inode like an editor doing an atomic save, then continue
    // editing that path. Each write must reach the mounted page only once.
    const edited = label => page.replace('../record.json','../'+replacement)
      .replace('{data.title}', '{data.title} '+label)
    put('page.next',edited('A'))
    renameSync(join(dir,'page.next'),join(dir,'app/page.tsx'))
    await expect('dark','red','front','Repaired A')
    await wait(150)
    for (const label of ['B','C','B']) {
      const offset = server.logs().length
      put('app/page.tsx',edited(label))
      await expect('dark','red','front','Repaired '+label)
      await wait(150)
      assert.equal(server.logs().slice(offset).match(/Updated in /g)?.length,1)
    }
    assert.deepEqual(errors,[])
    mark('Atomic page replacement, ordinary edits and undo retain state with one update per write')
    report[engine]=visits
  } finally {
    await tab.close()
    await server.stop()
  }
}
try {
  mkdirSync(join(dir,'app'))
  put('tsconfig.json',text('tests/fixture/tsconfig.json'))
  browser=await chromium.launch({channel:'chrome',headless:true})
  report.chrome=browser.version()
  for(const engine of ['blood','node']) await exercise(engine)
  const single=build(dir)
  assert.match(single,/· 1 route ·/)
  mkdirSync(join(dir,'app','next'))
  put('app/next/page.tsx','export default function Next(){return <main>Next</main>}')
  const plural=build(dir)
  assert.match(plural,/· 2 routes ·/)
  report.builds=[single,plural]
  report.passed=true
} catch(error) {
  report.failure=error.message.slice(0,440)
  throw error
} finally {
  await browser?.close()
  rmSync(dir,{recursive:true,force:true})
  mkdirSync(join(evidence,'integration'),{recursive:true})
  const name=process.env.BLESS_TEST_SHA?'packed-root-inputs.json':'root-inputs.json'
  writeFileSync(join(evidence,'integration',name),JSON.stringify({...report,finished:new Date()},null,2)+'\n')
}
