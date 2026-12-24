import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { launch } from './service.mjs'
import { withStressApp } from './stress.mjs'

await withStressApp(async (file,cwd,check) => {
  for (const workers of [1,8]) {
    const calls = new Map()
    const server = createServer((req,res)=>{
      const key=req.url.slice(1)
      if (!calls.has(key)) calls.set(key,[])
      calls.get(key).push(res)
    })
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    async function pending(key,n=0) {
      for (let i=0; i<300; i++) {
        if (calls.get(key)?.[n]) return calls.get(key)[n]
        await delay(10)
      }
      assert.fail('No upstream request for '+key+' #'+n)
    }
    let service
    try {
      service=await launch(file,{cwd,workers,env:{BLESS_TEST_ORACLE:'http://127.0.0.1:'+server.address().port}})
      async function load(search,headers={},signal=AbortSignal.timeout(12000)) {
        const res=await service.get('/?'+search,{signal,headers:{accept:'application/vnd.bless+json',...headers}})
        assert.equal(res.status,200,service.logs())
        return { ...((await res.json()).data), token:res.headers.get('set-cookie'), cache:res.headers.get('x-bless-cache') }
      }
      const many=(n,fn)=>Promise.all(Array.from({length:n},(_,i)=>fn(i)))
      const leader=new AbortController()
      const leading=load('wait=first',{},leader.signal).catch(e=>e)
      const first=await pending('first')
      const followers=many(31,()=>load('wait=first'))
      await delay(80)
      leader.abort()
      assert.equal((await leading).name,'AbortError')
      await delay(20)
      assert(!first.destroyed)
      first.end('shared-✓')
      const res=await followers
      assert.equal(calls.get('first').length,1)
      assert.equal(new Set(res.map(r=>r.id)).size,1)
      assert(res.every(r=>['hit','coalesced'].includes(r.cache)&&r.ticket==='shared-✓'))
      assert(res.some(r=>r.cache==='coalesced'))
      const hits=await many(32,()=>load('wait=first'))
      assert(hits.every(r=>r.id===res[0].id&&r.cache==='hit'))
      check(workers+' workers shared one upstream call across 31 survivors and 32 hits after the first client left')

      const abandoned=new AbortController()
      const leaving=many(12,()=>load('wait=alone',{},abandoned.signal).catch(e=>e.name))
      const alone=await pending('alone')
      const closed=once(alone,'close')
      await delay(40)
      abandoned.abort()
      assert((await leaving).every(e=>e==='AbortError'))
      await Promise.race([closed,delay(2500,null,{ref:false}).then(()=>assert.fail('upstream still open'))])
      const retry=load('wait=alone')
      ;(await pending('alone',1)).end('retried')
      assert.equal((await retry).ticket,'retried')
      check(workers+' workers canceled an abandoned shared fetch and accepted a new request for the same key')

      const during=load('wait=stale')
      const stale=await pending('stale')
      assert.equal((await service.get('/clear',{method:'POST'})).status,204)
      const updated=load('wait=stale')
      ;(await pending('stale',1)).end('new')
      assert.equal((await updated).cache,'miss')
      stale.end('old')
      assert.equal((await during).ticket,'old')
      const after=await many(24,()=>load('wait=stale'))
      assert(after.every(r=>r.ticket==='new'&&r.cache==='hit'))
      assert.equal(calls.get('stale').length,2)
      check(workers+' workers prevented an older in-flight result from undoing a later invalidation')

      const publicValue=await load('public')
      assert.equal(publicValue.cache,'miss')
      const kinds=[['cookie','cookie'],['authorization','auth'],['x-tag','custom']]
      const varied=await many(60,i=>{
        const [key,prop]=kinds[i%3]
        return load('public',{[key]:'private'+i}).then(r=>{
          assert.equal(r[prop],'private'+i)
          assert.equal(r.cache,'bypass')
          assert.notEqual(r.id,publicValue.id)
          return r
        })
      })
      assert.equal(new Set(varied.map(r=>r.id)).size,60)
      assert.equal((await load('public')).id,publicValue.id)
      const cookies=await many(40,()=>load('vary'))
      assert(cookies.every(r=>r.cache==='bypass'&&r.token==='nonce='+r.id+'; HttpOnly'))
      assert.equal(new Set(cookies.map(r=>r.token)).size,40)
      check(workers+' workers isolated 60 credential-bearing requests and 40 distinct Set-Cookie responses')
      const expires=await load('ttl')
      await delay(2100)
      assert.notEqual((await load('ttl')).id,expires.id)
      for (let n=0;n<18;n++) await many(32,i=>load('n='+(n*32+i)))
      assert.equal((await load('n=0')).cache,'miss')
      assert.equal((await load('n=574')).cache,'hit')
      check(workers+' workers expired data and evicted old entries after the cache reached capacity')
    } finally {
      server.close()
      server.closeAllConnections()
      await service?.stop()
    }
  }
})
