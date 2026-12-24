import { mkdtempSync, existsSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, realpathSync, readdirSync, rmSync, readlinkSync, lstatSync } from 'node:fs'
import { join, dirname, resolve, basename } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { root, evidence, digest, text, json, execute, command, serve, eventually, watchErrors } from '../tests/support.mjs'

const artifacts = join(root,'artifacts')
const inventory = json(join(artifacts,'manifest.json'))
const scratch = mkdtempSync('/tmp/bless-clean-')
const clean = realpathSync(scratch)
const output = join(evidence, 'clean')
mkdirSync(output, {recursive:true})
const app = join(clean, 'My first Bless app')
const installer = join(clean, 'generator')
const home = join(clean, 'home')
const path = [...new Set([dirname(process.execPath),'/usr/local/bin','/usr/bin','/bin'])].join(':')
const env = {
  PATH: path, HOME: home, LANG: 'en_US.UTF-8', npm_config_userconfig: '/dev/null',
  npm_config_cache: join(root,'.work/npm'), npm_config_offline: 'true', npm_config_fund: 'false',
  npm_config_update_notifier: 'false', npm_config_audit: 'false', npm_config_ignore_scripts: 'true',
  npm_config_registry: 'https://registry.npmjs.org/'
}
const report = {
  started:new Date(), node:process.version, platform:process.platform + '-' + process.arch,
  directory:basename(app), isolation:'Outside repository, fresh HOME, no NODE_PATH, offline npm, no parent dependencies',
  artifacts:{}, steps:[], browser:null
}
let server, browser
const step = (name, facts={}) => { report.steps.push({name,...facts}); console.log('  ✓ ' + name) }
try {
  mkdirSync(installer)
  mkdirSync(home)
  assert.ok(!app.startsWith(root))
  for (let dir = clean; ; dir = dirname(dir)) {
    assert.ok(!existsSync(join(dir,'node_modules')), 'Unexpected parent node_modules in ' + dir)
    if (dir === dirname(dir)) break
  }
  for (const name of ['blood','bless','create-bless']) assert.notEqual(spawnSync('which',[name],{ cwd:clean,env }).status,0)
  for (const pkg of [inventory.framework,inventory.generator]) {
    const file = join(artifacts,pkg.file)
    report.artifacts[pkg.name] = digest(file)
    assert.equal(digest(file),pkg.sha256)
    assert.ok(pkg.files.every(name=>!/(^|\/)(node_modules|\.work|\.bless)\//.test(name)))
  }
  step('Verified tarball hashes, isolated PATH and empty parent tree')
  const tgz = join(installer,inventory.generator.file)
  copyFileSync(join(artifacts,inventory.generator.file),tgz)
  writeFileSync(join(installer,'package.json'),'{"private":true}')
  execute('npm',['install','--offline','--ignore-scripts','--no-save','./'+inventory.generator.file],installer,env)
  const create = join(installer,'node_modules/.bin/create-bless')
  const before = performance.now()
  execute(create,[app,'--offline'],clean,env)
  const ms = Math.round(performance.now()-before)
  assert.equal(digest(join(app,'vendor/blessjs.tgz')),inventory.framework.sha256)
  const checkRefusal = spawnSync(create,[app,'--offline'],{cwd:clean,env,encoding:'utf8'})
  assert.equal(checkRefusal.status,1)
  assert.match(checkRefusal.stderr,/empty directory/)
  assert.ok(!existsSync(join(app,'.work')))
  step('Installed the packed generator and created an app with spaces offline', { ms })
  const cli = join(app, 'node_modules/.bin/bless')
  const req = createRequire(join(app,'package.json'))
  for (const dep of ['react','react-dom','typescript','blessjs','@types/react/package.json']) {
    assert.ok(realpathSync(req.resolve(dep)).startsWith(app + '/node_modules/'), dep)
  }
  const lock = json(join(app,'package-lock.json'))
  for (const [key,dependency] of Object.entries(lock.packages)) {
    if (!key) continue
    assert.ok(!dependency.link)
    assert.ok(key.startsWith('node_modules/'))
    assert.ok(!['node_modules/bless','node_modules/blood'].includes(key))
    if (existsSync(join(app,key))) assert.ok(realpathSync(join(app,key)).startsWith(app + '/node_modules/'))
  }
  const current = inventory.native.find(item=>item.file === 'bless-' + report.platform)
  assert.equal(digest(join(app,'node_modules/blessjs/bin',current.file)), current.sha256)
  assert.equal(realpathSync(cli),join(app,'node_modules/blessjs/bin/bless.mjs'))
  execute('npm',['ls','--depth=0'],app,env)
  execute('npm',['run','check'],app,env)
  step('Resolved only local dependencies and checked strict TypeScript', { native:current.sha256 })
  const pageFile = join(app,'app/page.tsx')
  const original = text(pageFile)
  server = await serve(app,{ mode:'dev', env, bin:cli })
  browser = await chromium.launch({channel:'chrome',headless:true})
  report.browser = browser.version()
  const tab = await browser.newPage({viewport:{width:1280,height:840}})
  tab.setDefaultTimeout(7000)
  const errors = watchErrors(tab)
  const response = await tab.goto(server.url)
  assert.equal(response.headers()['x-bless-engine'],'blood')
  await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
  await tab.getByRole('button',{name:/Add a star/}).click()
  await tab.getByRole('button',{name:/Add a star/}).click()
  await tab.locator('button').filter({hasText:'2'}).waitFor()
  await tab.screenshot({path:join(output,'starter.png')})
  const ticket = await tab.evaluate(()=>window.smokeSession = Math.random())
  const saved = performance.now()
  assert.equal(original.split('Hello').length,2,'Give the first edit a single target')
  writeFileSync(pageFile,original.replace('Hello','Welcome'))
  await tab.waitForFunction(()=>document.querySelector('h1')?.textContent.includes('Welcome'))
  assert.equal(await tab.title(),'Welcome, world. · Vessel')
  const repaintMs = Math.round(performance.now()-saved)
  assert.equal(await tab.evaluate(()=>window.smokeSession),ticket)
  assert.match(await tab.getByRole('button',{name:/Add a star/}).innerText(),/2/)
  step('Blood dev, real Chrome and state-preserving edit', { observedMs: repaintMs })
  const readme = text(join(app,'README.md'))
  const example = readme.split('```tsx\n')[1].split('```')[0]
  const file = join(app,'app/greetings/[name]/page.tsx')
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,example)
  await eventually(async()=> (await (await server.get('/greetings/Emi')).text()).includes('Welcome, Emi'))
  await tab.goto(server.url + '/greetings/Emi')
  await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
  await tab.getByRole('link',{name:'Home'}).click()
  await tab.waitForFunction(()=>document.querySelector('h1')?.textContent.includes('Welcome, world.'))
  await server.stop()
  server = null
  assert.deepEqual(errors,[])
  step('Added the README route live and followed its client link')
  const buildStart = performance.now()
  execute('npm',['run','build'],app,env)
  const buildMs = Math.round(performance.now() - buildStart)
  const explain = path => JSON.parse(command(app, ['explain',path,'--json'], env, cli))
  assert.equal(explain('/greetings/Emi').observed,null)
  step('Built with checks and inspected an unvisited route without replay',{ms:buildMs})
  // Remove all application sources from the process working tree after build.
  const { renameSync } = await import('node:fs')
  renameSync(join(app,'app'),join(clean,'archived sources'))
  for (const engine of ['blood','node']) {
    server = await serve(app,{ engine, env, bin:cli })
    const result = await tab.goto(server.url + '/greetings/Emi')
    assert.equal(result.status(),200)
    assert.equal(result.headers()['x-bless-engine'],engine)
    assert.ok((await result.text()).includes('Welcome, Emi'))
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await eventually(()=>explain('/greetings/Emi').observed?.engine===engine)
    await tab.getByRole('link',{name:'Home'}).click()
    await tab.getByRole('button',{name:/Add a star/}).click()
    await tab.locator('button').filter({hasText:'1'}).waitFor()
    assert.deepEqual(errors,[])
    await server.stop()
    server = null
    step(`${engine} production boot, deep link, trace, navigation and clean stop without source or dev server`)
  }
  report.passed = true
} catch(error) {
  report.passed = false
  report.failure = String(error.message).replaceAll(clean,'<temporary-directory>').slice(0,1000)
  if (server) console.error(server.logs())
  throw error
} finally {
  await browser?.close()
  await server?.stop()
  report.finished = new Date()
  writeFileSync(join(output, 'smoke.json'),JSON.stringify(report,null,2)+'\n')
  rmSync(scratch,{recursive:true,force:true})
}
