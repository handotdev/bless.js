// Local transport experiment. Same compiled pages, fixed bytes and loopback
// keep-alive clients. Nothing is published and only one server runs at a time.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { Agent, request } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { availableParallelism, cpus, loadavg, release } from 'node:os'
import { setTimeout as tick } from 'node:timers/promises'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { gunzipSync } from 'node:zlib'
import { root, build, serve, json } from '../tests/support.mjs'
import { testSDK } from '../tests/test-sdk.mjs'
import { launch } from '../standalone/tests/service.mjs'
import { prepareMeter, snapshot } from './system.mjs'

const hash = data => createHash('sha256').update(data).digest('hex')
const referenceSRI = 'sha512-yjtOs5KG0RaJD9UC8sRAQzlJKI2c2bruL+HicjRXe/eTNlvS2r/r0dukMENFihtfTBUiJ0Om/jX3JLVQtRs4mg=='
const ioPressure = process.env.VESSEL_BENCH_GZIP_PRESSURE==='1'
const compression = ioPressure || process.env.VESSEL_BENCH_COMPRESSION==='1'
const headerStudy = process.env.VESSEL_BENCH_HEADERS==='1'
const api = headerStudy || process.env.VESSEL_BENCH_API==='1'
const ranges = process.env.VESSEL_BENCH_RANGES==='1'
const archiveSRI = headerStudy
  ? 'sha512-xyAYsARlSQ/QWfOLjhupnmSdHpYd7WMxcQJ61jhheB6f1QpzoMYpSy7xBeLh0Zo9ZPnTEn6+1vtFBs1wXAooUA=='
  : ranges
  ? 'sha512-Xebj1R/UnsqWNhYjUUUJ04LUov394qxBi7mVa+KoX7GAV4ZaaVMNiYAwj4Tqysz4+GIrKvhltCnoginaWU2x/w=='
  : api
  ? 'sha512-pLZJI2vgqFthrlrOB6R/HeT/moysgi5JP+aSQME5b3cCcEsksVt2DAJbOuvr1QV+obOTkZONnCr0UWcJDe8KgQ=='
  : compression
  ? 'sha512-InFyCjLpGxC42pUksAezKR7kASqHcIeUe89yctK1ObxacpEAPAF9Zsx8EQsT0zXYfK7A2ciys9B+IwLrA4eUxQ=='
  : 'sha512-n07hJ8uXQueJcBkL+Sy9dljQPTNoPo3i5zLZZ7ECD3M+2LLaxDmqNFvSFpnqu8V+xyt/IHccVzb82kGas1nTLQ=='
const payload = Array.from({length:256},(_,i)=>hash(String(i))).join('').slice(0,8192)
const binary = n => Buffer.from(payload.repeat(n/8))
const lanes = [
  ['oneSmall','/',1,2048],
  ['one64','/fresh/64',1,1024],
  ['one256','/fresh/256',1,512],
  ['oneFile','/4096.bin',1,96],
  ['paced256','/fresh/256',4,512,{},512],
  ['pacedFile','/4096.bin',4,96,{},96],
  ['small', '/', 32, 4096],
  ['mixed','/',4,2048],
  ['html64', '/fresh/64', 16, 1024],
  ['html256','/fresh/256',16,512],
  ['records','/records',16,512],
  ['gzip256','/fresh/256',16,512,{'accept-encoding':'gzip'}],
  ['json64','/cached/64',32,1024,{accept:'application/vnd.bless+json'}],
  ['json256','/cached/256',16,512,{accept:'application/vnd.vessel+json'}],
  ['jsonGzip','/cached/256',16,512,{accept:'application/vnd.vessel+json','accept-encoding':'gzip'}],
  ['file256','/256.bin',16,512],
  ['file2048','/2048.bin',8,192],
  ['repeat','/256.bin',16,512],
  ['file4096','/4096.bin',8,128],
  ['prebuilt','/prebuilt',32,4096],
  ['prebuiltData','/prebuilt',32,4096,{accept:'application/vnd.vessel+json'}],
  ['private','/prebuilt',32,4096,{cookie:'session=fixture'}]
]

// Ask for the same unaligned 64 KiB on both sides of the preload limit.
// Check the complete source before issuing the identical Range request
// to every engine. The previous servers return the full file.
const seekAt = 1572997, seekBytes = 65536
const downloads = [
  ['seek2048','/2048.bin',8,192],
  ['seek4096','/4096.bin',8,128],
  ...lanes.filter(([name])=>['file256','file2048','file4096','repeat','prebuilt','prebuiltData','private','small','html256','json256'].includes(name))
]

// Standalone has no config redirect support. Measure these separately so
// all four engines can use the same unconfigured fixture in the main run.
const configured = [
  ['redirect','/legacy',32,4096],
  ['redirectNav','/legacy',32,4096,{accept:'application/vnd.vessel+json'}],
  ['file256','/256.bin',16,512]
]
const forwarded = {forwarded:'for=192.0.2.7;proto=https','x-forwarded-for':'192.0.2.7','x-real-ip':'192.0.2.7',
  'x-forwarded-host':'site.example','x-forwarded-port':'443','x-forwarded-proto':'https'}
const website = [
  ['siteHome','/',16,768],
  ['siteGuide','/start',16,768,{'accept-encoding':'gzip'}],
  ['siteNav','/start',16,768,{accept:'application/vnd.vessel+json','accept-encoding':'gzip'}],
  ['siteReport','/benchmarks',8,192],
  ['sitePrivate','/',16,768,{cookie:'session=fixture'}],
  ['siteProxy','/',16,768,forwarded],
  ['siteProxyPrivate','/',16,768,{...forwarded,cookie:'session=fixture'}]
]
// Use the same code and content as the uncompressed fixtures. Carry
// separate controls for the idle case, small responses, a previously
// asynchronous size, cached JSON and a public snapshot.
const zip = {'accept-encoding':'gzip'}
const documentHeaders = {...forwarded,...zip,'sec-fetch-dest':'document',accept:'text/html,*/*;q=0.8'}
const signedIn = {...documentHeaders,cookie:'session=fixture'}
const compressedSite = [
  ['siteGzip',             '/',      16,768,documentHeaders],
  ['siteOnePrivate',       '/',       1,384,signedIn],
  ['siteTwoPrivate',       '/',       2,512,signedIn],
  ['siteGzipPrivate',      '/',      16,768,signedIn],
  ['siteOneGuidePrivate',  '/start',  1,384,signedIn],
  ['siteGzipGuidePrivate', '/start', 16,768,signedIn]
]
const compressed = [
  ['zip8','/fresh/8',16,1024,zip],
  ['zip16','/fresh/16',16,1024,zip],
  ['oneZip64','/fresh/64',1,1024,zip],
  ['zip64','/fresh/64',16,1024,zip],
  ['records','/records',16,768,zip],
  ...lanes.filter(([name])=>name==='gzip256'||name==='jsonGzip')
]
// File reads and asynchronous gzip share resources in a Node renderer.
// Keep the foreground rate fixed for two seconds. Send the same secondary
// traffic at regular intervals and in groups of eight every five ms.
const fileReads = ['pacedRead','pacedSteady','pacedBurst'].map(name=>[name,'/prebuilt',4,512,{cookie:'user=fixture'},256])
const zipClients=8, zipRate=1600
// A bandwidth-controlled repeat of the maximum-throughput mixed trial.
// Four foreground sockets run for two seconds. Each background socket
// completes 16 staggered 4 MiB requests, or 128 MiB/s in aggregate.
const competition = [['quiet','/',4,0],['fixed','/',4,0]]
const intervalMs=2000, downloadsPerSecond=32
// Separate small loader costs from the work of rendering a large document.
// The private page observes the actual Request. The other new pages use
// just the path parameter or no context. All execute the loader every time.
const reads = [
  ['oneParam','/entry/chamber',1,2048],
  ['param','/entry/chamber',32,4096],
  ['plain','/info',32,4096],
  ...lanes.filter(([name])=>['oneSmall','one64','small','html256','records','json64','private'].includes(name))
]

const handlers = [
  ['apiPulse','/api/pulse',32,12288],
  ['apiOne','/api/pulse',1,3072],
  ['apiList','/api/list',32,12288],
  ['apiParam','/api/album/498',32,12288],
  ['apiCookie','/api/viewer',32,12288,{cookie:'session=fixture'}]
]
const station={station:'Listening room',tracks:12}

// Keep the first four blocks together to observe the first live rendering
// after public traffic and its repeat. Rotate the five controls separately.
const member={cookie:'session=fixture'}
const browser={...member,origin:'https://site.example',referer:'https://site.example/library',
  'sec-fetch-site':'same-origin','accept-language':'en-US,en;q=0.9','accept-encoding':'gzip, br, deflate',
  'user-agent':'Mozilla/5.0 AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  'x-organization':'test','x-request-tag':'abc','x-user':'listener'}
const liveHeaders = [
  ...lanes.filter(([name])=>['prebuilt','prebuiltData','private'].includes(name)),
  ['privateWarm','/prebuilt',32,4096,member],
  ['privateMany','/prebuilt',32,8192,{...browser,accept:'text/html'}],
  ['privateOne','/prebuilt',1,2048,member],
  ...handlers.filter(([name])=>name==='apiCookie'),
  ['apiMany','/api/viewer',32,12288,{...browser,accept:'application/json'}],
  ...lanes.filter(([name])=>name==='small')
]

function fixture(dir,routing,loaders) {
  const put = (name, data) => {
    const file = join(dir,name)
    mkdirSync(dirname(file), {recursive:true})
    writeFileSync(file,data)
  }
  put('tsconfig.json',readFileSync(join(root,'tests/fixture/tsconfig.json')))
  if (routing) put('vessel.config.json',JSON.stringify({trailingSlash:'never',
    redirects:[{source:'/legacy',destination:'/prebuilt'}]}))
  put('app/page.tsx','export default function Page(){return <main>Small response</main>}')
  if (api) {
    // Each module numbers its own invocations. Check all calls, including
    // warmup, even though the JSON itself stays fixed across requests.
    const reply=`let calls=0
function send(value:unknown){
  return Response.json(value,{headers:{'x-handler-call':String(++calls)}})
}`
    put('app/api/pulse/route.ts',reply+'\nexport function GET(){return send('+JSON.stringify(station)+')}')
    put('app/api/list/route.ts',reply+`
import { content } from '../../../lib/body.server'
export async function GET(){return send({content:content.slice(0,1536)})}`)
    put('app/api/album/[id]/route.ts',reply+`
export function GET(_request:Request,{params}:{params:{id:string}}){return send({album:params.id})}`)
    put('app/api/viewer/route.ts',reply+`
export function GET(request:Request){return send({viewer:request.headers.get('cookie')})}`)
  }
  if (loaders) {
    put('app/entry/[id]/page.tsx',`
export function load({params}:{params:{id:string}}){return {id:params.id,total:12}}
export default function Page({data}:{data:ReturnType<typeof load>}){return <main>Entry {data.id} has {data.total} tracks</main>}`)
    put('app/info/page.tsx',`
export async function load(){return {title:'Information'}}
export default function Page({data}:{data:Awaited<ReturnType<typeof load>>}){return <main>{data.title}</main>}`)
  }
  // Reuse the existing private read so the other pages keep the same
  // browser route index. No file contents enter the public snapshot.
  if (ioPressure) {
    put('lib/book.json',JSON.stringify({title:'File read'}).padEnd(4096,' '))
    put('app/prebuilt/page.tsx',`import { readFile } from 'node:fs/promises'
export const prerender=true
export async function load({request}:{request:Request}){
  if (!request.headers.has('cookie')) return {title:'Build once'}
  const book=JSON.parse(await readFile("lib/book.json","utf8"))
  return {title:String(book.title)}
}
export default function Page({data}:{data:{title:string}}){return <main>{data.title}</main>}`)
  } else put('app/prebuilt/page.tsx',`export const prerender=true
export async function load({request}:{request:Request}) {
  return {title:request.headers.has('cookie')?'Private read':'Build once'}
}
export default function Page({data}:{data:{title:string}}){return <main>{data.title}</main>}`)
  put('lib/body.server.ts','export const content='+JSON.stringify(payload))
  for (const type of ['cached','fresh']) put('app/'+type+'/[size]/page.tsx', `
import { useState } from 'react'
import { content } from '../../../lib/body.server'
${type==='cached' ? 'export const cache={seconds:3600} as const' : ''}
export async function load({params}:{params:{size:string}}) {
  const size=Number(params.size)
  return {size,payload:content.repeat(size/8)}
}
export default function Page({data}:{data:Awaited<ReturnType<typeof load>>}) {
  const [n,set]=useState(0)
  return <main data-kib={data.size}><button onClick={()=>set(n+1)}>{n}</button>{data.payload.slice(0,32)}</main>
}`)
  put('app/records/page.tsx',`
import { useState } from 'react'
import { content } from '../../lib/body.server'
export async function load() {
  return {records:Array.from({length:192},(_,id)=>({
    id, title:'Album '+id, artist:{name:'Artist '+id%12,featured:id%2===1},
    description: content.slice(id,id+160), tags:['ambient','chamber']
  }))}
}
export default function Page({data}:{data:Awaited<ReturnType<typeof load>>}) {
  const [short,filter]=useState(false)
  return <main><button onClick={()=>filter(!short)}>Featured</button><ul>
    {data.records.filter(r=>!short||r.artist.featured).map(r=>
      <li key={r.id}><a href={'/albums/'+r.id}>{r.title}</a><span>{r.artist.name}</span></li>)}
  </ul></main>
}`)
  for (const n of [256,2048,4096]) put('public/'+n+'.bin',binary(n))
}

function get(port, path, headers, agent) {
  return new Promise((resolve,reject) => {
    const chunks=[]
    let first, bytes=0
    const start=performance.now()
    const req=request({host:'127.0.0.1',port,path,headers:{'accept-encoding':'identity',...headers},agent})
    const timer=setTimeout(()=>req.destroy(Error('Request deadline')),15000)
    req.once('socket',sock=>sock.prependOnceListener('data',()=>{ first=performance.now()-start }))
    req.once('error',error=>{ clearTimeout(timer); reject(error) })
    req.once('response',res=>{
      res.on('data',chunk=>{
        bytes+=chunk.length
        if (bytes>5*1024*1024) req.destroy(Error('Unexpected response size'))
        else chunks.push(chunk)
      })
      res.once('error',reject)
      res.once('end',()=>{
        const elapsed=performance.now()-start
        clearTimeout(timer)
        resolve({elapsed,first,status:res.statusCode,headers:res.headers,reused:req.reusedSocket,body:Buffer.concat(chunks)})
      })
    })
    req.end()
  })
}

async function preflight(port,lane,id) {
  const [name,path,,,original]=lane
  const engine=id==='reference'||id==='archive'?'blood':id
  const current=id==='blood'||id==='node'||id==='archive'
  const headers={...original}
  const first=await get(port,path,headers,false)
  assert.equal(first.status,name==='redirect'?307:200,path)
  const body=first.headers['content-encoding']==='gzip'?gunzipSync(first.body):first.body
  if (path.endsWith('.bin')) assert.equal(hash(body),hash(binary(Number(path.slice(1,-4)))))
  else if (name.startsWith('api')) {
    assert.equal(first.headers['x-bless-engine'],engine)
    assert.match(first.headers['content-type'],/^application\/json/)
    if (path==='/api/viewer') assert.equal(first.headers['cache-control'],'private, no-store')
    const expected=path==='/api/viewer'?{viewer:headers.cookie}:name==='apiList'?{content:payload.slice(0,1536)}:
      name==='apiParam'?{album:'498'}:station
    assert.deepEqual(JSON.parse(body),expected)
  }
  else if (name==='redirect') assert.equal(first.headers.location,'/prebuilt')
  else if (name==='redirectNav') {
    assert.equal(first.headers['x-bless-redirect'],'1')
    assert.deepEqual(JSON.parse(body),{redirect:'/prebuilt'})
  }
  else if (name.startsWith('site')) {
    assert.equal(first.headers['x-bless-engine'],engine)
    const html=name!=='siteNav'
    const state=JSON.parse(html?body.toString().match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)[1]:body)
    assert.match(state.build,/^[0-9a-f]{16}$/)
    if (html) assert(body.includes('</html>') && body.includes('Vessel'))
    if (path==='/start') assert.equal(state.data.path,path)
    else if (path==='/') assert.equal(state.data.records[0].title,'Blue Hour')
    else assert(state.data.groups.length>0)
    const built=current && !original?.cookie && !(id==='archive' && name==='siteProxy')
    assert.equal(first.headers['x-bless-cache'],built?'prerender':'fresh')
  }
  else {
    assert.equal(first.headers['x-bless-engine'],engine)
    if (name.startsWith('json')) assert.equal(JSON.parse(body.toString()).data.payload,payload.repeat(name==='json64'?8:32))
    else if (name==='prebuiltData') assert.equal(JSON.parse(body.toString()).data.title,'Build once')
    else {
      assert(body.includes('</html>'))
      if (fileReads.some(([key])=>key===name)) {
        assert(body.includes('<main>File read</main>'))
        assert.equal(first.headers['x-bless-cache'],'fresh')
      }
      else if (path==='/') assert(body.includes('Small response'))
      else if (path==='/entry/chamber') assert(body.includes('chamber') && body.includes('12'))
      else if (path==='/info') assert(body.includes('Information'))
      else if (name==='records') {
        assert(body.includes('Album 191'))
        assert.equal(body.toString().split('<li>').length,193)
      }
      else if (name==='prebuilt') assert(body.includes('Build once'))
      else if (name.startsWith('private')) assert(body.includes('Private read'))
      else assert(body.includes(payload.repeat(Number(path.split('/').at(-1))/8)))
    }
  }
  if (headers['accept-encoding']==='gzip') assert.equal(first.headers['content-encoding'],'gzip')
  if (name==='prebuilt'||name==='prebuiltData'||name.startsWith('private'))
    assert.equal(first.headers['x-bless-cache']==='prerender',current && !name.startsWith('private'))
  if (name==='repeat') {
    if (current) {
      const tag = first.headers.etag
      assert.match(tag,/^(?:W\/)?"[A-Za-z0-9_-]{43}"$/)
      if (!tag.startsWith('W/')) assert.equal(first.headers['accept-ranges'],'bytes')
    }
    if (first.headers.etag) headers['if-none-match']=first.headers.etag
  }
  const seek = name==='seek2048' || name==='seek4096'
  const partial = seek && (id==='blood' || id==='node')
  const interval = seekAt+'-'+(seekAt+seekBytes-1)
  if (seek) headers.range='bytes='+interval
  const result=await get(port,path,headers,false)
  assert.equal(result.status,partial ? 206 : headers['if-none-match'] ? 304 : first.status)
  const contentRange = partial ? 'bytes '+interval+'/'+body.length : undefined
  assert.equal(result.headers['content-range'],contentRange)
  assert.equal(result.headers.location,first.headers.location)
  assert.equal(result.headers['x-bless-redirect'],first.headers['x-bless-redirect'])
  if (result.status===304) {
    assert.equal(result.body.length,0)
    assert.equal(result.headers.etag,first.headers.etag)
  } else if (partial) {
    assert.equal(result.headers.etag,first.headers.etag)
    assert.equal(result.headers['accept-ranges'],'bytes')
    assert.equal(result.headers['content-length'],String(seekBytes))
    assert.equal(hash(result.body),hash(body.subarray(seekAt,seekAt+seekBytes)))
  } else assert.equal(hash(result.body),hash(first.body))
  let normalized=path.endsWith('.bin') ? body
    : body.toString().replace(/"build":"[0-9a-f]{16}"/g,'"build":"IDENTITY"')
  // The website inlines Function.toString(). The standalone compiler
  // minifies this script. Report each actual byte count and check every
  // byte within each build. Only the cross-build check omits that script.
  if (name.startsWith('site') && path==='/') {
    const hero=/<script id="hero-frame">([\s\S]+?)<\/script>/g
    const scripts=[...normalized.matchAll(hero)]
    assert.equal(scripts.length,1)
    assert.ok(scripts[0][1].includes('canvas.hero'))
    normalized=normalized.replace(hero,'')
  }
  const logical=hash(normalized)
  const serial=name.startsWith('api')?Number(result.headers['x-handler-call']):undefined
  if (serial!==undefined) {
    assert.ok(Number.isSafeInteger(serial) && serial>=2)
    assert.equal(serial,Number(first.headers['x-handler-call'])+1)
  }
  return {path,headers,status:result.status,sha:hash(result.body),source:hash(body),logical,bytes:result.body.length,
    decodedBytes:body.length,serial,contentRange,probeMs:name==='private'?first.elapsed:undefined,
    location:result.headers.location,redirect:result.headers['x-bless-redirect'],
    decision:result.headers['x-bless-cache'],encoding:result.headers['content-encoding']??'identity'}
}

const monotonic=()=>Number(process.hrtime.bigint())/1e6

// Timer coalescing can obscure the difference between even and bursty
// traffic. One load-generator thread spins for the two-second block and
// wakes the sockets independently of replies. Each socket still measures
// its actual send delay. The server process meter excludes the generator.
const offset=(pace,i)=>(i*pace.width+pace.slot)*1000/pace.rate
function dispatch(gate,schedule) {
  const start=new Float64Array(gate.buffer,8,1)[0]
  for (const {ms,token,next} of schedule) {
    const due=start+ms
    while (monotonic()<due) { /* fixed-rate generator */ }
    Atomics.store(gate,token,next)
    Atomics.notify(gate,token,1)
  }
}

async function client({port,proof,clients,count,gate,bulk,pace,duration}) {
  const agent=new Agent({keepAlive:true,maxSockets:clients,maxFreeSockets:clients})
  const samples=duration?[]:new Float64Array(count*3)
  if (pace) assert.equal(clients,1)
  let completed=0,end,maxLate=0
  async function drive(total,timed) {
    let index=0
    await Promise.all(Array.from({length:clients},async()=>{
      function more() {
        if (timed && duration) return monotonic()<end
        if (timed && bulk && !pace) return Atomics.load(gate,0)===1
        return index<total
      }
      while (more()) {
        const i=index++
        // One independent socket per paced driver. A late reply delays
        // its next send, but the original schedule never shifts or skips.
        let lateness=0
        if (timed && pace) {
          const due=new Float64Array(gate.buffer,8,1)[0]+offset(pace,i)
          if (pace.token) {
            Atomics.wait(gate,pace.token,i,30000)
            assert.ok(Atomics.load(gate,pace.token)>i)
          } else {
            const delay=due-monotonic()
            if (delay>0) Atomics.wait(gate,0,1,delay)
          }
          lateness=Math.max(0,monotonic()-due)
        }
        const r=await get(port,proof.path,proof.headers,agent)
        assert.equal(r.status,proof.status)
        assert.equal(r.headers['content-encoding']??'identity',proof.encoding)
        assert.equal(r.headers['x-bless-cache'],proof.decision)
        assert.equal(r.headers.location,proof.location)
        assert.equal(r.headers['x-bless-redirect'],proof.redirect)
        if (proof.headers.range) {
          assert.equal(r.headers['content-range'],proof.contentRange)
          assert.equal(Number(r.headers['content-length']),proof.bytes)
        }
        assert.equal(hash(r.body),proof.sha)
        if (proof.calls) {
          const call=Number(r.headers['x-handler-call'])-proof.serial-1
          assert.ok(Number.isSafeInteger(call) && call>=0 && call<proof.calls.length)
          assert.equal(Atomics.exchange(proof.calls,call,1),0,'Repeated API response')
        }
        assert(r.first>0 && r.elapsed>=r.first)
        if (timed) {
          assert(r.reused)
          if (bulk) {
            if (Atomics.load(gate,0)===1) completed++
            maxLate=Math.max(maxLate,lateness)
            continue
          }
          samples[i*3]=r.first
          samples[i*3+1]=r.elapsed
          samples[i*3+2]=lateness
        }
      }
    }))
  }
  try {
    await drive(duration?256:Math.max(clients*2,count/8),false)
    parentPort.postMessage('ready')
    Atomics.wait(gate,0,0,30000)
    assert(Atomics.load(gate,0)>0)
    const base=new Float64Array(gate.buffer,8,1)[0]
    if (duration) end=base+duration
    await drive(count,true)
    if (bulk) parentPort.postMessage({completed,maxLate,last:monotonic()-base})
    else {
      const data=duration?Float64Array.from(samples):samples
      parentPort.postMessage(data,[data.buffer])
    }
  } finally { agent.destroy() }
}

function quantile(list,p) {
  return list.slice().sort((a,b)=>a-b)[Math.ceil(list.length*p)-1]
}

function concurrentGzip(pieces,proof,burst) {
  const late=[],times=[]
  for (const samples of pieces) for (let i=0;i<samples.length;i+=3) {
    late.push(samples[i+2])
    times.push(samples[i+1]+samples[i+2])
  }
  assert.equal(times.length,zipRate*intervalMs/1000)
  const {sha,source,logical,bytes,decodedBytes,decision,encoding,status}=proof
  assert.equal(encoding,'gzip')
  assert.equal(decision,'fresh')
  return {clients:zipClients,target:zipRate,count:times.length,burst,sha,source,logical,bytes,decodedBytes,decision,encoding,status,
    p50:quantile(times,.5),p95:quantile(times,.95),p99:quantile(times,.99),late95:quantile(late,.95),late99:quantile(late,.99)}
}

async function block(server,engine,lane,meter) {
  const port=Number(new URL(server.url).port)
  const proof=await preflight(port,lane,engine)
  const [name,,clients,requests,,target]=lane
  const duration=competition.some(([key])=>key===name)?intervalMs:0
  const workers=[]
  let ready=0,start,before,after,wall,finished=0
  const n=Math.min(4,clients)
  if (proof.serial!==undefined) {
    const warmup=Math.max(clients*2,requests/8)
    proof.calls=new Uint8Array(new SharedArrayBuffer(requests+warmup))
  }
  const burst=name==='pacedBurst'
  const competing=burst || name==='pacedSteady'
  const extra=competing ? zipClients : name==='mixed'||name==='fixed'?4:0
  const secondary=competing ? compressed.find(item=>item[0]==='zip64') : lanes.find(item=>item[0]==='file4096')
  const background=extra && await preflight(port,secondary,engine)
  const expected=name==='mixed' ? n : n+extra
  const schedule=fileReads.some(([key])=>key===name) ? [] : null
  const gate=new Int32Array(new SharedArrayBuffer(16+(schedule?4*expected:0)))
  try {
    const pieces=await Promise.all(Array.from({length:n+extra},(_,i)=>new Promise((resolve,reject)=>{
      const data=i<n ? {port,proof,clients:clients/n,count:requests/n,gate,duration}
        : {port,proof:background,clients:1,count:16,bulk:true,gate}
      if (target && i<n) data.pace={width:n,slot:i,rate:target}
      if (competing && i>=n) {
        data.bulk=false
        data.count=zipRate*intervalMs/1000/extra
        data.pace=burst ? {width:1,slot:0,rate:zipRate/extra} : {width:extra,slot:i-n,rate:zipRate}
      }
      if (duration && i>=n) {
        data.count=downloadsPerSecond*duration/1000/extra
        data.pace={width:extra,slot:i-n,rate:downloadsPerSecond}
      }
      if (schedule) {
        data.pace.token=4+i
        for (let j=0;j<data.count;j++)
          schedule.push({ms:offset(data.pace,j),token:data.pace.token,next:j+1})
      }
      const w=new Worker(new URL(import.meta.url),{workerData:data})
      workers.push(w)
      w.once('error',reject)
      w.once('exit',code=>reject(Error('Driver ended early with '+code)))
      w.on('message',packet=>{
        try {
          if (packet!=='ready') {
            // The uncapped mixed case stops background work at the last
            // foreground response. Fixed traffic must finish every download.
            if ((i<n || expected>n) && ++finished===expected) {
              wall=performance.now()-start
              Atomics.store(gate,0,2)
              after=snapshot(server.pid,meter)
            }
            return resolve(packet)
          }
          if (++ready===n+extra) {
            schedule?.sort((a,b)=>a.ms-b.ms)
            before=snapshot(server.pid,meter)
            start=performance.now()
            new Float64Array(gate.buffer,8,1)[0]=monotonic()
            Atomics.store(gate,0,1)
            Atomics.notify(gate,0)
            if (schedule) dispatch(gate,schedule)
          }
        } catch (error) { reject(error) }
      })
    })))
    const pids=x=>x.processes.map(proc=>proc[0]).sort()
    assert.deepEqual(pids(before),pids(after))
    const secondarySamples=pieces.splice(n)
    const traffic=competing ? concurrentGzip(secondarySamples,background,burst) : undefined
    const downloads=competing ? [] : secondarySamples
    const transfers=downloads.reduce((total,job)=>total+job.completed,0)
    if (downloads.length) assert(transfers>0)
    const bulk=downloads.length ? {clients:extra,count:transfers,bytes:background.bytes,mibPerSecond:transfers*4*1000/wall} : undefined
    if (extra && duration) {
      assert.equal(transfers,downloadsPerSecond*duration/1000)
      bulk.targetMiB=downloadsPerSecond*background.bytes/1048576
      bulk.maxLate=Math.max(...downloads.map(job=>job.maxLate))
      bulk.last=Math.max(...downloads.map(job=>job.last))
    }
    const full=[],first=[],late=[],scheduled=[],scheduledFirst=[]
    for (const samples of pieces) for (let i=0;i<samples.length;i+=3) {
      first.push(samples[i])
      full.push(samples[i+1])
      if (target) {
        late.push(samples[i+2])
        scheduled.push(samples[i+1]+samples[i+2])
        scheduledFirst.push(samples[i]+samples[i+2])
      }
    }
    const count=duration?full.length:requests
    assert(count>0 && full.length===count)
    if (proof.calls) assert.ok(proof.calls.every(v=>v===1),'Missing API response')
    const pace=target && {target,late95:quantile(late,.95),late99:quantile(late,.99),
      ttfb:quantile(scheduledFirst,.5),p50:quantile(scheduled,.5),p95:quantile(scheduled,.95),p99:quantile(scheduled,.99)}
    return {name,clients,count,bytes:proof.bytes,status:proof.status,encoding:proof.encoding,decision:proof.decision,sha:proof.sha,source:proof.source,
      decodedBytes:proof.decodedBytes,calls:proof.calls?.length,range:proof.headers.range,contentRange:proof.contentRange,probeMs:proof.probeMs,
      logical:proof.logical,location:proof.location,redirect:proof.redirect,
      ttfb:quantile(first,.5),ttfb95:quantile(first,.95),p50:quantile(full,.5),p95:quantile(full,.95),p99:quantile(full,.99),rate:count*1000/wall,
      cpu:1000*(after.cpuMs-before.cpuMs)/count,rss:Math.max(before.rssMiB,after.rssMiB),processes:after.processes.length,bulk,pace,traffic}
  } finally { await Promise.all(workers.map(w=>w.terminate())) }
}

function standalone(dir,cli,target) {
  execFileSync(process.execPath,[cli,'build','--standalone','--target',target,'--offline'],{
    cwd:dir,env:{...process.env,VESSEL_RUNTIME_CACHE:join(dir,'runtime')},timeout:90000
  })
}

function control(dir,archive,previous=false) {
  const bytes=readFileSync(resolve(archive))
  assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),previous?archiveSRI:referenceSRI)
  const sdk=join(dir,previous?'archive':'reference')
  mkdirSync(sdk)
  execFileSync('tar',['-xzf','-','--strip-components','1','-C',sdk],{input:bytes})
  assert.equal(json(join(sdk,'package.json')).version,previous?'0.2.0-alpha.19':'0.2.0-alpha.18')
}

// Pause every consumer once the response head arrives. Measure the whole
// process tree at the same barrier, then resume and hash all 96 MiB of data.
async function pressure(server,meter) {
  const clients=48
  const before=snapshot(server.pid,meter)
  const expected=hash(binary(2048))
  const open=[]
  const signal=AbortSignal.timeout(15000)
  try {
    const arrivals=await Promise.all(Array.from({length:clients},()=>new Promise((resolve,reject)=>{
      const req=request(server.url+'/2048.bin',{agent:false,headers:{'accept-encoding':'identity'},signal},res=>{
        res.pause()
        resolve(res)
      })
      open.push(req)
      req.on('error',reject)
      req.end()
    })))
    await tick(200)
    const paused=snapshot(server.pid,meter)
    await Promise.all(arrivals.map(async res=>{
      assert.equal(res.statusCode,200)
      const digest=createHash('sha256')
      for await (const chunk of res) digest.update(chunk)
      assert.equal(digest.digest('hex'),expected)
    }))
    const after=snapshot(server.pid,meter)
    for (const tree of [paused,after])
      assert.deepEqual(tree.processes.map(p=>p[0]).sort(),before.processes.map(p=>p[0]).sort())
    return {clients,bytes:2097152,sha:expected,before:before.rssMiB,paused:paused.rssMiB,after:after.rssMiB}
  } finally { for (const req of open) req.destroy() }
}

async function measure(dir,{framework,rounds,includeReference,includeStandalone,chosen,image,slowReaders}) {
  const host={node:process.version,os:process.platform,arch:process.arch,cpus:availableParallelism(),cpu:cpus()[0].model,
    release:release(),started:new Date().toISOString(),load:loadavg(),image}
  const meter=join(dir,'meter')
  host.meter=prepareMeter(meter)
  const cli=join(dir,'node_modules/vessel-react/bin/vessel.mjs')
  const previous=join(dir,'reference/bin/vessel.mjs')
  const archive=join(dir,'archive/bin/vessel.mjs')
  const executable=join(dir,'dist/transport')
  const servers={blood:()=>serve(dir,{bin:cli}),node:()=>serve(dir,{engine:'node',bin:cli})}
  if (includeReference) servers.reference=()=>serve(dir,{bin:previous})
  if (includeStandalone) servers.standalone=()=>launch(executable,{cwd:dir})
  if (framework.archive) servers.archive=()=>serve(dir,{bin:archive})
  const rows=[],idle=[],slow=[],ids=Object.keys(servers)
  const binaries={}
  for (const id of ids) {
    const file=id==='standalone'?executable:
      id==='node'?process.execPath:join(dirname(id==='reference'?previous:id==='archive'?archive:cli),'vessel-'+process.platform+'-'+process.arch)
    binaries[id]=hash(readFileSync(file))
  }
  const rotate=(arr,index)=>[...arr.slice(index%arr.length),...arr.slice(0,index%arr.length)]
  for (let i=0;i<rounds;i++) {
    const order=rotate(ids,i)
    if (Math.floor(i/ids.length)%2) order.reverse()
    for (const id of order) {
      const server=await servers[id]()
      try {
        await tick(200)
        const tree=snapshot(server.pid,meter)
        const native=typeof process.execve==='function'?2:3
        const expected={blood:native,archive:native,reference:3,node:1,standalone:1}
        assert.equal(tree.processes.length,expected[id])
        idle.push({round:i+1,id,rss:tree.rssMiB,processes:tree.processes.length,
          main:tree.processes.find(row=>row[0]===server.pid)[2]/1048576})
        // For one workload, compare its first measured block with later
        // blocks on the very same processes. Keep all warmups and probes.
        const sequence=framework.headers ? [...chosen.slice(0,4),...rotate(chosen.slice(4),i)] :
          framework.passes ? Array(framework.passes).fill(chosen[0]) : rotate(chosen,i)
        for (const [index,lane] of sequence.entries()) {
          const result=await block(server,id,lane,meter)
          assert.equal(result.processes,tree.processes.length)
          if (framework.passes) {
            const pids=sample=>sample.processes.map(proc=>proc[0]).sort()
            assert.deepEqual(pids(snapshot(server.pid,meter)),pids(tree))
            result.pass=index+1
          }
          rows.push({round:i+1,id,...result})
          console.error(i+1,id,result.name,result.status,result.bytes,result.p50.toFixed(3),result.p95.toFixed(3))
        }
      } finally { await server.stop() }
      // Use another process so warm-up, high-water RSS and heap reuse do
      // not obscure the cost of the stalled clients, or affect timed blocks.
      if (slowReaders) {
        const other=await servers[id]()
        try {
          await tick(200)
          slow.push({round:i+1,id,...await pressure(other,meter)})
        } finally { await other.stop() }
      }
    }
  }
  host.finished=new Date().toISOString()
  for (const [name] of chosen) {
    const group=rows.filter(r=>r.name===name)
    const regular=group.filter(r=>r.id!=='standalone')
    // The standalone compiler has its own build ID. Each worker validates
    // the precise bytes from that build after checking its logical content.
    assert.equal(new Set(regular.map(r=>r.source)).size,1,'Different decoded bodies for '+name)
    assert.equal(new Set(group.map(r=>r.logical)).size,1,'Different normalized bodies for '+name)
    for (const id of ids) assert.equal(new Set(group.filter(r=>r.id===id).map(r=>r.sha)).size,1)
  }
  const concurrent=rows.filter(r=>r.traffic)
  if (concurrent.length) {
    assert.equal(new Set(concurrent.map(r=>r.traffic.logical)).size,1,'Different compressed page content')
    for (const id of ids) assert.equal(new Set(concurrent.filter(r=>r.id===id).map(r=>r.traffic.sha)).size,1)
  }
  return {host,framework,binaries,rounds,idle,slow,rows}
}

function container(dir,options) {
  const paths=['package.json','node_modules','.vessel/build','config.json']
  if (options.includeReference) paths.push('reference')
  if (options.framework.archive) paths.push('archive')
  if (options.includeStandalone) paths.push('dist/transport')
  if (options.framework.ioPressure) paths.push('lib/book.json')
  for (const file of ['bench/delivery.mjs','bench/fixture.mjs','bench/http.mjs','bench/system.mjs',
    'bench/shared/poster.svg','tests/support.mjs','tests/test-sdk.mjs','standalone/tests/service.mjs']) {
    mkdirSync(dirname(join(dir,file)),{recursive:true})
    copyFileSync(join(root,file),join(dir,file))
    paths.push(file)
  }
  writeFileSync(join(dir,'config.json'),JSON.stringify(options))
  const maxBuffer=160*1024*1024
  const input=execFileSync('tar',['--format=ustar','-cf','-',...paths],{
    cwd:dir,maxBuffer,env:{...process.env,COPYFILE_DISABLE:'1'}
  })
  const platform=process.arch==='x64'?'linux/amd64':'linux/arm64'
  const output=execFileSync('docker',['run','--rm','--init','--network=none','--read-only','--cap-drop=ALL',
    '--user','65532:65532','--pull=never','--platform',platform,'--tmpfs','/tmp:rw,exec,mode=1777,size=256m',
    '--workdir','/tmp','-i',options.image,'sh','-c','tar -xf - && node bench/delivery.mjs --measure'],{
    input,maxBuffer,stdio:['pipe','pipe','inherit'],timeout:180000+120000*options.rounds
  })
  return JSON.parse(output)
}

async function main() {
  const [label,roundsText='8',reference,selection]=process.argv.slice(2)
  const rounds=Number(roundsText)
  assert.match(label,/^[a-z0-9-]+$/)
  assert(Number.isSafeInteger(rounds)&&rounds>0&&rounds<=100)
  const routing=process.env.VESSEL_BENCH_ROUTING==='1'
  const site=process.env.VESSEL_BENCH_SITE==='1'
  const matched=process.env.VESSEL_BENCH_COMPETITION==='1'
  const loaders=process.env.VESSEL_BENCH_READS==='1'
  const archive=process.env.VESSEL_BENCH_ARCHIVE
  assert([routing,site,matched,loaders,api,ranges].filter(Boolean).length<=1,'Run each delivery suite separately')
  if (compression) assert(!routing && !matched && !loaders && !api && !ranges,'Only the website or the standard fixtures support the compression suite')
  if (ioPressure) assert(!site,'Run the file read comparison separately')
  const suite=headerStudy ? liveHeaders : ioPressure ? fileReads : compression ? (site?compressedSite:compressed) :
    matched?competition:site?website:routing?configured:loaders?reads:api?handlers:ranges?downloads:lanes
  const chosen=selection?selection.split(',').map(name=>suite.find(l=>l[0]===name)):suite
  if (headerStudy) assert(!selection,'Keep the complete public to private sequence')
  assert(chosen.length && chosen.every(Boolean) && chosen.length===new Set(chosen).size)
  const passes=Number(process.env.VESSEL_BENCH_PASSES??1)
  assert(Number.isInteger(passes) && passes>=1 && passes<=16)
  assert(passes===1 || chosen.length===1,'Select just one workload for repeated passes on each process')
  const area=join(root,'.work/delivery')
  mkdirSync(area,{recursive:true})
  const dir=mkdtempSync(join(area,'trial-'))
  const report=join(area,label+'.json')
  try {
    assert(!existsSync(report),'Choose a fresh benchmark label')
    const docker=process.env.VESSEL_BENCH_DOCKER==='1'
    const image=docker?readFileSync(join(root,'tools/npm/template/Dockerfile.vercel'),'utf8').match(/^FROM (\S+) AS base$/m)[1]:undefined
    const target=(docker?'linux':process.platform)+'-'+process.arch
    const sdk=json(join(root,'.work/npm-release/manifest.json'))
    const cli=testSDK(dir,{manifest:sdk,target})
    writeFileSync(join(dir,'package.json'),JSON.stringify({name:'transport',type:'module',private:true}))
    let pages=1
    if (site) {
      process.env.VERCEL_ENV='test'
      const { site:prepare, paths }=await import('../tests/site-fixture.mjs')
      pages=paths.length
      prepare(dir)
    } else fixture(dir,routing,loaders)
    const includeReference=!!reference && reference!=='-'
    const includeStandalone=process.env.VESSEL_BENCH_STANDALONE==='1'
    assert(!routing||!includeStandalone,'Use the unconfigured fixture for standalone')
    if (includeReference) control(dir,reference)
    if (archive) control(dir,archive,true)
    if (includeStandalone) standalone(dir,cli,target)
    // Both listeners, the control and direct Node read the same pinned
    // regular build. The separate V8 executable used the same sources.
    build(dir,process.env,cli)
    const manifest=json(join(dir,'.vessel/build/manifest.json'))
    assert.equal(manifest.prerendered.length,pages)
    const skipped=api?manifest.routes.filter(r=>r.omitGetRequest).map(r=>r.pattern).sort():undefined
    if (api) assert.deepEqual(skipped,['/api/album/[id]','/api/list','/api/pulse'])
    const framework={version:sdk.version,integrity:sdk.framework.integrity,build:manifest.id,routing,site,matched,loaders,
      skipped,passes:passes===1?undefined:passes,ranges:ranges||undefined,headers:headerStudy||undefined,
      archive:archive?archiveSRI:undefined,compression:compression||undefined,ioPressure:ioPressure||undefined,
      revision:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
      driver:hash(readFileSync(import.meta.filename)),reference:includeReference?referenceSRI:undefined,
      target,react:json(join(dir,'node_modules/react/package.json')).version}
    const options={rounds,framework,includeReference,includeStandalone,chosen,image,slowReaders:chosen.some(([name])=>name==='file2048')}
    const data=docker?container(dir,options):await measure(dir,options)
    assert.equal(data.host.os+'-'+data.host.arch,target)
    writeFileSync(report,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
    console.log('Verified',data.rows.reduce((n,r)=>n+r.count+(r.traffic?.count??0),0),'timed responses in',report)
  } finally { rmSync(dir,{recursive:true,force:true}) }
}

if (!isMainThread) await client(workerData)
else if (process.argv[2]==='--measure') {
  const data=await measure(root,json(join(root,'config.json')))
  process.stdout.write(JSON.stringify(data))
} else await main()
