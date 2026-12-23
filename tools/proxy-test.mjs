// Local interoperability check. No host trust-store changes, registry logins
// or durable keys. The only published port is loopback HTTPS.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { once } from 'node:events'
import { connect } from 'node:http2'
import { createServer } from 'node:net'
import { chromium } from 'playwright'
import { root, evidence, json, digest, eventually, watchErrors } from '../tests/support.mjs'

const nginx='nginx:1.30.9-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce'
const auditOnly=process.argv.includes('--audit')
const shop=json(join(auditOnly?'evidence':evidence,'docker/shop.json'))
const {framework,generator,native}=json('artifacts/manifest.json')
const proof={nginx,framework:framework.sha256,generator:generator.sha256,
  source:digest('tools/proxy-test.mjs'),config:digest('tools/proxy/nginx.conf'),
  image:shop.image.id,listener:native.find(n=>n.file==='bless-linux-arm64').sha256}
assert.ok(shop.passed)
assert.equal(shop.framework,proof.framework)
assert.equal(shop.generator,proof.generator)

function audit(data){
  assert.ok(data.passed && data.cleaned)
  assert.deepEqual(data.proof,proof)
  assert.ok(data.browser && data.nginxId)
  assert.equal(data.rounds.length,2)
  for (const round of data.rounds) {
    assert.equal(round.engine,'blood')
    assert.equal(round.protocol,'h2')
    assert.ok(round.certificateVerified)
    assert.deepEqual(round.cache,['miss','hit','bypass'])
    assert.equal(round.parallel,24)
    assert.ok(round.svg && round.missing && round.origin && round.empty && round.httpOnly && round.secure)
  }
  assert.ok(data.rounds[0].saved && data.rounds[1].restored)
  assert.ok(data.replaced && data.loopbackOnly)
  console.log('Verified authenticated HTTP/2, local nginx, Linux arm64 Blood, a replaced container and saved picks')
}
if (auditOnly) audit(json('evidence/docker/proxy.json'))
else await run()

async function freePort(){
  const sock=createServer()
  sock.listen(0,'127.0.0.1')
  await once(sock,'listening')
  const {port}=sock.address()
  sock.close()
  await once(sock,'close')
  return port
}

async function run(){
  const temp=mkdtempSync(join(root,'.work/proxy-'))
  const out=join(evidence,'docker/proxy.json')
  const socket=join(process.env.HOME,'.docker/run/docker.sock')
  const env={PATH:process.env.PATH,HOME:temp,DOCKER_CONFIG:temp,
    DOCKER_HOST:existsSync(socket)?'unix://'+socket:'unix:///var/run/docker.sock'}
  const call=(tool,...args)=>execFileSync(tool,args,{cwd:temp,env,encoding:'utf8',timeout:120000,stdio:['ignore','pipe','pipe']}).trim()
  const docker=(...args)=>call('docker',...args)
  const bundle=join(temp,'test')
  const data={started:new Date(),proof,rounds:[],passed:false}
  const platform=['--platform','linux/arm64']
  let volume,server,frontend,browser,client
  function release(){
    client?.destroy()
    client=undefined
    for(const id of [frontend,server]) {
      if(!id) continue
      assert.match(id,/^[0-9a-f]{64}$/)
      // Only IDs returned by the two create commands below are in scope.
      if (docker('inspect','--format','{{.State.Running}}',id)==='true')
        docker('stop','--time','9',id)
      docker('rm',id)
      if(id===frontend) frontend=undefined
      if(id===server) server=undefined
    }
  }
  try {
    mkdirSync(dirname(out),{recursive:true})
    mkdirSync(bundle)
    writeFileSync(join(temp,'config.json'),'{}')
    writeFileSync(join(temp,'openssl.cnf'),'[req]\nprompt=no\ndistinguished_name=name\nx509_extensions=ext\n[name]\nCN=localhost\n[ext]\nsubjectAltName=DNS:localhost,IP:127.0.0.1\n')
    call('openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','1','-config','openssl.cnf','-keyout','test/tls.key','-out','test/tls.crt')
    copyFileSync(join(root,'tools/proxy/nginx.conf'),join(bundle,'nginx.conf'))
    const ca=readFileSync(join(bundle,'tls.crt'))
    const port=await freePort(), origin='https://127.0.0.1:'+port
    assert.equal(docker('image','inspect','--format','{{.Id}}',shop.name),shop.image.id)
    try { docker('image','inspect',nginx) } catch { docker('pull',...platform,nginx) }
    data.nginxId=docker('image','inspect','--format','{{.Id}}',nginx)
    data.docker=docker('version','--format','{{.Server.Version}}')
    volume=docker('volume','create')
    assert.match(volume,/^[0-9a-f]{64}$/)
    browser=await chromium.launch({channel:'chrome',headless:true})
    data.browser=browser.version()
    // Trust the single ephemeral certificate in the HTTP/2 client. Chrome
    // runs a separate, throwaway context restricted to this exact local origin.
    const context=await browser.newContext({ignoreHTTPSErrors:true})
    await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
    const page=await context.newPage()
    const issues=watchErrors(page)
    page.setDefaultTimeout(8000)
    let previous
    for (const i of [0,1]){
      const row={}
      data.rounds.push(row)
      server=docker('create',...platform,'--publish','127.0.0.1:'+port+':8443',
        '--mount','type=volume,source='+volume+',target=/srv/bless/.data',
        '--env','BLESS_ORIGIN='+origin,shop.name)
      if (i===1) data.replaced=server!==previous
      previous=server
      docker('start',server)
      assert.equal(docker('port',server),'8443/tcp -> 127.0.0.1:'+port)
      data.loopbackOnly=true
      const sha=docker('exec',server,'sha256sum','node_modules/blessjs/bin/bless-linux-arm64').split(' ')[0]
      assert.equal(sha,proof.listener)
      frontend=docker('create',...platform,'--network','container:'+server,'--entrypoint','nginx',nginx,
        '-c','/tmp/test/nginx.conf','-g','daemon off;')
      docker('cp',bundle,frontend+':/tmp/test')
      docker('start',frontend)
      await eventually(async()=>{
        // Nginx and the shop listen independently. Retry only readiness.
        const h2=connect(origin,{ca,servername:'localhost'})
        h2.on('error',()=>{})
        h2.setTimeout(2500,()=>h2.destroy())
        try {
          await once(h2,'connect')
          const res=await request(h2,'/runout.svg')
          if(res.status!==200) return false
          h2.setTimeout(0)
          client=h2
          return true
        } finally { if(h2!==client) h2.destroy() }
      },12000)
      row.protocol=client.alpnProtocol
      row.certificateVerified=client.socket.authorized
      const req=(path,headers,body)=>request(client,path,headers,body)
      const detail='/records/blue-hour'
      const first=await req(detail)
      assert.equal(first.status,200)
      assert.match(first.body,/<h1>Blue Hour<\/h1>/)
      row.engine=first.headers['x-bless-engine']
      const hit=await req(detail)
      const bypass=await req(detail,{'x-forwarded-proto':'https'})
      row.cache=[first,hit,bypass].map(r=>r.headers['x-bless-cache'])
      const svg=await req('/sleeves/blue-hour.svg')
      row.svg=svg.status===200 && svg.body===readFileSync('examples/shop/public/sleeves/blue-hour.svg','utf8')
      row.missing=(await req('/records/absent')).status===404
      const wrong=await req('/api/records',{origin:'https://wrong.invalid','content-type':'application/json'},
        JSON.stringify({slug:'blue-hour',saved:true}))
      row.origin=wrong.status===400 && !wrong.headers['set-cookie']
      const batch=await Promise.all(Array.from({length:24},(_,k)=>req(detail+'?turn='+k,{accept:'application/vnd.bless+json'})))
      for(const r of batch) {
        assert.equal(r.status,200)
        assert.equal(r.headers['x-bless-engine'],'blood')
        assert.equal(JSON.parse(r.body).data.title,'Blue Hour')
      }
      row.parallel=batch.length
      const r=await page.goto(origin+detail)
      assert.equal(r.status(),200)
      assert.equal(r.headers()['x-bless-engine'],'blood')
      if(i===0){
        await page.getByRole('button',{name:'Save Blue Hour'}).click()
        await page.getByRole('button',{name:'Remove Blue Hour'}).waitFor()
        row.saved=true
      } else {
        await page.getByRole('button',{name:'Remove Blue Hour'}).waitFor()
        await page.locator('.saved-link').click()
        await page.getByRole('link',{name:'Blue Hour',exact:true}).waitFor()
        row.restored=true
      }
      const cookie=(await context.cookies()).find(c=>c.name==='runout')
      row.httpOnly=cookie.httpOnly
      row.secure=cookie.secure
      assert.equal(cookie.sameSite,'Lax')
      assert.deepEqual(issues,[])
      const anonymous=await req('/api/records')
      assert.deepEqual(JSON.parse(anonymous.body),{picks:[]})
      row.empty=true
      release()
      console.log('  ✓ '+(i?'Restored picks on new containers':'Saved with a Secure, HttpOnly cookie')+' through HTTPS')
    }
    data.passed=true
  } catch(error) {
    data.failure=error.message.replaceAll(temp,'<test>').slice(0,400)
    for (const id of [frontend,server]) if (id) try { console.error(docker('logs',id).slice(-500)) } catch {}
    throw error
  } finally {
    try {
      await browser?.close()
      release()
      if(volume) {
        assert.match(volume,/^[0-9a-f]{64}$/)
        docker('volume','rm',volume)
      }
      data.cleaned=true
      if(data.passed) audit(data)
    } catch(error) {
      data.passed=false
      throw error
    } finally {
      rmSync(temp,{recursive:true,force:true})
      data.finished=new Date()
      writeFileSync(out,JSON.stringify(data,null,2)+'\n')
    }
  }
}

async function request(session,path,headers={},body){
  const stream=session.request({':path':path,':method':body?'POST':'GET',...headers})
  stream.setTimeout(5000,()=>stream.destroy(new Error('HTTP/2 request timed out')))
  stream.end(body)
  const [result]=await once(stream,'response')
  const parts=[]
  for await(const chunk of stream) parts.push(chunk)
  return {status:result[':status'],headers:result,body:Buffer.concat(parts).toString()}
}
