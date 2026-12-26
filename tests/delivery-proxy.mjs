// Optional integration test for the actual SDK and the repository's pinned
// nginx. Only the two containers share localhost. No port or cert is installed.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { connect, constants } from 'node:http2'
import { dirname, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { gunzipSync } from 'node:zlib'
import { build, json, root, serve, text } from './support.mjs'

const origin='https://127.0.0.1:8443'
const nav={accept:'application/vnd.vessel+json'}
const cookie='listener=local'

function sample() {
  const bytes=Buffer.alloc(4194311)
  for(let n=0;n+4<=bytes.length;n+=4) bytes.writeUInt32BE(n,n)
  return bytes
}

async function prepare(app,arch) {
  const { createDemo }=await import('../examples/delivery/create.mjs')
  const { testSDK }=await import('./test-sdk.mjs')
  createDemo(app,'vessel-react')
  const bin=testSDK(app,{target:'linux-'+arch})
  const guide=text(join(app,'node_modules/vessel-react/README.md'))
  const upload=guide.split('## Read a file in a page action')[1].split('```tsx\n')[1].split('```')[0]
  mkdirSync(join(app,'app/upload'))
  writeFileSync(join(app,'app/upload/page.tsx'),upload)
  mkdirSync(join(app,'app/guide'))
  writeFileSync(join(app,'app/guide/page.tsx'),`
    import type { LoadContext, PageProps } from 'vessel-react'
    export const prerender = true
    export function load({request}:LoadContext) {
      for (const key of ['forwarded','x-forwarded-for','x-forwarded-host','x-forwarded-proto'])
        if (request.headers.has(key)) throw Error('Unexpected proxy metadata')
      const member = request.headers.has('cookie') || request.headers.has('authorization')
      return {version:process.env.DEPLOY,member,origin:new URL(request.url).origin}
    }
    export default function Guide({data}:PageProps<typeof load>) {
      return <p>{data.version + ' ' + (data.member?'member':'guest') + ' ' + 'vessel '.repeat(500)}</p>
    }
  `)
  // Hold a stream open until explicitly released. No millisecond threshold.
  mkdirSync(join(app,'app/progress'))
  writeFileSync(join(app,'app/progress/route.ts'),`
    let release:(()=>void)|undefined, aborted=0, cancelled=0
    export function GET(request:Request) {
      const mode=new URL(request.url).search
      if (mode==='?release') release?.()
      if (mode!=='?stream') return Response.json({pid:process.pid,parent:process.ppid,aborted,cancelled})
      request.signal.addEventListener('abort',()=>aborted++)
      const encode=(s:string)=>new TextEncoder().encode(s)
      return new Response(new ReadableStream({
        start(c) {
          release=()=>{ release=undefined; c.enqueue(encode('done')); c.close() }
          c.enqueue(encode('first'))
        },
        cancel() { release=undefined; cancelled++ }
      }))
    }
  `)
  mkdirSync(join(app,'public'),{recursive:true})
  writeFileSync(join(app,'public/sample.mp4'),sample())
  build(app,{...process.env,VESSEL_ORIGIN:origin,DEPLOY:'built'},bin)
}

async function run(engine) {
  const app=join(root,'app')
  const bin=join(app,'node_modules/vessel-react/bin/vessel.mjs')
  const env={...process.env,VESSEL_ORIGIN:origin,DEPLOY:'live',SHELF_DB:join(root,engine+'.sqlite'),
    VESSEL_MAX_BODY_BYTES:'131072'}
  const {id}=json(join(app,'.vessel/build/manifest.json'))
  const server=await serve(app,{engine,port:3000,env,bin})
  let client
  try {
    client=connect(origin,{ca:readFileSync(join(root,'tls.crt')),servername:'localhost'})
    await once(client,'connect')
    assert.equal(client.alpnProtocol,'h2')
    assert.equal(client.socket.authorized,true)
    function open(path,headers={},body) {
      const stream=client.request({':path':path,':method':body?'POST':'GET',...headers})
      stream.setTimeout(5000,()=>stream.destroy(Error('Timed out on '+path)))
      stream.end(body)
      return stream
    }
    async function expect(status,path,headers,body) {
      const stream=open(path,headers,body)
      const [fields]=await once(stream,'response')
      const chunks=[]
      for await (const part of stream) chunks.push(part)
      const allowed=Array.isArray(status)?status:[status]
      assert.ok(allowed.includes(fields[':status']),path+' returned '+fields[':status']+', expected '+status)
      if (fields[':status']<500) assert.equal(fields['x-bless-engine'],engine,path)
      return {fields,bytes:Buffer.concat(chunks)}
    }
    const state=async(mode='')=>JSON.parse((await expect(200,'/progress'+mode)).bytes)
    const worker=await state()
    async function published() {
      const {fields,bytes}=await expect(200,'/guide',{'accept-encoding':'gzip'})
      assert.equal(fields['x-bless-cache'],'prerender')
      assert.equal(fields['content-encoding'],'gzip')
      assert.equal(fields['cache-control'],'private, no-store')
      assert.match(gunzipSync(bytes).toString(),/built guest/)
      const data=await expect(200,'/guide',{...nav,'x-vessel-build':id,'sec-fetch-dest':'empty'})
      assert.equal(data.fields['x-bless-cache'],'prerender')
      assert.deepEqual(JSON.parse(data.bytes).data,{version:'built',member:false,origin})
      const head=await expect(200,'/sample.mp4',{':method':'HEAD'})
      assert.equal(head.bytes.length,0)
      assert.equal(head.fields['accept-ranges'],'bytes')
      const tag=head.fields.etag
      assert.match(tag,/^"[A-Za-z0-9_-]{43}"$/)
      assert.equal((await expect(304,'/sample.mp4',{'if-none-match':tag})).bytes.length,0)
      const slice=await expect(206,'/sample.mp4',{range:'bytes=1201-66736','if-range':tag})
      assert.equal(slice.fields['content-range'],'bytes 1201-66736/4194311')
      assert.ok(slice.bytes.equals(sample().subarray(1201,66737)))
    }
    if (engine==='blood') {
      assert.equal(worker.parent,server.pid)
      assert.ok(Number.isSafeInteger(worker.pid) && worker.pid>1 && worker.pid!==server.pid)
      process.kill(worker.pid,'SIGSTOP')
      try { await published() }
      finally { process.kill(worker.pid,'SIGCONT') }
    } else await published()
    const stale=await expect(200,'/guide',{...nav,'x-vessel-build':'old'})
    assert.deepEqual(JSON.parse(stale.bytes),{reload:true})
    await Promise.all(Array.from({length:48},async(_,i)=>{
      const extra=[{}, {cookie}, {authorization:'Bearer local'}, {'x-tenant':'local'}][i%4]
      const {fields,bytes}=await expect(200,'/guide',{...nav,...extra})
      assert.equal(fields['x-bless-cache'],i%4?'fresh':'prerender')
      assert.deepEqual(JSON.parse(bytes).data,{version:i%4?'live':'built',member:[1,2].includes(i%4),origin})
    }))
    const form=(source,fields={})=>({origin:source,'content-type':'application/x-www-form-urlencoded',...fields})
    const save='intent=save&title=Blue+Hour'
    await expect(403,'/',form('https://other.example'),save)
    const saved=await expect(303,'/',form(origin),save)
    const session=saved.fields['set-cookie'][0]
    assert.match(session,/^shelf=[0-9a-f]{48}; HttpOnly; Path=\/; SameSite=Lax; Secure$/)
    const member={cookie:session.split(';')[0]}
    await expect(303,'/',form(origin,member),save)
    const titles=async headers=>JSON.parse((await expect(200,'/',{...nav,...headers})).bytes).data.titles
    assert.deepEqual(await titles(member),['Blue Hour'])
    assert.deepEqual(await titles({cookie}),[])
    assert.deepEqual(await titles({}),[])
    async function upload(content,status) {
      const form=new FormData()
      form.append('note',new File([content],'words.txt'))
      const req=new Request(origin+'/upload',{method:'POST',body:form})
      const headers={origin,'content-type':req.headers.get('content-type')}
      return expect(status,'/upload',headers,Buffer.from(await req.arrayBuffer()))
    }
    await upload(Buffer.alloc(140*1024),413)
    const ok=await upload('Blue hour café',303)
    assert.equal(ok.fields.location,'/upload?words=3')
    for (const cancel of [false,true]) {
      const stream=open('/progress?stream')
      const [headers]=await once(stream,'response')
      assert.equal(headers[':status'],200)
      // TLS and HTTP/2 can split the bytes independently of enqueue().
      const chunks=stream[Symbol.asyncIterator]()
      const read=async expected=>{
        let value=''
        while (value.length<expected.length) {
          const part=await chunks.next()
          assert.equal(part.done,false)
          value+=part.value.toString()
        }
        assert.equal(value,expected)
      }
      await read('first')
      if (cancel) {
        stream.close(constants.NGHTTP2_CANCEL)
        const deadline=performance.now()+5000
        while (performance.now()<deadline) {
          const row=await state()
          if (row.cancelled && row.aborted) break
          await wait(25)
        }
      } else {
        await state('?release')
        await read('done')
        assert.equal((await chunks.next()).done,true)
      }
    }
    assert.deepEqual(await state(),{...worker,aborted:1,cancelled:1})
    if (engine==='blood') {
      // Keep the TLS session open. Only the renderer dies. Public reads
      // must still work, and its successor must see the saved shelf.
      process.kill(worker.pid,'SIGKILL')
      await published()
      let next
      const deadline=performance.now()+5000
      while (!next && performance.now()<deadline) {
        const {fields,bytes}=await expect([200,502,503],'/progress')
        if (fields[':status']===200) next=JSON.parse(bytes)
        else await wait(25)
      }
      assert.ok(next,'The replacement renderer did not respond')
      assert.equal(next.parent,server.pid)
      assert.notEqual(next.pid,worker.pid)
      assert.deepEqual(await titles(member),['Blue Hour'])
      assert.deepEqual(await titles({cookie}),[])
      console.log('The same HTTP/2 session survived renderer replacement and retained separate shelves')
    }
    await published()
    console.log(engine,'verified HTTP/2, snapshots, 48 concurrent reads, file resumption, two sessions, form retries, uploads, streaming and cancellation')
  } finally {
    client?.destroy()
    await server.stop()
  }
}

async function host() {
  const arch=process.arch
  assert.ok(['arm64','x64'].includes(arch))
  const node=text(join(root,'tools/npm/template/Dockerfile.vercel')).match(/^FROM (\S+) AS base$/m)[1]
  const nginx='nginx:1.30.9-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce'
  if (process.argv.includes('--pull')) {
    for (const image of [node,nginx]) {
      assert.match(image,/^(?:node|nginx):[a-z0-9.-]+@sha256:[a-f0-9]{64}$/)
      execFileSync('docker',['pull',image],{stdio:'inherit',timeout:120000})
    }
  }
  const flags=['--pull','never','--platform',arch==='arm64'?'linux/arm64':'linux/amd64',
    '--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--pids-limit','128',
    '--user','65532:65532']
  const temp=mkdtempSync(join(root,'.work/proxy-check-'))
  const app=join(temp,'app')
  const tls=join(temp,'test')
  const call=(bin,args,input)=>execFileSync(bin,args,{input,cwd:temp,timeout:90000,
    env:{...process.env,COPYFILE_DISABLE:'1'},maxBuffer:32*1024*1024})
  const archive=files=>call('tar',['--format=ustar','-cf','-',...files])
  let frontend
  try {
    await prepare(app,arch)
    mkdirSync(tls,{mode:0o700})
    writeFileSync(join(tls,'openssl.cnf'),'[req]\nprompt=no\ndistinguished_name=name\nx509_extensions=ext\n[name]\nCN=localhost\n[ext]\nsubjectAltName=DNS:localhost,IP:127.0.0.1\n')
    call('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-config','test/openssl.cnf',
      '-keyout','test/tls.key','-out','test/tls.crt'])
    const config=text(join(root,'tools/proxy/nginx.conf')).replace('user nginx;','')
      .replace('proxy_set_header Host $http_host;',`$&
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Host $http_host;
            proxy_set_header X-Forwarded-Proto $scheme;`)
    assert.ok(config.includes('X-Forwarded-Proto'))
    writeFileSync(join(tls,'nginx.conf'),config)
    const id=call('docker',['run','--detach',...flags,'--network','none',
      '--tmpfs','/tmp:rw,nosuid,nodev,noexec,mode=1777,size=16m',
      '--tmpfs','/var/cache/nginx:rw,nosuid,nodev,noexec,mode=1777,size=16m',
      '--entrypoint','/bin/sh',nginx,'-ec',
      'while [ ! -f /tmp/ready ]; do sleep 0.1; done; exec nginx -c /tmp/test/nginx.conf -g "daemon off;"'
    ]).toString().trim()
    assert.match(id,/^[a-f0-9]{64}$/)
    frontend=id
    call('docker',['exec','-i',id,'sh','-ec','cd /tmp && tar -xf - && nginx -t -c /tmp/test/nginx.conf && touch ready'],
      archive(['test']))
    for (const name of ['tests/delivery-proxy.mjs','tests/support.mjs']) {
      mkdirSync(dirname(join(temp,name)),{recursive:true})
      copyFileSync(join(root,name),join(temp,name))
    }
    copyFileSync(join(tls,'tls.crt'),join(temp,'tls.crt'))
    // The backend receives only the public certificate and production output.
    const bundle=archive(['tests','tls.crt','app/package.json','app/node_modules','app/.vessel/build'])
    const result=call('docker',['run','--rm','--init','-i',...flags,'--network','container:'+id,
      '--tmpfs','/tmp:rw,nosuid,nodev,exec,mode=1777,size=128m','--entrypoint','/bin/sh',node,
      '-ec','cd /tmp && tar -xf - && node tests/delivery-proxy.mjs --inside'],bundle)
    process.stdout.write(result)
  } catch(error) {
    if (frontend) try { process.stderr.write(call('docker',['logs','--tail','10',frontend])) } catch {}
    throw error
  } finally {
    try { if (frontend) call('docker',['rm','--force',frontend]) }
    finally { rmSync(temp,{recursive:true,force:true}) }
  }
}

if (process.argv.includes('--inside')) {
  assert.notEqual(process.getuid(),0)
  for (const engine of ['blood','node']) await run(engine)
} else await host()
