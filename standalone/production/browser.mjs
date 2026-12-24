// Install from the same local tarball as a new developer. Use the Node
// production server as the control for the portable package fixture.
import assert from 'node:assert/strict'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,realpathSync,rmSync} from 'node:fs'
import {openBrowser} from '../../bench/browser.mjs'
import {watchErrors,serve} from '../../tests/support.mjs'
import {launch} from '../tests/service.mjs'
import {command} from '../vessel/apps.mjs'
import {current,digest,make,json,text} from '../vessel/shared.mjs'
import {bundles,packageEnv} from '../vessel/pack.mjs'
import {installPortable} from './portable.mjs'

const [file,from='current']=process.argv.slice(2)
const packages=from==='current'?current:bundles(from)
const binary=resolve(file)
const temp=mkdtempSync(join(realpathSync(tmpdir()),'vessel-portable-'))
const report={started:new Date(),node:process.version,sha256:digest(binary),engines:{}}
const privateText=/PORTABLE_SERVER_ONLY_9B71|node:(?:assert|buffer|events|util)|\.server\.ts|vessel-portable-/
async function visit(name,server,browser,assets){
  try {
    const html=await (await server.get('/')).text()
    assert.doesNotMatch(html,privateText)
    assert.match(html,/<h1>Blue Hour<\/h1>/)
    const response=await server.get('/api/catalog')
    assert.equal(response.status,200,server.logs())
    const {id,...data}=await response.json()
    assert.match(id,/^[\w-]{21}$/)
    assert.equal(data.decoded,'Vessel · 雪 🎧')
    const page=await browser.newPage()
    const errors=watchErrors(page)
    const scripts=[]
    page.on('response',r=>{
      if(!r.url().startsWith(server.url+'/')||r.status()>=400)errors.push('Unexpected response '+r.status())
      if(r.request().resourceType()==='script')scripts.push(r)
    })
    await page.goto(server.url+'/',{waitUntil:'load'})
    await page.waitForSelector('html[data-bless-ready=true]',{timeout:5000})
    for(let i=0;i<2;i++)await page.getByRole('button',{name:'Plays '+i}).click({timeout:3000})
    assert.equal(await page.locator('button').innerText(),'Plays 2')
    assert(scripts.length>0)
    for(const r of scripts)assert.doesNotMatch(await r.text(),privateText)
    assert.deepEqual(errors,[])
    await page.close()
    report.engines[name]={data,button:'Plays 2',scripts:scripts.length,publicAssets:assets.length}
  }finally{await server.stop()}
}
let browser
try {
  const env=packageEnv(make(join(temp,'home')))
  const {app,source}=installPortable(packages,temp,env)
  report.source=source.sha256
  const bin=join(app,'node_modules/vesseljs/bin/vessel.mjs')
  command(app,env,'npm','run','check')
  command(app,env,process.execPath,bin,'build')
  const build=join(app,'.vessel/build')
  const {assets}=json(join(build,'manifest.json'))
  assert(assets.length>0)
  for(const asset of assets)assert.doesNotMatch(text(join(build,asset.file)),privateText)
  browser=await openBrowser()
  report.chrome=browser.version()
  await visit('node',await serve(app,{engine:'node',bin,env}),browser,assets)
  await visit('standalone',await launch(binary,{cwd:make(join(temp,'runtime')),workers:4}),browser,assets)
  assert.deepEqual(report.engines.standalone.data,report.engines.node.data)
  report.passed=true
}finally{
  await browser?.close()
  rmSync(temp,{recursive:true,force:true})
  report.ended=new Date()
  console.log(JSON.stringify(report))
}
