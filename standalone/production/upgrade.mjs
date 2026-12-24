// Upgrade an actual alpha.1 database and keep the old executable alive
// against the file during the rolling upgrade. All stores are throwaway.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {launch} from '../tests/service.mjs'

const [old,updated]=process.argv.slice(2).map(s=>resolve(s))
const cwd=mkdtempSync(join(tmpdir(),'vessel-upgrade-'))
const path=join(cwd,'store.sqlite')
const hash=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
const report={started:new Date(),target:process.platform+'-'+process.arch,prior:hash(old),current:hash(updated)}
const start=(file,workers)=>launch(file,{cwd,workers,env:{VESSEL_SHOP_DB:path,VESSEL_ORIGIN:'https://music.example'}})
const api='/api/records'
async function select(s,cookie,slug,saved=true){
  const r=await s.get(api,{method:'POST',headers:{'content-type':'application/json',...(cookie&&{cookie})},
    body:JSON.stringify({slug,saved})})
  assert.equal(r.status,200,s.logs())
  assert.match(r.headers.get('cache-control'),/no-store/)
  const h=r.headers.get('set-cookie')
  if(h)assert.match(h,/^runout=[a-f0-9]{48}; HttpOnly; Path=\/; SameSite=Lax; Max-Age=2592000; Secure$/)
  const data=await r.json()
  return {cookie:h?.split(';')[0]??null,picks:data.picks}
}
async function verify(s,cookie,picks){
  const r=await s.get(api,{headers:{cookie}})
  assert.equal(r.status,200)
  assert.equal(r.headers.get('set-cookie'),null)
  assert.deepEqual((await r.json()).picks,picks)
}
let a,b,db
try{
  a=await start(old,1)
  const first=await select(a,null,'blue-hour')
  const second=await select(a,null,'soft-focus')
  assert(first.cookie && second.cookie && first.cookie!==second.cookie)
  db=new DatabaseSync(path,{timeout:1500})
  const version=()=>db.prepare('PRAGMA user_version').get().user_version
  assert.equal(version(),0)
  db.prepare("UPDATE releases SET album=json_set(album,'$.title',?) WHERE slug=?").run('Original edit','blue-hour')
  b=await start(updated,8)
  await Promise.all(Array.from({length:32},(_,i)=>verify(b,i%2?first.cookie:second.cookie,i%2?first.picks:second.picks)))
  assert.equal(version(),1)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM releases').get().n,12)
  assert.equal(db.prepare("SELECT json_extract(album,'$.title') t FROM releases WHERE slug='blue-hour'").get().t,'Original edit')
  assert(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='index' AND name='sessions_expiry'").get())
  assert((await (await b.get('/records/blue-hour')).text()).includes('Original edit'))
  // Concurrent duplicates must not rotate a session or add a duplicate row.
  const duplicates=await Promise.all(Array.from({length:32},()=>select(b,first.cookie,'after-rain')))
  for(const change of duplicates)assert.deepEqual(change,{cookie:null,picks:['after-rain','blue-hour']})
  await verify(a,first.cookie,['after-rain','blue-hour'])
  const removed=await select(a,first.cookie,'after-rain',false)
  assert.deepEqual(removed,{cookie:null,picks:['blue-hour']})
  await verify(b,first.cookie,['blue-hour'])
  db.prepare('UPDATE sessions SET expires=unixepoch()-1 WHERE id=?').run(first.cookie.split('=')[1])
  await verify(b,first.cookie,[])
  assert.deepEqual(await select(b,first.cookie,'blue-hour',false),{cookie:null,picks:[]})
  const replacement=await select(b,first.cookie,'melt-index')
  assert(replacement.cookie && replacement.cookie!==first.cookie)
  await verify(b,first.cookie,[])
  await verify(a,replacement.cookie,['melt-index'])
  await verify(b,second.cookie,second.picks)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM sessions').get().n,2)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM picks').get().n,2)
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  await a.stop(); a=null
  await b.stop(); b=null
  b=await start(updated,8)
  await verify(b,second.cookie,second.picks)
  await verify(b,replacement.cookie,['melt-index'])
  Object.assign(report,{upgraded:true,concurrentReads:32,duplicates:duplicates.length,
    crossVersion:true,customTitle:true,expiry:true,restart:true,passed:true})
}finally{
  db?.close()
  await Promise.all([a?.stop(),b?.stop()])
  rmSync(cwd,{recursive:true,force:true})
  report.ended=new Date()
  console.log(JSON.stringify(report))
}
