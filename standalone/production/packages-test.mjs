import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {launch} from '../tests/service.mjs'

const file=resolve(process.argv[2])
const info=JSON.parse(execFileSync(file,['--inspect'],{env:{PATH:'/absent'}}))
const report={started:new Date(),target:info.target,version:info.version,sha256:createHash('sha256').update(readFileSync(file)).digest('hex')}
const home=mkdtempSync(join(tmpdir(),'vessel-compat-'))
const expected={name:'Blue Hour',slug:'blue-hour',format:'audio/mpeg',bytes:1536,
  date:'2025-06-01',cookie:'Été',decoded:'Vessel · 雪 🎧'}
const seen=new Set()
function check(item){
  const {id,...rest}=item
  assert.match(id,/^[\w-]{21}$/)
  assert(!seen.has(id))
  seen.add(id)
  assert.deepEqual(rest,expected)
}
try{
  const s=await launch(file,{cwd:home,workers:4})
  try{
    const r=await s.get('/')
    const html=await r.text()
    assert.equal(r.status,200,s.logs())
    assert.match(html,/<h1>Blue Hour<\/h1>/)
    check(JSON.parse(html.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)[1]).data)
    assert.doesNotMatch(html,/PORTABLE_SERVER_ONLY_9B71|node:assert/)
    for(let n=0;n<8;n++)await Promise.all(Array.from({length:16},async(_,i)=>{
      const response=i%2===0?await s.get('/api/catalog'):await s.get('/',{headers:{accept:'application/vnd.vessel+json'}})
      assert.equal(response.status,200,s.logs())
      assert.match(response.headers.get('content-type'),/application\/json/)
      const data=await response.json()
      check(i%2===0?data:data.data)
    }))
    report.uniqueIds=seen.size
    report.output=expected
    report.packages=Object.fromEntries(info.packages.map(p=>[p.name,p.version]))
    assert.doesNotMatch(s.logs(),/failed|PRIVATE|PORTABLE_SERVER_ONLY/)
  }finally{ await s.stop() }
  report.passed=true
}finally{
  rmSync(home,{recursive:true,force:true})
  report.ended=new Date()
  console.log(JSON.stringify(report))
}
