// Exercise the real installed CLI and read from the relocated executable
// over slow HTTP/1.1 sockets. Compare complete byte strings between
// response boundaries, including a second message on the same connection.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createConnection} from 'node:net'
import {once} from 'node:events'
import {setTimeout as pause} from 'node:timers/promises'
import {tmpdir} from 'node:os'
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,existsSync,rmSync,renameSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {launch} from '../tests/service.mjs'
import {prepare} from '../tests/stress.mjs'
import {create} from './create.mjs'
import {bundles,inspectPack} from './pack.mjs'
import {here,root,artifacts,label,stamp,text,json,print,file,digest,hash,files,make,save,recording,
        evidence,area,replay} from './shared.mjs'

const socket=(port)=>createConnection({host:'127.0.0.1',port})
const large=8*1024*1024+32769
const url='/covers/%C3%A9t%C3%A9%20mix.bin'
function content(){
  const bytes=Buffer.alloc(large)
  for(let i=0;i<large;i++)bytes[i]=(i+(i>>>7)+(i>>>16)*67)%251
  return bytes
}
const asset=content()
function addFiles(app){
  save(join(app,'public/covers/été mix.bin'),asset)
  save(join(app,'public/empty.bin'),'')
  const f=join(app,'app/volume/route.ts')
  save(f,`export function GET(request: Request) {
  if (request.headers.get("x-trace") !== "from-test") return new Response(null,{status:400})
  const bytes = new Uint8Array(${large})
  for (let i=0;i<bytes.length;i++) bytes[i]=(i+(i>>>7)+(i>>>16)*67)%251
  const headers = new Headers([["content-type","application/octet-stream"],["x-long","v".repeat(750)]])
  headers.append("set-cookie","mix=1")
  headers.append("set-cookie","take=2")
  return new Response(bytes,{headers})
}
`)
}
function request(path,close=true,method='GET',encoding='identity'){
  return method+' '+path+' HTTP/1.1\r\nHost: localhost\r\nAccept-Encoding: '+encoding+
    '\r\nX-Trace: from-test\r\nConnection: '+(close?'close':'keep-alive')+'\r\n\r\n'
}
async function send(port,commands,during){
  const c=socket(port)
  c.setTimeout(17000,()=>c.destroy(Error('Read deadline')))
  const chunks=[]
  let size=0
  try{
    await once(c,'connect')
    c.pause()
    c.write(commands)
    if(during)await during()
    for await(const part of c){
      assert((size+=part.length)<32*1024*1024)
      chunks.push(part)
      if(during&&chunks.length%16===0)await pause(6)
    }
  }finally{c.destroy()}
  return Buffer.concat(chunks)
}
function reply(bytes,head=false){
  const end=bytes.indexOf('\r\n\r\n')
  assert(end>0)
  const header=bytes.subarray(0,end).toString('latin1')
  assert.match(header,/^HTTP\/1.1 200 OK/)
  assert.match(header,/\r\nX-Bless-Engine: standalone/i)
  const length=Number(header.match(/\r\nContent-Length: (\d+)/i)?.[1])
  assert(Number.isSafeInteger(length))
  const from=end+4,to=from+(head?0:length)
  assert(to<=bytes.length)
  return {body:bytes.subarray(from,to),header,length,rest:bytes.subarray(to)}
}
async function verify(s,check){
  const health=async()=>{
    const res=await s.get('/health')
    assert.equal(res.status,200)
    const obj=await res.json()
    assert(obj.ok&&obj.id)
    return obj.id
  }
  const seen=new Set()
  const during=async()=>{
    await pause(350)
    const result=await health()
    assert(!seen.has(result))
    seen.add(result)
  }
  for(const path of [url,'/volume']){
    const test=request(path+'?one',false)+request(path+'?two',false,'HEAD')+
      request('/empty.bin',false)+request(path+'?three',true)
    let r=reply(await send(s.port,test,during))
    assert.equal(r.length,large)
    assert(r.body.equals(asset))
    assert.match(r.header,/content-type: application\/octet-stream/i)
    if(path==='/volume'){
      assert.match(r.header,/x-long: v{750}\r\n/i)
      assert.equal(r.header.match(/set-cookie:/gi)?.length,2)
    }
    r=reply(r.rest,true)
    assert.equal(r.length,large)
    r=reply(r.rest)
    assert.equal(r.length,0)
    r=reply(r.rest)
    assert(r.body.equals(asset)&&!r.rest.length)
    const drop=socket(s.port)
    await once(drop,'connect')
    drop.write(request(path))
    await once(drop,'data')
    drop.destroy()
    await health()
    check(path+' preserves every byte under a paused client, queued HEAD, empty body, repeated GET and cancellation')
  }
  const raw=Buffer.from('Bless test · isolated\n'.repeat(1024))
  for(const [enc,zip] of [['identity',false],['br, GZip;q=0.25',true],['gzip;q=0.000',false]]){
    const r=reply(await send(s.port,request('/banner.txt',true,'GET',enc)))
    assert.equal(/\r\nContent-Encoding: gzip/i.test(r.header),zip)
    assert((zip?gunzipSync(r.body):r.body).equals(raw))
    assert.equal(r.rest.length,0)
  }
  check('Static negotiation preserves decompressed bytes and respects q=0')
  // Verify normalized and encoded path boundaries through the same parser.
  for(const [path,status] of [['/covers/%C3%A9t%C3%A9%20mix.bin/',200],['/covers//x',400],
       ['/covers/%2F',400],['/covers/..',400],['/%',400],['/./',400],['/a%5Cb',400],['/unknown',404]]){
    const r=await send(s.port,request(path,true,'HEAD'))
    assert(r.toString('ascii').startsWith('HTTP/1.1 '+status+' '),path+' '+r.subarray(0,60))
    assert.equal(r.indexOf('\r\n\r\n')+4,r.length)
  }
  check('Encoded paths, trailing slash, invalid separators and traversal retain the ordinary status and HEAD behavior')
  const fields=Array.from({length:125},(_,i)=>'X-Mix-'+i+': on\r\n').join('')
  const last=reply(await send(s.port,'GET /health HTTP/1.1\r\nHost: localhost\r\n'+fields+
    'Connection: close\r\nCookie: one=1\r\n\r\n'))
  assert.equal(JSON.parse(last.body).cookie,'one=1')
  assert.equal(last.rest.length,0)
  await health()
  check('A maximum-size header list reaches the application and the next request succeeds')
}
export function audit(tag){
  const r=json(join(evidence,'wire',label(tag),'result.json'))
  assert(r.passed&&r.cases.length===5)
  assert.equal(r.asset,hash(asset))
  assert.equal(r.exe.sha256,r.build.sha256)
  replay(r.source)
  return r
}
async function test(tag,pack){
  const dir=make(join(evidence,'wire',label(tag)))
  const current=pack==='local'
  const input=current?join(artifacts,'packages'):bundles(pack)
  const desc=current?json(join(input,'manifest.json')):inspectPack(pack)
  const {source,log}=recording()
  for(const f of [import.meta.filename,join(here,'../tests/service.mjs'),join(here,'../tests/stress.mjs'),
     join(here,'create.mjs')])log(f)
  const result={tag,pack,started:stamp(),framework:desc.framework.sha256,generator:desc.generator.sha256,
    source,asset:hash(asset),cases:[],passed:false}
  const note=()=>writeFileSync(join(dir,'result.json'),print(result))
  const check=msg=>{result.cases.push(msg);console.log(msg);note()}
  const base=mkdtempSync(join(tmpdir(),'vessel-raw-'))
  const run=make(join(area,'wire',tag))
  try{
    const name='test-app',app=join(base,name)
    assert.equal(create(input,[name,'--offline'],{cwd:base}),0)
    assert.equal(digest(join(app,'vendor/vesseljs.tgz')),desc.framework.sha256)
    const from=join(base,'fixture')
    prepare(from)
    for(const part of ['app','public'])rmSync(join(app,part),{recursive:true,force:true})
    for(const path of files(from)){
      if(!path.startsWith('app/')&&!path.startsWith('public/'))continue
      if(path.startsWith('app/'))log(join(root,'standalone/tests/stress',path))
      save(join(app,path),text(join(from,path)).replaceAll('blessjs','vesseljs'))
    }
    addFiles(app)
    const env={HOME:base,LANG:'en_US.UTF-8',PATH:process.env.PATH,CI:'1',npm_config_offline:'true',
      npm_config_cache:join(root,'.work/npm'),npm_config_userconfig:'/dev/null'}
    const output=execFileSync('npm',['run','build','--','--standalone'],{cwd:app,env,encoding:'utf8',timeout:180000})
    console.log(output)
    const stats=json(join(app,'.vessel/build/standalone.json'))
    const exe=join(run,'moved test file')
    renameSync(join(app,'dist',name),exe)
    result.exe=file(exe)
    result.build={sha256:stats.sha256,host:stats.hostSha256}
    assert.equal(result.exe.sha256,stats.sha256)
    assert.equal(stats.hostSha256,desc.hosts['darwin-arm64'].sha256)
    note()
    const server=await launch(exe,{cwd:make(join(run,'cwd'))})
    try{await verify(server,check)}
    finally{await server.stop()}
    result.passed=true
  }catch(e){
    result.error=e.stack.replaceAll(root,'.').replaceAll(base,'<temporary>').slice(0,1500)
    throw e
  }finally{
    result.ended=stamp()
    note()
    rmSync(base,{force:true,recursive:true})
  }
}
if(process.argv[1]===import.meta.filename){
  const [tag,pack]=process.argv.slice(2)
  if(pack!=='--check')await test(tag,pack)
  console.log(audit(tag).exe)
}
