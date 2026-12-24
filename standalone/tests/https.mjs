import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync,writeFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { join,resolve } from 'node:path'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import { launch } from './service.mjs'
import { withStressApp } from './stress.mjs'

export function certificates(cwd) {
  const ssl=(...args)=>execFileSync('openssl',args,{cwd,stdio:'pipe'})
  const key=['req','-new','-newkey','rsa:2048','-nodes','-sha256']
  ssl(...key,'-x509','-days','1','-subj','/CN=Bless Ephemeral Test Root','-addext','basicConstraints=critical,CA:TRUE','-keyout','ca.key','-out','ca.pem')
  ssl(...key,'-subj','/CN=localhost','-keyout','server.key','-out','request.csr')
  writeFileSync(join(cwd,'profile.cnf'),'basicConstraints=critical,CA:FALSE\nsubjectAltName=DNS:localhost\nextendedKeyUsage=serverAuth\n')
  ssl('x509','-req','-days','1','-sha256','-in','request.csr','-CA','ca.pem','-CAkey','ca.key','-CAcreateserial','-extfile','profile.cnf','-out','server.pem')
  return {key:readFileSync(join(cwd,'server.key')),cert:readFileSync(join(cwd,'server.pem'))}
}

if (import.meta.filename===resolve(process.argv[1])) await withStressApp(async(file,cwd,check)=>{
  let connections=0,received=0,holding,done
  const held=new Promise(resolve=>{holding=resolve})
  const dropped=new Promise(resolve=>{done=resolve})
  const server=createServer(certificates(cwd),async(req,res)=>{
    received++
    const chunks=[]
    for await(const chunk of req)chunks.push(chunk)
    assert.equal(req.method,'POST')
    const id=req.headers['x-ticket']
    assert.equal(Buffer.concat(chunks).toString(),'snow ❄ '+id)
    if(req.url==='/hold') {
      res.on('close',done)
      holding()
    } else if(req.url==='/redirect') {
      res.writeHead(302,{location:'/must-not-follow'})
      res.end('manual')
    } else {
      assert.equal(req.url,'/echo')
      res.writeHead(200,{'Set-Cookie':['a='+id,'b='+id]})
      res.write('snow ❄ ')
      await delay(20)
      res.end(id)
    }
  })
  server.on('secureConnection',()=>{connections++})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const env={BLESS_TLS_TEST_PORT:String(server.address().port)}
  try {
    const untrusted=await launch(file,{cwd,env})
    try {
      const bad=await untrusted.get('/upstream')
      assert.equal(bad.status,502,untrusted.logs())
      assert.equal(received,0)
      check('Unknown CA rejected before transmitting a request')
    } finally {await untrusted.stop()}

    const s=await launch(file,{cwd,workers:4,env:{...env,BLESS_CA_FILE:join(cwd,'ca.pem')}})
    try {
      const wrong=await s.get('/upstream?wrong')
      assert.equal(wrong.status,502)
      assert.equal(received,0)
      check('A trusted certificate for localhost was rejected at a different hostname')
      const echo=async()=>{
        const id=randomUUID()
        const r=await s.get('/upstream?key='+id)
        assert.equal(r.status,200,s.logs())
        assert.deepEqual(await r.json(),{body:'snow ❄ '+id,status:200,tokens:['a='+id,'b='+id]})
      }
      await echo()
      for(let n=0;n<3;n++) await Promise.all(Array.from({length:12},echo))
      assert.equal(received,37)
      assert(connections<received,'No TLS connection reuse')
      check('Four workers completed 37 unique TLS POSTs with Unicode, separate cookies and connection reuse')
      const manual=await s.get('/upstream?redirect')
      assert.equal((await manual.json()).status,302)
      assert.equal((await s.get('/upstream?redirect&reject')).status,502)
      check('Redirects remain manual or reject explicitly')
      const cancel=new AbortController()
      const slow=s.get('/upstream?hold',{signal:cancel.signal}).catch(e=>e.name)
      await Promise.race([held,delay(4000,null,{ref:false}).then(()=>assert.fail('held request did not arrive'))])
      await Promise.all(Array.from({length:8},echo))
      cancel.abort()
      assert.equal(await slow,'AbortError')
      await Promise.race([dropped,delay(3500,null,{ref:false}).then(()=>assert.fail('held connection still open'))])
      await echo()
      check('Client disconnect closed the held TLS request, overlapping requests survived and a fresh request succeeded')
    } finally {await s.stop()}
  } finally {server.closeAllConnections();server.close()}
})
