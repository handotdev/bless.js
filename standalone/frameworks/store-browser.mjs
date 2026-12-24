// Exercise each framework's own router before timing ordinary HTTP. Source
// DOM lists, hydrated state and committed lists are distinct observations.
import assert from 'node:assert/strict'
import {Agent} from 'node:http'
import {request} from '../../bench/http.mjs'
import {hash} from '../vessel/shared.mjs'

const visible=html=>[...(html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1]??'').matchAll(/data-slug="([^"]+)"/g)].map(m=>m[1])
const blue=['blue-hour']
const paper=['paper-moon']
// NextURL normalizes loopback IPs to localhost. Keep the application's
// same-origin check. Use the same explicit hostname for all clients while
// each server still binds only to the numeric loopback address.
async function origins(s){
  const agent=new Agent({keepAlive:true,maxSockets:1})
  const probe=async(host,origin)=>{
    const body=JSON.stringify({slug:'blue-hour',saved:false})
    const response=await request(s.port,'/api/records',agent,10000,{method:'POST',body,headers:{
      host:host+':'+s.port,origin,'content-type':'application/json','content-length':String(Buffer.byteLength(body))
    }})
    assert(!response.error&&!response.headers['set-cookie'])
    if(response.status===200)assert.deepEqual(JSON.parse(response.body).picks,[])
    return response.status
  }
  try{
    const ip=await probe('127.0.0.1',s.url)
    const same=await probe('localhost','http://localhost:'+s.port)
    const other=await probe('localhost','http://localhost:'+(s.port===32001?32002:32001))
    assert.equal(same,200,'Same origin failed for '+s.id)
    assert.equal(other,400,'Unexpected response to cross-origin POST for '+s.id)
    return {ip,same,other}
  }finally{agent.destroy()}
}
async function tab(browser,origin){
  const context=await browser.newContext({viewport:{width:1024,height:900},deviceScaleFactor:1,
    extraHTTPHeaders:{'accept-encoding':'identity'}})
  const page=await context.newPage(),responses=[],errors=[]
  page.on('response',r=>responses.push(r))
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',r=>{if(new URL(r.url()).origin!==origin)errors.push('Unrelated request')})
  page.on('console',m=>{if(m.type()==='error'||(m.type()==='warning'&&/hydrat|did not match/i.test(m.text())))errors.push(m.text())})
  return {context,page,responses,errors}
}
export async function shopFlow(browser,server){
  const originCheck=await origins(server)
  const s={...server,url:'http://localhost:'+server.port}
  const a=await tab(browser,s.url),b=await tab(browser,s.url)
  const setup=({page})=>{
    page.setDefaultTimeout(12000)
    const urls=[]
    page.on('request',q=>{if(q.resourceType()==='document')urls.push(q.url().slice(s.url.length))})
    return urls
  }
  const documents=setup(a),guestDocs=setup(b)
  const items=p=>p.locator('main [data-slug]').evaluateAll(nodes=>nodes.map(n=>n.dataset.slug))
  const waitForPick=(page,slug,saved)=>page.locator('button[data-save="'+slug+'"][aria-pressed="'+saved+'"][aria-disabled="false"]').first().waitFor()
  async function save(page,slug){
    await waitForPick(page,slug,false)
    const [r]=await Promise.all([
      page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/records'),
      page.locator('button[data-save="'+slug+'"]').first().click()
    ])
    assert.equal(r.status(),200,'Browser POST failed at '+s.id)
    await waitForPick(page,slug,true)
  }
  async function full(p,path){
    const r=await p.goto(s.url+path,{waitUntil:'domcontentloaded'})
    assert.equal(r.status(),200)
    assert.equal(await p.evaluate(()=>document.characterSet),'UTF-8','Wrong text encoding for '+s.id)
    const html=await r.text()
    assert(html.includes('</main>')&&html.includes('</html>'))
    return visible(html)
  }
  async function session(tab,list){
    const c=(await tab.context.cookies(s.url)).filter(x=>x.name==='runout')
    assert.equal(c.length,1)
    assert.match(c[0].value,/^[a-f0-9]{48}$/)
    assert(c[0].httpOnly&&c[0].sameSite==='Lax')
    return {id:hash(c[0].value),list}
  }
  try{
    const p=a.page,q=b.page
    const initial=await full(p,'/?q=Blue')
    assert.deepEqual(initial,blue)
    await waitForPick(p,'blue-hour',false)
    await p.evaluate(()=>document.fonts.ready)
    const style=await p.evaluate(()=>({
      encoding:document.characterSet,
      body:getComputedStyle(document.body).fontFamily,
      grid:getComputedStyle(document.querySelector('.shelf')).display,
      title:getComputedStyle(document.querySelector('h1')).fontFamily,
      image:document.querySelector('main img').naturalWidth
    }))
    const search=p.getByRole('searchbox',{name:'Search records'}).or(p.getByRole('textbox',{name:'Search records'}))
    await search.fill('Paper Moon')
    await p.locator('[data-slug="paper-moon"]').waitFor()
    assert.deepEqual(await items(p),paper)
    await search.fill('Blue')
    await p.locator('[data-slug="blue-hour"]').waitFor()
    assert.deepEqual(await items(p),blue)
    await p.getByRole('button',{name:'List view'}).click()
    await p.locator('.shelf[data-view="list"]').waitFor()
    await p.getByRole('link',{name:'Blue Hour',exact:true}).click()
    await p.getByRole('heading',{name:'Tracklist'}).waitFor()
    assert.equal(new URL(p.url()).pathname,'/records/blue-hour')
    assert.equal(await p.locator('h1').innerText(),'Blue Hour')
    const tracks=await p.locator('main ol li').allTextContents()
    assert(tracks.length>=4)
    await save(p,'blue-hour')
    await p.locator('.saved-link').click()
    await p.getByRole('heading',{name:'Saved picks'}).waitFor()
    await p.locator('.shelf[data-view="list"] [data-slug="blue-hour"]').waitFor()
    assert.deepEqual(await items(p),blue)
    assert.deepEqual(documents,['/?q=Blue'])
    const privateList=await full(p,'/saved')
    assert.deepEqual(privateList,blue)
    await waitForPick(p,'blue-hour',true)
    const guest=await full(q,'/saved')
    await q.getByRole('heading',{name:'Your crate is empty'}).waitFor()
    assert.deepEqual(guest,[])
    const other=await full(q,'/?q=Paper%20Moon')
    assert.deepEqual(other,paper)
    await save(q,'paper-moon')
    assert.deepEqual(await full(q,'/saved'),paper)
    await waitForPick(q,'paper-moon',true)
    assert.deepEqual(await full(p,'/saved'),blue)
    await waitForPick(p,'blue-hour',true)
    const sessions=[await session(a,blue),await session(b,paper)]
    const errors=[...a.errors,...b.errors]
    const responses=[...a.responses,...b.responses]
    const bad=responses.filter(r=>r.status()>=400).map(r=>[r.status(),r.url().slice(s.url.length)])
    const posts=responses.filter(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/records'&&r.status()===200)
    assert.equal(posts.length,2)
    assert.deepEqual(bad,[])
    assert.deepEqual(errors,[])
    return {originCheck,documents,guestDocs,sessions,initial,privateList,guest,other,style,tracks,bad,errors,posts:posts.length}
  }finally{
    await a.context.close()
    await b.context.close()
  }
}
export function auditFlow(row){
  assert.equal(row.originCheck.same,200)
  assert.equal(row.originCheck.other,400)
  assert([200,400].includes(row.originCheck.ip))
  assert.deepEqual(row.documents,['/?q=Blue','/saved','/saved'])
  assert.deepEqual(row.guestDocs,['/saved','/?q=Paper%20Moon','/saved'])
  assert.deepEqual(row.initial,blue)
  assert.deepEqual(row.privateList,blue)
  assert.deepEqual(row.guest,[])
  assert.deepEqual(row.other,paper)
  assert.deepEqual(row.sessions.map(x=>x.list),[blue,paper])
  assert.equal(new Set(row.sessions.map(x=>x.id)).size,2)
  assert.equal(row.posts,2)
  assert(row.tracks.length>=4)
  assert.equal(row.style.encoding,'UTF-8')
  assert.match(row.style.body,/DM Sans/)
  assert.match(row.style.title,/Bricolage/)
  assert.equal(row.style.grid,'grid')
  assert(row.style.image>0)
  assert.deepEqual(row.errors,[])
  assert.deepEqual(row.bad,[])
}
