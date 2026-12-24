import {createServer} from 'node:https'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {join} from 'node:path'
import {chmodSync,mkdirSync,rmSync,copyFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {certificates} from '../tests/https.mjs'

// Private material stays on the test-driver side. The app sees the public
// test CA in a read-only mount, plus its usual independent root filesystem.
export async function localTLS(work) {
  const dir=join(work,'keys')
  mkdirSync(dir,{mode:0o700})
  const trusted=join(work,'ca.pem')
  let options
  try {
    options=certificates(dir)
    copyFileSync(join(dir,'ca.pem'),trusted)
    chmodSync(trusted,0o444)
  } finally {rmSync(dir,{recursive:true,force:true})}
  let count=0
  const server=createServer(options,async (req,res)=>{
    count++
    const chunks=[]
    for await(const chunk of req)chunks.push(chunk)
    assert.equal(req.url,'/echo')
    assert.equal(req.method,'POST')
    const id=req.headers['x-ticket']
    assert.equal(Buffer.concat(chunks).toString(),'snow ❄ '+id)
    res.writeHead(200,{'set-cookie':['a='+id,'b='+id]})
    res.write('snow ❄ ')
    res.end(id)
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  return {
    port:server.address().port,
    args:['--mount','type=bind,src='+trusted+',target=/data/ca.pem,readonly','-e','BLESS_CA_FILE=/data/ca.pem','-e','BLESS_TLS_TEST_PORT=9001'],
    async check(origin) {
      const bad=await fetch(origin+'/upstream?wrong',{signal:AbortSignal.timeout(11000)})
      assert.equal(bad.status,502)
      assert.equal(count,0)
      await Promise.all(Array.from({length:16},async()=>{
        const id=randomUUID()
        const result=await fetch(origin+'/upstream?key='+id,{signal:AbortSignal.timeout(11000)})
        assert.equal(result.status,200)
        assert.deepEqual(await result.json(),{status:200,body:'snow ❄ '+id,tokens:['a='+id,'b='+id]})
      }))
      assert.equal(count,16)
      return {successfulPOSTs:count,wrongHostRejected:true,trust:'ephemeral public CA only'}
    },
    close() { server.closeAllConnections(); server.close() }
  }
}
