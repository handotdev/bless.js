// Concurrent first-time migrations, writes and isolation across warm workers.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {launch} from './service.mjs'

const [input,out]=process.argv.slice(2)
assert(input,'Pass record-shop executable and optionally an output JSON path')
const exe=resolve(input), cwd=mkdtempSync(join(tmpdir(),'bless-parallel-'))
const workers=Number(process.env.BLESS_TEST_WORKERS??8)
const result={started:new Date(),workers,platform:process.platform,arch:process.arch,sha256:createHash('sha256').update(readFileSync(exe)).digest('hex'),rounds:0,requests:0,passed:false}
const slugs=['blue-hour','melt-index','soft-focus','after-rain']
try {
  for (const n of [1,8]) {
    const s=await launch(exe,{cwd,workers:n,env:{BLESS_SHOP_DB:':memory:'}})
    try {
      const r=await s.get('/records/blue-hour')
      assert.equal(r.status,n===1?200:500)
      await r.text()
      if (n>1) assert.match(s.logs(),/Use a SQLite file or run with --workers 1/)
    } finally { await s.stop() }
  }
  result.inMemory='one worker supported, pooled use rejected explicitly'
  for(let i=0;i<20;i++){
    const db=join(cwd,'test '+i,'test.sqlite')
    const s=await launch(exe,{cwd,workers,env:{BLESS_SHOP_DB:db}})
    try {
      const users=await Promise.all(Array.from({length:32},async(_,n)=>{
        const slug=slugs[n%slugs.length]
        const response=await s.get('/api/records',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,saved:true})})
        assert.equal(response.status,200,s.logs())
        assert.deepEqual((await response.json()).picks,[slug])
        const cookie=response.headers.get('set-cookie').split(';')[0]
        result.requests++
        return {cookie,slug}
      }))
      assert.equal(new Set(users.map(u=>u.cookie)).size,users.length)
      await Promise.all(users.map(async({cookie,slug})=>{
        const read=await s.get('/api/records',{headers:{cookie}})
        assert.equal(read.status,200,s.logs())
        assert.deepEqual((await read.json()).picks,[slug])
        result.requests++
      }))
      assert(!s.logs().includes('failed'),s.logs())
    } finally {await s.stop(i%2?'SIGINT':'SIGTERM')}
    const file=new DatabaseSync(db,{readOnly:true})
    try {
      assert.equal(file.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
      assert.equal(file.prepare('SELECT count(*) AS n FROM picks').get().n,32)
      assert.equal(file.prepare('SELECT count(*) AS n FROM sessions').get().n,32)
    } finally {file.close()}
    result.rounds++
  }
  result.passed=true
} finally {
  rmSync(cwd,{recursive:true,force:true})
  result.finished=new Date()
  if(out)writeFileSync(out,JSON.stringify(result,null,2)+'\n')
  console.log(result)
}
