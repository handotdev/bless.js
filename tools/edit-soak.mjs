// This is a longevity check, not the comparative edit-speed benchmark.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, statSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { stats, round } from '../bench/http.mjs'
import { provenance, prepareMeter, snapshot } from '../bench/system.mjs'
import { root, serve, watchErrors, text, digest } from '../tests/support.mjs'
import assert from 'node:assert/strict'

const [label='edits', count='500',engine='blood'] = process.argv.slice(2)
const undo=process.argv.includes('--undo')
const collect=process.argv.includes('--gc')
assert.match(label,/^[a-zA-Z0-9_-]+$/)
assert.ok(['blood','node'].includes(engine))
const n = Number(count)
assert.ok(Number.isInteger(n) && n>0 && n<=5000)
const file = join(root,'evidence/soak',label+'.json')
mkdirSync(join(root,'evidence/soak'),{recursive:true})
assert.ok(!existsSync(file),'Use a fresh label')
const app=mkdtempSync(join(root,'.work/edits-'))
const report={time:new Date(),n,engine,collect,pattern:undo?'alternate field and exact source':'unique edits',
  host:provenance([engine]),meter:prepareMeter(),source:digest('tools/edit-soak.mjs'),
  command:'node tools/edit-soak.mjs '+process.argv.slice(2).join(' '),samples:[],elapsed:[],passed:false}
let browser,server
function disk() {
  const path=join(app,'.bless')
  const sizes=readdirSync(path,{recursive:true}).map(f=>statSync(join(path,f))).filter(f=>f.isFile())
  return {files:sizes.length,KiB:round(sizes.reduce((v,s)=>v+s.size,0)/1024)}
}
function save() { writeFileSync(file,JSON.stringify(report,null,2)+'\n') }
try {
  for(const name of ['app','lib','public','tsconfig.json']) cpSync(join(root,'tests/fixture',name),join(app,name),{recursive:true})
  const edit=join(app,'app/page.tsx')
  const original=text(edit)
  server=await serve(app,{engine,mode:'dev'})
  browser=await chromium.launch({channel:'chrome',headless:true})
  report.chrome=browser.version()
  const tab=await browser.newPage()
  const errors=watchErrors(tab)
  const session=await tab.context().newCDPSession(tab)
  async function retained(){
    await session.send('HeapProfiler.collectGarbage')
    return {heap:await session.send('Runtime.getHeapUsage'),browserDOM:await session.send('Memory.getDOMCounters')}
  }
  tab.setDefaultTimeout(7000)
  await tab.goto(server.url)
  await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
  const token=await tab.evaluate(()=>window.ticket=Math.random())
  await tab.getByRole('textbox').fill('blue')
  const sample=async index=>{
    const tree=snapshot(server.pid)
    const heap=await session.send('Runtime.getHeapUsage')
    const browserDOM=await session.send('Memory.getDOMCounters')
    const row={index,tree,files:disk(),browserDOM,heap}
    if(collect) row.retained=await retained()
    report.samples.push(row)
    save()
  }
  await sample(0)
  for(let i=1;i<=n;i++) {
    const version=undo?1+(i%2):i
    const field=undo && i%2?'items':'records'
    const heading='Catalog '+String(version).padStart(4,'0')
    const code=original.replace('<h1>Records</h1>', '<h1>'+heading+'</h1>')
      .replace('records: await listRecords()', 'revision: '+version+', '+field+': await listRecords()')
      .replace('data.records.filter', 'data.'+field+'.filter')
    const start=performance.now()
    writeFileSync(edit,code)
    await tab.waitForFunction(h=>document.querySelector('h1')?.textContent===h,heading)
    report.elapsed.push(round(performance.now()-start))
    assert.deepEqual(await tab.evaluate(()=>[window.ticket,document.querySelector('input').value,
      document.querySelectorAll('li').length,document.querySelector('li').textContent]),[token,'blue',1,'Blue Hour'])
    if(i%25===0||i===n) {
      const r=await server.get('/',{headers:{Accept:'application/vnd.bless+json'}})
      const {data}=await r.json()
      assert.equal(data.revision,version)
      assert.ok(data[field].length>0)
      await sample(i)
    }
  }
  assert.deepEqual(errors,[])
  assert.equal(new Set(report.samples.map(s=>s.tree.processes.map(p=>p[0]).sort().join())).size,1)
  report.editsMs=stats(report.elapsed)
  report.first=stats(report.elapsed.slice(0,50))
  report.last=stats(report.elapsed.slice(-50))
  if(collect){
    await tab.reload()
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    const last=undo?1+(n%2):n
    assert.equal(await tab.locator('h1').textContent(),'Catalog '+String(last).padStart(4,'0'))
    assert.equal(await tab.evaluate(()=>window.ticket),undefined)
    report.afterReload=await retained()
    assert.deepEqual(errors,[])
  }
  await browser.close()
  browser=null
  await server.stop()
  report.afterStop=disk()
  report.passed=true
  console.log('Checked',n,'edits. First and last sample',...[report.samples[0],report.samples.at(-1)].map(s=>[s.tree.rssMiB,s.tree.fds,s.files,s.heap.usedSize]))
} catch(error) {
  report.failure=error.message.slice(0,350)
  throw error
} finally {
  await browser?.close()
  await server?.stop()
  report.finished=new Date()
  save()
  rmSync(app,{recursive:true,force:true})
}
