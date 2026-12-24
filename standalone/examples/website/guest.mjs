// Test driver only. The deployment uses one renamed executable.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {launch} from './service.mjs'

const [exe,sha,starter,archive,report,metrics]=process.argv.slice(2)
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
assert.equal(hash(readFileSync(exe)),sha)
assert(['darwin','linux'].includes(process.platform))
if(process.platform==='linux')assert.equal(process.getuid(),65532)
assert.deepEqual(readdirSync('.'),[])
const s=await launch(exe,{cwd:process.cwd(),args:['--host','127.0.0.1','--port','0']})
let checks=0
const get=async(path,headers)=>{
  const r=await s.get(path,{headers})
  assert.equal(r.status,200,path)
  assert.equal(r.headers.get('x-bless-engine'),'standalone')
  checks++
  return r
}
try{
  const first=await (await get('/')).text()
  assert(first.includes('built with Blood')&&first.includes('33,388')&&first.includes('39,921'))
  const data=await (await get('/',{accept:'application/vnd.vessel+json'})).json()
  assert.equal(data.data.metrics.length,10)
  const docs=await (await get('/docs')).text()
  assert(docs.includes(starter))
  const guide=await (await get('/benchmarks')).text()
  assert(guide.includes('39,921')&&guide.includes('Explore all 17 studies'))
  const links=[['/results.html',report],['/benchmarks.json',metrics],['/'+starter,archive]]
  const downloads=[]
  for(const [path,expected] of links){
    const bytes=Buffer.from(await (await get(path)).arrayBuffer())
    assert.equal(hash(bytes),expected,path)
    downloads.push({path,sha256:expected,bytes:bytes.length})
  }
  const chart=await get('/results.html',{'accept-encoding':'gzip'})
  assert.equal(chart.headers.get('content-encoding'),'gzip')
  assert.equal(hash(Buffer.from(await chart.arrayBuffer())),report)
  console.log(JSON.stringify({os:process.platform,arch:process.arch,binary:sha,checks,downloads}))
}finally{await s.stop()}
assert.deepEqual(readdirSync('.'),[])
