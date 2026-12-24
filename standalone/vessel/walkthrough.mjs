// Run the README component and the companion SQLite exercise as written.
// The starter is installed in a new project with no workspace ancestors.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,realpathSync,existsSync,renameSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {serve,watchErrors} from '../../tests/support.mjs'
import {openBrowser} from '../../bench/browser.mjs'
import {launch} from '../tests/service.mjs'
import {create} from './create.mjs'
import {packageEnv} from './pack.mjs'
import {root,here,artifacts,evidence,stamp,label,hash,digest,print,save,text,json,make,replay,recording} from './shared.mjs'

const sdk=join(artifacts,'packages')
const route='app/hello/[name]/page.tsx'
const crate=join(here,'starter/crate.tsx')
const location=tag=>join(evidence,'examples',label(tag)+'.json')
function guide(){
  const s=text(join(root,'README.md'))
  const [block]=s.split('## Put a query next to a hook').slice(1)
  const code=block.match(/\x60{3}tsx\n([\s\S]*?)\x60{3}/)[1]
  assert(block.includes(route)&&code.includes('function load(')&&code.includes('vesseljs'))
  const instructions=text(join(root,'START-HERE.md'))
  assert(instructions.includes('cp standalone/vessel/starter/crate.tsx my-app/app/crate/page.tsx'))
  assert(instructions.includes('DESC')&&instructions.includes('ASC'))
  const page=text(crate)
  const edit=page.replace('ORDER BY year DESC','ORDER BY year ASC')
  assert.notEqual(edit,page)
  return {code,page,edit,snippets:{hello:hash(code),crate:hash(page),changed:hash(edit)}}
}
const ordered=['1972 After Rain','1994 Melt Index']
const rowText=p=>p.locator('[aria-live="polite"] > div').allTextContents()
async function checkRefresh(browser,s,db,changes){
  const tab=await browser.newPage(),faults=watchErrors(tab),documents=[]
  try{
    tab.on('request',q=>{if(q.resourceType()==='document')documents.push(new URL(q.url()).pathname)})
    tab.setDefaultTimeout(12000)
    await tab.goto(s.url+'/crate')
    const input=tab.getByRole('searchbox',{name:'Search records'})
    await input.fill('i')
    await tab.waitForURL('**/crate?q=i')
    await tab.locator('[aria-live="polite"] > div').nth(1).waitFor()
    assert.deepEqual(await rowText(tab),[...ordered].reverse())
    // Preserve focus, search and the actual document through a loader edit.
    await tab.evaluate(()=>{window.originalSearch=document.querySelector('input')})
    save(db+'.next',changes.edit)
    renameSync(db+'.next',db)
    await tab.waitForFunction(()=>document.querySelector('[aria-live="polite"] > div')?.textContent.includes('After Rain'))
    const rows=await rowText(tab)
    assert.deepEqual(rows,ordered)
    const query=await input.inputValue()
    const unchanged=await tab.evaluate(()=>window.originalSearch===document.querySelector('input'))
    const focused=await tab.evaluate(()=>document.activeElement===window.originalSearch)
    assert.equal(query,'i')
    assert.equal(unchanged,true)
    assert.deepEqual(documents,['/crate'])
    assert.deepEqual(faults,[])
    return {query,unchanged,focused,documents,rows,faults}
  }finally{await tab.close()}
}
async function checkApplication(browser,s){
  const tab=await browser.newPage(),faults=watchErrors(tab),docs=[]
  const plain=await browser.newPage({javaScriptEnabled:false})
  try{
    tab.setDefaultTimeout(10000)
    tab.on('request',q=>{if(q.resourceType()==='document')docs.push(new URL(q.url()).pathname)})
    const r=await tab.goto(s.url+'/hello/Han')
    const uuid=await tab.locator('main p').textContent()
    assert.match(uuid,/^Visit [0-9a-f-]{36}$/)
    assert((await r.text()).includes(uuid.slice(6)))
    assert.equal(await tab.locator('h1').textContent(),'Hello, Han')
    await tab.getByRole('button',{name:'Likes 0'}).click()
    await tab.getByRole('button',{name:'Likes 1'}).waitFor()
    assert.equal(await tab.locator('main p').textContent(),uuid)
    await tab.getByRole('link',{name:'Home'}).click()
    await tab.waitForURL(s.url+'/')
    await tab.locator('button span').waitFor()
    assert.deepEqual(docs,['/hello/Han'])
    await plain.goto(s.url+'/crate?q=i')
    const rows=await rowText(plain)
    assert.deepEqual(rows,ordered)
    assert.equal(await plain.getByRole('searchbox').inputValue(),'i')
    const token=randomUUID()
    const next=await s.get('/hello/'+token+'?note=query-'+token,{headers:{cookie:'secret='+token,'x-guide':'header-'+token}})
    assert.equal(next.status,200)
    const body=await next.text()
    assert(body.includes(token)&&!body.includes(uuid.slice(6)))
    assert.deepEqual(faults,[])
    return {token,summary:{docs,rows,faults,fresh:true,likes:1}}
  }finally{await plain.close();await tab.close()}
}
async function run(tag){
  const f=location(tag)
  assert(!existsSync(f))
  const {source,log}=recording()
  for(const name of [import.meta.filename,crate,...['create','pack','shared'].map(k=>join(here,k+'.mjs')),
    join(root,'tests/support.mjs'),join(root,'bench/browser.mjs'),join(here,'../tests/service.mjs'),join(sdk,'manifest.json')])log(name)
  const manifest=json(join(sdk,'manifest.json'))
  for(const {name} of [manifest.framework,manifest.generator])log(join(sdk,name))
  const changes=guide()
  const r={tag,started:stamp(),source,snippets:changes.snippets,passed:false}
  const base=realpathSync(mkdtempSync(join(tmpdir(),'vessel-guide-')))
  let browser
  try{
    for(let d=base;;d=dirname(d)){
      assert(!existsSync(join(d,'node_modules')),d)
      if(d===dirname(d))break
    }
    const env=packageEnv(make(join(base,'home')))
    const app=join(base,'my-app'),exe=join(app,'dist/my-app'),bin=join(app,'node_modules/vesseljs/bin/vessel.mjs')
    const npm=(...args)=>execFileSync('npm',['--silent','run',...args],{
      cwd:app,env,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:90000})
    assert.equal(create(sdk,['my-app','--offline'],{cwd:base}),0)
    r.framework=digest(join(app,'vendor/vesseljs.tgz'))
    assert.equal(r.framework,manifest.framework.sha256)
    save(join(app,route),changes.code)
    const db=save(join(app,'app/crate/page.tsx'),changes.page)
    browser=await openBrowser()
    r.chrome=browser.version()
    const dev=await serve(app,{bin,mode:'dev',env})
    try{r.refresh=await checkRefresh(browser,dev,db,changes)}finally{await dev.stop()}
    npm('build','--','--standalone')
    r.executable=digest(exe)
    assert.equal(r.executable,json(join(app,'.vessel/build/standalone.json')).sha256)
    const trace=join(base,'trace.jsonl')
    env.VESSEL_TRACE_FILE=trace
    const inspect=()=>JSON.parse(npm('explain','--','/hello/Han','--json'))
    const before=inspect()
    assert.equal(before.observed,null)
    assert.equal(before.build.executable.sha256,r.executable)
    const work=make(join(base,'serve'))
    const one=await launch(exe,{cwd:work,env:{VESSEL_TRACE_FILE:trace}})
    let outcome
    try{outcome=await checkApplication(browser,one)}finally{await one.stop()}
    r.production=outcome.summary
    const logText=text(trace)
    assert(!logText.includes(outcome.token))
    const human=npm('explain','--','/hello/Han')
    assert(human.includes('LAST REQUEST FOR THIS ROUTE PATTERN')&&!human.includes(outcome.token))
    const result=inspect()
    assert.deepEqual(before.build,result.build)
    assert(!print(result).includes(outcome.token))
    const b=before.build
    r.explain={observed:result.observed,lines:logText.trim().split('\n').length,privateValuesAbsent:true,
      bytes:b.browser.gzipBytes,route:b.route,loader:b.loader,file:b.file,sha256:b.executable.sha256}
    r.passed=true
  }catch(error){
    r.failure=(String(error.stack)+'\n'+(error.stderr??'')).replaceAll(base,'<project>').slice(-1950)
    throw error
  }finally{
    r.ended=stamp()
    save(f,print(r))
    if(browser)await browser.close()
    rmSync(base,{recursive:true,force:true})
  }
}
export function check(tag){
  const f=location(tag),r=json(f)
  assert(r.tag===tag&&r.passed&&r.started<r.ended)
  replay(r.source)
  assert.deepEqual(r.snippets,guide().snippets)
  assert.equal(r.framework,json(join(sdk,'manifest.json')).framework.sha256)
  assert.deepEqual(r.refresh.rows,ordered)
  assert.deepEqual(r.refresh.faults,[])
  assert.deepEqual(r.refresh.documents,['/crate'])
  assert(r.refresh.unchanged&&r.refresh.query==='i')
  assert.deepEqual(r.production,{docs:['/hello/Han'],rows:ordered,faults:[],fresh:true,likes:1})
  const {observed:o,lines,privateValuesAbsent,bytes,loader,file,route:pattern,sha256}=r.explain
  assert(lines>=3&&privateValuesAbsent&&bytes>0&&loader)
  assert.equal(file,route)
  assert.equal(pattern,'/hello/[name]')
  assert.equal(sha256,r.executable)
  assert.match(sha256,/^[a-f0-9]{64}$/)
  assert.equal(o.engine,'standalone')
  assert.equal(o.scope,'route pattern')
  assert.equal(o.kind,'html')
  assert.equal(o.status,200)
  for(const key of ['routing','load','render'])assert(Number.isFinite(o.timings[key])&&o.timings[key]>=0)
  return {tag,files:2,sha256:digest(f),app:r.executable}
}
if(import.meta.filename===process.argv[1]){
  const [tag,option]=process.argv.slice(2)
  if(!option)await run(tag)
  else assert.equal(option,'--check')
  console.log(check(tag))
}
