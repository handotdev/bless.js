// A second, independent install. Send only the public generator to the
// container. An application author needs neither our sources nor Blood.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { chromium } from 'playwright'
import { root, digest, json, watchErrors, eventually } from '../tests/support.mjs'
import { editInputs } from './starter-inputs.mjs'

const {framework,generator,native}=json('artifacts/manifest.json')
const base=json('evidence/docker/shop.json').base
const proof={base,generator:generator.sha256,runtime:framework.sha256,
  native:native.find(n=>n.file==='bless-linux-arm64').sha256,test:digest('tools/linux-starter.mjs'),inputTest:digest('tools/starter-inputs.mjs')}
const results='evidence/docker/starter.json'
function audit(record) {
  assert.ok(record.passed && record.cleaned)
  assert.deepEqual(record.proof,proof)
  assert.equal(record.engine,'blood')
  assert.equal(record.platform,'linux-arm64')
  assert.ok(record.chrome && record.user===1000)
  assert.deepEqual(record.checks,['install','dev','edit','rootInputs','create','rename','remove','restore','check','build','start','explain'])
  console.log('Verified Linux arm64 clean starter, edit, route changes and production on '+proof.runtime.slice(0,12))
}
if(process.argv.includes('--audit')) audit(json(results))
else await run()

async function run() {
  assert.equal(digest(join('artifacts',generator.file)),proof.generator)
  const room=mkdtempSync(join(root,'.work/linux-starter-'))
  const out=process.argv.includes('--record')?results:join(mkdtempSync(join(root,'.work/linux-result-')),'starter.json')
  mkdirSync(dirname(out),{recursive:true})
  const socket=join(process.env.HOME,'.docker/run/docker.sock')
  const env={PATH:process.env.PATH,HOME:room,DOCKER_CONFIG:room,
    DOCKER_HOST:existsSync(socket)?'unix://'+socket:'unix:///var/run/docker.sock'}
  const docker=(...args)=>execFileSync('docker',args,{env,cwd:room,encoding:'utf8',timeout:150000,stdio:['ignore','pipe','pipe']}).trim()
  const record={started:new Date(),proof,checks:[],passed:false}
  const check=s=>{record.checks.push(s);console.log('  ✓ '+s)}
  const app='/home/node/First show'
  let id,browser
  try {
    writeFileSync(join(room,'config.json'),'{}')
    id=docker('run','--rm','--init','--detach','--platform','linux/arm64','--user','node','--workdir','/home/node',
      '--publish','127.0.0.1::3000',base,'node','-e','setInterval(()=>{},60000)')
    assert.match(id,/^[0-9a-f]{64}$/)
    const mapping=docker('port',id,'3000/tcp')
    assert.match(mapping,/^127\.0\.0\.1:\d+$/)
    const origin='http://'+mapping
    const home=(...args)=>docker('exec',id,...args)
    const inside=(...args)=>docker('exec','--workdir',app,id,...args)
    const js=(script,...args)=>inside('node','-e',script,...args)
    const platform=JSON.parse(home('node','-e',`console.log(JSON.stringify({platform:process.platform+'-'+process.arch,
      user:process.getuid(),node:process.version,glibc:process.report.getReport().header.glibcVersionRuntime}))`))
    Object.assign(record,platform)
    assert.equal(home('sh','-c','test ! -d node_modules && test ! -d .npm && ! command -v blood && ! command -v bless && echo fresh'),'fresh')
    docker('cp',join(root,'artifacts',generator.file),id+':/tmp/create-bless.tgz')
    assert.equal(home('sha256sum','/tmp/create-bless.tgz').split(' ')[0],proof.generator)
    home('npm','install','--prefix','generator','--offline','--ignore-scripts','--no-fund','--no-audit','--userconfig=/dev/null','/tmp/create-bless.tgz')
    home('./generator/node_modules/.bin/create-bless','First show')
    assert.equal(inside('sha256sum','vendor/blessjs.tgz').split(' ')[0],proof.runtime)
    assert.equal(inside('sha256sum','node_modules/blessjs/bin/bless-linux-arm64').split(' ')[0],proof.native)
    assert.equal(inside('realpath','node_modules/.bin/bless'),app+'/node_modules/blessjs/bin/bless.mjs')
    record.npm=inside('npm','--version')
    check('install')
    const start=async mode=>{
      assert.ok(mode==='dev'||mode==='start')
      docker('exec','--detach','--workdir',app,id,'sh','-c',
        'echo $$ > /tmp/'+mode+'.pid && exec node node_modules/blessjs/bin/bless.mjs '+mode+
        ' --host 0.0.0.0 >/tmp/'+mode+'.log 2>&1')
      try {
        await eventually(()=>inside('cat','/tmp/'+mode+'.log').includes('· blood'),18000)
      } catch(error) { throw Error('Linux startup failed · '+inside('cat','/tmp/'+mode+'.log').slice(-420),{cause:error}) }
      const pid=inside('cat','/tmp/'+mode+'.pid')
      assert.match(pid,/^\d+$/)
      return async()=>{
        assert.match(inside('cat','/proc/'+pid+'/cmdline'),/bless\.mjs/)
        js('process.kill(Number(process.argv[1]),"SIGTERM")',pid)
        await eventually(()=>js('console.log(require("node:fs").existsSync("/proc/"+process.argv[1]))',pid)==='false',9000)
      }
    }
    const route='/shows/Oslo'
    const file='app/shows/[city]/page.tsx'
    const pageSource=`import { useState } from "react"
import { platform } from "node:os"
import type { LoadContext, PageProps } from "blessjs"
export async function load({params}: LoadContext<"city">) { return { city: params.city, system: platform() } }
export default function Shows({data}: PageProps<typeof load>) {
  const [qty,setQty]=useState(0)
  return <main><h1>{data.city} on {data.system}</h1><button onClick={()=>setQty(q=>q+1)}>Tickets {qty}</button></main>
}
`
    const has=async(path,status,phrase='')=>eventually(async()=>{
      const res=await fetch(origin+path,{signal:AbortSignal.timeout(2500)})
      const html=await res.text()
      return res.status===status && res.headers.get('x-bless-engine')==='blood' && html.includes(phrase)
    },12000)
    const stopDev=await start('dev')
    browser=await chromium.launch({channel:'chrome',headless:true})
    record.chrome=browser.version()
    const tab=await browser.newPage()
    tab.setDefaultTimeout(9000)
    const issues=watchErrors(tab)
    const observations=[]
    tab.on('response',res=>observations.push([new URL(res.url()).pathname,res.status()]))
    tab.on('requestfailed',req=>observations.push([new URL(req.url()).pathname,req.failure()?.errorText]))
    const main=await tab.goto(origin)
    assert.equal(main.status(),200)
    record.engine=main.headers()['x-bless-engine']
    await tab.waitForFunction(()=>document.documentElement.dataset.blessReady)
    const add=tab.getByRole('button',{name:/Add a star/})
    await add.click()
    await add.click()
    await tab.getByText('✦ 2',{exact:true}).waitFor()
    check('dev')
    js('const fs=require("node:fs"),file="app/page.tsx";fs.writeFileSync(file,fs.readFileSync(file,"utf8").replace("Hello","Welcome"))')
    try {
      await tab.getByRole('heading',{name:'Welcome, world.'}).waitFor()
    } catch(error) {
      record.editFailure={issues,observations,log:inside('cat','/tmp/dev.log'),
        source:inside('cat','app/page.tsx').split('\n').find(line=>line.includes('<h1>')),
        view:await tab.locator('body').innerText(),serverHTML:(await (await fetch(origin)).text()).match(/<h1>.*?<\/h1>/)?.[0]}
      console.error(record.editFailure)
      throw error
    }
    assert.equal(await tab.locator('button span').innerText(),'✦ 2')
    assert.equal(await tab.title(),'Welcome, world. · Vessel')
    check('edit')
    await editInputs([tab],inside('cat','app/page.tsx'),(name,contents)=>
      js('require("node:fs").writeFileSync(process.argv[1],process.argv[2])',name,contents))
    check('rootInputs')
    const write=()=>js('const fs=require("node:fs");fs.mkdirSync("app/shows/[city]",{recursive:true});fs.writeFileSync(process.argv[1],process.argv[2])',file,pageSource)
    write()
    await has(route,200,'Oslo')
    check('create')
    js('require("node:fs").renameSync("app/shows","app/gigs")')
    await has(route,404)
    await has('/gigs/Oslo',200,'Oslo')
    check('rename')
    js('require("node:fs").unlinkSync("app/gigs/[city]/page.tsx")')
    await has('/gigs/Oslo',404)
    check('remove')
    write()
    await has(route,200,'Oslo')
    check('restore')
    assert.deepEqual(issues,[])
    await tab.close()
    await stopDev()
    inside('npm','run','check')
    check('check')
    inside('npm','run','build')
    check('build')
    const stopProd=await start('start')
    await has('/',200,'Evening')
    const live=await browser.newPage()
    live.setDefaultTimeout(9000)
    const prodIssues=watchErrors(live)
    const res=await live.goto(origin+route)
    assert.equal(res.status(),200)
    assert.equal(res.headers()['x-bless-engine'],'blood')
    assert.match(await res.text(),/Oslo/)
    await live.getByRole('heading',{name:'Oslo on linux'}).waitFor()
    await live.waitForFunction(()=>document.documentElement.dataset.blessReady)
    await live.getByRole('button',{name:'Tickets 0'}).click()
    await live.getByRole('button',{name:'Tickets 1'}).waitFor()
    assert.deepEqual(prodIssues,[])
    check('start')
    const facts=await eventually(()=>{
      const f=JSON.parse(inside('npm','run','--silent','explain','--',route,'--json'))
      return f.observed?f:null
    })
    assert.equal(facts.observed.engine,'blood')
    assert.equal(facts.observed.status,200)
    assert.equal(facts.build.file,file)
    record.build=facts.build.id
    check('explain')
    await live.close()
    await stopProd()
    record.passed=true
  } catch(error) {
    record.failure=error.message.replaceAll(room,'<room>').slice(0,500)
    throw error
  } finally {
    try {
      await browser?.close()
      if(id) docker('stop','--time','5',id)
      record.cleaned=true
      if(record.passed) audit(record)
    } finally {
      rmSync(room,{recursive:true,force:true})
      record.finished=new Date()
      writeFileSync(out,JSON.stringify(record,null,2)+'\n')
      console.log('Report · '+out)
    }
  }
}
