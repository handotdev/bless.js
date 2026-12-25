// Check the current npm instructions and rehearse the examples offline
// with the archived installer. Never execute arbitrary text from a document.
import { linkArchivedSdk, listing } from './docs-fixture.mjs'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { chromium } from 'playwright'
import { digest, evidence, eventually, execute, json, root, text, watchErrors } from '../tests/support.mjs'

const readme = text('README.md')
const guide = text('START-HERE.md')
const archive = text('VERIFICATION.md')
const { framework, generator } = json('artifacts/manifest.json')
const cold = process.argv.includes('--cold')
const creation = ['npx','--yes','./'+generator.file,'my-app']
for (const doc of [readme,guide])
  assert.deepEqual(doc.split('```sh\n')[1].split('```')[0].trim().split('\n'),['npx create-vessel-app@latest my-app','cd my-app','npm run dev'])
assert.ok(archive.includes(creation.join(' ')+'\ncd my-app\nnpm run dev'))
assert.ok(archive.includes('](artifacts/'+generator.file+')'))
assert.ok(guide.includes('"Welcome"'))
const base = realpathSync(mkdtempSync('/tmp/bless-readme-'))
const room = join(base,'First app')
mkdirSync(room)
const output = join(evidence,'clean')
mkdirSync(output,{recursive:true})
const env = {
  HOME: base, LANG:'en_US.UTF-8', PATH:[dirname(process.execPath),'/usr/local/bin','/usr/bin','/bin'].join(':'),
  npm_config_offline:String(!cold), npm_config_cache:cold ? join(base,'cache') : join(root,'.work/npm'), npm_config_userconfig:'/dev/null',
  npm_config_fund:'false', npm_config_audit:'false', npm_config_update_notifier:'false'
}
const app = join(room,'my-app')
const report = { started:new Date(), passed:false, readme:digest('README.md'), generator:generator.sha256,
  runtime:framework.sha256, node:process.version, engine:'blood', cold, steps:[], commands:[], stops:[], networkErrors:[] }
const step = title=>{report.steps.push(title); console.log('  ✓ '+title)}
const run = (args,cwd=app,doc=readme)=>{
  const cmd = args.join(' ')
  assert.ok(doc.includes(cmd),cmd+' missing from documentation')
  report.commands.push(cmd)
  return execute(args[0],args.slice(1),cwd,env)
}
async function available(port) {
  const probe=createServer()
  try {
    probe.listen(port,'127.0.0.1')
    await once(probe,'listening')
    return true
  } catch(e) {
    if(e.code!=='EADDRINUSE') throw e
    return false
  } finally { if(probe.listening) await new Promise(resolve=>probe.close(resolve)) }
}
let browser,stop
async function launch(dev) {
  const args = dev ? ['run','dev'] : ['start']
  const port = await available(3000) ? 3000 : await available(3100) ? 3100 : 0
  if(port!==3000) args.push('--','--port',String(port))
  report.commands.push('npm '+args.join(' '))
  const proc = spawn('npm',args,{cwd:app,env,detached:true,stdio:['ignore','pipe','pipe']})
  let log=''
  const collect = part=>{log=(log+part).slice(-4000)}
  proc.stdout.on('data',collect)
  proc.stderr.on('data',collect)
  const exited=once(proc,'exit')
  const signal = name=>{
    try { process.kill(-proc.pid,name);return true }
    catch(e) { if(e.code==='ESRCH')return false;throw e }
  }
  stop = async()=>{
    stop=undefined
    signal('SIGINT')
    const timer=setTimeout(()=>signal('SIGKILL'),6500).unref()
    try {
      const [code,sig]=await exited
      await eventually(()=>!signal(0),7000)
      const leftover=readdirSync(join(app,'.bless')).filter(f=>f.startsWith('run-'))
      report.stops.push({dev,code,sig,leftover})
      assert.deepEqual(leftover,[],log)
      assert.ok(code===0||code===130||sig==='SIGINT',log)
    } finally {clearTimeout(timer)}
  }
  const url = await Promise.race([
    eventually(()=>log.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0],15000),
    exited.then(()=>{throw Error('README startup failure '+log)})
  ])
  assert.match(log,/· blood/)
  if(port) assert.equal(url,'http://127.0.0.1:'+port)
  return url
}
try {
  const copy=join(room,generator.file)
  copyFileSync(join(root,'artifacts',generator.file),copy)
  assert.equal(digest(copy),generator.sha256)
  assert.deepEqual(readdirSync(room),[generator.file])
  const start=performance.now()
  run(creation,room,archive)
  env.npm_config_offline='true'
  report.commands.push('cd my-app')
  assert.equal(digest(join(app,'vendor/blessjs.tgz')),framework.sha256)
  linkArchivedSdk(app)
  const local=createRequire(join(app,'package.json'))
  for (const name of ['blessjs','typescript','react','react-dom'])
    assert.ok(realpathSync(local.resolve(name)).startsWith(join(app,'node_modules/')),name)
  report.createMs=Math.round(performance.now()-start)
  step('Installed from the generator alone in a path with spaces and a fresh HOME, '+(cold?'empty npm cache':'offline npm'))
  browser=await chromium.launch({channel:'chrome',headless:true})
  report.chrome=browser.version()
  const tab=await browser.newPage()
  const errors=watchErrors(tab)
  tab.on('response',reply=>{if(reply.status()>=400)report.networkErrors.push([new URL(reply.url()).pathname,reply.status()])})
  tab.on('requestfailed',req=>report.networkErrors.push([new URL(req.url()).pathname,req.failure()?.errorText]))
  tab.setDefaultTimeout(9000)
  const dev=await launch(true)
  const response=await tab.goto(dev)
  assert.equal(response.headers()['x-bless-engine'],'blood')
  await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
  for(let i=0;i<2;i++) await tab.getByRole('button',{name:/Add a star/}).click()
  await tab.locator('button').filter({hasText:'2'}).waitFor()
  report.toTwoStarsMs=Math.round(performance.now()-start)
  const home=join(app,'app/page.tsx')
  const key=await tab.evaluate(()=>window.kept=Math.random())
  writeFileSync(home,text(home).replace('Hello','Welcome'))
  await tab.getByRole('heading',{name:'Welcome, world.'}).waitFor()
  assert.equal(await tab.title(),'Welcome, world. · Vessel')
  assert.equal(await tab.evaluate(()=>window.kept),key)
  assert.match(await tab.getByRole('button',{name:/Add a star/}).innerText(),/2/)
  step('Opened npm run dev, added two stars and kept them through a live edit')
  const put = (name,source)=>{
    const file=join(app,name)
    mkdirSync(dirname(file),{recursive:true})
    writeFileSync(file,source+'\n')
  }
  const show = 'app/shows/[city]/page.tsx'
  put(show,listing(readme,show))
  await eventually(async()=> (await fetch(dev+'/shows/Oslo')).status===200,8000)
  const tickets=await tab.goto(dev+'/shows/Oslo')
  assert.match(await tickets.text(),/Oslo/)
  await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
  await tab.getByRole('heading',{name:'Live in Oslo'}).waitFor()
  await tab.getByText('Total: $20',{exact:true}).waitFor()
  await tab.getByRole('button',{name:'Add ticket'}).click()
  await tab.getByText('Total: $40',{exact:true}).waitFor()
  assert.match(run(['npm','run','explain','--','/shows/Oslo']),/LAST REQUEST/)
  const visitInfo=JSON.parse(run(['npm','run','--silent','explain','--','/shows/Oslo','--json']))
  assert.equal(visitInfo.build.file,show)
  assert.equal(visitInfo.observed.status,200)
  step('Rendered the README route, updated the ticket total and checked both trace formats')
  const hello = 'app/hello/[name]/page.tsx'
  put(hello,listing(guide,hello))
  await eventually(async()=> (await fetch(dev+'/hello/Emi')).status===200,8000)
  const greeting=await tab.goto(dev+'/hello/Emi')
  assert.match(await greeting.text(),/Hello, Emi/)
  await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
  await tab.getByRole('button',{name:/Add a star/}).click()
  await tab.getByRole('button',{name:/Add a star · 1/}).waitFor()
  assert.match(run(['npm','run','explain','--','/hello/Emi'],app,guide),/LAST REQUEST/)
  step('Rendered the greeting from START-HERE.md, hydrated its button and inspected the visit')
  const crate = 'app/crate/page.tsx'
  const path = '/crate?q=i'
  put(crate,listing(guide,crate))
  await eventually(async()=> (await fetch(dev+'/crate')).status===200,8000)
  await tab.goto(dev+'/crate')
  await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
  const query=tab.getByRole('searchbox',{name:'Search records'})
  const years=tab.locator('[aria-live] code')
  await query.fill('i')
  await eventually(async()=> (await years.allTextContents()).join(',')==='1994,1972')
  put(crate,listing(guide,crate).replace('ORDER BY year DESC','ORDER BY year ASC'))
  await eventually(async()=> (await years.allTextContents()).join(',')==='1972,1994')
  assert.equal(await query.inputValue(),'i')
  await tab.getByRole('link',{name:'Back to the starter'}).click()
  await tab.getByRole('heading',{name:'Welcome, world.'}).waitFor()
  await tab.goBack()
  await tab.getByText('After Rain',{exact:false}).waitFor()
  assert.equal(tab.url(),dev+path)
  assert.equal(await query.inputValue(),'i')
  const inspect="npm run explain -- '"+path+"'"
  assert.ok(guide.includes(inspect))
  report.commands.push(inspect)
  const trace=execute('npm',['run','explain','--',path],app,env)
  assert.match(trace,/app\/crate\/page\.tsx/)
  assert.match(trace,/LAST REQUEST/)
  step('Pasted the SQLite page, changed the sort order, kept the query on Back and inspected the visit')
  const weather='app/weather/[city]/page.tsx'
  put(weather,listing(guide,weather))
  await eventually(async()=> (await fetch(dev+'/weather/Test')).status===200,8000)
  const visit = async (url,units)=>{
    const page=await tab.goto(url)
    assert.equal(page.status(),200)
    assert.equal(page.headers()['x-example'],'weather')
    assert.ok((await page.text()).includes('Oslo'))
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await tab.getByRole('heading',{name:'Oslo ('+units+')'}).waitFor()
    await tab.getByRole('button',{name:'Save city'}).click()
    await tab.getByRole('button',{name:'Saved'}).waitFor()
  }
  await visit(dev+'/weather/Oslo','C')
  const details = await eventually(()=>{
    const facts=JSON.parse(run(['npm','run','--silent','explain','--','/weather/Oslo','--json'],app,guide))
    return facts.observed?.engine==='blood' && facts
  })
  assert.equal(details.build.file,'app/weather/[city]/page.tsx')
  assert.match(run(['npm','run','explain','--','/weather/Oslo'],app,guide),/LAST REQUEST/)
  await tab.getByRole('link',{name:'Home'}).click()
  await tab.getByRole('heading',{name:'Welcome, world.'}).waitFor()
  const endpoint='app/api/records/route.ts'
  put(endpoint,listing(guide,endpoint))
  await eventually(async()=> (await fetch(dev+'/api/records?q=Blue')).status===200)
  const api=async url=>{
    const records=await fetch(url+'/api/records?q=Blue')
    assert.deepEqual(await records.json(),{q:'Blue',records:['Blue Hour']})
  }
  await api(dev)
  step('Saved a city, followed Home, called the API and checked both explain formats')
  run(['npm','run','check'])
  await stop()
  run(['npm','run','build'])
  const prod=await launch(false)
  const plain=await browser.newPage({javaScriptEnabled:false})
  const html=await plain.goto(prod+path)
  assert.equal(html.status(),200)
  assert.deepEqual(await plain.locator('[aria-live] code').allTextContents(),['1972','1994'])
  assert.doesNotMatch(await plain.locator('main').innerText(),/Blue Hour/)
  assert.match(await html.text(),/Blue Hour/)
  await plain.close()
  step('Loaded the filtered records in production with JavaScript disabled and found all three in page source')
  await visit(prod+'/weather/Oslo?units=F','F')
  await api(prod)
  assert.deepEqual(errors,[])
  await stop()
  for (const failure of report.networkErrors) assert.deepEqual(failure,['/_bless/dev','net::ERR_ABORTED'])
  step('Type check, Ctrl-C, build, npm start, query, API and production stop all passed')
  report.passed=true
} catch(e) {
  report.failure=e.message.slice(0,600).replaceAll(base,'<isolated>')
  throw e
} finally {
  await browser?.close()
  await stop?.()
  report.finish=new Date()
  writeFileSync(join(output,cold?'readme-cold.json':'readme.json'),JSON.stringify(report,null,2)+'\n')
  rmSync(base,{recursive:true,force:true})
}
