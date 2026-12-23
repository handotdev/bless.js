// Development on a route tree large enough to cross the on-demand boundary.
// Verify the cost of a first visit, simultaneous tabs and failure recovery.
import assert from 'node:assert/strict'
import { join,dirname } from 'node:path'
import { mkdirSync,mkdtempSync,writeFileSync,rmSync,renameSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright'
import { root,evidence,text,json,serve,build,explain,watchErrors,eventually } from './support.mjs'

const workspace=process.env.BLESS_TEST_TREE??join(root,'.work')
const area=mkdtempSync(join(workspace,'demand-'))
const report={started:new Date(),node:process.version,runtime:process.env.BLESS_TEST_SHA??'working tree',
  checks:[],passed:false}
const stamp='ACTIVE_PRIVATE_7ffc412a'
const target='/sets/one'
const check=(engine,name,info={})=>{
  report.checks.push({engine,name,...info})
  console.log('  ✓ '+engine+'  '+name)
}

function fixture(dir) {
  const put = (file,contents)=>{
    const path=join(dir,file)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,contents)
  }
  put('tsconfig.json',text('tests/fixture/tsconfig.json'))
  put('app/layout.tsx',`import {useState,type ReactNode} from 'react'
    import {Link} from 'blessjs'
    import {prefix} from '../lib/title'
    export default function Layout({children}:{children:ReactNode}){
      const [n,set]=useState(0)
      return <><button onClick={()=>set(n+1)}>{prefix} {String(n)}</button>
        <Link href="/">Home</Link><Link href="/sets/one">Set one</Link>
        <Link href="/debut">Debut</Link>{children}</>}`)
  put('lib/title.ts','export const prefix="Plays"')
  put('app/page.tsx',`import {useState} from 'react'
    export default function Page(){const [n,set]=useState(0)
      return <main><h1>Home</h1><button onClick={()=>set(n+1)}>Pick {n}</button></main>}`)
  put('lib/disc.server.ts',`import {basename} from 'node:path'
    const marker="${stamp}"
    export function get(name:string){return {name:basename(name),safe:marker.length>0}}`)
  const set=`import {useState} from 'react'
    import {get} from '../../lib/disc.server'
    import {prefix} from '../../lib/title'
    import type {PageProps} from 'blessjs'
    export async function load(){return get('Vinyl')}
    export default function One({data}:PageProps<typeof load>){
      const [n,set]=useState(0)
      return <main><h1>{prefix} on {data.name}</h1><button onClick={()=>set(n+1)}>Save {n}</button></main>}`
  // The second import of a helper can move it into a new shared chunk.
  put('app/sets/one/page.tsx',set.replaceAll("'../../","'../../../"))
  put('app/debut/page.tsx',`import {useState} from 'react'
    export default function Debut(){const [value,set]=useState(false)
      return <main><h1>First</h1><button onClick={()=>set(!value)}>{value?'Done':'Start'}</button></main>}`)
  for(let i=0;i<64;i++) put('app/sets/s'+i+'/page.tsx',`export default function Item(){return <main><h1>Set ${i}</h1></main>}`)
  put('app/api/count/route.ts',`let count=0;export function GET(){return Response.json({count:++count})}`)
  put('app/albums/[slug]/page.tsx',`import {type LoadContext,type PageProps} from 'blessjs'
    export function load({params}:LoadContext<'slug'>){return {slug:params.slug}}
    export default function Album({data}:PageProps<typeof load>){return <main><h1>{data.slug}</h1></main>}`)
  return put
}

let browser
async function run(engine) {
  const dir=join(area,engine)
  const put=fixture(dir)
  const server=await serve(dir,{mode:'dev',engine})
  const tab=await browser.newPage()
  const other=await browser.newPage()
  const errors=watchErrors(tab),parallelErrors=watchErrors(other)
  const inspected=[]
  for(const page of [tab,other]) {
    page.setDefaultTimeout(6000)
    page.on('response',r=>{
      if (r.url().endsWith('.js') || r.url().includes('/_bless/routes-')) {
        const promise=r.text().then(body=>({path:new URL(r.url()).pathname,status:r.status(),leak:body.includes(stamp)})).catch(()=>null)
        inspected.push(promise)
      }
    })
  }
  const heading=(page,name)=>page.getByRole('heading',{name,exact:true}).waitFor()
  const click=(page,name)=>page.getByRole('button',{name,exact:true}).click()
  const link=name=>tab.getByRole('link',{name,exact:true}).click()
  const button=(page,name)=>page.getByRole('button',{name,exact:true}).waitFor()
  const pending = path=>explain(dir,path).build.pending
  const read = path=>server.get(path)
  const assertReady=async page=>page.waitForFunction(()=>document.documentElement.dataset.blessReady)
  try {
    assert.equal(pending(target),true)
    assert.equal(explain(dir,target).build.browser,null)
    const get=await tab.goto(server.url+'/')
    assert.equal(get.headers()['x-bless-engine'],engine)
    await assertReady(tab)
    const token=await tab.evaluate(()=>window.stable=Math.random())
    await click(tab,'Plays 0')
    await button(tab,'Plays 1')
    await link('Set one')
    await heading(tab,'Plays on Vinyl')
    await button(tab,'Plays 1')
    assert.equal(await tab.evaluate(()=>window.stable),token)
    await click(tab,'Save 0')
    await button(tab,'Save 1')
    const facts=await eventually(()=>{
      const t=explain(dir,target).observed
      return t?.timings.compilation>0&&t
    })
    assert.equal(facts.status,200)
    assert.equal(facts.kind,'data')
    check(engine,'Deferred page kept the layout across a new shared chunk, compiled on demand and traced the wait',facts.timings)
    for (const prefix of ['Spins','Plays','Spins','Plays']) {
      put('lib/title.ts','export const prefix='+JSON.stringify(prefix))
      await heading(tab,prefix+' on Vinyl')
      await button(tab,prefix+' 1')
      await button(tab,'Save 1')
      assert.equal(await tab.evaluate(()=>window.stable),token)
    }
    check(engine,'Undo and redo of a shared dependency updated both consumers with their own state preserved')
    let targetRequests=0
    tab.on('request',r=>{if(r.url()===server.url+target)targetRequests++})
    const paths=['/albums/Fold','/sets/s5','/sets/s8','/sets/s8','/sets/s10']
    const [second,...direct]=await Promise.all([
      other.goto(server.url+'/debut'),...paths.map(p=>read(p)),...Array.from({length:10},()=>read('/api/count'))
    ])
    assert.equal(second.status(),200)
    await assertReady(other)
    await click(other,'Start')
    await button(other,'Done')
    for(const [i,path] of paths.entries()) {
      const response=direct[i]
      assert.equal(response.status,200)
      assert.ok((await response.text()).includes(i===0?'Fold':'Set '+path.split('/s').at(-1)))
    }
    const counts=await Promise.all(direct.slice(paths.length).map(async r=>(await r.json()).count))
    assert.deepEqual(counts.sort((a,b)=>a-b),Array.from({length:10},(_,i)=>i+1))
    await wait(120)
    assert.equal(targetRequests,0)
    await button(tab,'Save 1')
    await button(tab,'Plays 1')
    check(engine,'Two tabs and sixteen concurrent first visits shared compilation without reloading the active screen')
    const file='app/sets/one/page.tsx'
    const original=text(join(dir,file))
    put(file,original.replace('Vinyl','Cassette'))
    await heading(tab,'Plays on Cassette')
    await button(tab,'Save 1')
    await button(tab,'Plays 1')
    await button(other,'Done')
    assert.equal(await tab.evaluate(()=>window.stable),token)
    assert.equal(pending('/sets/s63'),true)
    put('app/sets/s63/page.tsx',`import {get} from '../../../lib/disc.server'
      export default function Invalid(){return <b>{get("no").name}</b>}`)
    await wait(150)
    const invalid=await read('/sets/s63')
    assert.equal(invalid.status,500)
    assert.ok(!(await invalid.text()).includes(stamp))
    await tab.locator('#__bless_issue').waitFor()
    await eventually(()=>server.logs().includes('Server-only dependency'))
    assert.ok(!server.logs().includes(stamp))
    put('app/sets/s63/page.tsx','export default function Release(){return <h1>Fixed</h1>}')
    await tab.locator('#__bless_issue').waitFor({state:'detached'})
    await eventually(async()=> (await (await read('/sets/s63')).text()).includes('Fixed'))
    await heading(tab,'Plays on Cassette')
    await button(tab,'Save 1')
    await button(tab,'Plays 1')
    check(engine,'Repaired a cold server-only violation without disclosing a marker or losing compatible state')
    put('public/sets/token.txt','winter')
    await eventually(async()=> (await (await read('/sets/token.txt')).text())==='winter')
    put('public/sets/token.txt','summer')
    await eventually(async()=> (await (await read('/sets/token.txt')).text())==='summer')
    rmSync(join(dir,'public/sets/token.txt'))
    await eventually(async()=> (await read('/sets/token.txt')).status===404)
    put('app/sets/layout.tsx',`import type {ReactNode} from "react"
      export default function Shelf({children}:{children:ReactNode}){return <section data-shelf>{children}</section>}`)
    await tab.locator('section[data-shelf] h1').waitFor()
    assert.deepEqual(explain(dir,'/sets/s61').build.layouts,['app/layout.tsx','app/sets/layout.tsx'])
    rmSync(join(dir,'app/sets/layout.tsx'))
    await tab.locator('[data-shelf]').waitFor({state:'detached'})
    assert.deepEqual(explain(dir,'/sets/s61').build.layouts,['app/layout.tsx'])
    check(engine,'Observed new, overwritten and removed public files plus nested layout creation and removal')
    renameSync(join(dir,'app/sets/s61'),join(dir,'app/sets/moved'))
    await eventually(async()=> (await read('/sets/s61')).status===404 && (await (await read('/sets/moved')).text()).includes('Set 61'))
    await link('Debut')
    await heading(tab,'First')
    await button(tab,'Plays 1')
    assert.equal(await tab.evaluate(()=>window.stable),token)
    await click(tab,'Start')
    await button(tab,'Done')
    await link('Home')
    await heading(tab,'Home')
    await click(tab,'Pick 0')
    await button(tab,'Pick 1')
    const resources=(await Promise.all(inspected)).filter(Boolean)
    for(const item of resources) assert.ok(!item.leak && item.status===200,JSON.stringify(item))
    assert.deepEqual(errors,[])
    assert.deepEqual(parallelErrors,[])
    check(engine,'Renamed an unvisited route and navigated again without hydration errors, duplicate React or browser leakage',{resources:resources.length})
  } catch(e) {
    console.error(server.logs().slice(-1000),await tab.locator('body').innerText().catch(()=>''),errors.slice(0,4),parallelErrors.slice(0,4))
    throw e
  } finally {
    await tab.close()
    await other.close()
    await server.stop()
  }
  if(engine==='blood') {
    const cold='app/sets/s62/page.tsx'
    const saved=text(join(dir,cold))
    put(cold,'const invalid:string=null; export default function Cold(){return <main>{invalid}</main>}')
    assert.throws(()=>build(dir),error=>/TS2322/.test(String(error.stderr)))
    put(cold,saved)
    build(dir)
    const manifest=json(join(dir,'.bless/build/manifest.json'))
    assert.equal(manifest.routes.length,69)
    assert.ok(manifest.routes.every(r=>!r.pending && r.server?.length))
    check(engine,'Production checked unvisited types and built all 69 routes')
  }
}
try {
  browser=await chromium.launch({channel:'chrome',headless:true})
  report.chrome=browser.version()
  for(const engine of ['blood','node']) await run(engine)
  report.passed=true
} catch(error) {
  report.failure=error.message.slice(0,400)
  throw error
} finally {
  await browser?.close()
  rmSync(area,{recursive:true,force:true})
  mkdirSync(join(evidence,'integration'),{recursive:true})
  writeFileSync(join(evidence,'integration',process.env.BLESS_TEST_SHA?'packed-active.json':'active.json'),
    JSON.stringify({...report,finished:new Date()},null,2)+'\n')
}
