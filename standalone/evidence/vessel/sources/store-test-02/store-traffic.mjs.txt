// Each shopper starts with two private records in an ordered pair no
// other shopper in this block owns. No navigation formats are timed here.
import assert from 'node:assert/strict'
import {Agent} from 'node:http'
import {join} from 'node:path'
import {request,round} from '../../bench/http.mjs'
import {shopColumns} from '../bench/shop-traffic.mjs'
import {root,text,hash} from '../vessel/shared.mjs'

export const catalog=[...text(join(root,'examples/shop/lib/seed.server.ts')).matchAll(/slug: "([^"]+)", title: "([^"]+)", artist: "([^"]+)"/g)]
  .map(([,slug,title,artist])=>({slug,title,artist}))
const slugs=catalog.map(x=>x.slug)
assert.equal(catalog.length,12)
const api='/api/records'
const cycle=['search','detail','list','add','saved','catalog','detail','list','remove','saved']
export const columns=[...shopColumns,'shopper','step','slug','savedOrVisible']
export const kinds=[...new Set(cycle)]
const leaf=i=>catalog[i%catalog.length]
function seed(i){
  return [leaf(i+1+Math.floor(i/catalog.length)).slug,leaf(i).slug]
}
export function plan(i,step){
  const position=i%10+step
  const kind=cycle[position%10]
  // Stagger the ten steps across shoppers. Enrollment recreates the
  // extra pick for a shopper who starts between the add and remove.
  const turn=Math.floor(position/10)
  const target=leaf(i+4+turn%8)
  const item=kind==='detail'&&position%10===6?leaf(i):target
  const saved=position%10>=3&&position%10<8?[target.slug,...seed(i)]:seed(i)
  const visible=kind==='catalog'?slugs:kind==='search'||kind==='detail'?[item.slug]:saved
  const url=kind==='catalog'?'/':kind==='search'?'/?q='+encodeURIComponent(item.title):
    kind==='detail'?'/records/'+item.slug:kind==='saved'?'/saved':api
  return {kind,url,item,visible,saved,change:kind==='add'?true:kind==='remove'?false:undefined}
}
async function get(s,agent,path,cookie,write){
  const headers={host:'localhost:'+s.port}
  if(cookie)headers.cookie=cookie
  const opts={headers}
  if(write){
    opts.method='POST'
    headers.origin='http://localhost:'+s.port
    opts.body=JSON.stringify(write)
    headers['content-type']='application/json'
    headers['content-length']=String(Buffer.byteLength(opts.body))
  }
  const r=await request(s.port,path,agent,15000,opts)
  if(r.error||r.status!==200)throw Error(path+' '+r.status+' '+(r.error??r.body.slice(0,120)))
  assert.equal(r.headers['content-encoding']??'identity','identity')
  if(s.engine!=='next')assert.equal(r.headers['x-bless-engine'],s.engine)
  assert(r.ttfb>0&&r.ttfb<=r.headersAt&&r.headersAt<=r.total)
  if(path===api){
    assert.match(r.headers['content-type'],/^application\/json/)
    assert.match(r.headers['cache-control'],/private/)
    assert.match(r.headers['cache-control'],/no-store/)
  }else assert.match(r.headers['content-type'],/^text\/html/)
  return r
}
function verifyBody(r,op){
  if(op.url===api){
    const actual=JSON.parse(r.body).picks
    assert.deepEqual(actual,op.visible)
    return actual
  }
  const main=r.body.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1]
  if(!main||!r.body.includes('</html>'))throw Error('Missing main or incomplete page '+op.url)
  if(op.kind==='detail'){
    assert(main.includes('<h1>'+op.item.title+'</h1>'))
    assert(main.includes('>'+op.item.artist+'</p>'))
    assert(main.includes('data-save="'+op.item.slug+'"'))
    assert(main.includes('<ol>')&&main.includes('</ol>'))
    return [op.item.slug]
  }
  const actual=[...main.matchAll(/data-slug="([^"]+)"/g)].map(m=>m[1])
  assert.deepEqual(actual,op.visible,op.url+' '+actual+' vs '+op.visible)
  if(op.kind==='search')assert(main.includes('value="'+op.item.title+'"'))
  assert(main.includes('<h1>'+(op.kind==='saved'?'Saved picks':'New arrivals')+'</h1>'))
  return actual
}
export function customers(s,n){
  const agent=new Agent({keepAlive:true,maxSockets:n,maxFreeSockets:n})
  const shoppers=[]
  async function enroll(i){
    const picks=seed(i)
    if(i%10>=4&&i%10<=8)picks.unshift(leaf(i+4).slug)
    let cookie
    const list=[]
    for(const slug of [...picks].reverse()){
      const r=await get(s,agent,api,cookie,{slug,saved:true})
      if(!cookie)cookie=r.headers['set-cookie']?.[0]?.split(';')[0]
      else assert(!r.headers['set-cookie'])
      assert.match(cookie,/^runout=[a-f0-9]{48}$/)
      list.unshift(slug)
      assert.deepEqual(JSON.parse(r.body).picks,list)
    }
    return {cookie,list,seq:0}
  }
  async function init(){
    shoppers.push(...await Promise.all(Array.from({length:n},(_,i)=>enroll(i))))
    assert.equal(new Set(shoppers.map(p=>p.cookie)).size,n)
    assert.equal(new Set(shoppers.map(p=>p.list.join(' '))).size,n)
  }
  const check=async()=>{
    await Promise.all([...shoppers,{list:[]}].map(async({list,cookie})=>{
      const r=await get(s,agent,api,cookie)
      assert.deepEqual(JSON.parse(r.body).picks,list)
      assert(!r.headers['set-cookie'])
    }))
    return shoppers.map(({cookie,list})=>({id:hash(cookie.slice(7)),list:[...list]}))
  }
  async function step(i,start){
    const user=shoppers[i]
    const k=user.seq++
    const op=plan(i,k)
    const body=op.change===undefined?undefined:{slug:op.item.slug,saved:op.change}
    const r=await get(s,agent,op.url,user.cookie,body)
    assert(!r.headers['set-cookie'])
    const cache=r.headers['x-bless-cache']??null
    if(s.engine!=='next'&&op.url!==api)assert.equal(cache,op.kind==='saved'?'fresh':'bypass')
    const actual=verifyBody(r,op)
    if(body)user.list=op.saved
    return [round(r.start-start),op.kind,r.status,r.ttfb,r.headersAt,r.total,r.bytes,cache,!!r.reused,i,k,op.item.slug,actual]
  }
  return {init,step,check,close:()=>agent.destroy()}
}
