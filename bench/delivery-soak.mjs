// Independent of timed benchmarks. Build more HTML + JSON than the native
// preload budget, exercise both representations, then replace a renderer.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { get as httpGet } from 'node:http'
import { dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { build, eventually, json, root, serve } from '../tests/support.mjs'
import { testSDK } from '../tests/test-sdk.mjs'
import { prepareMeter, snapshot } from './system.mjs'

const [label, duration='600'] = process.argv.slice(2)
const seconds = Number(duration)
assert.match(label,/^[a-z0-9-]+$/)
assert(Number.isInteger(seconds) && seconds >= 10 && seconds <= 7200)
const area = join(root,'.work/delivery')
mkdirSync(area,{recursive:true})
const output = join(area,label+'.json')
assert(!existsSync(output),'Pick a fresh label')
const app = mkdtempSync(join(area,'soak-'))
const meter = join(app,'meter')
const token = randomUUID()
const digest = data => createHash('sha256').update(data).digest('hex')
const nav = {accept:'application/vnd.vessel+json'}
const summary = {target:process.platform+'-'+process.arch,node:process.version,seconds,windows:[]}
const compressPrivate=process.env.VESSEL_BENCH_COMPRESSION==='1'
const ranges=process.env.VESSEL_BENCH_RANGES==='1'
const media=Buffer.alloc(4*1024*1024+83,'media')
if (ranges) for (let at=0;at+4<=media.length;at+=4) media.writeUInt32LE(at,at)
if (compressPrivate) summary.gzip={requests:0,decoded:0,wire:0,min:Infinity,max:0}

function fixture() {
  const put = (name,data) => {
    const file = join(app,name)
    mkdirSync(dirname(file),{recursive:true})
    writeFileSync(file,data)
  }
  put('tsconfig.json',readFileSync(join(root,'tests/fixture/tsconfig.json')))
  put('public/stream.bin',media)
  put('app/page.tsx','export const prerender=true; export default function Page(){return <p>Public home</p>}')
  put('app/identity/route.ts',`
    export function GET(){
      return Response.json({pid:process.pid,ppid:process.ppid,token:process.env.SOAK_TOKEN})
    }
  `)
  put('app/books/[id]/page.tsx',`
    import { useState } from 'react'
    import type { LoadContext, PageProps } from 'vessel-react'
    export const prerender = true
    export function generateStaticParams(){return Array.from({length:18},(_,id)=>({id:String(id)}))}
    export function load({ request,params }:LoadContext<'id'>){
      const build = process.env.BOOK_STAGE === 'publish'
      const marker = request.headers.get('cookie') ?? request.headers.get('authorization') ??
        request.headers.get('x-member') ?? new URL(request.url).search
      const live=process.env.BOOK_COMPRESSION==='on'?('live:'+params.id+':'+marker+'|').repeat(2048):'live'
      return {id:params.id, marker:build?'public':marker, text:build?('book-'+params.id+' ').repeat(153601):live}
    }
    export default function Page({data}:PageProps<typeof load>){
      const [n,set]=useState(0)
      return <main><button onClick={()=>set(n+1)}>{n}</button><p>{data.id} {data.marker}</p></main>
    }
  `)
}

async function check(bin) {
  const env={...process.env,BOOK_STAGE:'live',SOAK_TOKEN:token,BOOK_COMPRESSION:compressPrivate?'on':'off'}
  build(app,{...env,BOOK_STAGE:'publish'},bin)
  const out=join(app,'.vessel/build')
  const m=json(join(out,'manifest.json'))
  const pages=m.prerendered
  assert.equal(pages.length,19)
  const bytes=pages.reduce((n,page)=>n+page.html.bytes+page.json.bytes,0)
  assert(bytes>32*1024*1024)
  assert(pages.every(page=>page.html.bytes<2*1024*1024 && page.json.bytes<2*1024*1024))
  const sums=new Map()
  const archive=readFileSync(join(out,'prerender.bin'))
  assert.equal(archive.length,m.prerenderBytes)
  let offset=0
  for(const page of pages) for(const format of ['html','json']) {
    const body=archive.subarray(offset,offset+page[format].bytes)
    offset+=page[format].bytes+(page[format].gzip??0)
    assert.equal(body.length,page[format].bytes)
    if(format==='json') {
      const state=JSON.parse(body)
      assert.equal(state.build,m.id)
      if(page.path!=='/') {
        assert.equal(state.data.id,page.path.split('/').at(-1))
        assert.equal(state.data.marker,'public')
      }
    }
    sums.set(page.path+'.'+format,digest(body))
  }
  assert.equal(offset,archive.length)
  summary.pages=pages.length
  summary.bytes=bytes
  const server=await serve(app,{bin,env})
  const stats=()=>snapshot(server.pid,meter)
  const identify=async()=>{
    const {pid,ppid,token:reported}=await (await server.get('/identity')).json()
    assert.equal(reported,token)
    assert.equal(ppid,server.pid)
    assert.notEqual(pid,server.pid)
    const tree=stats()
    assert.equal(tree.processes.length,2)
    assert(tree.processes.some(([id])=>id===pid))
    return pid
  }
  const probe=async(path,format,encoding='identity')=>{
    const headers={'accept-encoding':encoding,...(format==='json'?nav:{})}
    const res=await server.get(path,{headers})
    assert.equal(res.status,200)
    assert.equal(res.headers.get('x-bless-cache'),'prerender')
    if (path!=='/') assert.equal(res.headers.get('content-encoding')??'identity',encoding)
    assert.equal(digest(Buffer.from(await res.arrayBuffer())),sums.get(path+'.'+format))
  }
  async function privateRead(path,credentials,marker) {
    const headers={...nav,...credentials}
    if (compressPrivate) headers['accept-encoding']='gzip'
    const res=await server.get(path,{headers})
    assert.equal(res.status,200)
    assert.notEqual(res.headers.get('x-bless-cache'),'prerender')
    assert.equal(res.headers.get('cache-control'),'private, no-store')
    const id=path.split('/').at(-1).split('?')[0]
    if (!compressPrivate) {
      assert.deepEqual((await res.json()).data,{id,marker,text:'live'})
      return
    }
    assert.equal(res.headers.get('content-encoding'),'gzip')
    const body=await res.text()
    const bytes=Buffer.byteLength(body)
    const wire=Number(res.headers.get('content-length'))
    assert.ok(bytes>=16384 && bytes<131072 && wire>0 && wire<bytes)
    const data=JSON.parse(body).data
    // Compare digests so a failed check never prints a response-sized value.
    assert.equal(data.id,id)
    assert.equal(data.marker,marker)
    assert.equal(digest(data.text),digest(('live:'+id+':'+marker+'|').repeat(2048)))
    const stats=summary.gzip
    stats.requests++
    stats.decoded+=bytes
    stats.wire+=wire
    stats.min=Math.min(stats.min,bytes)
    stats.max=Math.max(stats.max,bytes)
  }
  const cancel=partial=>new Promise((resolve,reject)=>{
    const headers=partial?{range:'bytes=1907-'}:{}
    httpGet(server.url+'/stream.bin',{agent:false,headers,signal:AbortSignal.timeout(3000)},res=>{
      res.destroy()
      if(res.statusCode!==(partial?206:200)) reject(Error('Unexpected download status '+res.statusCode))
      else resolve()
    }).on('error',reject)
  })
  try {
    let worker=await identify()
    const tag=(await server.get('/stream.bin',{method:'HEAD'})).headers.get('etag')
    assert.match(tag,ranges?/^"[A-Za-z0-9_-]{43}"$/:/^(?:W\/)?"/)
    const count={public:0,private:0,conditional:0,stale:0,cancelled:0,large:0}
    if (ranges) count.partial=0
    async function seek(i) {
      const first=i*104729%(media.length-65536)
      const last=first+65535
      const headers={range:'bytes='+first+'-'+last,'if-range':tag}
      const res=await server.get('/stream.bin',{headers})
      assert.equal(res.status,206)
      assert.equal(res.headers.get('etag'),tag)
      assert.equal(res.headers.get('content-range'),'bytes '+first+'-'+last+'/'+media.length)
      assert.ok(Buffer.from(await res.arrayBuffer()).equals(media.subarray(first,last+1)))
      count.partial++
    }
    const start=performance.now()
    let batch=0,next=0,progress=60000,large=0,replaced=false
    while(performance.now()-start<seconds*1000) {
      const begin=performance.now()
      const marker='member-'+batch
      const path='/books/'+batch%18
      const jobs=[
        probe('/','html'),
        privateRead(path,{cookie:'user='+marker},'user='+marker),
        privateRead(path,{authorization:'Bearer '+marker},'Bearer '+marker),
        privateRead(path,{'x-member':marker},marker),
        privateRead(path+'?preview='+marker,{},'?preview='+marker),
        privateRead('/books/unlisted',{},''),
        server.get('/stream.bin',{headers:{'if-none-match':tag}}).then(async res=>{
          assert.equal(res.status,304)
          assert.equal((await res.arrayBuffer()).byteLength,0)
        }),
        server.get(path,{headers:{...nav,'x-vessel-build':'older'}}).then(async res=>{
          assert.deepEqual(await res.json(),{reload:true})
        })
      ]
      if (ranges) jobs.push(seek(batch))
      if(batch%10===0) {
        // Cycle independently over pages, formats and content encodings.
        jobs.push(probe('/books/'+large%18,Math.floor(large/18)%2?'json':'html',Math.floor(large/36)%2?'gzip':'identity'))
        jobs.push(cancel(ranges && large%2===1))
        large++
        count.large++
        count.cancelled++
      }
      await Promise.all(jobs)
      batch++
      count.public++
      count.private+=5
      count.conditional++
      count.stale++
      const elapsed=performance.now()-start
      if (!replaced && elapsed>=seconds*500) {
        // Never signal a PID recovered from an unverified endpoint. No
        // dynamic write is in flight, so there is no ambiguous submission.
        assert.equal(await identify(),worker)
        const restart=performance.now()
        process.kill(worker,'SIGKILL')
        await Promise.all([probe('/','html'),probe('/books/0','json'),probe('/books/17','html'),...(ranges?[seek(batch)]:[])])
        count.public++
        count.large+=2
        const nextWorker=await eventually(async()=>{
          const id=await identify()
          return id!==worker && id
        },8000)
        worker=nextWorker
        summary.replaceMs=Math.round(performance.now()-restart)
        replaced=true
        console.log('Replaced renderer and verified',ranges?4:3,'public reads in',summary.replaceMs,'ms')
      }
      if(elapsed>=next) {
        const tree=stats()
        assert.equal(tree.processes.length,2)
        assert(tree.processes.some(([id])=>id===worker))
        const [,,resident,fds]=tree.processes.find(([id])=>id===server.pid)
        summary.windows.push({ms:Math.round(elapsed),batch,replaced,rss:tree.rssMiB,
          listenerRSS:Math.round(resident/1024)/1024,listenerFD:fds,totalFD:tree.fds})
        if (elapsed>=progress) {
          console.log('Checked',batch,'batches at',Math.round(elapsed/1000),'seconds. Listener RSS MiB',resident/1048576,'descriptors',fds)
          progress+=60000
        }
        next=elapsed+Math.min(10000,seconds*100)
      }
      await delay(Math.max(1,50-(performance.now()-begin)))
    }
    assert.equal(replaced,true)
    assert.equal(server.logs().match(/Restarting/g)?.length,1)
    assert.equal(await identify(),worker)
    summary.count=count
    summary.ms=Math.round(performance.now()-start)
    const descriptors=summary.windows.map(w=>w.listenerFD)
    assert(descriptors.every(value=>value>=0))
    assert(Math.max(...descriptors)-Math.min(...descriptors)<32,'Check for listener descriptor growth')
    assert(summary.windows.every(w=>w.listenerRSS<64),'Unexpected listener growth')
  } finally { await server.stop() }
  assert(!readdirSync(join(app,'.vessel')).some(name=>name.startsWith('run-')))
}

try {
  assert.equal(typeof process.execve,'function','Run on a Node release with native supervision')
  const sdk=json(join(root,'.work/npm-release/manifest.json'))
  summary.integrity=sdk.framework.integrity
  prepareMeter(meter)
  fixture()
  await check(testSDK(app,{manifest:sdk}))
  writeFileSync(output,JSON.stringify(summary,null,2)+'\n',{flag:'wx'})
  console.log('Verified',summary.ms,'ms with one renderer replacement',summary.count)
} finally { rmSync(app,{recursive:true,force:true}) }
