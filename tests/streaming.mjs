// Exercise the framework's actual Web Response adapter, including demand,
// cancellation, slow clients and faults on both sides of header commitment.
import { mkdtempSync,mkdirSync,rmSync,writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { get } from 'node:http'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { root,evidence,text,serve,build,explain,eventually } from './support.mjs'

const room=mkdtempSync(join(process.env.BLESS_TEST_TREE??join(root,'.work'),'stream-'))
const dir=join(evidence,'integration')
const report={started:new Date(),runtime:process.env.BLESS_TEST_SHA??'working tree',checks:[],passed:false}
const chunkSize=16384, count=1536
const marker='BLESS_PRIVATE_STREAM_7754'
const file=join(room,'app/feed')
mkdirSync(file,{recursive:true})
mkdirSync(dir,{recursive:true})
writeFileSync(join(room,'tsconfig.json'),text('tests/fixture/tsconfig.json'))
writeFileSync(join(room,'app/page.tsx'),'export default function Sample(){return <main>Streams</main>}')
writeFileSync(join(file,'route.ts'),`
let pushed=0, cancelled=0, done=0
export function GET(request:Request) {
  const mode = new URL(request.url).searchParams.get("mode")
  if (!mode) return Response.json({pushed,cancelled,done})
  if (mode==="fault") return new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(0)) },
    pull(controller) { controller.error(Error("${marker}")) }
  }))
  if (mode==="broken") return new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("first"))
      setTimeout(()=>controller.error(Error("${marker}")),120)
    }
  }))
  pushed=0
  return new Response(new ReadableStream({
    pull(controller) {
      if(pushed===${count}) {done++;controller.close();return}
      controller.enqueue(new Uint8Array(${chunkSize}).fill(pushed%251))
      pushed++
    },
    cancel() {cancelled++}
  }),{headers:{"Content-Type":"application/octet-stream","X-Proof":"stream"}})
}`)
async function run(engine) {
  const app=await serve(room,{engine})
  const state=async()=> (await (await app.get('/feed')).json())
  const result={engine}
  report.checks.push(result)
  try {
    const head=await app.get('/feed?mode=stream',{method:'HEAD'})
    assert.equal(head.status,200)
    assert.equal(head.headers.get('x-proof'),'stream')
    assert.equal((await head.arrayBuffer()).byteLength,0)
    await eventually(async()=> (await state()).cancelled===1)
    const request=get(app.url+'/feed?mode=stream',{agent:false,timeout:6000})
    const [paused]=await once(request,'response')
    assert.equal(paused.statusCode,200)
    assert.equal(paused.headers['x-bless-engine'],engine)
    paused.pause()
    try {
      await wait(180)
      result.paused=await state()
      assert.ok(result.paused.pushed>0 && result.paused.pushed<count,'stream read too far ahead')
      assert.equal(result.paused.done,0)
    } finally { paused.destroy() }
    await eventually(async()=> (await state()).cancelled===2)
    result.afterCancellation=await state()
    const full=await app.get('/feed?mode=stream')
    assert.equal(full.headers.get('x-bless-engine'),engine)
    const data=Buffer.from(await full.arrayBuffer())
    assert.equal(data.byteLength,count*chunkSize)
    for(let i=0;i<count;i++) assert.ok(data.subarray(i*chunkSize,(i+1)*chunkSize).equals(Buffer.alloc(chunkSize,i%251)))
    result.verifiedBytes=data.byteLength
    result.complete=await state()
    assert.deepEqual(result.complete,{pushed:count,cancelled:2,done:1})
    console.log('  ✓ '+engine+'  HEAD, backpressure, cancel and byte-exact 24 MiB through a Web Response')
    const broken=await app.get('/feed?mode=broken')
    assert.equal(broken.status,200)
    const reader=broken.body.getReader()
    assert.equal(Buffer.from((await reader.read()).value).toString(),'first')
    await assert.rejects(reader.read())
    assert.equal((await state()).done,1)
    await eventually(()=>explain(room,'/feed?mode=broken').observed?.interrupted)
    result.lateFailure='incomplete stream interrupted, subsequent request succeeded'
    const path='/feed?mode=fault'
    const fault=await app.get(path)
    assert.equal(fault.status,500)
    const body=await fault.text()
    assert.ok(!body.includes(marker))
    assert.ok(!app.logs().includes(marker))
    result.earlyFailure=await eventually(()=>{
      const trace=explain(room,path).observed
      return trace?.status===500 && trace
    })
    assert.equal(result.earlyFailure.stoppedAt,'API response')
    assert.equal((await state()).done,1)
    console.log('  ✓ '+engine+'  early failure returned a traced 500, late failure interrupted the body, next request succeeded')
  } finally {await app.stop()}
}
try {
  build(room)
  for(const engine of ['blood','node']) await run(engine)
  report.passed=true
} catch(error) {
  report.failure=error.message.slice(0,320)
  throw error
} finally {
  writeFileSync(join(dir,process.env.BLESS_TEST_SHA?'packed-streaming.json':'streaming.json'),
    JSON.stringify({...report,finished:new Date()},null,2)+'\n')
  rmSync(room,{recursive:true,force:true})
}
