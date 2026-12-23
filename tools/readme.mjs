// Literal new-user rehearsal. Check known commands against the README and run
// only those commands. Never execute arbitrary shell text from a document.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createServer } from 'node:net'
import { chromium } from 'playwright'
import { digest, evidence, eventually, execute, json, root, text, watchErrors } from '../tests/support.mjs'

const readme = text('README.md')
const { framework, generator } = json('artifacts/manifest.json')
const installation = ['npm','install','--prefix','generator','--ignore-scripts','--no-audit','--no-fund','./'+generator.file]
const creation = ['./generator/node_modules/.bin/create-bless','my-app']
const block = kind=>readme.split('```'+kind+'\n')[1].split('```')[0].trim()
assert.deepEqual(block('sh').split('\n'),['mkdir generator',installation.join(' '),creation.join(' '),'cd my-app','npm run dev'])
const room = realpathSync(mkdtempSync('/tmp/bless-readme-'))
const output = join(evidence,'clean')
mkdirSync(output,{recursive:true})
const env = {
  HOME: room, LANG:'en_US.UTF-8', PATH:[dirname(process.execPath),'/usr/local/bin','/usr/bin','/bin'].join(':'),
  npm_config_offline:'true', npm_config_cache:join(root,'.work/npm'), npm_config_userconfig:'/dev/null',
  npm_config_fund:'false', npm_config_audit:'false', npm_config_update_notifier:'false'
}
const app = join(room,'my-app')
const report = { started:new Date(), passed:false, readme:digest('README.md'), generator:generator.sha256,
  runtime:framework.sha256, node:process.version, engine:'blood', steps:[], commands:[], stops:[], networkErrors:[] }
const step = title=>{report.steps.push(title); console.log('  ✓ '+title)}
const run = (args,cwd=app)=>{
  const cmd = args.join(' ')
  assert.ok(readme.includes(cmd),cmd+' missing from README')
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
  for(const pkg of [generator,framework]) {
    const copy=join(room,pkg.file)
    copyFileSync(join(root,'artifacts',pkg.file),copy)
    assert.equal(digest(copy),pkg.sha256)
  }
  const start=performance.now()
  run(['mkdir','generator'],room)
  run(installation,room)
  run(creation,room)
  report.commands.push('cd my-app')
  assert.equal(digest(join(app,'vendor/blessjs.tgz')),framework.sha256)
  report.createMs=Math.round(performance.now()-start)
  step('Installed from just the README tarballs under a fresh HOME with offline npm')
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
  writeFileSync(home,text(home).replace('Hello','Morning'))
  await tab.getByRole('heading',{name:'Morning, world.'}).waitFor()
  assert.equal(await tab.title(),'Morning, world. · Bless')
  assert.equal(await tab.evaluate(()=>window.kept),key)
  assert.match(await tab.locator('button').innerText(),/2/)
  step('Opened npm run dev, added two stars and kept them through a live edit')
  const put = (name,lang)=>{
    const file=join(app,name)
    mkdirSync(dirname(file),{recursive:true})
    writeFileSync(file,block(lang)+'\n')
  }
  put('app/weather/[city]/page.tsx','tsx')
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
    const facts=JSON.parse(run(['npm','run','--silent','explain','--','/weather/Oslo','--json']))
    return facts.observed?.engine==='blood' && facts
  })
  assert.equal(details.build.file,'app/weather/[city]/page.tsx')
  assert.match(run(['npm','run','explain','--','/weather/Oslo']),/LAST REQUEST/)
  await tab.getByRole('link',{name:'Home'}).click()
  await tab.getByRole('heading',{name:'Morning, world.'}).waitFor()
  put('app/api/records/route.ts','ts')
  await eventually(async()=> (await fetch(dev+'/api/records?q=Blue')).status===200)
  const api=async url=>{
    const records=await fetch(url+'/api/records?q=Blue')
    assert.deepEqual(await records.json(),{q:'Blue',records:['Blue Hour']})
  }
  await api(dev)
  step('Used both README examples, saved a city, followed Home and ran both explain commands')
  run(['npm','run','check'])
  await stop()
  run(['npm','run','build'])
  const prod=await launch(false)
  await visit(prod+'/weather/Oslo?units=F','F')
  await api(prod)
  assert.deepEqual(errors,[])
  await stop()
  step('Type check, Ctrl-C, build, npm start, query, API and production stop all passed')
  report.passed=true
} catch(e) {
  report.failure=e.message.slice(0,600).replaceAll(room,'<isolated>')
  throw e
} finally {
  await browser?.close()
  await stop?.()
  report.finish=new Date()
  writeFileSync(join(output,'readme.json'),JSON.stringify(report,null,2)+'\n')
  rmSync(room,{recursive:true,force:true})
}
