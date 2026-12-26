// Optional integration test for the actual SDK and the repository's pinned
// nginx. Staging puts the two services on an isolated bridge so the TLS
// request and the upstream hop both cross container boundaries.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { connect, constants } from 'node:http2'
import { basename, dirname, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { gunzipSync } from 'node:zlib'
import { build, json, root, serve, text } from './support.mjs'

const staging=process.argv.includes('--staging')
const origin=staging?'https://vessel.test:8443':'https://127.0.0.1:8443'
const nav={accept:'application/vnd.vessel+json'}
const cookie='listener=local'

function sample() {
  const bytes=Buffer.alloc(4194311)
  for(let n=0;n+4<=bytes.length;n+=4) bytes.writeUInt32BE(n,n)
  return bytes
}

async function prepare(app,arch,previous) {
  const { createDemo }=await import('../examples/delivery/create.mjs')
  const { testSDK, websiteSDK }=await import('./test-sdk.mjs')
  createDemo(app,'vessel-react')
  const bin=testSDK(app,{target:'linux-'+arch,...(previous && websiteSDK(previous))})
  const deploy={...process.env,VESSEL_ORIGIN:origin,DEPLOY:'built'}
  if (previous) {
    build(app,deploy,bin)
    return
  }
  const guide=text(join(app,'node_modules/vessel-react/README.md'))
  const list=guide.split('## Stream slower data with Suspense')[1].split('```tsx\n')[1].split('```')[0]
  mkdirSync(join(app,'app/list'))
  writeFileSync(join(app,'app/list/page.tsx'),list)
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
  build(app,deploy,bin)
}

async function run(engine) {
  const app=join(root,'app')
  const previous=process.argv.includes('--rollback') && join(root,'previous')
  const env={...process.env,VESSEL_ORIGIN:origin,DEPLOY:'live',SHELF_DB:join(root,engine+'.sqlite'),
    VESSEL_ACCESS_LOG:'json',VESSEL_MAX_BODY_BYTES:'131072'}
  const {id}=json(join(app,'.vessel/build/manifest.json'))
  const startAt=directory=>serve(directory,{engine,port:3000,env,host:staging?'0.0.0.0':undefined,
    bin:join(directory,'node_modules/vessel-react/bin/vessel.mjs')})
  let server=await startAt(previous||app)
  const stop=async()=>{
    await server.stop()
    assert.match(server.logs(),/"event":"vessel\.request"/)
    assert.doesNotMatch(server.logs(),/shelf=|listener=local|Blue Hour|Blue\+Hour|Blue hour café|Bearer local/i)
  }
  let client
  try {
    client=connect(origin,{ca:readFileSync(join(root,'tls.crt')),servername:staging?'vessel.test':'localhost'})
    await once(client,'connect')
    assert.equal(client.alpnProtocol,'h2')
    assert.equal(client.socket.authorized,true)
    if (staging) {
      assert.notEqual(client.socket.localAddress,client.socket.remoteAddress)
      assert.notEqual(client.socket.remoteAddress,'127.0.0.1')
      const wrong=open('/guide',{':authority':'elsewhere.test'})
      const [denied]=await once(wrong,'response')
      assert.equal(denied[':status'],421)
      wrong.resume()
      await once(wrong,'end')
      console.log(engine,'verified separate proxy address, trusted TLS and rejection of unknown hosts')
    }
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
    const form=(source,fields={})=>({origin:source,'content-type':'application/x-www-form-urlencoded',...fields})
    const titles=async headers=>JSON.parse((await expect(200,'/',{...nav,...headers})).bytes).data.titles
    let original
    if (previous) {
      const before=await expect(303,'/',form(origin),'intent=save&title=Original')
      original={cookie:before.fields['set-cookie'][0].split(';')[0]}
      assert.deepEqual(await titles(original),['Original'])
      await stop()
      server=await startAt(app)
      assert.deepEqual(await titles(original),['Original'])
      assert.deepEqual(await titles({}),[])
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
    const save='intent=save&title=Blue+Hour'
    await expect(403,'/',form('https://other.example'),save)
    const saved=await expect(303,'/',form(origin),save)
    const session=saved.fields['set-cookie'][0]
    assert.match(session,/^shelf=[0-9a-f]{48}; HttpOnly; Path=\/; SameSite=Lax; Secure$/)
    const member={cookie:session.split(';')[0]}
    await expect(303,'/',form(origin,member),save)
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
    // Read the actual Suspense shell before the deferred book arrives.
    const start=performance.now()
    const page=open('/list')
    const [head]=await once(page,'response')
    assert.equal(head[':status'],200)
    let html='',first,sawShell=false
    for await (const bytes of page) {
      first??=performance.now()-start
      html+=bytes.toString()
      if (html.includes('Finding a book') && !html.includes('Moonrise')) sawShell=true
    }
    assert.ok(sawShell && html.includes('Moonrise'),'Suspense shell was buffered or truncated')
    console.log(engine,'streamed React shell, first body byte',first.toFixed(1),'ms, finished',(performance.now()-start).toFixed(1),'ms')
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
    if (previous) {
      await stop()
      server=await startAt(previous)
      assert.deepEqual(await titles(member),['Blue Hour'])
      assert.deepEqual(await titles(original),['Original'])
      assert.deepEqual(await titles({}),[])
      console.log(engine,'verified upgrade and rollback on one HTTP/2 connection with both SDKs and the same database')
    }
    console.log(engine,'verified HTTP/2, snapshots, 48 concurrent reads, file resumption, two sessions, form retries, uploads, streaming and cancellation')
  } finally {
    client?.destroy()
    await stop()
  }
}

async function host() {
  const arch=process.arch
  const from=process.argv.indexOf('--from')
  const previous=from>=0 && process.argv[from+1]
  if (from>=0) assert.ok(previous,'Expected a path to the locked website SDK')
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
    env:{...process.env,COPYFILE_DISABLE:'1'},maxBuffer:64*1024*1024})
  const archive=files=>call('tar',['--format=ustar','-cf','-',...files])
  let frontend,backend,network
  const serverDisk=['--tmpfs','/tmp:rw,nosuid,nodev,exec,mode=1777,size=128m']
  function create(args) {
    const id=call('docker',args).toString().trim()
    assert.match(id,/^[a-f0-9]{64}$/)
    return id
  }
  try {
    await prepare(app,arch)
    if (previous) await prepare(join(temp,'previous'),arch,previous)
    if (staging) {
      network=create(['network','create','--internal','--driver','bridge','vessel-'+basename(temp)])
      // Reserve the DNS name before nginx checks its upstream. No bind
      // mounts, published ports or host credentials in either container.
      backend=create(['run','--detach','--init',...flags,'--network',network,'--network-alias','application',
        ...serverDisk,'--entrypoint','sleep',node,'300'])
    }
    mkdirSync(tls,{mode:0o700})
    writeFileSync(join(tls,'openssl.cnf'),'[req]\nprompt=no\ndistinguished_name=name\nx509_extensions=ext\n[name]\nCN=localhost\n[ext]\nsubjectAltName=DNS:localhost,IP:127.0.0.1,DNS:vessel.test\n')
    call('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-config','test/openssl.cnf',
      '-keyout','test/tls.key','-out','test/tls.crt'])
    let config=text(join(root,'tools/proxy/nginx.conf')).replace('user nginx;','')
      .replace('proxy_set_header Host $http_host;',`$&
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Host $http_host;
            proxy_set_header X-Forwarded-Proto $scheme;`)
    assert.ok(config.includes('X-Forwarded-Proto'))
    if (staging) config=config.replace('server 127.0.0.1:3000;', 'server application:3000;')
      .replace('server_name 127.0.0.1;', 'server_name vessel.test;\n        if ($host != vessel.test) { return 421; }')
    writeFileSync(join(tls,'nginx.conf'),config)
    const addr=staging?['--network',network,'--network-alias','vessel.test']:['--network','none']
    frontend=create(['run','--detach',...flags,...addr,
      '--tmpfs','/tmp:rw,nosuid,nodev,noexec,mode=1777,size=16m',
      '--tmpfs','/var/cache/nginx:rw,nosuid,nodev,noexec,mode=1777,size=16m',
      '--entrypoint','/bin/sh',nginx,'-ec',
      'while [ ! -f /tmp/ready ]; do sleep 0.1; done; exec nginx -c /tmp/test/nginx.conf -g "daemon off;"'
    ])
    call('docker',['exec','-i',frontend,'sh','-ec','cd /tmp && tar -xf - && nginx -t -c /tmp/test/nginx.conf && touch ready'],
      archive(['test']))
    for (const name of ['tests/delivery-proxy.mjs','tests/support.mjs']) {
      mkdirSync(dirname(join(temp,name)),{recursive:true})
      copyFileSync(join(root,name),join(temp,name))
    }
    copyFileSync(join(tls,'tls.crt'),join(temp,'tls.crt'))
    // The backend receives only the public certificate and production output.
    const files=dir=>[dir+'/package.json',dir+'/node_modules',dir+'/.vessel/build']
    const bundle=archive(['tests','tls.crt',...files('app'),...(previous?files('previous'):[])])
    const start=staging?['exec','-i',backend,'/bin/sh']:
      ['run','--rm','--init','-i',...flags,'--network','container:'+frontend,...serverDisk,'--entrypoint','/bin/sh',node]
    const command='cd /tmp && tar -xf - && node tests/delivery-proxy.mjs --inside'+(staging?' --staging':'')+
      (previous?' --rollback':'')
    const result=call('docker',[...start,'-ec',command],bundle)
    process.stdout.write(result)
  } catch(error) {
    if (frontend) try { process.stderr.write(call('docker',['logs','--tail','10',frontend])) } catch {}
    throw error
  } finally {
    const containers=[frontend,backend].filter(Boolean)
    try {
      if (containers.length) call('docker',['rm','--force',...containers])
    } finally {
      try { if (network) call('docker',['network','rm',network]) }
      finally { rmSync(temp,{recursive:true,force:true}) }
    }
  }
}

if (process.argv.includes('--inside')) {
  assert.notEqual(process.getuid(),0)
  for (const engine of ['blood','node']) await run(engine)
} else await host()
