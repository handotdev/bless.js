// Identical requests for the production adapters and the long-running soak.
// Each lane owns a distinct cookie and serializes its own mutations.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {Agent} from 'node:http'
import {root} from '../../bench/fixture.mjs'
import {request,round,stats} from '../../bench/http.mjs'

const songs=['blue-hour','melt-index','after-rain','soft-focus']
const covers=songs.map(slug=>readFileSync(join(root,'examples/shop/public/sleeves',slug+'.svg'),'utf8'))
const nav='application/vnd.bless+json'
const api='/api/records'
const kinds=['catalog','detail','cover','search','detail-nav','pick','saved-nav','api','saved','guest',
             'catalog-nav','cover','signed-detail','pick','saved-nav','api','saved','guest','search','detail-nav']
export const shopColumns=['startMs','kind','status','ttfbMs','headersMs','completionMs','bytes','cache','reused']
export function shopClients(port,engine,count) {
  const agent=new Agent({keepAlive:true,maxSockets:count,maxFreeSockets:count})
  const users=[]
  async function send(path,{cookie,body,accept}={}) {
    const headers={}
    if(cookie)headers.cookie=cookie
    if(accept)headers.accept=accept
    const options={headers}
    if(body) {
      options.method='POST'
      options.body=JSON.stringify(body)
      headers['content-type']='application/json'
      headers['content-length']=String(Buffer.byteLength(options.body))
    }
    const r=await request(port,path,agent,10000,options)
    assert(!r.error,r.error)
    assert.equal(r.status,200,path+' returned '+r.status)
    assert.equal(r.headers['x-bless-engine'],engine)
    assert.equal(r.headers['content-encoding']??'identity','identity')
    assert(r.ttfb>=0 && r.ttfb<=r.headersAt && r.headersAt<=r.total)
    if(path==='/saved'||path===api)assert.equal(r.headers['cache-control'],'private, no-store')
    return r
  }
  async function enroll(n) {
    const i=n%songs.length
    const slug=songs[i]
    const r=await send(api,{body:{slug,saved:true}})
    assert.deepEqual(JSON.parse(r.body).picks,[slug])
    const cookie=r.headers['set-cookie']?.[0].split(';')[0]
    assert.match(cookie,/^runout=[a-f0-9]{48}$/)
    return {cookie,i,picks:[slug],seq:n*7}
  }
  async function init() {
    users.push(...await Promise.all(Array.from({length:count},(_,i)=>enroll(i))))
    assert.equal(new Set(users.map(u=>u.cookie)).size,count)
  }
  async function verify() {
    await Promise.all([...users,{picks:[]}].map(async({cookie,picks})=>{
      const r=await send(api,{cookie})
      assert.deepEqual(JSON.parse(r.body).picks,picks)
    }))
  }
  async function step(index,base) {
    const user=users[index]
    const {i,picks,cookie}=user
    const seq=user.seq++
    const kind=kinds[seq%kinds.length]
    const slug=songs[i]
    const query='Jazz & 雪 '+(seq%101)
    const next=songs[(i+1)%songs.length]
    const saved=picks.length===1
    const options={}
    let path='/'
    switch(kind) {
      case 'cover': path='/sleeves/'+slug+'.svg'; break
      case 'catalog': case 'catalog-nav': break
      case 'search': path='/?q='+encodeURIComponent(query); options.cookie=cookie; break
      case 'detail': case 'detail-nav': case 'signed-detail':
        path='/records/'+slug
        if(kind==='signed-detail')options.cookie=cookie
        break
      case 'saved': case 'saved-nav': path='/saved'; options.cookie=cookie; break
      case 'api': path=api; options.cookie=cookie; break
      case 'guest': path=api; break
      case 'pick': path=api; options.cookie=cookie; options.body={slug:next,saved}; break
      default: throw Error('Unknown workload')
    }
    if(kind.endsWith('-nav'))options.accept=nav
    const r=await send(path,options)
    const mime=r.headers['content-type']?.split(';')[0]
    const cache=r.headers['x-bless-cache']??null
    assert(!r.headers['set-cookie'],'Unexpected new session')
    if(path===api) {
      assert.equal(mime,'application/json')
      if(kind==='pick')user.picks=saved?[next,slug]:[slug]
      assert.deepEqual(JSON.parse(r.body).picks,kind==='guest'?[]:user.picks)
    } else if(kind==='cover') {
      assert.equal(mime,'image/svg+xml')
      assert.equal(r.body,covers[i])
    } else {
      const raw=options.accept?r.body:r.body.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)?.[1]
      assert.equal(mime,options.accept?'application/json':'text/html')
      assert(raw && (options.accept || r.body.endsWith('</html>')))
      const doc=JSON.parse(raw)
      assert(doc.build && doc.route && doc.index)
      if(path==='/saved') {
        assert.equal(cache,'fresh')
        assert.deepEqual(doc.data.initial,picks)
      } else {
        if(options.cookie)assert.equal(cache,'bypass')
        else assert(['hit','coalesced','miss'].includes(cache))
        if(path.startsWith('/records/')) {
          assert.equal(doc.data.slug,slug)
          assert(doc.data.tracks.length>=4)
        } else {
          assert.equal(doc.data.records.length,12)
          assert.equal(doc.data.query,kind==='search'?query:'')
        }
      }
    }
    return [round(r.start-base),kind,r.status,r.ttfb,r.headersAt,r.total,r.bytes,cache,r.reused]
  }
  return {init,step,verify,users,close:()=>agent.destroy()}
}

export function shopStats(rows) {
  const counts={},cache={}
  for(const row of rows) {
    counts[row[1]]=(counts[row[1]]??0)+1
    const decision=row[7]??'none'
    cache[decision]=(cache[decision]??0)+1
  }
  return {count:rows.length,counts,cache,reused:rows.filter(row=>row[8]).length,
    ttfb:stats(rows.map(r=>r[3])),completion:stats(rows.map(r=>r[5]))}
}
