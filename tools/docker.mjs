import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { root, json, digest, text, eventually, watchErrors } from '../tests/support.mjs'

const inventory = json(join(root,'artifacts/manifest.json'))
for (const pkg of [inventory.framework,inventory.generator]) assert.equal(digest(join(root,'artifacts',pkg.file)),pkg.sha256)
const base = 'node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e'
assert.ok(text(join(root,'Dockerfile')).split('\n').includes('FROM '+base+' AS base'), 'Unexpected shop base image')
const name = 'bless-runout:'+inventory.framework.sha256.slice(0,12)
mkdirSync(join(root,'.work'),{recursive:true})
const output = process.argv.includes('--record') ? join(root,'evidence') : mkdtempSync(join(root,'.work/docker-run-'))
const folder = join(output,'docker')
mkdirSync(folder,{recursive:true})
const config = mkdtempSync(join(root,'.work/docker-local-'))
const plugin = '/Applications/Docker.app/Contents/Resources/cli-plugins'
const socket = join(process.env.HOME,'.docker/run/docker.sock')
const env = { PATH:process.env.PATH, HOME:config, DOCKER_CONFIG:config,
  DOCKER_HOST:existsSync(socket)?'unix://'+socket:'unix:///var/run/docker.sock' }
writeFileSync(join(config,'config.json'),JSON.stringify(existsSync(plugin)?{cliPluginsExtraDirs:[plugin]}:{}))
const docker = (...args) => execFileSync('docker',args,{env,cwd:root,encoding:'utf8',timeout:120000,stdio:['ignore','pipe','pipe']}).trim()
const report = {started:new Date(),base,name,dockerfile:digest(join(root,'Dockerfile')),artifacts:inventory.native,
  framework:inventory.framework.sha256,generator:inventory.generator.sha256,checks:[],passed:false}
const check = title=>{ report.checks.push(title); console.log('  ✓ '+title) }
let id,browser
try {
  report.docker = docker('version','--format','{{.Server.Version}}')
  const args = ['build','--no-cache','--platform','linux/arm64','--progress=plain','--tag',name,'.']
  report.buildCommand = 'docker '+args.join(' ')
  const start = performance.now()
  execFileSync('docker',args,{env,cwd:root,stdio:'inherit',timeout:600000})
  report.buildMs = Math.round(performance.now()-start)
  const image = JSON.parse(docker('image','inspect',name))[0]
  assert.equal(image.Architecture,'arm64')
  assert.equal(image.Os,'linux')
  assert.equal(image.Config.User,'node')
  report.image = {id:image.Id,platform:image.Os+'-'+image.Architecture,bytes:image.Size,user:image.Config.User}
  check('Uncached Linux arm64 app build, type check and production dependency install')
  id = docker('run','--rm','--detach','--platform','linux/arm64','--publish','127.0.0.1::3000',name)
  assert.match(id,/^[0-9a-f]{64}$/)
  const mapping = docker('port',id,'3000/tcp')
  assert.match(mapping,/^127\.0\.0\.1:\d+$/)
  const url = 'http://'+mapping
  await eventually(async()=> (await fetch(url+'/',{signal:AbortSignal.timeout(1500)})).ok,20000)
  const inside = (...args)=>docker('exec',id,...args)
  const sha = inside('sha256sum','node_modules/blessjs/bin/bless-linux-arm64').split(' ')[0]
  assert.equal(sha,inventory.native.find(f=>f.file==='bless-linux-arm64').sha256)
  const envFacts = JSON.parse(inside('node','-e',`console.log(JSON.stringify({uid:process.getuid(),version:process.version,
    absent:['app','lib','public','node_modules/typescript','node_modules/@types/react','vendor'].every(f=>!require('node:fs').existsSync(f))}))`))
  assert.equal(envFacts.version, 'v'+base.slice('node:'.length,base.indexOf('-bookworm')))
  assert.notEqual(envFacts.uid,0)
  assert.ok(envFacts.absent)
  report.inside = envFacts
  check('Verified native checksum, nonroot runtime and absence of app sources, vendor and dev tools')
  browser = await chromium.launch({channel:'chrome',headless:true})
  report.chrome=browser.version()
  const tab = await browser.newPage({viewport:{width:390,height:844}})
  const issues = watchErrors(tab)
  tab.setDefaultTimeout(9000)
  const response = await tab.goto(url+'/records/blue-hour')
  assert.equal(response.status(),200)
  assert.equal(response.headers()['x-bless-engine'],'blood')
  assert.match(await response.text(),/<h1>Blue Hour<\/h1>/)
  await tab.getByRole('button',{name:'Save Blue Hour'}).click()
  await tab.getByRole('button',{name:'Remove Blue Hour'}).waitFor()
  await tab.reload()
  await tab.getByRole('button',{name:'Remove Blue Hour'}).waitFor()
  await tab.getByRole('link',{name:'All records'}).click()
  await tab.getByRole('heading',{name:'New arrivals'}).waitFor()
  assert.deepEqual(issues,[])
  assert.deepEqual(await (await fetch(url+'/api/records')).json(),{picks:[]})
  check('Chrome hydrated a direct visit, saved a pick in SQLite, reloaded and navigated. An independent session stayed empty.')
  const cover = await fetch(url+'/sleeves/blue-hour.svg')
  assert.equal(cover.headers.get('x-bless-engine'),'blood')
  assert.equal(createHash('sha256').update(Buffer.from(await cover.arrayBuffer())).digest('hex'),digest('examples/shop/public/sleeves/blue-hour.svg'))
  assert.equal((await fetch(url+'/records/absent')).status,404)
  const facts = JSON.parse(inside('node','node_modules/blessjs/bin/bless.mjs','explain','/records/blue-hour','--json'))
  assert.equal(facts.observed.engine,'blood')
  report.build = facts.build.id
  check('Public SVG bytes, missing record and in-container request explanation matched the running image')
  docker('stop','--time','9',id)
  id = undefined
  check('Stopped and removed the disposable loopback container')
  report.passed=true
} catch(error) {
  report.error=String(error.message).slice(0,360)
  if (id) try { console.error(docker('logs',id)) } catch {}
  throw error
} finally {
  await browser?.close()
  if (id) try { docker('stop','--time','10',id) } catch {}
  rmSync(config,{recursive:true,force:true})
  report.finished = new Date()
  writeFileSync(join(folder,'shop.json'),JSON.stringify(report,null,2)+'\n')
  console.log('Docker evidence · '+folder)
}
if(process.argv.includes('--https')) {
  execFileSync(process.execPath,['tools/proxy-test.mjs'],{cwd:root,
    env:{...process.env,BLESS_EVIDENCE_ROOT:output},stdio:'inherit',timeout:400000})
}
