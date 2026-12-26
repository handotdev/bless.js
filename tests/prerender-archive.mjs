// Compare complete wire bodies against the compiler's archive, including
// non-zero offsets after both the per-slice and total preload limits.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { get } from 'node:http'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { build, cli, json, root, serve } from './support.mjs'
import { testSDK } from './test-sdk.mjs'

const packed = process.argv.includes('--packed')
const sdk = packed ? 'vessel-react' : 'blessjs'
mkdirSync(join(root,'.work'),{recursive:true})
const app = mkdtempSync(join(root,'.work/archive-'))
const out = join(app,packed ? '.vessel' : '.bless')
const folder = join(app,'app/articles/[id]')
const sum = b => createHash('sha256').update(b).digest('hex')
const mib = 1024*1024
const manifest = join(out,'build','manifest.json')
const video = Buffer.alloc(3*mib+137)
for (let at=0;at+4<=video.length;at+=4) video.writeUInt32LE(at,at)
const media = new Map([['movie.mp4',video],['book.pdf',video.subarray(23,100034)]])

function fixture() {
  mkdirSync(folder,{recursive:true})
  mkdirSync(join(app,'public'))
  for (const [file,bytes] of media) writeFileSync(join(app,'public',file),bytes)
  writeFileSync(join(app,'tsconfig.json'),readFileSync(join(root,'tests/fixture/tsconfig.json')))
  writeFileSync(join(folder,'page.tsx'),`
    import { useState } from 'react'
    import type { LoadContext, PageProps } from '${sdk}'
    export const prerender = true
    export function generateStaticParams(){return Array.from({length:19},(_,i)=>({id:String(i)}))}
    export function load({params,request}:LoadContext<'id'>){
      const { id } = params
      const size = id === '1' ? 2500007 : 1100031
      const data = process.env.WRITE_ARTICLES ? ('article'+id).repeat(Math.ceil(size/8)).slice(0,size) : 'live'
      return {id,data,cookie:request.headers.get('cookie')}
    }
    export default function Page({data}:PageProps<typeof load>){
      const [n,update] = useState(0)
      return <main><p>{data.id}</p><button onClick={()=>update(n+1)}>{n}</button></main>
    }
  `)
}

function inspect() {
  const m = json(manifest)
  const file = join(out,'build','prerender.bin')
  const bytes = readFileSync(file)
  assert.equal(bytes.length,m.prerenderBytes)
  assert.equal(statSync(file).mode & 0o077,0)
  assert(!readdirSync(join(out,'build')).includes('prerender.tmp'))
  assert.equal(m.prerendered.length,19)
  let start = 0
  const samples = []
  for (const {path,html,json:nav} of m.prerendered) for (const [format,rep] of [['html',html],['json',nav]]) {
    const raw = bytes.subarray(start,start+rep.bytes)
    const zipped = bytes.subarray(start+rep.bytes,start+rep.bytes+rep.gzip)
    assert(rep.gzip && raw.equals(gunzipSync(zipped)))
    const id = path.split('/').at(-1)
    assert.equal(rep.bytes>2*mib,id==='1')
    if (format==='json') {
      const parsed = JSON.parse(raw)
      assert.equal(parsed.data.id,id)
      assert.equal(parsed.data.cookie,null)
      assert.equal(parsed.build,m.id)
      assert(parsed.data.data.startsWith('article'+id))
    } else assert(raw.includes('<p>'+id+'</p>'))
    samples.push({path,format,start,raw,zipped})
    start += raw.length+zipped.length
  }
  assert.equal(bytes.length,start)
  assert(samples.at(-1).start>40*mib)
  return samples
}

async function checkWire(url,{path,format,raw,zipped},gzip=false,method='GET') {
  const headers = {'accept-encoding':gzip?'gzip':'identity'}
  if (format==='json') headers.accept='application/vnd.vessel+json'
  const res = await new Promise((resolve,reject)=>{
    get(url+path,{headers,method,signal:AbortSignal.timeout(10000)},resolve).on('error',reject)
  })
  const expected = gzip ? zipped : raw
  assert.equal(res.statusCode,200)
  assert.equal(res.headers['x-bless-cache'],'prerender')
  assert.equal(res.headers['content-encoding'],gzip?'gzip':undefined)
  assert.equal(Number(res.headers['content-length']),expected.length)
  const hash = createHash('sha256')
  for await (const chunk of res) hash.update(chunk)
  assert.equal(hash.digest('hex'),sum(method==='HEAD'?'':expected))
}

async function checkRanges(url) {
  for (const [file,bytes] of media) {
    // Use node:http to exercise repeated fields without folding them first.
    async function request(range,extra={},method='GET') {
      const res = await new Promise((resolve,reject)=>{
        const headers = {range,'accept-encoding':'gzip',...extra}
        get(url+'/'+file,{headers,method,signal:AbortSignal.timeout(10000)},resolve).on('error',reject)
      })
      const chunks = []
      for await (const chunk of res) chunks.push(chunk)
      assert.equal(res.headers['accept-ranges'],'bytes')
      assert.equal(res.headers['content-encoding'],undefined)
      return {code:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}
    }
    const a = await request('bytes=0-65536')
    assert.equal(a.code,206)
    const tag = a.headers.etag
    assert.match(tag,/^"[A-Za-z0-9_-]+"$/)
    const b = await request('bytes=65537-',{'if-range':tag,'if-match':['"other"',tag]})
    assert.equal(b.code,206)
    assert.equal(b.headers['content-range'],'bytes 65537-'+(bytes.length-1)+'/'+bytes.length)
    assert.ok(Buffer.concat([a.body,b.body]).equals(bytes))
    const head = await request('bytes=0-0',{},'HEAD')
    assert.equal(head.code,200)
    assert.equal(head.body.length,0)
    assert.equal(Number(head.headers['content-length']),bytes.length)
    for (const [range,extra] of [
      [['bytes=0-0','bytes=-10'],{}],['bytes=10-',{'if-range':[tag,tag]}],
      ['bytes=0-0',{'if-range':'W/'+tag}],['bytes=1-2,3-4',{}]
    ]) {
      const fallback = await request(range,extra)
      assert.equal(fallback.code,200)
      assert.equal(fallback.headers['content-range'],undefined)
      assert.ok(fallback.body.equals(bytes))
    }
    const past = await request('bytes='+'9'.repeat(1000)+'-')
    assert.equal(past.code,416)
    assert.equal(past.body.length,0)
    assert.equal(past.headers['content-range'],'bytes */'+bytes.length)
    assert.equal((await request('bytes=-0',{'if-match':'W/'+tag})).code,412)
    assert.equal((await request('bytes=-0',{'if-none-match':['"other"','W/'+tag]})).code,304)
    // Vary both alignment and end position for in-memory and disk sources.
    for (let i=1;i<=24;i++) {
      const first = i*104729 % bytes.length
      const last = first + i*8191 % 131071
      const part = await request('bytes='+first+'-'+last)
      assert.equal(part.code,206)
      assert.ok(part.body.equals(bytes.subarray(first,last+1)))
      assert.equal(part.headers['content-range'],'bytes '+first+'-'+(first+part.body.length-1)+'/'+bytes.length)
    }
  }
}

async function verify(bin,engine,samples) {
  const server = await serve(app,{bin,engine})
  try {
    await checkRanges(server.url)
    assert.equal((await server.get('/prerender.bin')).status,404)
    const dirs = readdirSync(out).filter(n=>n.startsWith('run-'))
    assert.equal(dirs.length,1)
    const archive = join(out,dirs[0],'build','prerender.bin')
    for (const sample of samples)
      await Promise.all([checkWire(server.url,sample),checkWire(server.url,sample,true)])
    const last = samples.at(-1)
    const big = samples.find(s=>s.path==='/articles/1')
    for (const item of [samples[0],big,last]) for (const gzip of [false,true])
      await checkWire(server.url,item,gzip,'HEAD')
    await Promise.all(Array.from({length:12},(_,i)=>checkWire(server.url,i%2?big:last)))
    // A new inode with the expected size cannot satisfy the pinned identity.
    const size = statSync(archive).size
    renameSync(archive,archive+'.old')
    writeFileSync(archive,Buffer.alloc(size,0x21))
    for (const item of [big,last]) {
      const miss = await server.get(item.path,{headers:{'accept-encoding':'identity'}})
      assert.equal(miss.status,404)
      await miss.arrayBuffer()
    }
    renameSync(archive,archive+'.replacement')
    symlinkSync(archive+'.old',archive)
    assert.equal((await server.get(big.path,{method:'HEAD',headers:{'accept-encoding':'identity'}})).status,404)
    // Resident data remains immutable. Private reads never use the archive.
    await checkWire(server.url,samples[0])
    const privateRead = await server.get(last.path,{headers:{cookie:'user=one',accept:'application/vnd.vessel+json'}})
    assert.equal(privateRead.status,200)
    assert.deepEqual((await privateRead.json()).data,{id:'18',data:'live',cookie:'user=one'})
    console.log(engine,samples.length,'HTML and navigation responses, gzip, resumed file reads, disk slices and replacement verified')
  } finally { await server.stop() }
  assert(!readdirSync(out).some(n=>n.startsWith('run-')))
}

try {
  const bin = packed ? testSDK(app) : cli
  fixture()
  build(app,{...process.env,WRITE_ARTICLES:'1'},bin)
  const samples = inspect()
  for (const engine of ['blood','node']) await verify(bin,engine,samples)
} finally { rmSync(app,{recursive:true,force:true}) }
