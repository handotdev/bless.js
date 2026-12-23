// Install the starter outside the checkout, follow the one-file SQLite lesson
// while dev is running, then check the unchanged listing in production too.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { chromium } from 'playwright'
import { digest, evidence, eventually, execute, json, root, serve, text, watchErrors } from '../tests/support.mjs'

const source='examples/docs/samples/crate.tsx'
const example=text(source)
const {framework,generator}=json('artifacts/manifest.json')
const guide=text('START-HERE.md')
const onboarding=text('README.md')
assert.equal(onboarding.split('```tsx\n')[1].split('```')[0].trimEnd(),example.trimEnd())
const lesson=onboarding.split('Break a type on purpose')[1].split('</details>')[0]
for(const snippet of ['year: Number(r.year)','released: Number(r.year)','{r.year}','{r.released}'])
  assert.ok(lesson.includes('`'+snippet+'`'),'Missing field edit in README.md · '+snippet)
assert.equal(lesson.split('`npm run check`').length,3)
const install='mkdir my-app/app/crate && cp '+source+' my-app/app/crate/page.tsx'
assert.ok(guide.includes(install))
assert.ok(guide.includes("npm run explain -- '/crate?q=i'"))
assert.equal(json('examples/docs/lib/snippets.json').crate,example.trimEnd())
const out=join(evidence,'clean')
mkdirSync(out,{recursive:true})
const room=realpathSync(mkdtempSync('/tmp/bless-crate-'))
const env={HOME:room,LANG:'en_US.UTF-8',PATH:[dirname(process.execPath),'/usr/local/bin','/usr/bin','/bin'].join(':'),
  npm_config_userconfig:'/dev/null',npm_config_offline:'true',npm_config_cache:join(root,'.work/npm'),
  npm_config_update_notifier:'false',npm_config_ignore_scripts:'true'}
const report={started:new Date(),passed:false,example:digest(source),guide:digest('START-HERE.md'),readme:digest('README.md'),
  runtime:framework.sha256,generator:generator.sha256,install,node:process.version,checks:[]}
const path='/crate?q=i'
const original=['Melt Index','Blue Hour','After Rain']
const reversed=[...original].reverse()
const selected=list=>list.filter(s=>s.toLowerCase().includes('i'))
let browser
function npm(dir,...args) {
  return execute('npm',['run',...args],dir,env)
}
function clean(source){
  assert.doesNotMatch(source,/node:sqlite|DatabaseSync|CREATE TABLE records|SELECT title, year FROM records|INSERT INTO records/)
}
async function boundary(server,dir,engine,mode,titles){
  const reply=await server.get(path)
  assert.equal(reply.headers.get('x-bless-engine'),engine)
  assert.equal(reply.status,200)
  const html=await reply.text()
  clean(html)
  const match=html.match(/id="__bless" type="application\/json">(.*?)<\/script>/)
  assert.ok(match)
  const {data}=JSON.parse(match[1])
  assert.equal(data.search,'i')
  assert.deepEqual(data.records.map(r=>r.title),titles)
  const body=html.slice(0,match.index)
  const [first,second]=selected(titles)
  assert.ok(body.includes(first) && body.indexOf(second)>body.indexOf(first))
  assert.ok(!body.includes('Blue Hour'))
  const response=await server.get(path,{headers:{Accept:'application/vnd.bless+json'}})
  const raw=await response.text()
  clean(raw)
  assert.deepEqual(JSON.parse(raw).data,data)
  const manifest=json(join(dir,'.bless',mode==='dev'?'dev':'build','manifest.json'))
  const js=manifest.assets.filter(item=>item.path.endsWith('.js'))
  assert.ok(js.length>0)
  for(const asset of js){
    const response=await server.get(asset.path)
    assert.equal(response.status,200,asset.path)
    clean(await response.text())
  }
  assert.equal((await server.get('/app/crate/page.tsx')).status,404)
  return {html:selected(titles),publicJSON:titles,scriptsChecked:js.length}
}

async function run(dir,engine,mode) {
  const dev=mode==='dev'
  const bin=join(dir,'node_modules/blessjs/bin/bless.mjs')
  const page=join(dir,'app/crate/page.tsx')
  const server=await serve(dir,{engine,mode,env,bin})
  const tab=await browser.newPage({viewport:{width:1024,height:720}})
  const errors=watchErrors(tab)
  const reportRow={engine,mode}
  tab.setDefaultTimeout(7500)
  const ready=()=>tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
  const input=tab.getByRole('searchbox',{name:'Search records'})
  async function expectRows(titles){
    await tab.waitForFunction(list=>{
      const rows=[...document.querySelectorAll('[aria-live="polite"] > div')]
      return rows.length===list.length && list.every((title,i)=>rows[i].textContent.includes(title))
    },titles)
  }
  try {
    if(dev) {
      await tab.goto(server.url)
      await ready()
      // Execute the two documented commands with a newly created target only.
      const base=dirname(dir)
      execute('mkdir',['my-app/app/crate'],base,env)
      execute('cp',[source,'my-app/app/crate/page.tsx'],base,env)
      assert.equal(digest(page),report.example)
      await eventually(async()=>{
        const res=await server.get('/crate')
        return (await res.text()).includes('Melt Index') && res.status===200
      },8000)
    }
    await tab.goto(server.url+'/crate')
    await ready()
    await expectRows(original)
    if(dev && engine==='blood') await tab.screenshot({path:join(out,'crate.png')})
    if (!dev) {
      await tab.setViewportSize({width:320,height:640})
      assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      const special='R&B + 年'
      await input.fill(special)
      await tab.getByText('No records found').waitFor()
      assert.equal(new URL(tab.url()).searchParams.get('q'),special)
      await tab.reload()
      await ready()
      await tab.getByText('No records found').waitFor()
      assert.equal(await input.inputValue(),special)
      await input.clear()
      await expectRows(original)
      assert.equal(tab.url(),server.url+'/crate')
      reportRow.narrow=320
    }
    const session=await tab.evaluate(()=>window.crateTab=Math.random())
    await input.fill('i')
    await expectRows(selected(original))
    assert.equal(tab.url(),server.url+path)
    const sorted=example.replace('year DESC','year ASC')
    if(dev){
      writeFileSync(page,sorted)
      await expectRows(selected(reversed))
      assert.equal(await input.inputValue(),'i')
      assert.equal(await tab.evaluate(()=>window.crateTab),session)
      reportRow.liveOrder=selected(reversed)
    }
    await tab.getByRole('link',{name:'Back to the starter'}).click()
    await tab.getByRole('button',{name:/Add a star/}).waitFor()
    await tab.goBack()
    await expectRows(selected(dev?reversed:original))
    assert.equal(tab.url(),server.url+path)
    assert.equal(await input.inputValue(),'i')
    assert.equal(await tab.evaluate(()=>window.crateTab),session)
    reportRow.back=path
    const explanation=npm(dir,'explain','--',path)
    assert.match(explanation,/app\/crate\/page\.tsx/)
    assert.ok(explanation.split('\n').some(line=>line.includes('LAST REQUEST')&&line.includes(engine)))
    reportRow.boundary=await boundary(server,dir,engine,mode,dev?reversed:original)
    await tab.reload()
    await ready()
    await expectRows(selected(dev?reversed:original))
    assert.equal(await input.inputValue(),'i')
    if(dev){
      const mismatch=sorted.replace('year: Number(r.year)','released: Number(r.year)')
      writeFileSync(page,mismatch)
      const bad=spawnSync('npm',['run','check'],{cwd:dir,env,encoding:'utf8',timeout:30000})
      assert.ok(bad.status===1 || bad.status===2,bad.stdout+bad.stderr)
      const diagnostics=bad.stdout.split('\n').filter(s=>s.includes('error TS'))
      assert.equal(diagnostics.length,1)
      assert.match(diagnostics[0],/app\/crate\/page\.tsx.*TS2339: Property 'year' does not exist/)
      reportRow.expectedDiagnostic=diagnostics[0]
      await tab.waitForFunction(()=>document.querySelector('[aria-live] code')?.textContent==='')
      writeFileSync(page,mismatch.replace('{r.year}</code>','{r.released}</code>'))
      npm(dir,'check')
      await tab.getByText('1972',{exact:true}).waitFor()
      assert.deepEqual(await tab.locator('[aria-live] code').allTextContents(),['1972','1994'])
      assert.equal(await input.inputValue(),'i')
      await expectRows(selected(reversed))
    }
    assert.deepEqual(errors,[])
    report.checks.push(reportRow)
    console.log('  ✓ '+engine+' · '+mode+' · '+reportRow.boundary.scriptsChecked+' public scripts · '+(dev?'query change, type failure and repair, ':'')+'Back and reload')
  } finally {
    await tab.close()
    await server.stop()
  }
}
try {
  for(let p=room;;p=dirname(p)) {
    assert.ok(!existsSync(join(p,'node_modules')))
    if(p===dirname(p)) break
  }
  browser=await chromium.launch({channel:'chrome',headless:true})
  report.chrome=browser.version()
  for (const engine of ['blood','node']){
    const base=join(room,engine+' example')
    const dir=join(base,'my-app')
    mkdirSync(join(base,dirname(source)),{recursive:true})
    writeFileSync(join(base,source),example)
    execute(process.execPath,[join(root,'tools/create.mjs'),'my-app','--offline'],base,env)
    assert.equal(digest(join(dir,'vendor/blessjs.tgz')),framework.sha256)
    assert.equal(realpathSync(join(dir,'node_modules/blessjs')),join(dir,'node_modules/blessjs'))
    await run(dir,engine,'dev')
    writeFileSync(join(dir,'app/crate/page.tsx'),example)
    npm(dir,'build')
    await run(dir,engine,'start')
  }
  report.passed=true
} catch(error) {
  report.failure=error.message.replaceAll(room,'<room>').slice(0,400)
  throw error
} finally {
  await browser?.close()
  report.finished=new Date()
  writeFileSync(join(out,'crate.json'),JSON.stringify(report,null,2)+'\n')
  rmSync(room,{recursive:true,force:true})
}
