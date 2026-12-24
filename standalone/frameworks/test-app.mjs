// One untimed readiness check for a freshly generated control.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {area,encode,json} from './setup.mjs'
import {runServer} from './server.mjs'
import {openBrowser,browserTrial,newPage} from '../../bench/browser.mjs'
import {validateHTML,trial} from '../../bench/http.mjs'
import {checkRoutes} from '../bench/trials.mjs'

export async function interactions(browser,app,detail,seen){
  const page=await newPage(browser)
  page.page.on('console',msg=>{if(msg.type()==='error')console.error(msg.location().url,msg.text())})
  try{
    return await runServer(app,async s=>{
      const result=await browserTrial(browser,s,{detail,start:s.start,prepared:page})
      assert(!seen.has(result.serial))
      seen.add(result.serial)
      return {...result,id:app.id,command:s.argv,pid:s.pid,ready:s.readyMs}
    })
  }finally{await page.context.close().catch(()=>{})}
}
export async function preflight(app,count,seen){
  return runServer(app,async s=>{
    const result=await checkRoutes(s,{pages:count,timeout:15000,workloads:['ssr','json']},seen)
    assert.equal(result.requests,count+7)
    const slug='after-'+randomUUID()
    const response=await fetch(s.url+'/records/'+slug,{headers:{'accept-encoding':'identity'},signal:AbortSignal.timeout(15000)})
    assert.equal(response.status,200)
    const document=await response.text()
    const id=validateHTML(document,slug)
    assert(!seen.has(id));seen.add(id)
    return {...result,framework:app.id,extra:{slug,id,bytes:Buffer.byteLength(document)},pid:s.pid}
  })
}
if(process.argv[1]===import.meta.filename){
  const [id,label]=process.argv.slice(2)
  assert.match(label,/^[a-z0-9-]+$/)
  const base=join(area,label)
  const project=id==='router-node'?'router':id
  const app={id,dir:join(base,project),home:join(base,'home')}
  const input=json(join(base,'fixture.json'))
  assert.equal(project,input.id)
  const seen=new Set()
  const data={id,check:await preflight(app,input.source.pages,seen),browser:[],trials:[]}
  const browser=await openBrowser()
  try{
    for(const detail of [false,true]){
      const row=await interactions(browser,app,detail,seen)
      console.log(id,row.slug,'ready',row.ready,'html',row.verifiedMs,'click',row.interactiveMs,'nav',row.navMs,row.initial.jsGzip)
      data.browser.push(row)
    }
  }finally{await browser.close()}
  await runServer(app,async s=>{
    for(const [workload,concurrency] of [['ssr',1],['ssr',32],['json',32],['static',32]]){
      const before=s.logged()
      const {samples,...result}=await trial({engine:s.engine,port:s.port,workload,concurrency,count:128,warmup:64,seen,timeout:12000})
      assert.equal(result.failed,0,result.errors.join(','))
      const bytes=s.logged()-before
      console.log(id,workload,concurrency,'validated',samples.length,'server log',bytes)
      data.trials.push({...result,loggedBytes:bytes})
    }
  })
  data.passed=true
  writeFileSync(join(base,id+'-test.json'),encode(data))
}
