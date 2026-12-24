// Wire checks for our synthetic local app. Limit all clients to its ephemeral port.
import assert from 'node:assert/strict'
import { createConnection } from 'node:net'
import { once } from 'node:events'
import { gunzipSync } from 'node:zlib'
import { setTimeout as delay } from 'node:timers/promises'
import { launch } from './service.mjs'
import { withStressApp } from './stress.mjs'

await withStressApp(async(file,cwd,check)=>{
  const s=await launch(file,{cwd})
  const open=()=>createConnection(s.port,'127.0.0.1')
  const request=(path,headers='',method='GET')=>method+' '+path+' HTTP/1.1\r\nHost: 127.0.0.1:'+s.port+'\r\nConnection: close\r\n'+headers+'\r\n'
  async function raw(text,followup) {
    const c=open()
    c.setTimeout(13500,()=>c.destroy(new Error('wire test timeout')))
    const chunks=[]
    c.write(text)
    for await (const chunk of c) {
      chunks.push(chunk)
      if(followup) {
        assert.match(chunk.toString(),/^HTTP\/1.1 100 Continue/)
        for (const bytes of followup) { c.write(bytes); await delay(10) }
        followup=null
      }
    }
    return Buffer.concat(chunks)
  }
  const ok=async()=>{
    const reply=await s.get('/health')
    assert.equal(reply.status,200,s.logs())
    assert.equal((await reply.json()).ok,true)
  }
  try {
    const idle=raw('GET / HTTP/1.1\r\nHost: localhost\r\n')
    idle.catch(()=>{})
    const pendingStream=raw(request('/health?chunkWait'))
    pendingStream.catch(()=>{})
    const expect=await raw(request('/health','Expect: 100-continue\r\nTransfer-Encoding: chunked\r\n','POST'),
      ['3\r','\nabc\r\n','5\r\nd','efgh\r\n0\r\n\r\n'])
    assert.match(expect.toString(),/100 Continue\r\n\r\nHTTP\/1.1 200 OK[\s\S]*\r\n\r\nabcdefgh$/)
    const joined=await raw('GET /health HTTP/1.1\r\nHost: localhost\r\nCookie: a=1\r\nCookie: b=2\r\n\r\n'+request('/health?empty'))
    assert.match(joined.toString(),/"cookie":"a=1; b=2".*HTTP\/1.1 204 No Content/)
    assert.equal((joined.toString().match(/HTTP\/1.1/g)??[]).length,2)
    const content=Buffer.alloc(1048576)
    for(let i=0;i<content.length;i++)content[i]=i%251
    const bytes=await s.get('/health',{method:'POST',body:content})
    assert.equal(bytes.status,200)
    assert.deepEqual(Buffer.from(await bytes.arrayBuffer()),content)
    check('100 Continue, fragmented chunked upload, pipelining, duplicate cookies, 204 and binary 1 MiB round trip')

    for (const [headers,status] of [
      ['Expect: unknown',417],['Content-Length: 1048577',413],
      ['X-Note: '+'x'.repeat(16999),431],['Content-Length: x',400]
    ]) {
      const r=await raw(request('/health',headers+'\r\n','POST'))
      assert(r.toString().startsWith('HTTP/1.1 '+status+' '),r.toString().slice(0,125))
      await ok()
    }
    check('Over-limit headers and bodies, invalid length and unknown expectation refused with recovery')

    for(const [path,body] of [['/health?compress','snow ❄ '.repeat(4000)],['/banner.txt','Bless test · isolated\n'.repeat(1024)]]) {
      for(const [header,zip] of [['gzip',true],['gzip;q=0',false],['br, GZip;q=0.5',true]]) {
        const r=await raw(request(path,'Accept-Encoding: '+header+'\r\n'))
        const end=r.indexOf('\r\n\r\n')
        const head=r.subarray(0,end).toString()
        const data=r.subarray(end+4)
        assert.equal(/content-encoding: gzip/i.test(head),zip,head)
        assert.equal(Number(head.match(/content-length: (\d+)/i)?.[1]),data.length)
        assert.equal((zip?gunzipSync(data):data).toString(),body)
        const headOnly=await raw(request(path,'Accept-Encoding: '+header+'\r\n','HEAD'))
        assert.equal(headOnly.indexOf('\r\n\r\n')+4,headOnly.length)
        assert.equal(Number(headOnly.toString().match(/content-length: (\d+)/i)?.[1]),data.length)
      }
    }
    check('GET and HEAD agree on gzip and identity lengths for static and dynamic content')
    const count=async key=>(await (await s.get('/health?stats='+key)).json()).count
    const stalled=open()
    stalled.pause()
    stalled.write(request('/health?stream=paused'))
    try {
      await delay(300)
      const before=await count('paused')
      assert(before>0 && before<384,'stream writes ran ahead '+before)
      await ok()
      await delay(250)
      assert((await count('paused'))<384)
    } finally {stalled.destroy()}
    for(let i=0;i<70 && (await count('paused'))!==-1;i++)await delay(20)
    assert.equal(await count('paused'),-1)
    const res=await s.get('/health?stream=complete')
    let n=0
    for await(const chunk of res.body) {
      for(let i=0;i<chunk.length;i++,n++) if(chunk[i]!==Math.floor(n/65536)%251) assert.fail('bad byte '+n)
    }
    assert.equal(n,384*65536)
    assert.equal(await count('complete'),384)
    check('Paused reader bounded producer progress and canceled it on disconnect, then all 24 MiB arrived in order on a new stream')

    const broken=await s.get('/health?chunkFail')
    assert.equal(broken.status,200)
    const reader=broken.body.getReader()
    assert.equal(new TextDecoder().decode((await reader.read()).value),'first')
    await assert.rejects(reader.read())
    await ok()
    check('An exception after the first chunk truncated only that stream, with successful subsequent requests')

    const timeout=await idle
    assert.match(timeout.toString(),/^HTTP\/1.1 408/)
    await ok()
    check('Incomplete request timed out without blocking other clients')
    const timedOut=(await pendingStream).toString()
    assert.match(timedOut,/^HTTP\/1\.1 200[\s\S]*\r\n5\r\nfirst\r\n$/)
    assert.equal(timedOut.match(/HTTP\/1\.1/g).length,1)
    await ok()
    check('An expired stream closed without another status line or a false end-of-stream marker')
  } finally { await s.stop() }

  const full=await launch(file,{cwd})
  const held=[]
  try {
    for(let n=0;n<256;n++) {
      const c=createConnection(full.port,'127.0.0.1')
      held.push(c)
      await once(c,'connect')
    }
    const next=createConnection(full.port,'127.0.0.1')
    next.setTimeout(3000,()=>next.destroy(Error('no overload response')))
    const [message]=await once(next,'data')
    next.destroy()
    assert.match(message.toString(),/^HTTP\/1.1 503/)
    for (const c of held) c.destroy()
    await delay(150)
    assert.equal((await full.get('/health')).status,200)
    check('At 256 live clients Blood rejected excess load with 503 and recovered as slots opened')
  } finally {
    for(const c of held)c.destroy()
    await full.stop()
  }
})
