import assert from 'node:assert/strict'
import { Agent, get } from 'node:http'
import { sample } from './action-traffic.mjs'

// Exercise the same dynamic server page using a real saved session and a
// separate anonymous reader. Verify every full document before accepting it.
export async function readers(url) {
  const result=await fetch(url+'/pick',{method:'POST',redirect:'manual',
    headers:{origin:url,'content-type':'application/x-www-form-urlencoded'},
    body:'intent=save',signal:AbortSignal.timeout(10000)})
  await result.arrayBuffer()
  assert.equal(result.status,303)
  const cookie=result.headers.get('set-cookie').split(';')[0]
  assert.match(cookie,/^runout=[a-f0-9]{48}$/)
  const base={accept:'text/html','accept-encoding':'identity'}
  const headers=[base,{...base,cookie}]
  const expected=['Save','Remove']
  return async function read(clients,warmup,count) {
    const agent=new Agent({keepAlive:true,maxSockets:clients})
    const once=(session,measured)=>new Promise((resolve,reject)=>{
      const start=performance.now()
      const req=get(url+'/',{agent,headers:headers[session]},res=>{
        let html=''
        res.setEncoding('utf8')
        res.on('data',chunk=>{html+=chunk})
        res.on('error',reject)
        res.on('end',()=>{
          const ms=performance.now()-start
          try {
            assert.equal(res.statusCode,200)
            assert(!res.headers['content-encoding'])
            assert.match(res.headers['cache-control'],/no-store/)
            assert(html.includes('<h1>Blue Hour</h1>'))
            assert(html.includes('<strong>'+session+'</strong>'))
            assert(html.includes('>'+expected[session]+'</button>'))
            if (measured) measured.push(ms)
            resolve()
          } catch (error) { reject(error) }
        })
      })
      req.setTimeout(15000,()=>req.destroy(Error('Record request timed out')))
      req.on('error',reject)
    })
    const drive=async(n,samples)=>{
      assert.equal(n%(clients*2),0)
      await Promise.all(Array.from({length:clients},async(_,i)=>{
        for (let j=0;j<n/clients;j++) await once((i+j)%2,samples)
      }))
    }
    try {
      await drive(warmup)
      const samples=[], start=performance.now()
      await drive(count,samples)
      const ms=performance.now()-start
      assert.equal(samples.length,count)
      return {clients,...sample(samples),ms,perSecond:1000*count/ms}
    } finally { agent.destroy() }
  }
}
