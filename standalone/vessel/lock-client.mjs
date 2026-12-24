// Simulate an unrelated writer. The only Node here is the independent
// tester, which owns a second connection and checks the on-disk state.
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {launch} from './service.mjs'

const file=process.argv[2]
const tmp=mkdtempSync(join(tmpdir(),'shop-blocked-'))
const hash=x=>createHash('sha256').update(x).digest('hex')
const report={target:process.platform+'-'+process.arch,sha256:hash(readFileSync(file)),node:process.version,cases:[]}
const now=()=>Math.round(performance.now()*10)/10
const asset=async s=>{
  const r=await s.get('/runout.svg')
  assert.equal(r.status,200)
  assert.match(r.headers.get('content-type'),/^image\/svg\+xml/)
  return hash(new Uint8Array(await r.arrayBuffer()))
}
const post=(s,slug)=>s.get('/api/records',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({slug,saved:true})})
async function check(workers){
  const dir=mkdtempSync(join(tmp,'user-')),path=join(dir,'store.sqlite')
  const start=()=>launch(file,{cwd:dir,workers,env:{VESSEL_SHOP_DB:path}})
  const s=await start()
  const record={workers,writes:[],paused:[]}
  const visitors=[]
  const saved=async(r,slug)=>{
    assert.equal(r.status,200,s.logs())
    assert.deepEqual((await r.json()).picks,[slug])
    const cookie=r.headers.get('set-cookie').split(';')[0]
    assert.match(cookie,/^runout=[a-f0-9]{48}$/)
    visitors.push({slug,cookie})
    record.writes.push(r.status)
  }
  let db
  try{
    const svg=await asset(s)
    await Promise.all(Array.from({length:workers*4},async()=>{
      const read=await s.get('/records/blue-hour')
      assert.equal(read.status,200)
      assert.match(await read.text(),/Blue Hour/)
    }))
    db=new DatabaseSync(path,{timeout:1500})
    const counts=()=>['picks','sessions'].map(table=>db.prepare('SELECT count(*) AS n FROM '+table).get().n)
    assert.deepEqual(counts(),[0,0])
    for(const expire of [false,true]){
      const info={expire,staticReplies:0}
      db.exec('BEGIN IMMEDIATE')
      let done=false
      const issued=now(),request=post(s,'blue-hour').then(r=>{done=true;return r})
      let r
      try{
        await delay(80)
        assert.equal(done,false)
        const start=now()
        await Promise.all(Array.from({length:12},async()=>{
          assert.equal(await asset(s),svg)
          info.staticReplies++
        }))
        info.staticMs=now()-start
        assert.equal(done,false)
        assert.deepEqual(counts(),[visitors.length,visitors.length])
        if(expire){
          r=await request
          info.timeoutMs=now()-issued
          assert(info.timeoutMs>=1350&&info.timeoutMs<6200)
          assert.equal(r.status,500)
          assert.equal(r.headers.get('set-cookie'),null)
          const body=await r.text()
          assert(!body.includes(path)&&!/DELETE FROM|BEGIN IMMEDIATE|INSERT INTO/.test(body))
          assert.deepEqual(counts(),[visitors.length,visitors.length])
          info.rejected=r.status
        }else await delay(115)
      }finally{
        info.heldMs=now()-issued
        db.exec('ROLLBACK')
      }
      if(!expire)await saved(await request,'blue-hour')
      info.totalMs=now()-issued
      assert.deepEqual(counts(),[1,1])
      record.paused.push(info)
    }
    assert(s.logs().includes('SQLite exec failed'))
    record.probes=s.logs().split(/\r?\n/).filter(v=>v.startsWith('sql-probe '))
    await saved(await post(s,'after-rain'),'after-rain')
    assert.equal(new Set(visitors.map(u=>u.cookie)).size,2)
    assert.deepEqual(counts(),[2,2])
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    record.counts=counts()
    record.svg=svg
  }finally{
    db?.close()
    await s.stop()
  }
  const fresh=await start()
  try{
    record.restored=0
    for(const {cookie,slug} of visitors){
      const r=await fresh.get('/api/records',{headers:{cookie}})
      assert.equal(r.status,200)
      assert.deepEqual((await r.json()).picks,[slug])
      record.restored++
    }
  }finally{await fresh.stop()}
  report.cases.push(record)
}
try{
  for(const n of [1,8])await check(n)
  report.passed=hash(readFileSync(file))===report.sha256
  console.log(JSON.stringify(report))
}finally{rmSync(tmp,{recursive:true,force:true})}
